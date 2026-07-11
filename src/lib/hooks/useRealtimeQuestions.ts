"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";

export interface Question {
  id: string;
  session_id: string;
  text: string;
  status: "pending" | "approved" | "rejected" | "answered";
  created_at: string;
}

type ConnectionStatus = "connecting" | "connected" | "disconnected" | "error";

interface UseRealtimeQuestionsOptions {
  sessionId: string;
  /** Only fetch questions with this status. Defaults to "approved". */
  filterStatus?: Question["status"];
}

interface UseRealtimeQuestionsResult {
  questions: Question[];
  setQuestions: React.Dispatch<React.SetStateAction<Question[]>>;
  connectionStatus: ConnectionStatus;
  totalAnswered: number;
  setTotalAnswered: React.Dispatch<React.SetStateAction<number>>;
}

/**
 * Custom hook that manages Realtime subscriptions for questions in a session.
 *
 * Features:
 * - Single channel per session with INSERT + UPDATE listeners
 * - Connection status tracking (connecting / connected / disconnected / error)
 * - Automatic reconnection with exponential backoff
 * - Event deduplication to prevent duplicates on reconnect
 * - Proper cleanup on unmount
 */
export function useRealtimeQuestions({
  sessionId,
  filterStatus = "approved",
}: UseRealtimeQuestionsOptions): UseRealtimeQuestionsResult {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("connecting");
  const [totalAnswered, setTotalAnswered] = useState(0);

  // Track seen question IDs to deduplicate events on reconnect
  const seenIdsRef = useRef<Set<string>>(new Set());
  const channelRef = useRef<RealtimeChannel | null>(null);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  // ── Lifecycle: single effect handles everything ─────────────────────

  useEffect(() => {
    mountedRef.current = true;

    // ── Fetch initial data ────────────────────────────────────────────
    async function fetchInitialData() {
      const { data, error } = await supabase
        .from("questions")
        .select("*")
        .eq("session_id", sessionId)
        .eq("status", filterStatus)
        .order("created_at", { ascending: true });

      if (!error && data && mountedRef.current) {
        const typedData = data as Question[];
        setQuestions(typedData);
        seenIdsRef.current = new Set(typedData.map((q) => q.id));
      }

      const { count, error: countError } = await supabase
        .from("questions")
        .select("*", { count: "exact", head: true })
        .eq("session_id", sessionId)
        .eq("status", "answered");

      if (!countError && count !== null && mountedRef.current) {
        setTotalAnswered(count);
      }
    }

    // ── Subscribe to Realtime ─────────────────────────────────────────
    function subscribe() {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }

      if (mountedRef.current) {
        setConnectionStatus("connecting");
      }

      const channel = supabase
        .channel(`session-questions-${sessionId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "questions",
            filter: `session_id=eq.${sessionId}`,
          },
          (payload) => {
            const newQuestion = payload.new as Question;
            if (seenIdsRef.current.has(newQuestion.id)) return;
            seenIdsRef.current.add(newQuestion.id);

            if (newQuestion.status === filterStatus) {
              setQuestions((prev) => [...prev, newQuestion]);
            }
          }
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "questions",
            filter: `session_id=eq.${sessionId}`,
          },
          (payload) => {
            const updated = payload.new as Question;
            if (updated.status === "answered") {
              setQuestions((prev) => {
                const exists = prev.some((q) => q.id === updated.id);
                if (exists) {
                  setTimeout(() => setTotalAnswered((t) => t + 1), 0);
                  return prev.filter((q) => q.id !== updated.id);
                }
                return prev;
              });
            }
          }
        )
        .subscribe((status) => {
          if (!mountedRef.current) return;

          if (status === "SUBSCRIBED") {
            setConnectionStatus("connected");
            retryCountRef.current = 0;
          } else if (status === "CLOSED") {
            setConnectionStatus("disconnected");
            scheduleReconnect();
          } else if (status === "CHANNEL_ERROR") {
            setConnectionStatus("error");
            scheduleReconnect();
          }
        });

      channelRef.current = channel;
    }

    // ── Reconnection with exponential backoff ─────────────────────────
    function scheduleReconnect() {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }

      const delay = Math.min(
        1000 * Math.pow(2, retryCountRef.current),
        30 * 1000
      );
      retryCountRef.current += 1;

      retryTimerRef.current = setTimeout(() => {
        if (!mountedRef.current) return;
        fetchInitialData();
        subscribe();
      }, delay);
    }

    // ── Kick off ──────────────────────────────────────────────────────
    const init = async () => {
      await fetchInitialData();
      if (mountedRef.current) {
        subscribe();
      }
    };
    init();

    // ── Cleanup ───────────────────────────────────────────────────────
    return () => {
      mountedRef.current = false;
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [sessionId, filterStatus]);

  return {
    questions,
    setQuestions,
    connectionStatus,
    totalAnswered,
    setTotalAnswered,
  };
}
