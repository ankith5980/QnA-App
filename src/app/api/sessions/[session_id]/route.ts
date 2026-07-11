import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * GET /api/sessions/[session_id] — Get session details
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ session_id: string }> }
) {
  try {
    const { session_id } = await params;

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("sessions")
      .select("session_code, title, status, created_at, ended_at, question_count")
      .eq("session_code", session_id)
      .single();

    if (error || !data) {
      return NextResponse.json(
        { success: false, error: "Session not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, session: data });
  } catch (error) {
    console.error("Get session error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/sessions/[session_id] — End a session
 *
 * Body: { status: "ended" }
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ session_id: string }> }
) {
  try {
    const { session_id } = await params;
    const body = await request.json();

    if (body.status !== "ended") {
      return NextResponse.json(
        { success: false, error: "Only 'ended' status is supported" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("sessions")
      .update({
        status: "ended",
        ended_at: new Date().toISOString(),
      })
      .eq("session_code", session_id)
      .eq("status", "active") // Can only end active sessions
      .select("session_code, title, status, ended_at")
      .single();

    if (error || !data) {
      return NextResponse.json(
        {
          success: false,
          error: "Session not found or already ended",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, session: data });
  } catch (error) {
    console.error("Update session error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
