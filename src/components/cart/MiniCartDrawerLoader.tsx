"use client";

import dynamic from "next/dynamic";
import { Locale } from "@/config/locales";
import { useCart } from "./CartContext";

const MiniCartDrawer = dynamic(() => import("./MiniCartDrawer"), {
  ssr: false,
});

export default function MiniCartDrawerLoader({ locale }: { locale: Locale }) {
  const { miniCartOpen } = useCart();
  if (!miniCartOpen) return null;
  return <MiniCartDrawer locale={locale} />;
}
