"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from "react";
import { CartItem, Product } from "@/types";
import {
  getStoredCartState,
  saveStoredCartState,
  getStoredCustomerInfo,
  saveStoredCustomerInfo,
  clearStoredCustomerInfo,
  saveLastRfqSnapshot,
  getLastRfqSnapshot,
  clearLastRfqSnapshot,
  addToCart as helperAddToCart,
  updateCartQuantity as helperUpdateQuantity,
  updateCartItemSpec as helperUpdateSpec,
  removeFromCart as helperRemoveFromCart,
  clearCart as helperClearCart,
  getSessionRFQReference,
  DEFAULT_PROJECT_INFO,
  ProjectInformation,
} from "@/lib/cart";

export interface PendingAddRequest {
  product: Product;
  quantity: number;
  openDrawer: boolean;
  spec?: string;
}

interface CartContextType {
  items: CartItem[];
  dispatchedAt: number | undefined;
  customerInfo: ProjectInformation;
  totalCount: number;
  totalQuantity: number;
  rfqReference: string;
  lastAddedProduct: { product: Product; quantity: number; spec?: string } | null;
  miniCartOpen: boolean;
  pulseTrigger: boolean;
  pendingAdd: PendingAddRequest | null;
  undoToastVisible: boolean;
  addItem: (product: Product, quantity?: number, openDrawer?: boolean, spec?: string) => boolean;
  resolvePendingAdd: (mode: "new" | "append" | "cancel") => void;
  updateQuantity: (productId: string, quantity: number, spec?: string) => void;
  updateSpec: (productId: string, oldSpec: string | undefined, newSpec: string) => void;
  removeItem: (productId: string, spec?: string) => void;
  updateCustomerField: (field: keyof ProjectInformation, value: string) => void;
  markDispatched: () => void;
  clearDispatched: () => void;
  startFreshRfq: () => void;
  undoClearRfq: () => void;
  dismissUndoToast: () => void;
  clearAll: () => void;
  openMiniCart: () => void;
  closeMiniCart: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const UNDO_TOAST_DURATION_MS = 10000;

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [dispatchedAt, setDispatchedAt] = useState<number | undefined>(undefined);
  const [customerInfo, setCustomerInfo] = useState<ProjectInformation>(DEFAULT_PROJECT_INFO);
  const [rfqReference, setRfqReference] = useState<string>("RFQ-2026-0001");
  const [lastAddedProduct, setLastAddedProduct] = useState<{ product: Product; quantity: number; spec?: string } | null>(null);
  const [miniCartOpen, setMiniCartOpen] = useState(false);
  const [pulseTrigger, setPulseTrigger] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [pendingAdd, setPendingAdd] = useState<PendingAddRequest | null>(null);
  const [undoToastVisible, setUndoToastVisible] = useState(false);

  const itemsRef = useRef<CartItem[]>(items);
  const dispatchedAtRef = useRef<number | undefined>(dispatchedAt);
  const customerInfoRef = useRef<ProjectInformation>(customerInfo);
  const rfqRefRef = useRef<string>(rfqReference);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  itemsRef.current = items;
  dispatchedAtRef.current = dispatchedAt;
  customerInfoRef.current = customerInfo;
  rfqRefRef.current = rfqReference;

  useEffect(() => {
    setIsMounted(true);
    const stored = getStoredCartState();
    setItems(stored.items);
    setDispatchedAt(stored.dispatchedAt);
    itemsRef.current = stored.items;
    dispatchedAtRef.current = stored.dispatchedAt;

    const savedCustomer = getStoredCustomerInfo();
    if (savedCustomer) {
      setCustomerInfo(savedCustomer);
      customerInfoRef.current = savedCustomer;
    }

    const ref = getSessionRFQReference();
    setRfqReference(ref);
    rfqRefRef.current = ref;

    const syncStorage = () => {
      const nextState = getStoredCartState();
      setItems(nextState.items);
      setDispatchedAt(nextState.dispatchedAt);
      itemsRef.current = nextState.items;
      dispatchedAtRef.current = nextState.dispatchedAt;

      const nextCustomer = getStoredCustomerInfo();
      const resolvedCustomer = nextCustomer ?? DEFAULT_PROJECT_INFO;
      setCustomerInfo(resolvedCustomer);
      customerInfoRef.current = resolvedCustomer;
    };

    window.addEventListener("storage", syncStorage);
    return () => {
      window.removeEventListener("storage", syncStorage);
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const triggerBadgePulse = useCallback(() => {
    setPulseTrigger(true);
    setTimeout(() => setPulseTrigger(false), 800);
  }, []);

  const showUndoToast = useCallback(() => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoToastVisible(true);
    undoTimerRef.current = setTimeout(() => {
      setUndoToastVisible(false);
      undoTimerRef.current = null;
    }, UNDO_TOAST_DURATION_MS);
  }, []);

  const dismissUndoToast = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoToastVisible(false);
  }, []);

  const applyCartMutation = useCallback((nextItems: CartItem[], nextDispatchedAt?: number) => {
    itemsRef.current = nextItems;
    dispatchedAtRef.current = nextDispatchedAt;
    setItems(nextItems);
    setDispatchedAt(nextDispatchedAt);
    saveStoredCartState(nextItems, nextDispatchedAt);
  }, []);

  const addItem = useCallback(
    (product: Product, quantity = 1, openDrawer = false, spec?: string): boolean => {
      if (dispatchedAtRef.current) {
        setPendingAdd({ product, quantity, openDrawer, spec });
        return false;
      }
      const next = helperAddToCart(itemsRef.current, product, quantity, spec);
      applyCartMutation(next, undefined);
      setLastAddedProduct({ product, quantity, spec });
      triggerBadgePulse();
      if (openDrawer) {
        setMiniCartOpen(true);
      }
      return true;
    },
    [applyCartMutation, triggerBadgePulse]
  );

  const resolvePendingAdd = useCallback(
    (mode: "new" | "append" | "cancel") => {
      const pending = pendingAdd;
      setPendingAdd(null);
      if (!pending || mode === "cancel") return;

      if (mode === "new") {
        saveLastRfqSnapshot({
          items: itemsRef.current,
          customerInfo: customerInfoRef.current,
          dispatchedAt: dispatchedAtRef.current,
          rfqReference: rfqRefRef.current,
          savedAt: Date.now(),
        });
        helperClearCart();
        clearStoredCustomerInfo();
        setCustomerInfo(DEFAULT_PROJECT_INFO);
        customerInfoRef.current = DEFAULT_PROJECT_INFO;
        const freshRef = getSessionRFQReference();
        setRfqReference(freshRef);
        rfqRefRef.current = freshRef;

        const next = helperAddToCart([], pending.product, pending.quantity, pending.spec);
        applyCartMutation(next, undefined);
        setLastAddedProduct({ product: pending.product, quantity: pending.quantity, spec: pending.spec });
        triggerBadgePulse();
        showUndoToast();
        if (pending.openDrawer) {
          setMiniCartOpen(true);
        }
        return;
      }

      // mode === "append": clear dispatchedAt and append to existing items
      const next = helperAddToCart(itemsRef.current, pending.product, pending.quantity, pending.spec);
      applyCartMutation(next, undefined);
      setLastAddedProduct({ product: pending.product, quantity: pending.quantity, spec: pending.spec });
      triggerBadgePulse();
      if (pending.openDrawer) {
        setMiniCartOpen(true);
      }
    },
    [applyCartMutation, pendingAdd, showUndoToast, triggerBadgePulse]
  );

  const updateQuantity = useCallback(
    (productId: string, quantity: number, spec?: string) => {
      const next = helperUpdateQuantity(itemsRef.current, productId, quantity, spec);
      applyCartMutation(next, undefined);
      triggerBadgePulse();
    },
    [applyCartMutation, triggerBadgePulse]
  );

  const updateSpec = useCallback(
    (productId: string, oldSpec: string | undefined, newSpec: string) => {
      const next = helperUpdateSpec(itemsRef.current, productId, oldSpec, newSpec);
      applyCartMutation(next, undefined);
    },
    [applyCartMutation]
  );

  const removeItem = useCallback(
    (productId: string, spec?: string) => {
      const next = helperRemoveFromCart(itemsRef.current, productId, spec);
      applyCartMutation(next, undefined);
      triggerBadgePulse();
    },
    [applyCartMutation, triggerBadgePulse]
  );

  const updateCustomerField = useCallback(
    (field: keyof ProjectInformation, value: string) => {
      const nextInfo = { ...customerInfoRef.current, [field]: value };
      customerInfoRef.current = nextInfo;
      setCustomerInfo(nextInfo);
      saveStoredCustomerInfo(nextInfo);

      if (dispatchedAtRef.current) {
        dispatchedAtRef.current = undefined;
        setDispatchedAt(undefined);
        saveStoredCartState(itemsRef.current, undefined);
      }
    },
    []
  );

  const markDispatched = useCallback(() => {
    const ts = Date.now();
    dispatchedAtRef.current = ts;
    setDispatchedAt(ts);
    saveStoredCartState(itemsRef.current, ts);
  }, []);

  const clearDispatched = useCallback(() => {
    dispatchedAtRef.current = undefined;
    setDispatchedAt(undefined);
    saveStoredCartState(itemsRef.current, undefined);
  }, []);

  const startFreshRfq = useCallback(() => {
    saveLastRfqSnapshot({
      items: itemsRef.current,
      customerInfo: customerInfoRef.current,
      dispatchedAt: dispatchedAtRef.current,
      rfqReference: rfqRefRef.current,
      savedAt: Date.now(),
    });
    helperClearCart();
    clearStoredCustomerInfo();
    itemsRef.current = [];
    dispatchedAtRef.current = undefined;
    customerInfoRef.current = DEFAULT_PROJECT_INFO;
    setItems([]);
    setDispatchedAt(undefined);
    setCustomerInfo(DEFAULT_PROJECT_INFO);
    setLastAddedProduct(null);
    const freshRef = getSessionRFQReference();
    rfqRefRef.current = freshRef;
    setRfqReference(freshRef);
    triggerBadgePulse();
    showUndoToast();
  }, [showUndoToast, triggerBadgePulse]);

  const undoClearRfq = useCallback(() => {
    const snapshot = getLastRfqSnapshot();
    dismissUndoToast();
    if (!snapshot) return;

    itemsRef.current = snapshot.items;
    dispatchedAtRef.current = snapshot.dispatchedAt;
    customerInfoRef.current = snapshot.customerInfo;
    rfqRefRef.current = snapshot.rfqReference;

    setItems(snapshot.items);
    setDispatchedAt(snapshot.dispatchedAt);
    setCustomerInfo(snapshot.customerInfo);
    setRfqReference(snapshot.rfqReference);

    saveStoredCartState(snapshot.items, snapshot.dispatchedAt);
    saveStoredCustomerInfo(snapshot.customerInfo);
    try {
      localStorage.setItem("mac_rfq_session_ref", snapshot.rfqReference);
    } catch {
      // Ignore
    }
    clearLastRfqSnapshot();
    triggerBadgePulse();
  }, [dismissUndoToast, triggerBadgePulse]);

  const clearAll = useCallback(() => {
    helperClearCart();
    itemsRef.current = [];
    dispatchedAtRef.current = undefined;
    setItems([]);
    setDispatchedAt(undefined);
    setLastAddedProduct(null);
    triggerBadgePulse();
  }, [triggerBadgePulse]);

  const openMiniCart = useCallback(() => setMiniCartOpen(true), []);
  const closeMiniCart = useCallback(() => setMiniCartOpen(false), []);

  const totalCount = isMounted ? items.length : 0;
  const totalQuantity = isMounted ? items.reduce((acc, curr) => acc + curr.quantity, 0) : 0;

  const value = useMemo<CartContextType>(
    () => ({
      items,
      dispatchedAt,
      customerInfo,
      totalCount,
      totalQuantity,
      rfqReference,
      lastAddedProduct,
      miniCartOpen,
      pulseTrigger,
      pendingAdd,
      undoToastVisible,
      addItem,
      resolvePendingAdd,
      updateQuantity,
      updateSpec,
      removeItem,
      updateCustomerField,
      markDispatched,
      clearDispatched,
      startFreshRfq,
      undoClearRfq,
      dismissUndoToast,
      clearAll,
      openMiniCart,
      closeMiniCart,
    }),
    [
      items,
      dispatchedAt,
      customerInfo,
      totalCount,
      totalQuantity,
      rfqReference,
      lastAddedProduct,
      miniCartOpen,
      pulseTrigger,
      pendingAdd,
      undoToastVisible,
      addItem,
      resolvePendingAdd,
      updateQuantity,
      updateSpec,
      removeItem,
      updateCustomerField,
      markDispatched,
      clearDispatched,
      startFreshRfq,
      undoClearRfq,
      dismissUndoToast,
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
