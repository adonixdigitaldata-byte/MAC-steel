"use client";

import React from "react";
import { Product } from "@/types";
import { Locale } from "@/config/locales";
import { clampSpecInput, MAX_SPEC_LENGTH, RFQ_COPY } from "@/lib/rfq-spec";
import { cn } from "@/lib/utils";

interface RequirementFieldProps {
  product: Product;
  locale: Locale;
  value: string;
  onChange: (val: string) => void;
  error?: string | null;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  idPrefix?: string;
}

export default function RequirementField({
  product,
  locale,
  value,
  onChange,
  error,
  textareaRef,
  idPrefix = "req",
}: RequirementFieldProps) {
  const isRtl = locale === "ar";
  const copy = isRtl ? RFQ_COPY.ar : RFQ_COPY.en;
  const stockSize = isRtl ? product.stockSizeAr || product.stockSize : product.stockSize;
  const inputId = `${idPrefix}-requirement-input`;
  const helperId = `${idPrefix}-requirement-helper`;
  const errorId = `${idPrefix}-requirement-error`;

  return (
    <div id={`${idPrefix}-product-requirement`} className="space-y-2.5 text-xs font-tech scroll-mt-28">
      {/* 1. Stock size (example) + Use this size button */}
      {stockSize && (
        <div className="border border-bone-border bg-world-bone p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-accent-mineral uppercase font-bold">
              {copy.stockSizeExample}
            </span>
            <button
              type="button"
              onClick={() => onChange(clampSpecInput(stockSize))}
              className="text-[10px] font-bold uppercase text-accent-copper hover:underline focus:outline-none focus:ring-2 focus:ring-accent-copper px-1.5 py-0.5 border border-accent-copper/40"
            >
              {copy.useThisSize}
            </button>
          </div>
          <p className="font-body text-xs text-carbon font-medium break-words">
            {stockSize}
          </p>
        </div>
      )}

      {/* 2. Your requirement textarea */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={inputId} className="block text-[10px] text-accent-mineral uppercase font-bold">
            {copy.yourRequirement}
            {product.madeToOrder && <span className="text-red-600 ms-1">*</span>}
          </label>
          <span className="text-[10px] text-accent-mineral font-mono">
            {value.length}/{MAX_SPEC_LENGTH}
          </span>
        </div>

        <textarea
          ref={textareaRef}
          id={inputId}
          rows={3}
          maxLength={MAX_SPEC_LENGTH}
          value={value}
          onChange={(e) => onChange(clampSpecInput(e.target.value))}
          placeholder={copy.placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${helperId} ${errorId}` : helperId}
          className={cn(
            "w-full p-3 bg-world-bone text-carbon border font-body text-xs placeholder:text-carbon/45 transition-colors resize-y focus:outline-none focus:ring-2 focus:ring-accent-copper",
            error ? "border-red-600 focus:ring-red-600" : "border-bone-border focus:border-carbon"
          )}
        />
      </div>

      {/* 3. Helper text */}
      <p id={helperId} className="font-body text-[11px] text-accent-mineral leading-relaxed">
        {product.madeToOrder ? copy.helperRequired : copy.helperOptional}
      </p>

      {/* Inline error */}
      {error && (
        <p id={errorId} role="alert" className="font-body text-[11px] text-red-600 font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}
