import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  ipRateLimiter,
  sessionRateLimiter,
  getClientIp,
} from "@/lib/rate-limiter";

function getGroq() {
  return new Groq({ apiKey: process.env.GROQ_API_KEY });
}

const MODERATION_SYSTEM_PROMPT = `System Profile:
You are an automated, highly accurate Content Safety Moderator for a live, professional Q&A presentation. Your job is to analyze questions submitted anonymously by the audience and filter out inappropriate content before it reaches the main screen.

Moderation Rules:
You must FLAG a question as "rejected" if it contains ANY of the following:

Explicit/NSFW: Sexual content, profanity, or graphic violence.

Personal Attacks: Insults, harassment, or questions targeting the presenter's or another individual's personal life, appearance, or private matters.

Humiliation/Trolling: Mockery, hate speech, highly absurd/nonsense text (e.g., "asdfghjkl"), or inside jokes clearly intended to disrupt the session.

You must ALLOW a question as "approved" if it is:

On-topic, professional, or genuinely curious.

Constructively critical or challenging (tough professional questions are allowed, as long as they are not personal attacks).

Casual but polite (e.g., "What is your favorite book?").

Output Format:
You must respond ONLY with a valid, raw JSON object. Do not include markdown formatting, code blocks, or any conversational text. Use the following schema:

{
"status": "approved" | "rejected",
"reason": "A 1-sentence explanation of why it was approved or rejected"
}`;

export async function POST(request: NextRequest) {
  try {
    // ── Rate Limiting ───────────────────────────────────────────────

    const clientIp = getClientIp(request);

    // Check per-IP rate limit
    const ipCheck = ipRateLimiter.check(`ip:${clientIp}`);
    if (!ipCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: "Too many questions. Please wait before submitting again.",
          retryAfterMs: ipCheck.retryAfterMs,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(
              Math.ceil((ipCheck.retryAfterMs || 1000) / 1000)
            ),
            "X-RateLimit-Remaining": String(ipCheck.remaining),
          },
        }
      );
    }

    const body = await request.json();
    const { session_id, text } = body;

    // ── Input Validation ────────────────────────────────────────────

    if (!session_id || typeof session_id !== "string") {
      return NextResponse.json(
        { success: false, error: "Missing or invalid session_id" },
        { status: 400 }
      );
    }

    if (!text || typeof text !== "string" || text.trim().length === 0) {
      return NextResponse.json(
        { success: false, error: "Question text is required" },
        { status: 400 }
      );
    }

    if (text.trim().length > 500) {
      return NextResponse.json(
        { success: false, error: "Question must be under 500 characters" },
        { status: 400 }
      );
    }

    // Check per-session rate limit
    const sessionCheck = sessionRateLimiter.check(`session:${session_id}`);
    if (!sessionCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This session is receiving too many questions. Please try again shortly.",
          retryAfterMs: sessionCheck.retryAfterMs,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(
              Math.ceil((sessionCheck.retryAfterMs || 1000) / 1000)
            ),
            "X-RateLimit-Remaining": String(sessionCheck.remaining),
          },
        }
      );
    }

    // ── Session Validation ──────────────────────────────────────────

    const supabase = getSupabaseAdmin();
    const { data: sessionData, error: sessionError } = await supabase
      .from("sessions")
      .select("status")
      .eq("session_code", session_id.trim())
      .single();

    if (sessionError || !sessionData) {
      return NextResponse.json(
        { success: false, error: "Session not found" },
        { status: 404 }
      );
    }

    if (sessionData.status !== "active") {
      return NextResponse.json(
        { success: false, error: "This session has ended" },
        { status: 410 }
      );
    }

    // ── AI Moderation ───────────────────────────────────────────────

    const completion = await getGroq().chat.completions.create({
      model: "llama-3.1-8b-instant",
      messages: [
        { role: "system", content: MODERATION_SYSTEM_PROMPT },
        { role: "user", content: text.trim() },
      ],
      temperature: 0,
      max_tokens: 150,
    });

    const aiResponse = completion.choices[0]?.message?.content;

    if (!aiResponse) {
      return NextResponse.json(
        { success: false, error: "AI moderation failed — no response" },
        { status: 500 }
      );
    }

    // Parse AI response
    let moderation: { status: "approved" | "rejected"; reason: string };
    try {
      moderation = JSON.parse(aiResponse);
    } catch {
      // If AI returns malformed JSON, reject as a safety measure
      console.error("Failed to parse AI response:", aiResponse);
      return NextResponse.json(
        {
          success: false,
          error: "AI moderation returned an unparsable response",
        },
        { status: 500 }
      );
    }

    // Validate AI response structure
    if (!["approved", "rejected"].includes(moderation.status)) {
      return NextResponse.json(
        { success: false, error: "Invalid moderation status from AI" },
        { status: 500 }
      );
    }

    // ── Insert Question ─────────────────────────────────────────────

    if (moderation.status === "approved") {
      const { error: dbError } = await supabase.from("questions").insert({
        session_id: session_id.trim(),
        text: text.trim(),
        status: "approved",
      });

      if (dbError) {
        console.error("Supabase insert error:", dbError);
        return NextResponse.json(
          { success: false, error: "Failed to save question" },
          { status: 500 }
        );
      }

      // Note: question_count is auto-incremented by the database trigger
    }

    return NextResponse.json({
      success: true,
      status: moderation.status,
      reason: moderation.reason,
    });
  } catch (error) {
    console.error("Submit question error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
