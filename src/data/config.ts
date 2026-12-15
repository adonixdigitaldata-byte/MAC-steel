export const SITE_CONFIG = {
  companyName: {
    en: "Metallo Arabia Company",
    ar: "شركة متاليو أرابيا",
  },
  shortBrand: "MAC",
  // TEST NUMBER: replace with the client's real WhatsApp number BEFORE LAUNCH (digits only, international format, no + or spaces)
  whatsappNumber: (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "919966410033").replace(/[^0-9]/g, ""),
  emails: {
    info: "info@metalloarabia.com",
    sales: "sales@metalloarabia.com",
  },
  locations: {
    factory: {
      label: { en: "Factory", ar: "المصنع" },
      address: "Jeddah, 3rd Industrial City, Jeddah MODON",
      // TODO: supply Arabic address
      addressAr: null as string | null,
      phones: ["+966 54 095 3439", "+966 50 431 3591"],
      mapQuery: "Jeddah, 3rd Industrial City, Jeddah MODON",
    },
    headOffice: {
      label: { en: "Head Office", ar: "المقر الرئيسي" },
      address: "Jeddah, Building #6933, Amir Al Mitab, Al Rehab, Jeddah - 23343",
      // TODO: supply Arabic address
      addressAr: null as string | null,
      mapQuery: "Building 6933, Amir Al Mitab, Al Rehab, Jeddah 23343",
    },
    branch: {
      label: { en: "Branch", ar: "الفرع" },
      address: "Baish / Jizan, King Abdullah Road, Jizan - 87746",
      // TODO: supply Arabic address
      addressAr: null as string | null,
      mapQuery: "King Abdullah Road, Baish, Jizan 87746",
    },
  },
  contactPhone: "+966 54 095 3439",
  contactEmail: "info@metalloarabia.com",
  address: {
    en: "Jeddah, 3rd Industrial City, Jeddah MODON",
    ar: "Jeddah, 3rd Industrial City, Jeddah MODON",
  },
  location: {
    en: "Jeddah, 3rd Industrial City, Jeddah MODON",
    ar: "Jeddah, 3rd Industrial City, Jeddah MODON",
  },
} as const;
