"use client";

import { useState, use } from "react";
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
import { Send, CheckCircle2, MessageSquarePlus, Loader2 } from "lucide-react";

export default function AskPage({
  params,
}: {
  params: Promise<{ session_id: string }>;
}) {
  const { session_id } = use(params);
  const [question, setQuestion] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const charCount = question.length;
  const maxChars = 500;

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
                  disabled={isSubmitting}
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

              <Button
                id="submit-question-btn"
                type="submit"
                className="w-full h-12 text-base font-semibold cursor-pointer"
                disabled={
                  isSubmitting ||
                  !question.trim() ||
                  charCount > maxChars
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
