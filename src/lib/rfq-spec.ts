export const MAX_SPEC_LENGTH = 300;
export const MIN_SPEC_NON_SPACE = 3;

/**
 * Strip ASCII control characters, trim edges, and clamp to 300 chars.
 * Treats requirement strictly as plain text.
 */
export function sanitizeSpec(raw: string | undefined | null): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/\r?\n+/g, " ")
    .trim()
    .slice(0, MAX_SPEC_LENGTH);
}

/**
 * Live input sanitizer (keeps spaces/typing smooth while stripping control chars & clamping length).
 */
export function clampSpecInput(raw: string): string {
  return raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .slice(0, MAX_SPEC_LENGTH);
}

export function isValidRequiredSpec(raw: string | undefined | null): boolean {
  const clean = sanitizeSpec(raw);
  return clean.replace(/\s+/g, "").length >= MIN_SPEC_NON_SPACE;
}

export function getCartItemKey(productId: string, spec?: string): string {
  return `${productId}::${sanitizeSpec(spec)}`;
}

export const RFQ_COPY = {
  en: {
    stockSizeExample: "Stock size (example)",
    useThisSize: "Use this size",
    yourRequirement: "Your requirement",
    placeholder: "e.g. 1200 x 600 mm, 2 mm thick, HDG",
    helperRequired:
      "Made to order. Tell us the size, material or standard you need. Our team will confirm in the quotation.",
    helperOptional:
      "Leave empty to order the stock size, or write a different requirement.",
    requiredError:
      "Please enter your required size or specification (at least 3 characters).",
    specifyRequirement: "Specify requirement",
    requirementLabel: "Requirement",
    stockSizeLabel: "Stock size",
    requirementNeeded: "Requirement needed",
    editRequirementPlaceholder: "Enter size / material requirement (max 300 chars)",
    cartRequirementBlocked:
      "Please fill in the requirement for all made-to-order items before sending.",
    addToRfq: "Add to RFQ",
    addedToRfq: "ADDED TO RFQ ✓",
    sentBannerText:
      "Your request was opened in WhatsApp. Press Send there if you haven't yet. Want to order something else?",
    startFreshRfq: "Start fresh RFQ",
    sendAgainWhatsApp: "Send again via WhatsApp",
    keepEditingRequest: "Keep editing this request",
    rfqClearedToast: "RFQ cleared",
    undoAction: "Undo",
    dispatchedDialogTitle: "Your previous request was already opened in WhatsApp.",
    startNewRfqWithItem: "Start new RFQ with this item",
    addToPreviousRequest: "Add to previous request",
    closeDialog: "Close",
  },
  ar: {
    stockSizeExample: "المقاس القياسي (مثال)",
    useThisSize: "استخدم هذا المقاس",
    yourRequirement: "متطلباتك / المقاس المطلوب",
    placeholder: "مثال: 1200 × 600 مم، سمك 2 مم، مجلفن بالحرارة",
    helperRequired:
      "تصنيع حسب الطلب. أخبرنا بالمقاس أو المادة أو المواصفة المطلوبة، وسيؤكد فريقنا ذلك في عرض السعر.",
    helperOptional:
      "اتركه فارغاً لطلب المقاس القياسي، أو اكتب متطلبات مختلفة.",
    requiredError:
      "يرجى إدخال المقاس أو المواصفات المطلوبة (3 أحرف على الأقل).",
    specifyRequirement: "حدد المتطلبات",
    requirementLabel: "المتطلبات",
    stockSizeLabel: "المقاس القياسي",
    requirementNeeded: "المتطلبات مطلوبة",
    editRequirementPlaceholder: "أدخل المقاس / المواصفات المطلوبة (حد أقصى 300 حرف)",
    cartRequirementBlocked:
      "يرجى تعبئة المتطلبات لجميع المنتجات المصنعة حسب الطلب قبل الإرسال.",
    addToRfq: "إضافة لطلب التسعير",
    addedToRfq: "تمت الإضافة لـ RFQ ✓",
    sentBannerText:
      "تم فتح طلبك في واتساب. اضغط إرسال هناك إن لم تفعل بعد. هل تريد طلب شيء آخر؟",
    startFreshRfq: "ابدأ طلب عرض سعر جديد",
    sendAgainWhatsApp: "أرسل مرة أخرى عبر واتساب",
    keepEditingRequest: "متابعة تعديل هذا الطلب",
    rfqClearedToast: "تم مسح طلب عرض السعر",
    undoAction: "تراجع",
    dispatchedDialogTitle: "تم فتح طلبك السابق في واتساب بالفعل.",
    startNewRfqWithItem: "ابدأ طلب عرض سعر جديد بهذا المنتج",
    addToPreviousRequest: "إضافة إلى الطلب السابق",
    closeDialog: "إغلاق",
  },
} as const;
