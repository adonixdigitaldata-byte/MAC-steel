"use client";

import React, { useEffect, useRef } from "react";
import { Locale } from "@/config/locales";
import { useCart } from "./CartContext";
import { RFQ_COPY } from "@/lib/rfq-spec";

export default function DispatchedGuards({ locale }: { locale: Locale }) {
  const { pendingAdd, resolvePendingAdd, undoToastVisible, undoClearRfq, dismissUndoToast } = useCart();
  const isRtl = locale === "ar";
  const copy = isRtl ? RFQ_COPY.ar : RFQ_COPY.en;

  const dialogRef = useRef<HTMLDivElement>(null);
  const primaryBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!pendingAdd) {
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === "function") {
        previousFocusRef.current.focus();
        previousFocusRef.current = null;
      }
      return;
    }

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const focusTimer = setTimeout(() => {
      primaryBtnRef.current?.focus();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        resolvePendingAdd("cancel");
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [pendingAdd, resolvePendingAdd]);

  return (
    <>
      {pendingAdd && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div
            className="fixed inset-0"
            onClick={() => resolvePendingAdd("cancel")}
            aria-hidden="true"
          />
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dispatched-add-dialog-title"
            className="relative z-10 w-full max-w-md bg-world-bone text-carbon border border-bone-border p-6 space-y-5 font-tech shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h2
                id="dispatched-add-dialog-title"
                className="font-display text-lg sm:text-xl text-carbon uppercase leading-snug"
              >
                {copy.dispatchedDialogTitle}
              </h2>
              <button
                type="button"
                onClick={() => resolvePendingAdd("cancel")}
                aria-label={copy.closeDialog}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center border border-bone-border hover:border-carbon text-carbon text-sm font-bold shrink-0 focus:outline-none focus:ring-2 focus:ring-accent-copper"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                ref={primaryBtnRef}
                type="button"
                onClick={() => resolvePendingAdd("new")}
                className="w-full min-h-[44px] px-4 py-3 bg-carbon text-bone font-bold text-xs uppercase tracking-wider border border-carbon hover:bg-carbon-hover transition-colors focus:outline-none focus:ring-2 focus:ring-accent-copper"
              >
                {copy.startNewRfqWithItem}
              </button>
              <button
                type="button"
                onClick={() => resolvePendingAdd("append")}
                className="w-full min-h-[44px] px-4 py-3 bg-world-bone text-carbon font-bold text-xs uppercase tracking-wider border border-bone-border hover:border-carbon transition-colors focus:outline-none focus:ring-2 focus:ring-accent-copper"
              >
                {copy.addToPreviousRequest}
              </button>
            </div>
          </div>
        </div>
      )}

      {undoToastVisible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 sm:bottom-6 end-4 sm:end-6 z-[60] bg-[#1A3A36] text-bone border border-accent-copper/80 px-4 py-2 font-tech text-xs shadow-2xl flex items-center gap-3 max-w-[calc(100vw-2rem)]"
        >
          <span className="font-bold">{copy.rfqClearedToast}</span>
          <button
            type="button"
            onClick={undoClearRfq}
            className="min-h-[44px] px-3 bg-accent-copper text-[#1A3A36] font-bold uppercase tracking-wider hover:opacity-90 transition-opacity focus:outline-none focus:ring-2 focus:ring-bone"
          >
            {copy.undoAction}
          </button>
          <button
            type="button"
            onClick={dismissUndoToast}
            aria-label={copy.closeDialog}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-accent-metal hover:text-bone transition-colors focus:outline-none focus:ring-2 focus:ring-accent-copper"
          >
            ✕
          </button>
        </div>
      )}
    </>
  );
}
