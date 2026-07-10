"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";

export function InteractiveDotBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dots: { x: number; y: number; baseX: number; baseY: number }[] = [];
    const spacing = 24; // Spacing between dots

    const initDots = () => {
      dots = [];
      for (let x = 0; x < width; x += spacing) {
        for (let y = 0; y < height; y += spacing) {
          dots.push({ x, y, baseX: x, baseY: y });
        }
      }
    };

    const setSize = () => {
      // Allow for resize but also to fill parent if needed.
      // Since it's absolute inset-0, we can use parent dimensions.
      const parent = canvas.parentElement;
      if (parent) {
        width = parent.clientWidth;
        height = parent.clientHeight;
      } else {
        width = window.innerWidth;
        height = window.innerHeight;
      }
      
      // Handle high DPI displays for sharper rendering
      const dpr = window.devicePixelRatio || 1;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.scale(dpr, dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      
      initDots();
    };
    
    setSize();
    window.addEventListener("resize", setSize);

    const getBorderColor = () => {
      if (resolvedTheme === "dark") {
        return "rgba(255, 255, 255, 0.2)"; // Light dots for dark mode
      }
      return "rgba(0, 0, 0, 0.15)"; // Dark dots for light mode
    };
    
    const dotColor = getBorderColor();

    let mouse = { x: -1000, y: -1000 };
    const handleMouseMove = (e: MouseEvent) => {
      // Calculate mouse position relative to canvas
      const rect = canvas.getBoundingClientRect();
      mouse = { 
        x: e.clientX - rect.left, 
        y: e.clientY - rect.top 
      };
    };
    const handleMouseLeave = () => {
      mouse = { x: -1000, y: -1000 };
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseleave", handleMouseLeave);

    let animationFrameId: number;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = dotColor;

      dots.forEach((dot) => {
        const dx = mouse.x - dot.baseX;
        const dy = mouse.y - dot.baseY;
        const distance = Math.sqrt(dx * dx + dy * dy);

        // How far the mouse effect reaches
        const maxDistance = 120;
        let targetX = dot.baseX;
        let targetY = dot.baseY;

        if (distance < maxDistance) {
          const force = (maxDistance - distance) / maxDistance;
          // Subtly repel dots
          targetX = dot.baseX - (dx * force * 0.4);
          targetY = dot.baseY - (dy * force * 0.4);
        }

        // Spring physics
        dot.x += (targetX - dot.x) * 0.15;
        dot.y += (targetY - dot.y) * 0.15;

        ctx.beginPath();
        ctx.arc(dot.x, dot.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      });

      animationFrameId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      window.removeEventListener("resize", setSize);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseleave", handleMouseLeave);
      cancelAnimationFrame(animationFrameId);
    };
  }, [resolvedTheme]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 z-0 pointer-events-none mask-radial-fade"
    />
  );
}
