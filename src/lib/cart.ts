import { CartItem, Product } from "@/types";
import { SITE_CONFIG } from "@/data/config";
import { sanitizeSpec } from "@/lib/rfq-spec";

const CART_STORAGE_KEY = "mac_rfq_cart_v1";
const RFQ_SESSION_KEY = "mac_rfq_session_ref";
const CUSTOMER_INFO_KEY = "mac_rfq_customer_info";
export const LAST_RFQ_SNAPSHOT_KEY = "mac-last-rfq";

export interface ProjectInformation {
  fullName: string;
  companyName: string;
  phone: string;
  email: string;
  projectLocation: string;
  projectName?: string;
  additionalNotes?: string;
}

export const DEFAULT_PROJECT_INFO: ProjectInformation = {
  fullName: "",
  companyName: "",
  phone: "",
  email: "",
  projectLocation: "Jeddah / KSA",
  projectName: "",
  additionalNotes: "",
};

export interface StoredCartState {
  items: CartItem[];
  dispatchedAt?: number;
}

export interface LastRfqSnapshot {
  items: CartItem[];
  customerInfo: ProjectInformation;
  dispatchedAt?: number;
  rfqReference: string;
  savedAt: number;
}

function sanitizePlainText(raw: unknown, maxLen = 300): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F<>]/g, "")
    .slice(0, maxLen);
}

function normalizeCartItems(rawItems: unknown[]): CartItem[] {
  return rawItems
    .filter(
      (item): item is CartItem =>
        Boolean(item) &&
        typeof item === "object" &&
        Boolean((item as CartItem).product) &&
        Boolean((item as CartItem).product.id) &&
        typeof (item as CartItem).quantity === "number"
    )
    .map((item) => ({
      product: item.product,
      quantity: Math.max(1, item.quantity),
      ...(typeof item.spec === "string" && sanitizeSpec(item.spec) ? { spec: sanitizeSpec(item.spec) } : {}),
    }));
}

function normalizeProjectInfo(raw: unknown): ProjectInformation {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    fullName: sanitizePlainText(obj.fullName, 160),
    companyName: sanitizePlainText(obj.companyName, 160),
    phone: sanitizePlainText(obj.phone, 60),
    email: sanitizePlainText(obj.email, 160),
    projectLocation: sanitizePlainText(obj.projectLocation, 160) || DEFAULT_PROJECT_INFO.projectLocation,
    projectName: sanitizePlainText(obj.projectName, 160),
    additionalNotes: sanitizePlainText(obj.additionalNotes, 500),
  };
}

export function getStoredCartState(): StoredCartState {
  if (typeof window === "undefined") return { items: [] };
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw || raw.trim() === "" || raw === "undefined" || raw === "null") {
      return { items: [] };
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      // Backward-compatible: old saved carts stored as a raw array without dispatchedAt
      return { items: normalizeCartItems(parsed) };
    }
    if (parsed && typeof parsed === "object" && Array.isArray(parsed.items)) {
      const dispatchedAt =
        typeof parsed.dispatchedAt === "number" && Number.isFinite(parsed.dispatchedAt) && parsed.dispatchedAt > 0
          ? parsed.dispatchedAt
          : undefined;
      return {
        items: normalizeCartItems(parsed.items),
        ...(dispatchedAt ? { dispatchedAt } : {}),
      };
    }
    return { items: [] };
  } catch {
    return { items: [] };
  }
}

export function saveStoredCartState(cart: CartItem[], dispatchedAt?: number): void {
  if (typeof window === "undefined") return;
  try {
    const validDispatchedAt =
      typeof dispatchedAt === "number" && Number.isFinite(dispatchedAt) && dispatchedAt > 0
        ? dispatchedAt
        : undefined;
    localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify({
        items: cart,
        ...(validDispatchedAt ? { dispatchedAt: validDispatchedAt } : {}),
      })
    );
  } catch {
    // Ignore storage quota errors without logging sensitive fields
  }
}

export function getStoredCart(): CartItem[] {
  return getStoredCartState().items;
}

export function saveStoredCart(cart: CartItem[]): void {
  const { dispatchedAt } = getStoredCartState();
  saveStoredCartState(cart, dispatchedAt);
}

export function getStoredCustomerInfo(): ProjectInformation | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CUSTOMER_INFO_KEY);
    if (!raw || raw.trim() === "" || raw === "undefined" || raw === "null") {
      return null;
    }
    return normalizeProjectInfo(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveStoredCustomerInfo(info: ProjectInformation): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CUSTOMER_INFO_KEY, JSON.stringify(normalizeProjectInfo(info)));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredCustomerInfo(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(CUSTOMER_INFO_KEY);
  } catch {
    // Ignore
  }
}

export function saveLastRfqSnapshot(snapshot: LastRfqSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    const sanitized: LastRfqSnapshot = {
      items: normalizeCartItems(snapshot.items),
      customerInfo: normalizeProjectInfo(snapshot.customerInfo),
      ...(typeof snapshot.dispatchedAt === "number" && snapshot.dispatchedAt > 0
        ? { dispatchedAt: snapshot.dispatchedAt }
        : {}),
      rfqReference: sanitizePlainText(snapshot.rfqReference, 40) || "RFQ-2026-0001",
      savedAt: snapshot.savedAt,
    };
    localStorage.setItem(LAST_RFQ_SNAPSHOT_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLastRfqSnapshot(): LastRfqSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LAST_RFQ_SNAPSHOT_KEY);
    if (!raw || raw.trim() === "" || raw === "undefined" || raw === "null") {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.items)) return null;
    const savedAt = typeof parsed.savedAt === "number" ? parsed.savedAt : 0;
    const dispatchedAt =
      typeof parsed.dispatchedAt === "number" && Number.isFinite(parsed.dispatchedAt) && parsed.dispatchedAt > 0
        ? parsed.dispatchedAt
        : undefined;
    return {
      items: normalizeCartItems(parsed.items),
      customerInfo: normalizeProjectInfo(parsed.customerInfo),
      ...(dispatchedAt ? { dispatchedAt } : {}),
      rfqReference: sanitizePlainText(parsed.rfqReference, 40) || "RFQ-2026-0001",
      savedAt,
    };
  } catch {
    return null;
  }
}

export function clearLastRfqSnapshot(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(LAST_RFQ_SNAPSHOT_KEY);
  } catch {
    // Ignore
  }
}

export function addToCart(cart: CartItem[], product: Product, quantity = 1, spec?: string): CartItem[] {
  const cleanSpec = sanitizeSpec(spec);
  const existingIndex = cart.findIndex(
    (item) => item.product.slug === product.slug && sanitizeSpec(item.spec) === cleanSpec
  );
  if (existingIndex > -1) {
    const updated = [...cart];
    updated[existingIndex] = {
      ...updated[existingIndex],
      quantity: updated[existingIndex].quantity + quantity,
    };
    return updated;
  }
  return [...cart, { product, quantity, ...(cleanSpec ? { spec: cleanSpec } : {}) }];
}

export function updateCartQuantity(
  cart: CartItem[],
  productId: string,
  quantity: number,
  spec?: string
): CartItem[] {
  const cleanSpec = spec !== undefined ? sanitizeSpec(spec) : undefined;
  const matches = (item: CartItem) =>
    item.product.id === productId && (cleanSpec === undefined || sanitizeSpec(item.spec) === cleanSpec);

  if (quantity <= 0) {
    return cart.filter((item) => !matches(item));
  }
  return cart.map((item) => (matches(item) ? { ...item, quantity } : item));
}

export function updateCartItemSpec(
  cart: CartItem[],
  productId: string,
  oldSpec: string | undefined,
  newSpec: string
): CartItem[] {
  const cleanOld = sanitizeSpec(oldSpec);
  const cleanNew = sanitizeSpec(newSpec);
  return cart.map((item) => {
    if (item.product.id === productId && sanitizeSpec(item.spec) === cleanOld) {
      return {
        product: item.product,
        quantity: item.quantity,
        ...(cleanNew ? { spec: cleanNew } : {}),
      };
    }
    return item;
  });
}

export function removeFromCart(cart: CartItem[], productId: string, spec?: string): CartItem[] {
  const cleanSpec = spec !== undefined ? sanitizeSpec(spec) : undefined;
  return cart.filter(
    (item) => !(item.product.id === productId && (cleanSpec === undefined || sanitizeSpec(item.spec) === cleanSpec))
  );
}

export function clearCart(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(CART_STORAGE_KEY);
  localStorage.removeItem(RFQ_SESSION_KEY);
}

/**
 * Generate or retrieve persistent RFQ reference ID (e.g., RFQ-2026-0001)
 */
export function getSessionRFQReference(): string {
  if (typeof window === "undefined") return "RFQ-2026-0001";
  try {
    const existing = localStorage.getItem(RFQ_SESSION_KEY);
    if (existing) return existing;
    const randomSuffix = String(Math.floor(1000 + Math.random() * 9000));
    const newRef = `RFQ-2026-${randomSuffix}`;
    localStorage.setItem(RFQ_SESSION_KEY, newRef);
    return newRef;
  } catch {
    return "RFQ-2026-0001";
  }
}

export function formatRFQItemLine(item: CartItem, idx: number, isRtl = false): string {
  const p = item.product;
  const name = isRtl ? p.nameAr : p.name;
  const mat = p.grade && p.grade !== "Not specified" ? p.grade : p.material && p.material !== "Not specified" ? p.material : "";
  const matSuffix = mat ? ` (${mat})` : "";
  const cleanSpec = sanitizeSpec(item.spec);
  const stock = isRtl ? (p.stockSizeAr || p.stockSize) : p.stockSize;
  const reqPart = cleanSpec
    ? ` - ${isRtl ? "المتطلبات" : "Requirement"}: ${cleanSpec}`
    : stock
    ? ` - ${isRtl ? "المقاس القياسي" : "Stock size"}: ${stock}`
    : "";
  return `${idx + 1}. ${name}${matSuffix} - Qty ${item.quantity}${reqPart}`;
}

/**
 * Format plain text RFQ summary for clipboard copying
 */
export function generateRFQPlainText(
  items: CartItem[],
  info: ProjectInformation,
  rfqRef: string,
  isRtl: boolean = false
): string {
  const productList = items.map((item, idx) => formatRFQItemLine(item, idx, isRtl)).join("\n");

  const lines = [
    `METALLO ARABIA COMPANY (MAC) RFQ SPECIFICATION`,
    `Reference: ${rfqRef}`,
    `----------------------------------------`,
    `CUSTOMER DETAILS:`,
    `Name: ${info.fullName}`,
    `Company: ${info.companyName}`,
    `Phone: ${info.phone}`,
    `Email: ${info.email}`,
    `Location: ${info.projectLocation}`,
    info.projectName ? `Project: ${info.projectName}` : "",
    `----------------------------------------`,
    `SPECIFICATION SCHEDULE:`,
    productList,
    `----------------------------------------`,
    info.additionalNotes ? `Notes: ${info.additionalNotes}` : `Notes: Please confirm availability and mill test certificates.`
  ].filter(Boolean);

  return lines.join("\n");
}

/**
 * Generates properly formatted and URL-encoded WhatsApp inquiry message
 */
export function generateWhatsAppRFQUrl(
  items: CartItem[],
  info: ProjectInformation,
  rfqRef: string,
  isRtl: boolean = false
): string {
  const phone = SITE_CONFIG.whatsappNumber.replace(/[^0-9]/g, "");

  const productList = items.map((item, idx) => formatRFQItemLine(item, idx, isRtl)).join("\n");

  const messageLines = [
    isRtl ? "مرحباً فريق شركة ميتالو أرابيا (MAC)،" : "Hello Metallo Arabia Company Team,",
    "",
    isRtl ? "أود طلب عرض أسعار رسمي للمواصفات التالية:" : "I'd like to request a formal quotation.",
    "",
    `Reference:\n${rfqRef}`,
    "",
    `Products:\n\n${productList}`,
    "",
    `Customer:\n${info.fullName}`,
    "",
    `Company:\n${info.companyName}`,
    "",
    `Phone:\n${info.phone}`,
    "",
    `Email:\n${info.email}`,
    "",
    `Project Location:\n${info.projectLocation}`,
  ];

  if (info.projectName?.trim()) {
    messageLines.push("", `Project Name:\n${info.projectName.trim()}`);
  }

  if (info.additionalNotes?.trim()) {
    messageLines.push("", `Notes:\n${info.additionalNotes.trim()}`);
  } else {
    messageLines.push("", `Notes:\nPlease confirm availability, mill test certificates, and lead time.`);
  }

  const fullText = messageLines.join("\n");
  return `https://wa.me/${phone}?text=${encodeURIComponent(fullText)}`;
}
