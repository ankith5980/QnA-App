import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * POST /api/sessions — Create a new session
 *
 * Body: { title?: string }
 * Returns: { success: true, session: { session_code, title, status, created_at } }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim()
        : "Untitled Session";

    // Generate a unique session code
    const session_code = crypto.randomUUID();

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("sessions")
      .insert({
        session_code,
        title,
        status: "active",
      })
      .select("session_code, title, status, created_at, question_count")
      .single();

    if (error) {
      console.error("Failed to create session:", error);
      return NextResponse.json(
        { success: false, error: "Failed to create session" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, session: data });
  } catch (error) {
    console.error("Create session error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/sessions — List active sessions
 *
 * Query params: ?status=active (default) or ?status=all
 * Returns: { success: true, sessions: [...] }
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const statusFilter = searchParams.get("status") || "active";

    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("sessions")
      .select("session_code, title, status, created_at, ended_at, question_count")
      .order("created_at", { ascending: false })
      .limit(50);

    if (statusFilter !== "all") {
      query = query.eq("status", statusFilter);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Failed to list sessions:", error);
      return NextResponse.json(
        { success: false, error: "Failed to list sessions" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, sessions: data });
  } catch (error) {
    console.error("List sessions error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
