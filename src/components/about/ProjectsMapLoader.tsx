"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Locale } from "@/config/locales";

interface LoaderProps {
  locale: Locale;
  variant?: "full" | "compact";
  deferUntilNearViewport?: boolean;
}

function MapSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div
      className="bg-[#122A27] border-y border-carbon-border py-16 sm:py-24"
      aria-busy="true"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="h-8 w-64 bg-carbon-surface animate-pulse rounded-sm" />
        <div
          className={`${compact ? "max-w-5xl mx-auto" : "w-full"} bg-[#0B1F1D] border border-carbon-border animate-pulse rounded-sm`}
          style={{ aspectRatio: "1000 / 760", minHeight: "340px" }}
        />
      </div>
    </div>
  );
}

const ProjectsMap = dynamic(() => import("./ProjectsMap"), {
  ssr: false,
  loading: () => <MapSkeleton />,
});

export default function ProjectsMapLoader({
  locale,
  variant = "full",
  deferUntilNearViewport = false,
}: LoaderProps) {
  const [shouldMount, setShouldMount] = useState(!deferUntilNearViewport);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!deferUntilNearViewport || shouldMount) return;
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShouldMount(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldMount(true);
          observer.disconnect();
        }
      },
      { rootMargin: "600px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [deferUntilNearViewport, shouldMount]);

  if (!shouldMount) {
    return (
      <div ref={hostRef}>
        <MapSkeleton compact={variant === "compact"} />
      </div>
    );
  }

  return <ProjectsMap locale={locale} variant={variant} />;
}
