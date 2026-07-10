import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";
import { getSupabaseAdmin } from "@/lib/supabase/server";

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
    const body = await request.json();
    const { session_id, text } = body;

    // Validate input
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

    // Call Groq for moderation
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

    // If approved, insert into database
    if (moderation.status === "approved") {
      const { error: dbError } = await getSupabaseAdmin().from("questions").insert({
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
