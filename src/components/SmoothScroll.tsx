"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";

/**
 * Wraps the app in Lenis smooth-scrolling and ensures hash links (e.g. /about#projects)
 * land cleanly below the fixed header across client navigation, fresh loads, and Back/Forward.
 */
export default function SmoothScroll({ children }: { children: React.ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);
  const pathname = usePathname();

  const scrollToHash = useCallback((immediate = false) => {
    if (typeof window === "undefined") return;
    const hash = window.location.hash;
    if (!hash || hash.length < 2) return;
    const target = document.getElementById(hash.slice(1));
    if (!target) return;

    const headerBar = document.querySelector("header > div");
    const headerOffset = headerBar ? Math.ceil(headerBar.getBoundingClientRect().bottom) : 96;

    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, {
        offset: -headerOffset,
        immediate,
      });
    } else {
      const top = target.getBoundingClientRect().top + window.scrollY - headerOffset;
      window.scrollTo({ top: Math.max(0, top), behavior: immediate ? "auto" : "smooth" });
    }
  }, []);

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      scrollToHash(true);
      return;
    }

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.4,
      wheelMultiplier: 1,
    });
    lenisRef.current = lenis;

    let rafId: number;
    function raf(time: number) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }
    rafId = requestAnimationFrame(raf);

    const onHash = () => {
      setTimeout(() => scrollToHash(false), 60);
    };
    window.addEventListener("hashchange", onHash);

    return () => {
      window.removeEventListener("hashchange", onHash);
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [scrollToHash]);

  // Re-align hash target after Next.js route transitions and lazy skeleton mounts
  useEffect(() => {
    if (typeof window === "undefined" || !window.location.hash) return;
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ensureAligned = (immediate: boolean) => {
      const hash = window.location.hash;
      if (!hash || hash.length < 2) return;
      const target = document.getElementById(hash.slice(1));
      if (!target) return;
      const headerBar = document.querySelector("header > div");
      const headerOffset = headerBar ? Math.ceil(headerBar.getBoundingClientRect().bottom) : 96;
      const curTop = target.getBoundingClientRect().top;
      if (curTop < headerOffset - 8 || curTop > headerOffset + 140) {
        scrollToHash(immediate);
      }
    };
    const t1 = window.setTimeout(() => ensureAligned(prefersReduced), 80);
    const t2 = window.setTimeout(() => ensureAligned(true), 450);
    const t3 = window.setTimeout(() => ensureAligned(true), 900);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [pathname, scrollToHash]);

  return <>{children}</>;
}
