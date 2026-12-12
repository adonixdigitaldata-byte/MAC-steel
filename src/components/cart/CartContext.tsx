"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { CartItem, Product } from "@/types";
import {
  getStoredCart,
  saveStoredCart,
  addToCart as helperAddToCart,
  updateCartQuantity as helperUpdateQuantity,
  updateCartItemSpec as helperUpdateSpec,
  removeFromCart as helperRemoveFromCart,
  clearCart as helperClearCart,
  getSessionRFQReference,
} from "@/lib/cart";

interface CartContextType {
  items: CartItem[];
  totalCount: number;
  totalQuantity: number;
  rfqReference: string;
  lastAddedProduct: { product: Product; quantity: number; spec?: string } | null;
  miniCartOpen: boolean;
  pulseTrigger: boolean;
  addItem: (product: Product, quantity?: number, openDrawer?: boolean, spec?: string) => void;
  updateQuantity: (productId: string, quantity: number, spec?: string) => void;
  updateSpec: (productId: string, oldSpec: string | undefined, newSpec: string) => void;
  removeItem: (productId: string, spec?: string) => void;
  clearAll: () => void;
  openMiniCart: () => void;
  closeMiniCart: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [rfqReference, setRfqReference] = useState<string>("RFQ-2026-0001");
  const [lastAddedProduct, setLastAddedProduct] = useState<{ product: Product; quantity: number; spec?: string } | null>(null);
  const [miniCartOpen, setMiniCartOpen] = useState(false);
  const [pulseTrigger, setPulseTrigger] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    setItems(getStoredCart());
    setRfqReference(getSessionRFQReference());

    const syncStorage = () => {
      setItems(getStoredCart());
    };

    window.addEventListener("storage", syncStorage);
    return () => window.removeEventListener("storage", syncStorage);
  }, []);

  const triggerBadgePulse = useCallback(() => {
    setPulseTrigger(true);
    setTimeout(() => setPulseTrigger(false), 800);
  }, []);

  const addItem = useCallback(
    (product: Product, quantity = 1, openDrawer = false, spec?: string) => {
      setItems((prev) => {
        const next = helperAddToCart(prev, product, quantity, spec);
        saveStoredCart(next);
        return next;
      });
      setLastAddedProduct({ product, quantity, spec });
      triggerBadgePulse();
      if (openDrawer) {
        setMiniCartOpen(true);
      }
    },
    [triggerBadgePulse]
  );

  const updateQuantity = useCallback(
    (productId: string, quantity: number, spec?: string) => {
      setItems((prev) => {
        const next = helperUpdateQuantity(prev, productId, quantity, spec);
        saveStoredCart(next);
        return next;
      });
      triggerBadgePulse();
    },
    [triggerBadgePulse]
  );

  const updateSpec = useCallback(
    (productId: string, oldSpec: string | undefined, newSpec: string) => {
      setItems((prev) => {
        const next = helperUpdateSpec(prev, productId, oldSpec, newSpec);
        saveStoredCart(next);
        return next;
      });
    },
    []
  );

  const removeItem = useCallback(
    (productId: string, spec?: string) => {
      setItems((prev) => {
        const next = helperRemoveFromCart(prev, productId, spec);
        saveStoredCart(next);
        return next;
      });
      triggerBadgePulse();
    },
    [triggerBadgePulse]
  );

  const clearAll = useCallback(() => {
    helperClearCart();
    setItems([]);
    triggerBadgePulse();
  }, [triggerBadgePulse]);

  const openMiniCart = useCallback(() => setMiniCartOpen(true), []);
  const closeMiniCart = useCallback(() => setMiniCartOpen(false), []);

  const totalCount = isMounted ? items.length : 0;
  const totalQuantity = isMounted ? items.reduce((acc, curr) => acc + curr.quantity, 0) : 0;

  const value = useMemo<CartContextType>(
    () => ({
      items,
      totalCount,
      totalQuantity,
      rfqReference,
      lastAddedProduct,
      miniCartOpen,
      pulseTrigger,
      addItem,
      updateQuantity,
      updateSpec,
      removeItem,
      clearAll,
      openMiniCart,
      closeMiniCart,
    }),
    [
      items,
      totalCount,
      totalQuantity,
      rfqReference,
      lastAddedProduct,
      miniCartOpen,
      pulseTrigger,
      addItem,
      updateQuantity,
      updateSpec,
      removeItem,
      clearAll,
      openMiniCart,
      closeMiniCart,
    ]
  );

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
