"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface LaserDividerProps {
  world?: "carbon" | "bone";
  className?: string;
}

export default function LaserDivider({ world = "carbon", className = "" }: LaserDividerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [triggered, setTriggered] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches || typeof IntersectionObserver === "undefined") {
      return;
    }

    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setTriggered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const bgClass = world === "carbon" ? "bg-carbon" : "bg-world-bone";
  const lineColor = world === "carbon" ? "rgba(206, 196, 158, 0.22)" : "rgba(26, 58, 54, 0.18)";

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn("relative w-full h-6 flex items-center overflow-hidden select-none", bgClass, className)}
    >
      <svg
        viewBox="0 0 1200 12"
        preserveAspectRatio="none"
        className="w-full h-3 overflow-visible"
      >
        <defs>
          <linearGradient id={`laserTrail-${world}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#C8A94A" stopOpacity="0" />
            <stop offset="70%" stopColor="#C8A94A" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FFF1CC" stopOpacity="1" />
          </linearGradient>
          <filter id={`laserGlow-${world}`} x="-20%" y="-200%" width="140%" height="500%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Base hairline */}
        <line x1="0" y1="6" x2="1200" y2="6" stroke={lineColor} strokeWidth="1" />

        {/* Travelling laser trail + glowing gold dot */}
        {triggered && (
          <g className="laser-divider-travel">
            <rect x="-180" y="5" width="180" height="2" fill={`url(#laserTrail-${world})`} />
            <circle
              cx="0"
              cy="6"
              r="3.2"
              fill="#FFF1CC"
              stroke="#C8A94A"
              strokeWidth="1.5"
              filter={`url(#laserGlow-${world})`}
            />
          </g>
        )}
      </svg>
    </div>
  );
}
