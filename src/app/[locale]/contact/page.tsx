"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { isValidLocale, Locale } from "@/config/locales";
import { SITE_CONFIG } from "@/data/config";

// UI Components
import { Container, Section } from "@/components/ui/Container";
import PageHero from "@/components/layout/PageHero";
import TechnicalLabel from "@/components/ui/TechnicalLabel";
import NumberBadge from "@/components/ui/NumberBadge";
import Button from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { DisplayM, BodyText } from "@/components/ui/Typography";

// Motion Library (HTC-4.4.5)
import { FadeReveal, TechnicalDivider } from "@/components/motion";

export default function ContactPage() {
  const params = useParams();
  const localeStr = (params?.locale as string) || "en";
  const locale = (isValidLocale(localeStr) ? localeStr : "en") as Locale;
  const isRtl = locale === "ar";

  const [formSubmitted, setFormSubmitted] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    company: "",
    email: "",
    phone: "",
    sector: "Infrastructure",
    quantity: "",
    specs: "",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormSubmitted(true);
  };

  const whatsappHref = `https://wa.me/${SITE_CONFIG.whatsappNumber.replace(/[^0-9]/g, "")}`;

  return (
    <main className="min-h-screen bg-world-bone text-carbon w-full max-w-full overflow-hidden">
      {/* 01. TIERED HERO ARCHITECTURE WITH 4K DYNAMIC SLIDESHOW */}
      <PageHero
        eyebrow={isRtl ? "مكتب التوصيف والاستفسارات" : "SPECIFIER DESK"}
        title={isRtl ? "طلب عروض الأسعار والتوصيف الهندسي." : "DIRECT SPECIFICATION & RFQ INQUIRY."}
        description={
          isRtl
            ? "قم بتعبئة نموذج الطلب الفني أدناه لمراجعة الرسومات والمواصفات والكميات من قبل مهندسينا المختصين."
            : "Direct technical submission portal for fabrication drawings, quantity schedules, mill certifications, and custom structural quotations."
        }
        breadcrumb={isRtl ? "الرئيسية / التواصل" : "HOME / CONTACT"}
        backgroundSlideshow={[
          "/hero-contact-1.jpg",
          "/hero-contact-2.jpg",
          "/hero-contact-3.jpg",
        ]}
        showRightSpec={false}
        showDocumentId={false}
        primaryAction={{
          label: isRtl ? "تقديم طلب تسعير" : "Submit RFQ",
          href: "#rfq-form",
          variant: "primary",
        }}
        secondaryAction={{
          label: isRtl ? "واتساب الهندسي" : "WhatsApp Engineering",
          href: whatsappHref,
          variant: "outline",
          isExternal: true,
        }}
        locale={locale}
      />

      <Section world="bone">
        <Container>
          <div id="rfq-form" className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12 items-start pt-4 sm:pt-8 scroll-mt-28">
            {/* Left / Direct Channel Metadata Panel */}
            <FadeReveal className="lg:col-span-5 space-y-6 border border-bone-border bg-bone-surface p-6 sm:p-8 hover:border-accent-copper/60 hover:-translate-y-1.5 hover:shadow-[0_16px_32px_rgba(0,0,0,0.08)] transition-all duration-300 rounded-sm" y={24} duration={750}>
              <div className="flex items-center space-x-3 rtl:space-x-reverse pb-4 border-b border-bone-border">
                <NumberBadge number="05" world="bone" />
                <TechnicalLabel variant="copper">SPECIFICATION OFFICE</TechnicalLabel>
              </div>

              <DisplayM className="text-carbon text-2xl uppercase">
                {isRtl ? "قنوات التواصل المباشرة" : "ENGINEERING SUPPORT DIRECT"}
              </DisplayM>

              <BodyText className="text-accent-mineral text-xs sm:text-sm leading-relaxed">
                {isRtl
                  ? "فريق المتخصصين جاهز لمراجعة المتطلبات الفنية وتوفير عروض الأسعار الرسمية."
                  : "Our specifiers examine load tolerances, material grades, and CAD requirements for accurate quoting."}
              </BodyText>

              <div className="space-y-4 font-tech text-xs border-t border-bone-border pt-6 text-accent-mineral">
                <div className="group/item">
                  <span className="block text-[9px] opacity-60 uppercase mb-1.5">
                    {isRtl ? "القناة الفورية" : "DIRECT WHATSAPP CHANNEL"}
                  </span>
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-carbon text-bone font-bold text-[11px] uppercase tracking-wider hover:bg-accent-copper hover:text-carbon transition-colors"
                  >
                    <span>{isRtl ? "تواصل عبر واتساب" : "Chat on WhatsApp"}</span>
                  </a>
                </div>
                <div>
                  <span className="block text-[9px] opacity-60 uppercase mb-1">
                    {isRtl ? "البريد الإلكتروني" : "EMAIL"}
                  </span>
                  <div className="space-y-1" dir="ltr">
                    <a
                      href={`mailto:${SITE_CONFIG.emails.info}`}
                      className="font-bold text-carbon block hover:text-accent-copper transition-colors text-start"
                    >
                      {SITE_CONFIG.emails.info}
                    </a>
                    <a
                      href={`mailto:${SITE_CONFIG.emails.sales}`}
                      className="font-bold text-carbon block hover:text-accent-copper transition-colors text-start"
                    >
                      {SITE_CONFIG.emails.sales}
                    </a>
                  </div>
                </div>
                <div className="pt-2 border-t border-bone-border/70">
                  <span className="block text-[9px] opacity-60 uppercase mb-3">
                    {isRtl ? "مواقعنا" : "OUR LOCATIONS"}
                  </span>
                  <div className="space-y-3">
                    {(
                      [
                        SITE_CONFIG.locations.factory,
                        SITE_CONFIG.locations.headOffice,
                        SITE_CONFIG.locations.branch,
                      ] as const
                    ).map((loc) => (
                      <div
                        key={loc.label.en}
                        className="p-3 bg-bone/60 border border-bone-border space-y-1.5"
                      >
                        <div className="font-bold text-carbon uppercase text-[11px]">
                          {loc.label[locale]}
                        </div>
                        <p dir="ltr" className="text-[11px] text-accent-mineral text-start leading-relaxed">
                          {loc.addressAr ?? loc.address}
                        </p>
                        {"phones" in loc && loc.phones && (
                          <div className="pt-0.5">
                            <span className="block text-[9px] opacity-60 uppercase mb-0.5">
                              {isRtl ? "الهاتف" : "PHONE"}
                            </span>
                            <div className="flex flex-wrap gap-x-3 gap-y-1" dir="ltr">
                              {loc.phones.map((phone) => (
                                <a
                                  key={phone}
                                  href={`tel:${phone.replace(/\s+/g, "")}`}
                                  className="font-bold text-carbon hover:text-accent-copper transition-colors"
                                >
                                  {phone}
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            loc.mapQuery
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block text-[10px] font-bold uppercase tracking-wider text-accent-copper hover:underline pt-0.5"
                        >
                          {isRtl ? "احصل على الاتجاهات" : "Get directions"}
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex items-center space-x-2 rtl:space-x-reverse pt-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                  <span className="font-bold text-accent-copper text-[11px]">ENGINEERING REVIEW ACTIVE</span>
                </div>
              </div>
            </FadeReveal>

            {/* Right / Technical Inquiry Document Form */}
            <FadeReveal className="lg:col-span-7 border border-bone-border bg-bone-surface p-6 sm:p-10 space-y-6 hover:border-bone-border/90 hover:shadow-[0_16px_32px_rgba(0,0,0,0.08)] transition-all duration-300 rounded-sm" delay={120} y={24} duration={750}>
              <div className="flex justify-between items-center pb-4 border-b border-bone-border">
                <TechnicalLabel variant="copper">
                  DOCUMENT / REQ-2026
                </TechnicalLabel>
                <span className="font-tech text-xs text-accent-mineral">
                  STATUS: INQUIRY FORM
                </span>
              </div>

              {formSubmitted ? (
                <div className="p-8 border border-accent-copper bg-world-bone text-center space-y-4 my-8">
                  <TechnicalLabel variant="copper">DOCUMENT LOGGED</TechnicalLabel>
                  <DisplayM className="text-carbon">
                    {isRtl ? "تم استلام الطلب الفني" : "INQUIRY LOGGED SUCCESSFULLY"}
                  </DisplayM>
                  <BodyText className="text-accent-mineral text-sm">
                    {isRtl
                      ? "شكراً لتواصلك. سيقوم مهندس المواصفات بمراجعة البيانات والتواصل معك."
                      : "Thank you for submitting your specification parameters. Our engineering department will review your request."}
                  </BodyText>
                  <button
                    onClick={() => setFormSubmitted(false)}
                    className="font-tech text-xs text-accent-copper underline uppercase pt-4 block mx-auto hover:text-carbon transition-colors"
                  >
                    {isRtl ? "إرسال طلب آخر" : "SUBMIT ANOTHER INQUIRY"}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <Input
                      label={isRtl ? "الاسم الكامل *" : "FULL NAME *"}
                      placeholder={isRtl ? "أدخل الاسم..." : "Enter full name..."}
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      required
                      world="bone"
                    />

                    <Input
                      label={isRtl ? "اسم الشركة / الجهة *" : "COMPANY / ORGANIZATION *"}
                      placeholder={isRtl ? "أدخل اسم الشركة..." : "Enter company name..."}
                      value={formData.company}
                      onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                      required
                      world="bone"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <Input
                      label={isRtl ? "البريد الإلكتروني *" : "EMAIL ADDRESS *"}
                      type="email"
                      placeholder="name@company.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      required
                      world="bone"
                    />

                    <Input
                      label={isRtl ? "رقم الجوال / الهاتف *" : "PHONE / MOBILE *"}
                      type="tel"
                      placeholder="+000 00 000 0000"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      required
                      world="bone"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <Input
                      label={isRtl ? "الكمية / الأبعاد التقديرية" : "ESTIMATED QUANTITY / DIMENSIONS"}
                      placeholder={isRtl ? "مثال: 500 متر / 100 قطعة" : "e.g., 500 Meters / 100 Units"}
                      value={formData.quantity}
                      onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                      world="bone"
                    />

                    <div className="space-y-1.5 font-tech text-xs">
                      <label className="block tracking-wider uppercase text-accent-mineral font-medium">
                        {isRtl ? "قطاع الاستخدام *" : "APPLICATION SECTOR *"}
                      </label>
                      <select
                        value={formData.sector}
                        onChange={(e) => setFormData({ ...formData, sector: e.target.value })}
                        className="w-full bg-world-bone border border-bone-border p-3 text-carbon font-tech text-xs focus:outline-none focus:border-carbon transition-colors uppercase"
                      >
                        <option value="Infrastructure">Infrastructure</option>
                        <option value="Civil Works">Civil Works</option>
                        <option value="Electrical & Telecom">Electrical & Telecom</option>
                        <option value="Utility Systems">Utility Systems</option>
                      </select>
                    </div>
                  </div>

                  <Textarea
                    label={isRtl ? "تفاصيل الطلب / المواصفات الهندسية *" : "REQUEST DETAILS / TECHNICAL SPECIFICATIONS *"}
                    placeholder={
                      isRtl
                        ? "أدخل تفاصيل المقاسات والمعايير المطلوبة..."
                        : "Describe required dimensions, material grades, or project specifications..."
                    }
                    rows={4}
                    value={formData.specs}
                    onChange={(e) => setFormData({ ...formData, specs: e.target.value })}
                    required
                    world="bone"
                  />

                  <div className="pt-4 border-t border-bone-border">
                    <Button type="submit" locale={locale} variant="primary" world="bone" className="w-full">
                      {isRtl ? "تقديم طلب المواصفات الرسمية" : "SUBMIT SPECIFICATION REQUEST DOCUMENT"}
                    </Button>
                  </div>
                </form>
              )}
            </FadeReveal>
          </div>
        </Container>
      </Section>

      {/* Technical Transition Divider */}
      <TechnicalDivider world="bone" label="END OF INQUIRY" documentId="DOC-RFQ-END-2026" />
    </main>
  );
}
