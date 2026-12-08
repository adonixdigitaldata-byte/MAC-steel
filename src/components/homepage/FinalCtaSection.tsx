import React from "react";
import { Locale } from "@/config/locales";
import { Container, Section } from "@/components/ui/Container";
import TechnicalLabel from "@/components/ui/TechnicalLabel";
import NumberBadge from "@/components/ui/NumberBadge";
import Button from "@/components/ui/Button";
import { DisplayL, BodyText } from "@/components/ui/Typography";
import ScrollReveal from "@/components/motion/ScrollReveal";

interface FinalCtaSectionProps {
  locale: Locale;
}

export default function FinalCtaSection({ locale }: FinalCtaSectionProps) {
  const isRtl = locale === "ar";

  return (
    <Section world="carbon" id="cta" className="relative border-t border-carbon-border overflow-hidden">
      {/* Subtle Blueprint Grid + Slow Laser Sweep */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(206,196,158,0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(206,196,158,0.4) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="cta-laser-sweep w-1/3 h-full bg-gradient-to-r from-transparent via-[#C8A94A]/10 to-transparent" />
      </div>

      <Container className="relative z-10">
        <div className="max-w-4xl mx-auto space-y-8 text-center sm:text-start">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
            <NumberBadge number="05" world="carbon" />
            <TechnicalLabel variant="copper">
              {isRtl ? "طلب التواصل الهندسي" : "DIRECT SPECIFICATION INQUIRY"}
            </TechnicalLabel>
          </div>

          <ScrollReveal>
            <DisplayL className="text-bone leading-tight">
              {isRtl ? "ماذا تبني اليوم؟" : "WHAT ARE YOU BUILDING?"}
            </DisplayL>
          </ScrollReveal>

          <BodyText className="text-accent-metal text-base sm:text-xl leading-relaxed max-w-2xl">
            {isRtl
              ? "فريقنا الهندسي جاهز لمراجعة المواصفات والكميات وتزويدكم بطلب الأسعار التفصيلي."
              : "Our engineering specifiers are ready to review your project requirements, quantities, and material drawings."}
          </BodyText>

          <ScrollReveal delay={120}>
            <div className="pt-4 flex flex-wrap items-center justify-center sm:justify-start gap-4">
              <Button href={`/${locale}/contact`} locale={locale} variant="primary" world="carbon">
                {isRtl ? "إرسال طلب الأسعار" : "SEND ORDER REQUEST"}
              </Button>
              <Button href={`/${locale}/products`} locale={locale} variant="outline" world="carbon">
                {isRtl ? "استكشاف المنتجات" : "EXPLORE PRODUCTS"}
              </Button>
            </div>
          </ScrollReveal>
        </div>
      </Container>
    </Section>
  );
}
