"use client";

import { useEffect, useState } from "react";

export function Preloader() {
  const [stage, setStage] = useState<"loading" | "fading" | "hidden">("loading");

  useEffect(() => {
    // Keep the preloader active for the duration of the intro animation
    const timer1 = setTimeout(() => {
      setStage("fading");
    }, 2200);

    const timer2 = setTimeout(() => {
      setStage("hidden");
    }, 3200); // 1000ms transition

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, []);

  if (stage === "hidden") return null;

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background transition-all duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]
        ${
          stage === "fading"
            ? "opacity-0 -translate-y-full blur-sm pointer-events-none"
            : "opacity-100 translate-y-0 blur-0"
        }
      `}
    >
      {/* Background Subtle Elements to match the premium vibe */}
      <div className="absolute inset-0 z-0 bg-dot-pattern mask-radial-fade opacity-30 pointer-events-none" />
      
      <div className="relative z-10 flex flex-col items-center">
        {/* Animated Text Container */}
        <div className="overflow-hidden pb-4 px-2">
          <h1
            className={`text-6xl sm:text-8xl font-extrabold tracking-tighter text-foreground
              ${stage === "loading" ? "animate-preloader-text" : "transition-transform duration-700 ease-in -translate-y-full"}
            `}
          >
            LiveQ<span className="text-primary">.</span>
          </h1>
        </div>
        
        {/* Progress Line */}
        <div className="h-[2px] bg-border w-32 sm:w-48 overflow-hidden rounded-full mt-4">
          <div 
            className={`h-full bg-foreground origin-left
              ${stage === "loading" ? "animate-preloader-line" : "translate-x-full transition-transform duration-500"}
            `}
          />
        </div>
      </div>
    </div>
  );
}
