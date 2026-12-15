"use client";

import dynamic from "next/dynamic";
import { Locale } from "@/config/locales";
import { useCart } from "./CartContext";
import DispatchedGuards from "./DispatchedGuards";

const MiniCartDrawer = dynamic(() => import("./MiniCartDrawer"), {
  ssr: false,
});

export default function MiniCartDrawerLoader({ locale }: { locale: Locale }) {
  const { miniCartOpen, pendingAdd, undoToastVisible } = useCart();

  return (
    <>
      {miniCartOpen && <MiniCartDrawer locale={locale} />}
      {(pendingAdd !== null || undoToastVisible) && <DispatchedGuards locale={locale} />}
    </>
  );
}
