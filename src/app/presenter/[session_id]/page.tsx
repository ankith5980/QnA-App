"use client";

import { useState, useEffect, useCallback, use, useRef } from "react";
import { supabase } from "@/lib/supabase/client";
import { useRealtimeQuestions, type Question } from "@/lib/hooks/useRealtimeQuestions";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  MonitorPlay,
  MessageCircle,
  CheckCircle2,
  Wifi,
  WifiOff,
} from "lucide-react";

export default function PresenterPage({
  params,
}: {
  params: Promise<{ session_id: string }>;
}) {
  const { session_id } = use(params);
  const [isTransitioning, setIsTransitioning] = useState(false);

  // ── Use the optimized Realtime hook ─────────────────────────────

  const {
    questions,
    setQuestions,
    connectionStatus,
    totalAnswered,
    setTotalAnswered,
  } = useRealtimeQuestions({ sessionId: session_id });

  // ── Mark question as answered ───────────────────────────────────

  const [transitioningQuestion, setTransitioningQuestion] = useState<Question | null>(null);

  const isProcessingRef = useRef(false);

  const markAsAnswered = useCallback(async () => {
    if (questions.length === 0) return;
    if (isTransitioning || isProcessingRef.current) return;

    const currentQuestion = questions[0];

    isProcessingRef.current = true;
    setIsTransitioning(true);
    setTransitioningQuestion(currentQuestion);

    // Optimistically update local state immediately to prevent Realtime double-counts
    setTotalAnswered((prev) => prev + 1);
    setQuestions((prev) => prev.filter((q) => q.id !== currentQuestion.id));

    // Update in database
    const { error } = await supabase
      .from("questions")
      .update({ status: "answered" })
      .eq("id", currentQuestion.id);

    if (error) {
      console.error("Error updating question:", error);
      setIsTransitioning(false);
      setTransitioningQuestion(null);
      isProcessingRef.current = false;
      return;
    }

    // Wait for slide-out animation, then transition
    setTimeout(() => {
      setIsTransitioning(false);
      setTransitioningQuestion(null);
      isProcessingRef.current = false;
    }, 300); // reduced from 450 to 300 for snappier feel
  }, [questions, isTransitioning, setQuestions, setTotalAnswered]);

  // ── Listen for Enter key ────────────────────────────────────────

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Enter" && !e.repeat) {
        e.preventDefault();
        markAsAnswered();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [markAsAnswered]);

  const currentQuestion = isTransitioning
    ? transitioningQuestion
    : questions.length > 0
    ? questions[0]
    : null;
  const queueCount = questions.length;

  // ── Connection status indicator ─────────────────────────────────

  const connectionIndicator = (() => {
    switch (connectionStatus) {
      case "connected":
        return (
          <div className="flex items-center gap-1.5 text-xs font-medium text-green-600 dark:text-green-400">
            <Wifi className="w-3.5 h-3.5" />
            <span>Connected</span>
          </div>
        );
      case "connecting":
        return (
          <div className="flex items-center gap-1.5 text-xs font-medium text-yellow-600 dark:text-yellow-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Connecting...</span>
          </div>
        );
      case "disconnected":
        return (
          <div className="flex items-center gap-1.5 text-xs font-medium text-yellow-600 dark:text-yellow-400">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Reconnecting...</span>
          </div>
        );
      case "error":
        return (
          <div className="flex items-center gap-1.5 text-xs font-medium text-destructive">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Connection error</span>
          </div>
        );
    }
  })();

  return (
    <main className="min-h-screen bg-background flex flex-col relative overflow-hidden">
      {/* SaaS Dot Pattern Background */}
      <div className="absolute inset-0 z-0 bg-dot-pattern mask-radial-fade opacity-30 pointer-events-none" />

      {/* Top Bar */}
      <header className="relative z-10 flex items-center justify-between px-6 py-4 border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex items-center gap-3">
          <MonitorPlay className="w-5 h-5 text-primary" />
          <h1 className="text-xl font-bold tracking-tight text-foreground">LiveQ</h1>
          <Badge
            variant="secondary"
            className="font-mono text-xs font-semibold px-2 py-0.5 ml-2"
          >
            LIVE
          </Badge>
          {/* Connection status */}
          <div className="ml-2 pl-2 border-l border-border/40">
            {connectionIndicator}
          </div>
        </div>

        <div className="flex items-center gap-6">
          {/* Questions in queue */}
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <MessageCircle className="w-4 h-4" />
            <span className="font-mono">
              <span
                key={queueCount}
                className={queueCount > 0 ? "animate-counter-pulse inline-block" : "inline-block"}
              >
                {queueCount}
              </span>{" "}
              in queue
            </span>
          </div>

          {/* Answered count */}
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <CheckCircle2 className="w-4 h-4 text-primary" />
            <span className="font-mono">{totalAnswered} answered</span>
          </div>
        </div>
      </header>

      {/* Main Content — Current Question */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-8 py-12 bg-background">
        {currentQuestion ? (
          <div className="max-w-5xl w-full flex flex-col items-center text-center">
            {/* Question number */}
            <div className="mb-10">
              <Badge
                variant="outline"
                className="text-sm font-mono font-medium text-muted-foreground border-border/40 px-4 py-1.5"
              >
                Question #{totalAnswered + 1}
              </Badge>
            </div>

            {/* The question */}
            <div
              key={currentQuestion.id}
              className={`w-full transition-all duration-500 ease-out hover:scale-[1.02] ${isTransitioning ? "animate-slide-out" : "animate-slide-in"}`}
            >
              <h2 className="text-4xl sm:text-5xl md:text-6xl lg:text-[72px] font-extrabold leading-tight tracking-tighter text-foreground balance-text">
                &ldquo;{currentQuestion.text}&rdquo;
              </h2>
            </div>

            {/* Timestamp */}
            <p className="mt-12 text-base text-muted-foreground font-mono font-medium">
              {new Date(currentQuestion.created_at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </div>
        ) : (
          /* Waiting state */
          <div className="text-center animate-fade-in flex flex-col items-center">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-secondary mb-8">
              <Loader2 className="w-8 h-8 text-secondary-foreground animate-spin" />
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-foreground mb-3">
              Waiting for questions
            </h2>
            <p className="text-muted-foreground text-lg font-medium max-w-md mx-auto">
              Questions submitted by your audience will appear here in real-time
              once they pass moderation.
            </p>
          </div>
        )}
      </div>

      {/* Bottom hint bar */}
      <footer className="relative z-10 flex items-center justify-center px-6 py-4 border-t border-border/40 bg-card/50">
        <div className="flex items-center gap-3 text-sm font-medium text-muted-foreground">
          <kbd className="px-2 py-1 rounded-md bg-secondary border border-border font-mono text-xs text-foreground shadow-sm">
            Enter
          </kbd>
          <span>Mark as answered &amp; go to next</span>
        </div>
      </footer>
    </main>
  );
}
