"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Locale } from "@/config/locales";
import { useCart } from "@/components/cart";
import { SITE_CONFIG } from "@/data/config";
import IconArrow from "@/components/ui/IconArrow";
import MobileMenu from "./MobileMenu";

interface HeaderProps {
  locale: Locale;
}

export default function Header({ locale }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isRtl = locale === "ar";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Cart Context for Live Badge & Pulse
  const { totalQuantity, dispatchedAt, pulseTrigger, openMiniCart } = useCart();

  const targetLocale: Locale = locale === "en" ? "ar" : "en";
  const targetPath = pathname.replace(`/${locale}`, `/${targetLocale}`);

  // Multi-Page Dedicated Routes Architecture
  const navItems = [
    { label: isRtl ? "المنتجات" : "PRODUCTS", href: `/${locale}/products` },
    { label: isRtl ? "القطاعات" : "APPLICATIONS", href: `/${locale}/applications` },
    { label: isRtl ? "المؤسسة" : "COMPANY", href: `/${locale}/about` },
    { label: isRtl ? "اتصل بنا" : "CONTACT", href: `/${locale}/contact` },
  ];

  // Derive current active page name for HUD badge
  const getActivePageLabel = () => {
    if (pathname === `/${locale}`) return isRtl ? "الرئيسية" : "HOME";
    if (pathname.startsWith(`/${locale}/about`)) return isRtl ? "المؤسسة" : "COMPANY";
    if (pathname.startsWith(`/${locale}/applications`)) return isRtl ? "القطاعات" : "APPLICATIONS";
    if (pathname.startsWith(`/${locale}/products`)) return isRtl ? "المنتجات" : "PRODUCTS";
    if (pathname.startsWith(`/${locale}/contact`)) return isRtl ? "التواصل" : "CONTACT";
    if (pathname.startsWith(`/${locale}/cart`)) return isRtl ? "طلب التسعير" : "RFQ CART";
    return isRtl ? "النظام" : "SYSTEM";
  };

  const activePageLabel = getActivePageLabel();

  return (
    <>
      <header
        className="fixed top-0 left-0 right-0 z-50 flex justify-center pt-2 sm:pt-4 pointer-events-none"
      >
        <div
          className="pointer-events-auto flex items-center justify-between box-border w-[94%] max-w-[1320px] h-14 sm:h-16 md:h-20 rounded-full sm:rounded-sm bg-gradient-to-b from-[#F3EFE2]/95 to-[#EAE4CF]/95 backdrop-blur-md border-2 border-[#1A3A36] shadow-[0_8px_30px_rgba(0,0,0,0.25)] px-2.5 sm:px-6 lg:px-8 overflow-hidden"
        >
          {/* Left Brand Lockup */}
          <Link
            href={`/${locale}`}
            className="group relative flex items-center shrink-0 select-none h-full pl-1 sm:pl-2 rtl:pl-0 rtl:pr-1 rtl:sm:pr-2"
            aria-label={`${SITE_CONFIG.companyName[locale]} Homepage`}
          >
            <Image
              src="/mmainlogot1.png"
              alt={isRtl ? SITE_CONFIG.companyName.ar : SITE_CONFIG.companyName.en}
              width={1122}
              height={1402}
              priority
              sizes="(max-width: 640px) 96px, (max-width: 1024px) 110px, 130px"
              className="h-[108px] sm:h-[128px] md:h-[158px] w-auto object-contain object-left rtl:object-right transition-transform duration-300 group-hover:scale-105"
            />
          </Link>

          {/* Center Dedicated Page Navigation Links (Desktop Only) */}
          <nav className="hidden lg:flex items-center space-x-7 rtl:space-x-reverse">
            {navItems.map((item) => {
              const isPageActive = pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className="group relative py-2 font-tech text-xs tracking-widest uppercase transition-colors"
                >
                  <span
                    className={`transition-colors duration-200 ${
                      isPageActive ? "text-[#1A3A36] font-bold" : "text-[#4F6661] hover:text-[#1A3A36]"
                    }`}
                  >
                    {item.label}
                  </span>

                  {/* Active Page Copper Underline Indicator (#C8A94A) */}
                  <span
                    className={`absolute bottom-0 left-0 right-0 h-0.5 bg-[#C8A94A] transition-all duration-300 ${
                      isPageActive ? "opacity-100 scale-x-100" : "opacity-0 scale-x-0 group-hover:opacity-60 group-hover:scale-x-75"
                    }`}
                  />
                </Link>
              );
            })}
          </nav>

          {/* Right Action Terminal: Arabic/EN Switch + RFQ Button + Menu Trigger */}
          <div className="flex items-center space-x-1 xs:space-x-1.5 sm:space-x-4 rtl:space-x-reverse shrink-0">
            {/* Active Page Status Badge (Desktop Only) */}
            <div className="hidden xl:flex items-center space-x-2 rtl:space-x-reverse font-tech text-[9px] tracking-widest text-[#4F6661] uppercase border border-[#CEC49E] px-2.5 py-1 bg-[#EAE4CF]/60">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C8A94A]" />
              <span>{activePageLabel}</span>
            </div>

            {/* Language Switch */}
            <Link
              href={targetPath}
              className="font-tech text-xs tracking-wider uppercase text-[#1A3A36] hover:text-[#1A3A36] border border-transparent hover:border-[#CEC49E] px-1.5 sm:px-2 py-2 min-h-[44px] min-w-[44px] flex items-center justify-center transition-all touch-feedback select-none font-bold"
              aria-label="Change Language"
            >
              {targetLocale === "ar" ? "العربية" : "EN"}
            </Link>

            {/* Dark Live RFQ Cart Button: RFQ [00] */}
            <button
              onClick={openMiniCart}
              onMouseEnter={() => {
                router.prefetch(`/${locale}/cart`);
                void import("@/components/cart/MiniCartDrawer");
              }}
              onFocus={() => {
                router.prefetch(`/${locale}/cart`);
                void import("@/components/cart/MiniCartDrawer");
              }}
              className={`group relative inline-flex items-center space-x-1 xs:space-x-1.5 rtl:space-x-reverse font-tech text-xs tracking-wider uppercase px-2 xs:px-2.5 sm:px-3.5 py-2 min-h-[44px] bg-[#1A3A36] hover:bg-[#24504A] text-[#F3EFE2] border transition-all duration-300 active:translate-y-0.5 select-none touch-feedback rounded-sm ${
                pulseTrigger
                  ? "border-[#C8A94A] bg-[#122A27] text-[#C8A94A] shadow-[0_0_24px_rgba(200,169,74,0.85)] ring-2 ring-[#C8A94A] scale-105"
                  : "border-[#1A3A36] hover:border-[#C8A94A] shadow-[0_4px_14px_rgba(26,58,54,0.35)] hover:shadow-[0_0_16px_rgba(200,169,74,0.35)]"
              }`}
              aria-label="Open RFQ Cart"
            >
              <span className={`w-1.5 h-1.5 rounded-full transition-all shrink-0 ${pulseTrigger ? "bg-[#C8A94A] animate-ping" : "bg-[#C8A94A]"}`} />
              <span className="font-bold">{isRtl ? "طلب" : "RFQ"}</span>
              <span
                className={`font-bold font-mono text-[11px] sm:text-xs transition-colors ${
                  pulseTrigger ? "text-[#F3EFE2]" : "text-[#C8A94A] group-hover:text-[#F3EFE2]"
                }`}
              >
                [{String(totalQuantity).padStart(2, "0")}]
              </span>
              {dispatchedAt && totalQuantity > 0 && (
                <span
                  aria-label={isRtl ? "تم الإرسال عبر واتساب" : "Dispatched via WhatsApp"}
                  data-testid="header-rfq-dispatched-check"
                  className="text-[#C8A94A] font-bold text-xs leading-none"
                >
                  ✓
                </span>
              )}
              <span className="hidden sm:inline-block transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1 text-[#F3EFE2]">
                <IconArrow locale={locale} size={12} />
              </span>
            </button>

            {/* Mobile Menu Trigger with 44px touch target */}
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden font-tech text-xs tracking-widest text-[#1A3A36] border border-[#CEC49E] px-2.5 py-2 min-h-[44px] min-w-[44px] flex items-center justify-center uppercase hover:border-[#C8A94A] bg-[#EAE4CF]/80 transition-colors shadow-sm select-none touch-feedback font-bold rounded-sm"
              aria-label="Toggle Navigation Menu"
            >
              <div className="flex flex-col gap-1 items-center justify-center">
                <span className="w-4 h-0.5 bg-[#1A3A36]" />
                <span className="w-4 h-0.5 bg-[#1A3A36]" />
                <span className="w-4 h-0.5 bg-[#1A3A36]" />
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Sheet */}
      <MobileMenu
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        locale={locale}
        targetPath={targetPath}
        targetLocale={targetLocale}
        navItems={navItems}
      />
    </>
  );
}
