export type ProjectRegionKey =
  | "northwest"
  | "makkah-jeddah"
  | "south"
  | "central"
  | "eastern"
  | "uae";

export interface ProjectRegionMeta {
  key: ProjectRegionKey;
  label: string;
  labelAr: string;
}

export interface ProjectLocation {
  id: string;
  num: number;
  name: string;
  nameAr: string;
  region: ProjectRegionKey;
  regionLabel: string;
  regionAr: string;
  country: "SA" | "AE";
  countryLabel: string;
  countryAr: string;
  lat: number;
  lon: number;
  /** Offset in SVG viewBox units [dx, dy] and textAnchor for desktop labels */
  labelOffset?: { dx: number; dy: number; anchor?: "start" | "end" | "middle" };
}

export const FACTORY_LOCATION = {
  id: "mac-factory",
  name: "MAC Factory",
  nameAr: "مصنع ماك",
  subtitle: "3rd Industrial City, Jeddah MODON",
  subtitleAr: "جدة - مدينة جدة الصناعية 3 / modon",
  country: "SA" as const,
  lat: 21.35,
  lon: 39.28,
};

export const PROJECT_REGIONS: ProjectRegionMeta[] = [
  { key: "northwest", label: "Red Sea & Northwest", labelAr: "البحر الأحمر والشمال الغربي" },
  { key: "makkah-jeddah", label: "Makkah & Jeddah", labelAr: "مكة وجدة" },
  { key: "south", label: "South", labelAr: "الجنوب" },
  { key: "central", label: "Central", labelAr: "الوسطى" },
  { key: "eastern", label: "Eastern Province", labelAr: "المنطقة الشرقية" },
  { key: "uae", label: "UAE", labelAr: "الإمارات" },
];

export const GCC_PROJECTS: ProjectLocation[] = [
  {
    id: "neom-projects",
    num: 1,
    name: "NEOM Projects",
    nameAr: "مشاريع نيوم",
    region: "northwest",
    regionLabel: "Red Sea & Northwest",
    regionAr: "البحر الأحمر والشمال الغربي",
    country: "SA",
    countryLabel: "Saudi Arabia",
    countryAr: "المملكة العربية السعودية",
    lat: 28.05,
    lon: 35.45,
    labelOffset: { dx: 12, dy: -6, anchor: "start" },
  },
  {
    id: "amaala-projects",
    num: 2,
    name: "Amaala Projects",
    nameAr: "مشاريع أمالا",
    region: "northwest",
    regionLabel: "Red Sea & Northwest",
    regionAr: "البحر الأحمر والشمال الغربي",
    country: "SA",
    countryLabel: "Saudi Arabia",
    countryAr: "المملكة العربية السعودية",
    lat: 26.45,
    lon: 36.45,
    labelOffset: { dx: -12, dy: -6, anchor: "end" },
  },
  {
    id: "red-sea-projects",
    num: 3,
    name: "Red Sea Projects",
    nameAr: "مشاريع البحر الأحمر",
    region: "northwest",
    regionLabel: "Red Sea & Northwest",
    regionAr: "البحر الأحمر والشمال الغربي",
    country: "SA",
    countryLabel: "Saudi Arabia",
    countryAr: "المملكة العربية السعودية",
    lat: 25.75,
    lon: 37.1,
    labelOffset: { dx: 12, dy: -4, anchor: "start" },
  },
  {
    id: "umluj-project",
    num: 4,
    name: "Umluj Project",
    nameAr: "مشروع أملج",
    region: "northwest",
    regionLabel: "Red Sea & Northwest",
    regionAr: "البحر الأحمر والشمال الغربي",
    country: "SA",
    countryLabel: "Saudi Arabia",
    countryAr: "المملكة العربية السعودية",
    lat: 25.0,
    lon: 37.3,
    labelOffset: { dx: -12, dy: 4, anchor: "end" },
  },
  {
    id: "yanbu-rc-project",
    num: 5,
    name: "Yanbu RC Project",
    nameAr: "مشروع ينبع RC",
    region: "northwest",
    regionLabel: "Red Sea & Northwest",
    regionAr: "البحر الأحمر والشمال الغربي",
    country: "SA",
    countryLabel: "Saudi Arabia",
    countryAr: "المملكة العربية السعودية",
    lat: 24.1,
    lon: 38.1,
    labelOffset: { dx: -12, dy: 4, anchor: "end" },
  },
  {
    id: "jeddah-jcdc-projects",
    num: 6,
    name: "Jeddah JCDC & Other Projects",
    nameAr: "جدة JCDC ومشاريع أخرى",
    region: "makkah-jeddah",
    regionLabel: "Makkah & Jeddah",
    regionAr: "مكة وجدة",
    country: "SA",
    countryLabel: "Saudi Arabia",
    countryAr: "المملكة العربية السعودية",
    lat: 21.55,
    lon: 39.18,
    labelOffset: { dx: -14, dy: -12, anchor: "end" },
  },
  {
    id: "makkah-projects",
    num: 7,
    name: "Makkah Projects",
    nameAr: "مشاريع مكة المكرمة",
    region: "makkah-jeddah",
    regionLabel: "Makkah & Jeddah",
    regionAr: "مكة وجدة",
    country: "SA",
    countryLabel: "Saudi Arabia",
    countryAr: "المملكة العربية السعودية",
    lat: 21.4,
    lon: 39.85,
    labelOffset: { dx: 14, dy: 6, anchor: "start" },
  },
  {
    id: "jizan-rc-project",
    num: 8,
    name: "Jizan RC Project",
    nameAr: "مشروع جازان RC",
    region: "south",
    regionLabel: "South",
    regionAr: "الجنوب",
    country: "SA",
    countryLabel: "Saudi Arabia",
    countryAr: "المملكة العربية السعودية",
    lat: 16.9,
    lon: 42.6,
    labelOffset: { dx: 12, dy: 4, anchor: "start" },
  },
  {
    id: "riyadh-projects",
    num: 9,
    name: "Riyadh Projects",
    nameAr: "مشاريع الرياض",
    region: "central",
    regionLabel: "Central",
    regionAr: "الوسطى",
    country: "SA",
    countryLabel: "Saudi Arabia",
    countryAr: "المملكة العربية السعودية",
    lat: 24.7,
    lon: 46.7,
    labelOffset: { dx: 0, dy: -14, anchor: "middle" },
  },
  {
    id: "ras-al-khair-rc-project",
    num: 10,
    name: "Ras Al Khair RC Project",
    nameAr: "مشروع رأس الخير RC",
    region: "eastern",
    regionLabel: "Eastern Province",
    regionAr: "المنطقة الشرقية",
    country: "SA",
    countryLabel: "Saudi Arabia",
    countryAr: "المملكة العربية السعودية",
    lat: 27.5,
    lon: 49.2,
    labelOffset: { dx: -12, dy: -12, anchor: "end" },
  },
  {
    id: "jubail-rc-amiral-project",
    num: 11,
    name: "Jubail RC & Amiral Project",
    nameAr: "مشروع الجبيل RC وأميرال",
    region: "eastern",
    regionLabel: "Eastern Province",
    regionAr: "المنطقة الشرقية",
    country: "SA",
    countryLabel: "Saudi Arabia",
    countryAr: "المملكة العربية السعودية",
    lat: 27.0,
    lon: 49.65,
    labelOffset: { dx: 14, dy: -4, anchor: "start" },
  },
  {
    id: "aramco-project-dammam",
    num: 12,
    name: "Aramco Project - Dammam",
    nameAr: "مشروع أرامكو - الدمام",
    region: "eastern",
    regionLabel: "Eastern Province",
    regionAr: "المنطقة الشرقية",
    country: "SA",
    countryLabel: "Saudi Arabia",
    countryAr: "المملكة العربية السعودية",
    lat: 26.4,
    lon: 50.05,
    labelOffset: { dx: 12, dy: 14, anchor: "start" },
  },
  {
    id: "uae-al-makhtoum-airport",
    num: 13,
    name: "UAE - Al Makhtoum Airport Projects",
    nameAr: "مطار آل مكتوم - الإمارات",
    region: "uae",
    regionLabel: "UAE",
    regionAr: "الإمارات",
    country: "AE",
    countryLabel: "United Arab Emirates",
    countryAr: "الإمارات العربية المتحدة",
    lat: 24.9,
    lon: 55.2,
    labelOffset: { dx: -12, dy: -12, anchor: "end" },
  },
];
