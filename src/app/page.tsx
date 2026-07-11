"use client";

import { useState, useCallback } from "react";
import QRCode from "react-qr-code";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "sonner";
import { Link2, Copy, MonitorPlay, Plus, Loader2 } from "lucide-react";
import { InteractiveDotBackground } from "@/components/ui/interactive-dot-background";

interface Session {
  session_code: string;
  title: string;
  status: string;
  created_at: string;
  question_count: number;
}

export default function HomePage() {
  const [session, setSession] = useState<Session | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const askUrl = session ? `${appUrl}/ask/${session.session_code}` : null;
  const presenterUrl = session
    ? `${appUrl}/presenter/${session.session_code}`
    : null;

  const handleCreateSession = useCallback(async () => {
    setIsCreating(true);

    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "Failed to create session.");
        return;
      }

      setSession(data.session);
      toast.success("Session created! Share the QR code with your audience.");
    } catch {
      toast.error("Network error. Please check your connection.");
    } finally {
      setIsCreating(false);
    }
  }, []);

  const handleCopyLink = useCallback(
    (url: string, label: string) => {
      navigator.clipboard.writeText(url);
      toast.success(`${label} copied to clipboard!`);
    },
    []
  );

  return (
    <main className="min-h-screen bg-background flex flex-col items-center justify-center p-6 sm:p-12 relative overflow-hidden">
      {/* Interactive Dot Pattern Background */}
      <InteractiveDotBackground />

      <div className="w-full max-w-xl animate-fade-in relative z-10">
        {/* Header Section */}
        <div className="text-center mb-12 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-secondary text-secondary-foreground text-sm font-medium tracking-wide">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary/60 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
            </span>
            Real-time Q&A
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-foreground">
            LiveQ
          </h1>
          <p className="text-muted-foreground text-lg sm:text-xl font-medium max-w-md mx-auto">
            AI-moderated anonymous Q&A for your live presentations.
          </p>
        </div>

        {/* Main Card */}
        <Card className="border-border/60 shadow-sm bg-card/60 backdrop-blur-md">
          <CardHeader className="text-center pb-8 pt-8">
            <CardTitle className="text-2xl sm:text-3xl font-bold tracking-tight">
              {session ? "Your Session is Active" : "Start a New Session"}
            </CardTitle>
            <CardDescription className="text-base">
              {session
                ? "Share the link or QR code with your audience"
                : "Generate a unique session link for your next presentation"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-8">
            {!session ? (
              <Button
                id="create-session-btn"
                onClick={handleCreateSession}
                className="w-full h-14 text-lg font-semibold cursor-pointer"
                size="lg"
                disabled={isCreating}
              >
                {isCreating ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Creating...
                  </span>
                ) : (
                  "Create Q&A Session"
                )}
              </Button>
            ) : (
              <div className="space-y-8 animate-fade-in">
                {/* QR Code */}
                {askUrl && (
                  <div className="flex justify-center">
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-border/10">
                      <QRCode
                        value={askUrl}
                        size={200}
                        style={{
                          height: "auto",
                          maxWidth: "100%",
                          width: "100%",
                        }}
                        viewBox="0 0 200 200"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-5">
                  {/* Audience Link */}
                  <div className="space-y-2.5">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Audience Link
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 flex items-center gap-2 bg-secondary/50 border border-border rounded-md px-3 py-2.5 text-sm font-mono text-secondary-foreground truncate">
                        <Link2 className="w-4 h-4 text-muted-foreground shrink-0" />
                        <span className="truncate">{askUrl}</span>
                      </div>
                      <Button
                        id="copy-ask-link-btn"
                        variant="outline"
                        size="icon"
                        onClick={() => handleCopyLink(askUrl!, "Audience link")}
                        className="shrink-0 h-[42px] w-[42px] cursor-pointer"
                        title="Copy audience link"
                      >
                        <Copy className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Presenter Dashboard Link */}
                  <div className="space-y-2.5">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Presenter Dashboard
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 flex items-center gap-2 bg-secondary/50 border border-border rounded-md px-3 py-2.5 text-sm font-mono text-secondary-foreground truncate">
                        <MonitorPlay className="w-4 h-4 text-muted-foreground shrink-0" />
                        <span className="truncate">{presenterUrl}</span>
                      </div>
                      <Button
                        id="copy-presenter-link-btn"
                        variant="outline"
                        size="icon"
                        onClick={() =>
                          handleCopyLink(presenterUrl!, "Presenter link")
                        }
                        className="shrink-0 h-[42px] w-[42px] cursor-pointer"
                        title="Copy presenter link"
                      >
                        <Copy className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex flex-col gap-3">
                  <Button
                    id="open-presenter-btn"
                    className="w-full h-12 text-base cursor-pointer"
                    onClick={() => window.open(presenterUrl!, "_blank")}
                  >
                    Open Presenter Dashboard
                  </Button>
                  <Button
                    id="new-session-btn"
                    variant="ghost"
                    onClick={handleCreateSession}
                    className="w-full text-sm text-muted-foreground cursor-pointer"
                    disabled={isCreating}
                  >
                    {isCreating ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Plus className="w-4 h-4 mr-2" />
                    )}
                    Create another session
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>


      </div>
    </main>
  );
}
