"use client";

import { useState, useEffect, use } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "sonner";
import {
  Send,
  CheckCircle2,
  MessageSquarePlus,
  Loader2,
  AlertTriangle,
  Clock,
  XCircle,
} from "lucide-react";

type SessionState =
  | { status: "loading" }
  | { status: "active"; title: string }
  | { status: "ended"; title: string }
  | { status: "not_found" };

export default function AskPage({
  params,
}: {
  params: Promise<{ session_id: string }>;
}) {
  const { session_id } = use(params);
  const [question, setQuestion] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [sessionState, setSessionState] = useState<SessionState>({
    status: "loading",
  });
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const charCount = question.length;
  const maxChars = 500;

  // ── Validate session on mount ─────────────────────────────────────

  useEffect(() => {
    async function validateSession() {
      try {
        const res = await fetch(`/api/sessions/${session_id}`);
        const data = await res.json();

        if (!res.ok) {
          setSessionState({ status: "not_found" });
          return;
        }

        if (data.session.status === "ended") {
          setSessionState({
            status: "ended",
            title: data.session.title,
          });
        } else {
          setSessionState({
            status: "active",
            title: data.session.title,
          });
        }
      } catch {
        setSessionState({ status: "not_found" });
      }
    }

    validateSession();
  }, [session_id]);

  // ── Cooldown timer ────────────────────────────────────────────────

  useEffect(() => {
    if (cooldownSeconds <= 0) return;

    const timer = setInterval(() => {
      setCooldownSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  // ── Submit handler ────────────────────────────────────────────────

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!question.trim()) {
      toast.error("Please type a question first.");
      return;
    }

    if (charCount > maxChars) {
      toast.error(`Question must be under ${maxChars} characters.`);
      return;
    }

    if (cooldownSeconds > 0) {
      toast.error(`Please wait ${cooldownSeconds}s before submitting again.`);
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/submit-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id,
          text: question.trim(),
        }),
      });

      const data = await res.json();

      // Handle rate limiting
      if (res.status === 429) {
        const retryAfterMs = data.retryAfterMs || 60000;
        const retrySeconds = Math.ceil(retryAfterMs / 1000);
        setCooldownSeconds(retrySeconds);
        toast.error(data.error || "Too many requests. Please slow down.", {
          description: `You can try again in ${retrySeconds} seconds.`,
        });
        return;
      }

      // Handle ended session
      if (res.status === 410) {
        setSessionState((prev) => ({
          status: "ended",
          title: prev.status === "active" ? prev.title : "Session",
        }));
        toast.error("This session has ended.");
        return;
      }

      if (!res.ok) {
        toast.error(data.error || "Something went wrong. Please try again.");
        return;
      }

      if (data.status === "approved") {
        toast.success("Your question has been submitted!");
        setQuestion("");
        setSubmitted(true);
        // Reset after a delay so they can ask another
        setTimeout(() => setSubmitted(false), 3000);
      } else if (data.status === "rejected") {
        toast.error(
          "Your question could not be submitted. Please rephrase it.",
          {
            description: data.reason,
          }
        );
      }
    } catch {
      toast.error("Network error. Please check your connection.");
    } finally {
      setIsSubmitting(false);
    }
  }

  // ── Loading state ─────────────────────────────────────────────────

  if (sessionState.status === "loading") {
    return (
      <main className="min-h-screen bg-background flex flex-col items-center justify-center p-6 sm:p-12 relative overflow-hidden">
        <div className="absolute inset-0 z-0 bg-dot-pattern mask-radial-fade opacity-40 pointer-events-none" />
        <div className="text-center animate-fade-in relative z-10">
          <Loader2 className="w-10 h-10 text-muted-foreground animate-spin mx-auto mb-4" />
          <p className="text-muted-foreground font-medium">
            Loading session...
          </p>
        </div>
      </main>
    );
  }

  // ── Session not found ─────────────────────────────────────────────

  if (sessionState.status === "not_found") {
    return (
      <main className="min-h-screen bg-background flex flex-col items-center justify-center p-6 sm:p-12 relative overflow-hidden">
        <div className="absolute inset-0 z-0 bg-dot-pattern mask-radial-fade opacity-40 pointer-events-none" />
        <div className="text-center animate-fade-in relative z-10 max-w-md">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-destructive/10 text-destructive mb-6">
            <XCircle className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground mb-3">
            Session Not Found
          </h1>
          <p className="text-muted-foreground font-medium">
            This session doesn&apos;t exist or the link may be incorrect. Please
            check with your presenter for the correct link.
          </p>
        </div>
      </main>
    );
  }

  // ── Session ended ─────────────────────────────────────────────────

  if (sessionState.status === "ended") {
    return (
      <main className="min-h-screen bg-background flex flex-col items-center justify-center p-6 sm:p-12 relative overflow-hidden">
        <div className="absolute inset-0 z-0 bg-dot-pattern mask-radial-fade opacity-40 pointer-events-none" />
        <div className="text-center animate-fade-in relative z-10 max-w-md">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-secondary text-muted-foreground mb-6">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground mb-3">
            Session Has Ended
          </h1>
          <p className="text-muted-foreground font-medium">
            &ldquo;{sessionState.title}&rdquo; is no longer accepting questions.
            Thank you for participating!
          </p>
        </div>
      </main>
    );
  }

  // ── Active session — question form ────────────────────────────────

  return (
    <main className="min-h-screen bg-background flex flex-col items-center justify-center p-6 sm:p-12 relative overflow-hidden">
      {/* SaaS Dot Pattern Background */}
      <div className="absolute inset-0 z-0 bg-dot-pattern mask-radial-fade opacity-40 pointer-events-none" />

      <div className="w-full max-w-md animate-fade-in relative z-10">
        {/* Header */}
        <div className="text-center mb-8 space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-secondary text-secondary-foreground mb-4">
            <MessageSquarePlus className="w-6 h-6" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Ask a Question
          </h1>
          <p className="text-muted-foreground text-sm font-medium">
            Your question is anonymous and AI-moderated
          </p>
        </div>

        {/* Form Card */}
        <Card className="border-border/60 shadow-sm bg-card/60 backdrop-blur-md">
          <CardHeader className="pb-6 pt-6">
            <CardTitle className="text-xl font-bold tracking-tight">
              What would you like to ask?
            </CardTitle>
            <CardDescription>
              Keep it respectful and on-topic
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="relative">
                <Textarea
                  id="question-input"
                  placeholder="Type your question here..."
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="min-h-[160px] resize-none bg-background text-base p-4 focus-visible:ring-1 focus-visible:ring-offset-0"
                  disabled={isSubmitting || cooldownSeconds > 0}
                  maxLength={maxChars + 50}
                />
                {/* Character counter */}
                <div
                  className={`absolute bottom-3 right-4 text-xs font-mono font-medium transition-colors ${
                    charCount > maxChars
                      ? "text-destructive"
                      : charCount > maxChars * 0.8
                        ? "text-yellow-600 dark:text-yellow-500"
                        : "text-muted-foreground/60"
                  }`}
                >
                  {charCount} / {maxChars}
                </div>
              </div>

              {/* Cooldown indicator */}
              {cooldownSeconds > 0 && (
                <div className="flex items-center gap-2 text-sm font-medium text-yellow-600 dark:text-yellow-500 bg-yellow-50 dark:bg-yellow-950/30 border border-yellow-200 dark:border-yellow-800/50 rounded-md px-3 py-2">
                  <Clock className="w-4 h-4" />
                  <span>
                    Please wait {cooldownSeconds}s before submitting again
                  </span>
                </div>
              )}

              <Button
                id="submit-question-btn"
                type="submit"
                className="w-full h-12 text-base font-semibold cursor-pointer"
                disabled={
                  isSubmitting ||
                  !question.trim() ||
                  charCount > maxChars ||
                  cooldownSeconds > 0
                }
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Checking...
                  </span>
                ) : submitted ? (
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5" />
                    Submitted!
                  </span>
                ) : cooldownSeconds > 0 ? (
                  <span className="flex items-center gap-2">
                    <Clock className="w-5 h-5" />
                    Wait {cooldownSeconds}s
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Send className="w-5 h-5" />
                    Submit Question
                  </span>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Privacy note */}
        <div className="flex items-center justify-center gap-2 mt-8 text-xs font-medium text-muted-foreground">
          <div className="w-2 h-2 rounded-full bg-green-500/80" />
          100% anonymous &middot; No login required
        </div>
      </div>
    </main>
  );
}
