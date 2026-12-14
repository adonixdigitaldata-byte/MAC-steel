import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const TEMP_TOOLS = path.join(
  process.env.TEMP || "C:\\Users\\rishab\\AppData\\Local\\Temp",
  "mac-audit-tools",
  "node_modules"
);
const require = createRequire(import.meta.url);
const topojson = require(path.join(TEMP_TOOLS, "topojson-client"));
const world = JSON.parse(
  fs.readFileSync(path.join(TEMP_TOOLS, "world-atlas", "countries-50m.json"), "utf8")
);

const WIDTH = 1000;
const HEIGHT = 760;
const LON_MIN = 33.0;
const LON_MAX = 58.5;
const LAT_MIN = 14.0;
const LAT_MAX = 31.8;

const DEG2RAD = Math.PI / 180;
function mercY(lat) {
  const rad = Math.max(-85, Math.min(85, lat)) * DEG2RAD;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

const X_MIN = LON_MIN * DEG2RAD;
const X_MAX = LON_MAX * DEG2RAD;
const Y_MIN = mercY(LAT_MIN);
const Y_MAX = mercY(LAT_MAX);

function project(lon, lat) {
  const x = ((lon * DEG2RAD - X_MIN) / (X_MAX - X_MIN)) * WIDTH;
  const y = HEIGHT - ((mercY(lat) - Y_MIN) / (Y_MAX - Y_MIN)) * HEIGHT;
  return [x, y];
}

// Sutherland-Hodgman polygon clip against [-20, WIDTH+20] x [-20, HEIGHT+20]
function clipPolygon(pts, minX = -20, maxX = WIDTH + 20, minY = -20, maxY = HEIGHT + 20) {
  const edges = [
    { inside: (p) => p[0] >= minX, intersect: (a, b) => [minX, a[1] + ((b[1] - a[1]) * (minX - a[0])) / (b[0] - a[0] || 1e-9)] },
    { inside: (p) => p[0] <= maxX, intersect: (a, b) => [maxX, a[1] + ((b[1] - a[1]) * (maxX - a[0])) / (b[0] - a[0] || 1e-9)] },
    { inside: (p) => p[1] >= minY, intersect: (a, b) => [a[0] + ((b[0] - a[0]) * (minY - a[1])) / (b[1] - a[1] || 1e-9), minY] },
    { inside: (p) => p[1] <= maxY, intersect: (a, b) => [a[0] + ((b[0] - a[0]) * (maxY - a[1])) / (b[1] - a[1] || 1e-9), maxY] },
  ];
  let out = pts;
  for (const edge of edges) {
    const inp = out;
    out = [];
    if (!inp.length) break;
    let s = inp[inp.length - 1];
    for (const e of inp) {
      if (edge.inside(e)) {
        if (!edge.inside(s)) out.push(edge.intersect(s, e));
        out.push(e);
      } else if (edge.inside(s)) {
        out.push(edge.intersect(s, e));
      }
      s = e;
    }
  }
  return out;
}

// Ramer-Douglas-Peucker simplification
function simplify(pts, eps) {
  if (pts.length <= 3) return pts;
  let maxD = 0;
  let idx = 0;
  const [x1, y1] = pts[0];
  const [x2, y2] = pts[pts.length - 1];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i];
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq)) : 0;
    const vx = x1 + t * dx;
    const vy = y1 + t * dy;
    const d = Math.hypot(px - vx, py - vy);
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const left = simplify(pts.slice(0, idx + 1), eps);
    const right = simplify(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [pts[0], pts[pts.length - 1]];
}

function ringToSvgPath(ring) {
  const projected = ring.map(([lon, lat]) => project(lon, lat));
  const clipped = clipPolygon(projected);
  if (clipped.length < 3) return "";
  const simp = simplify(clipped, 0.9);
  if (simp.length < 3) return "";
  return (
    "M" +
    simp.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L") +
    "Z"
  );
}

const TARGET_COUNTRIES = [
  { id: "682", key: "SA", name: "Saudi Arabia" },
  { id: "784", key: "AE", name: "UAE" },
  { id: "634", key: "QA", name: "Qatar" },
  { id: "048", key: "BH", name: "Bahrain" },
  { id: "414", key: "KW", name: "Kuwait" },
  { id: "512", key: "OM", name: "Oman" },
  { id: "887", key: "YE", name: "Yemen" },
  { id: "368", key: "IQ", name: "Iraq" },
  { id: "400", key: "JO", name: "Jordan" },
  { id: "818", key: "EG", name: "Egypt" },
  { id: "364", key: "IR", name: "Iran" },
  { id: "729", key: "SD", name: "Sudan" },
  { id: "232", key: "ER", name: "Eritrea" },
];

const countriesGeo = topojson.feature(world, world.objects.countries);
const byId = new Map(countriesGeo.features.map((f) => [String(f.id).padStart(3, "0"), f]));

const entries = [];
for (const c of TARGET_COUNTRIES) {
  const feat = byId.get(c.id);
  if (!feat) {
    console.warn("Missing country in world-atlas:", c);
    continue;
  }
  const geom = feat.geometry;
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  const paths = [];
  for (const poly of polys) {
    // outer ring + any holes
    for (const ring of poly) {
      const d = ringToSvgPath(ring);
      if (d) paths.push(d);
    }
  }
  entries.push({ key: c.key, name: c.name, d: paths.join(" ") });
}

const outTs = `// Auto-generated from Natural Earth (world-atlas 50m) via scripts/build-gcc-map.mjs
// Do not edit manually.

export const MAP_VIEWBOX = {
  width: ${WIDTH},
  height: ${HEIGHT},
  lonMin: ${LON_MIN},
  lonMax: ${LON_MAX},
  latMin: ${LAT_MIN},
  latMax: ${LAT_MAX},
} as const;

const DEG2RAD = Math.PI / 180;
function mercY(lat: number): number {
  const rad = Math.max(-85, Math.min(85, lat)) * DEG2RAD;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

const X_MIN = MAP_VIEWBOX.lonMin * DEG2RAD;
const X_MAX = MAP_VIEWBOX.lonMax * DEG2RAD;
const Y_MIN = mercY(MAP_VIEWBOX.latMin);
const Y_MAX = mercY(MAP_VIEWBOX.latMax);

export function project(lon: number, lat: number): [number, number] {
  const x = ((lon * DEG2RAD - X_MIN) / (X_MAX - X_MIN)) * MAP_VIEWBOX.width;
  const y = MAP_VIEWBOX.height - ((mercY(lat) - Y_MIN) / (Y_MAX - Y_MIN)) * MAP_VIEWBOX.height;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

export interface MapCountryPath {
  key: string;
  name: string;
  d: string;
}

export const GCC_COUNTRY_PATHS: MapCountryPath[] = ${JSON.stringify(entries, null, 2)};
`;

const outPath = path.join(process.cwd(), "src", "data", "gcc-map-paths.ts");
fs.writeFileSync(outPath, outTs, "utf8");
const stat = fs.statSync(outPath);
console.log(`Wrote ${outPath} (${(stat.size / 1024).toFixed(2)} KB)`);
