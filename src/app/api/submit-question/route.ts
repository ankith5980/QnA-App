import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  ipRateLimiter,
  sessionRateLimiter,
  getClientIp,
} from "@/lib/rate-limiter";
import { moderateWithFallback } from "@/lib/moderation";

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

    // ── AI Moderation (Sequential Fallback) ─────────────────────────

    let moderation;
    try {
      moderation = await moderateWithFallback(text.trim());
    } catch (modError) {
      console.error("AI moderation failed completely:", modError);
      return NextResponse.json(
        { success: false, error: "AI moderation system is currently unavailable" },
        { status: 503 }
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
