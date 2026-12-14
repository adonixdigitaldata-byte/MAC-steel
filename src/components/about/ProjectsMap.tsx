"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Locale } from "@/config/locales";
import { Container, Section } from "@/components/ui/Container";
import {
  FACTORY_LOCATION,
  GCC_PROJECTS,
  PROJECT_REGIONS,
  ProjectLocation,
  ProjectRegionKey,
} from "@/data/projects";
import { GCC_COUNTRY_PATHS, MAP_VIEWBOX, project } from "@/data/gcc-map-paths";
import { Cog, ShieldCheck, Truck, Handshake, RotateCcw, ChevronDown } from "lucide-react";

interface ProjectsMapProps {
  locale: Locale;
  variant?: "full" | "compact";
}

interface RouteGeometry {
  project: ProjectLocation;
  x: number;
  y: number;
  cx: number;
  cy: number;
  d: string;
  distPx: number;
  approxLength: number;
  haversineKmRounded: number;
  labelX: number;
  labelY: number;
  anchor: "start" | "end" | "middle";
  needsLeader: boolean;
}

type ViewBoxRect = { x: number; y: number; w: number; h: number };
const FULL_VIEWBOX: ViewBoxRect = { x: 0, y: 0, w: MAP_VIEWBOX.width, h: MAP_VIEWBOX.height };

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function quadPoint(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  t: number
): [number, number] {
  const mt = 1 - t;
  return [
    mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
    mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
  ];
}

function quadLengthApprox(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number
): number {
  let len = 0;
  let px = x0;
  let py = y0;
  for (let i = 1; i <= 12; i++) {
    const [nx, ny] = quadPoint(x0, y0, cx, cy, x1, y1, i / 12);
    len += Math.hypot(nx - px, ny - py);
    px = nx;
    py = ny;
  }
  return len;
}

// Collision-free label coordinates in 1000x760 viewBox (verified for >=12px at 1440px)
const LABEL_POSITIONS: Record<string, { lx: number; ly: number; anchor: "start" | "end" | "middle" }> = {
  "neom-projects": { lx: 118, ly: 138, anchor: "start" },
  "amaala-projects": { lx: 164, ly: 210, anchor: "start" },
  "red-sea-projects": { lx: 204, ly: 256, anchor: "start" },
  "umluj-project": { lx: 146, ly: 298, anchor: "end" },
  "yanbu-rc-project": { lx: 174, ly: 348, anchor: "end" },
  "jeddah-jcdc-projects": { lx: 230, ly: 398, anchor: "end" },
  "makkah-projects": { lx: 306, ly: 458, anchor: "start" },
  "jizan-rc-project": { lx: 406, ly: 648, anchor: "start" },
  "riyadh-projects": { lx: 537, ly: 286, anchor: "middle" },
  "ras-al-khair-rc-project": { lx: 604, ly: 172, anchor: "end" },
  "jubail-rc-amiral-project": { lx: 694, ly: 204, anchor: "start" },
  "aramco-project-dammam": { lx: 698, ly: 256, anchor: "start" },
  "uae-al-makhtoum-airport": { lx: 886, ly: 338, anchor: "end" },
};

export default function ProjectsMap({ locale, variant = "full" }: ProjectsMapProps) {
  const isRtl = locale === "ar";
  const isCompact = variant === "compact";
  const headingId = useId();
  const sectionRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const mapStageRef = useRef<HTMLDivElement>(null);

  // DOM refs driven by the single RAF loop (zero per-frame React setState)
  const seaGroupRef = useRef<SVGGElement>(null);
  const shimmerRef = useRef<SVGRectElement>(null);
  const countryOutlineRefs = useRef<(SVGPathElement | null)[]>([]);
  const landFillGroupRef = useRef<SVGGElement>(null);
  const factoryPinRef = useRef<SVGGElement>(null);
  const radarRingRefs = useRef<(SVGCircleElement | null)[]>([]);
  const radarSweepRef = useRef<SVGGElement>(null);
  const routeStrokeRefs = useRef<(SVGPathElement | null)[]>([]);
  const cometHeadRefs = useRef<(SVGCircleElement | null)[]>([]);
  const cometTailRefs = useRef<(SVGLineElement | null)[]>([]);
  const nodeGroupRefs = useRef<(SVGGElement | null)[]>([]);
  const nodeLabelRefs = useRef<(SVGGElement | null)[]>([]);
  const listBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [inView, setInView] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [lowPower, setLowPower] = useState(false);
  const [perfDegraded, setPerfDegraded] = useState(false);
  const [selectedRegion, setSelectedRegion] = useState<ProjectRegionKey | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [openRegions, setOpenRegions] = useState<Record<string, boolean>>({ northwest: true });
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const activeId = selectedId ?? hoveredId;
  const [counts, setCounts] = useState({ projects: 0, countries: 0, factories: 0 });
  const [labelScale, setLabelScale] = useState(1);

  // Camera & parallax mutable state for the single RAF loop
  const curViewBoxRef = useRef<ViewBoxRect>({ ...FULL_VIEWBOX });
  const targetViewBoxRef = useRef<ViewBoxRect>({ ...FULL_VIEWBOX });
  const animStartViewBoxRef = useRef<ViewBoxRect>({ ...FULL_VIEWBOX });
  const cameraAnimStartRef = useRef<number>(0);
  const cameraAnimatingRef = useRef<boolean>(false);

  const mouseTargetRef = useRef<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const mouseCurRef = useRef<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const introStartRef = useRef<number | null>(null);
  const introDoneRef = useRef<boolean>(false);
  const pausedElapsedRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number>(0);
  const lowFpsAccumRef = useRef<number>(0);

  const totalProjects = GCC_PROJECTS.length;
  const totalCountries = useMemo(() => new Set(GCC_PROJECTS.map((p) => p.country)).size, []);
  const totalFactories = 1;

  const [fx, fy] = useMemo(() => project(FACTORY_LOCATION.lon, FACTORY_LOCATION.lat), []);

  // Build fanned-out Bezier routes sorted by distance from Jeddah factory
  const routes: RouteGeometry[] = useMemo(() => {
    const computed = GCC_PROJECTS.map((p) => {
      const [px, py] = project(p.lon, p.lat);
      const dx = px - fx;
      const dy = py - fy;
      const distPx = Math.hypot(dx, dy) || 1;
      const km = haversineKm(FACTORY_LOCATION.lat, FACTORY_LOCATION.lon, p.lat, p.lon);
      const haversineKmRounded = Math.max(10, Math.round(km / 10) * 10);
      const lp = LABEL_POSITIONS[p.id] || { lx: px + 14, ly: py + 4, anchor: "start" as const };
      return { p, px, py, dx, dy, distPx, haversineKmRounded, lp };
    }).sort((a, b) => a.distPx - b.distPx);

    const redSeaIds = new Set([
      "neom-projects",
      "amaala-projects",
      "red-sea-projects",
      "umluj-project",
      "yanbu-rc-project",
    ]);

    return computed.map((item, idx) => {
      const { p, px, py, dx, dy, distPx, haversineKmRounded, lp } = item;
      const mx = (fx + px) / 2;
      const my = (fy + py) / 2;
      const nx = -dy / distPx;
      const ny = dx / distPx;

      let cx = mx;
      let cy = my;
      if (redSeaIds.has(p.id)) {
        // Fan Red Sea routes visibly apart perpendicular to their chord
        const rsIdx = ["yanbu-rc-project", "umluj-project", "red-sea-projects", "amaala-projects", "neom-projects"].indexOf(p.id);
        const spread = (rsIdx - 2) * 32;
        cx = mx + nx * spread - 18;
        cy = my + ny * spread - 20;
      } else {
        const arcLift = Math.max(24, distPx * 0.2) + (idx % 3) * 16;
        cx = mx + nx * 16;
        cy = my - arcLift;
      }

      cx = Number(cx.toFixed(1));
      cy = Number(cy.toFixed(1));
      const approxLength = quadLengthApprox(fx, fy, cx, cy, px, py);
      const needsLeader = Math.hypot(lp.lx - px, lp.ly - py) > 18;

      return {
        project: p,
        x: px,
        y: py,
        cx,
        cy,
        d: `M ${fx} ${fy} Q ${cx} ${cy} ${px} ${py}`,
        distPx,
        approxLength,
        haversineKmRounded,
        labelX: lp.lx,
        labelY: lp.ly,
        anchor: lp.anchor,
        needsLeader,
      };
    });
  }, [fx, fy]);

  const activeRoute = useMemo(
    () => routes.find((r) => r.project.id === activeId) || null,
    [routes, activeId]
  );

  // Environment checks (viewport, reduced-motion, hardwareConcurrency / saveData)
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onMq = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onMq);

    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile, { passive: true });

    const hw = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 8 : 8;
    const conn = (navigator as unknown as { connection?: { saveData?: boolean } }).connection;
    if (hw <= 4 || Boolean(conn?.saveData)) {
      setLowPower(true);
    }

    const el = sectionRef.current;
    let observer: IntersectionObserver | undefined;
    if (el && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        ([entry]) => {
          setInView(entry.isIntersecting);
          if (entry.isIntersecting) setHasEntered(true);
        },
        { threshold: 0.3 }
      );
      observer.observe(el);
    } else {
      setInView(true);
      setHasEntered(true);
    }

    return () => {
      observer?.disconnect();
      mq.removeEventListener("change", onMq);
      window.removeEventListener("resize", checkMobile);
    };
  }, []);

  // Escape closes active card
  useEffect(() => {
    if (!activeId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedId(null);
        setHoveredId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeId]);

  // Scroll active list item into view when selected & ensure its accordion is open
  useEffect(() => {
    if (selectedRegion !== "all") {
      setOpenRegions((prev) => ({ ...prev, [selectedRegion]: true }));
    }
  }, [selectedRegion]);

  useEffect(() => {
    if (!activeId) return;
    const proj = GCC_PROJECTS.find((p) => p.id === activeId);
    if (proj) {
      setOpenRegions((prev) => (prev[proj.region] ? prev : { ...prev, [proj.region]: true }));
    }
    const btn = listBtnRefs.current[activeId];
    if (btn) {
      btn.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
    }
  }, [activeId, reducedMotion]);

  // Compute target viewBox for selected project or selected region (keeps factory in frame)
  const computeTargetViewBox = useCallback((): ViewBoxRect => {
    const aspect = MAP_VIEWBOX.width / MAP_VIEWBOX.height;
    let pts: [number, number][] = [];
    const zoomRoute = selectedId ? routes.find((r) => r.project.id === selectedId) || null : null;

    if (zoomRoute) {
      pts = [
        [fx, fy],
        [zoomRoute.x, zoomRoute.y],
      ];
    } else if (selectedRegion !== "all") {
      const regRoutes = routes.filter((r) => r.project.region === selectedRegion);
      pts = [[fx, fy], ...regRoutes.map((r) => [r.x, r.y] as [number, number])];
    } else {
      return { ...FULL_VIEWBOX };
    }

    let minX = Math.min(...pts.map((p) => p[0]));
    let maxX = Math.max(...pts.map((p) => p[0]));
    let minY = Math.min(...pts.map((p) => p[1]));
    let maxY = Math.max(...pts.map((p) => p[1]));

    const padX = 110;
    const padY = 95;
    minX -= padX;
    maxX += padX;
    minY -= padY;
    maxY += padY;

    let w = Math.max(360, maxX - minX);
    let h = Math.max(274, maxY - minY);
    if (w / h > aspect) {
      h = w / aspect;
    } else {
      w = h * aspect;
    }
    w = Math.min(MAP_VIEWBOX.width, w);
    h = Math.min(MAP_VIEWBOX.height, h);

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const x = Math.max(0, Math.min(MAP_VIEWBOX.width - w, cx - w / 2));
    const y = Math.max(0, Math.min(MAP_VIEWBOX.height - h, cy - h / 2));
    return { x, y, w, h };
  }, [selectedId, selectedRegion, routes, fx, fy]);

  useEffect(() => {
    const nextTarget = computeTargetViewBox();
    targetViewBoxRef.current = nextTarget;
    setLabelScale(Math.max(0.55, nextTarget.w / MAP_VIEWBOX.width));

    if (reducedMotion) {
      curViewBoxRef.current = { ...nextTarget };
      if (svgRef.current) {
        svgRef.current.setAttribute(
          "viewBox",
          `${nextTarget.x.toFixed(1)} ${nextTarget.y.toFixed(1)} ${nextTarget.w.toFixed(1)} ${nextTarget.h.toFixed(1)}`
        );
      }
      cameraAnimatingRef.current = false;
    } else {
      animStartViewBoxRef.current = { ...curViewBoxRef.current };
      cameraAnimStartRef.current = performance.now();
      cameraAnimatingRef.current = true;
    }
  }, [computeTargetViewBox, reducedMotion]);

  // Apply final static state immediately if reducedMotion
  useEffect(() => {
    if (!reducedMotion) return;
    if (seaGroupRef.current) seaGroupRef.current.style.opacity = "1";
    if (landFillGroupRef.current) landFillGroupRef.current.style.opacity = "1";
    countryOutlineRefs.current.forEach((p) => {
      if (p) p.style.strokeDashoffset = "0";
    });
    if (factoryPinRef.current) factoryPinRef.current.setAttribute("transform", `translate(${fx}, ${fy}) scale(1)`);
    routeStrokeRefs.current.forEach((p) => {
      if (p) p.style.strokeDashoffset = "0";
    });
    nodeGroupRefs.current.forEach((g, idx) => {
      const r = routes[idx];
      if (g && r) g.setAttribute("transform", `translate(${r.x}, ${r.y}) scale(1)`);
    });
    nodeLabelRefs.current.forEach((g) => {
      if (g) g.style.opacity = "1";
    });
    setCounts({ projects: totalProjects, countries: totalCountries, factories: totalFactories });
  }, [reducedMotion, routes, fx, fy, totalProjects, totalCountries]);

  // Single requestAnimationFrame loop for intro, idle comets, radar, shimmer, camera, parallax, and FPS guard
  useEffect(() => {
    if (reducedMotion || !inView) return;

    let raf = 0;
    const activeCometCount = perfDegraded ? (isMobile ? 3 : 6) : isMobile ? 6 : 13;
    const enableEffects = !lowPower && !perfDegraded;

    const tick = (now: number) => {
      // FPS guard (drop radar sweep + halve comets if <45 FPS for 2s)
      if (lastFrameTimeRef.current > 0) {
        const dt = now - lastFrameTimeRef.current;
        if (dt > 22.5) {
          lowFpsAccumRef.current += dt;
          if (lowFpsAccumRef.current >= 2000 && !perfDegraded) {
            setPerfDegraded(true);
          }
        } else {
          lowFpsAccumRef.current = Math.max(0, lowFpsAccumRef.current - dt * 0.5);
        }
      }
      lastFrameTimeRef.current = now;

      if (introStartRef.current === null) {
        introStartRef.current = now - pausedElapsedRef.current;
      }
      const elapsedMs = now - introStartRef.current;
      pausedElapsedRef.current = elapsedMs;
      const sec = elapsedMs / 1000;

      // 1. Intro sequence (0s -> 3.6s)
      if (!introDoneRef.current) {
        // t 0.0-0.4: sea + graticule fade
        if (seaGroupRef.current) {
          seaGroupRef.current.style.opacity = String(Math.min(1, sec / 0.4));
        }

        // t 0.2-1.2: country outlines draw + land fills fade
        const countryProg = Math.max(0, Math.min(1, (sec - 0.2) / 1.0));
        countryOutlineRefs.current.forEach((p) => {
          if (!p) return;
          const totalLen = Number(p.dataset.len || 1200);
          p.style.strokeDashoffset = String(totalLen * (1 - countryProg));
        });
        if (landFillGroupRef.current) {
          landFillGroupRef.current.style.opacity = String(Math.max(0, Math.min(1, (sec - 0.35) / 0.85)));
        }

        // t 1.2-1.6: factory pin drop bounce
        if (factoryPinRef.current) {
          if (sec < 1.2) {
            factoryPinRef.current.setAttribute("transform", `translate(${fx}, ${fy - 28}) scale(0)`);
          } else {
            const fp = Math.min(1, (sec - 1.2) / 0.4);
            const bounce = fp < 0.7 ? (fp / 0.7) * 1.18 : 1.18 - ((fp - 0.7) / 0.3) * 0.18;
            const dropY = (1 - Math.min(1, fp * 1.3)) * -20;
            factoryPinRef.current.setAttribute("transform", `translate(${fx}, ${fy + dropY}) scale(${bounce.toFixed(3)})`);
          }
        }

        // t 1.6-3.6: staggered route draw + node pop + label fade
        routes.forEach((r, idx) => {
          const routeStart = 1.6 + idx * 0.11;
          const rp = Math.max(0, Math.min(1, (sec - routeStart) / 0.55));
          const strokeEl = routeStrokeRefs.current[idx];
          if (strokeEl) {
            strokeEl.style.strokeDashoffset = String(r.approxLength * (1 - rp));
          }
          const nodeEl = nodeGroupRefs.current[idx];
          const labelEl = nodeLabelRefs.current[idx];
          if (nodeEl) {
            if (rp < 0.92) {
              nodeEl.setAttribute("transform", `translate(${r.x}, ${r.y}) scale(0)`);
            } else {
              const np = Math.min(1, (sec - (routeStart + 0.5)) / 0.32);
              const s = np < 0.65 ? (np / 0.65) * 1.2 : 1.2 - ((np - 0.65) / 0.35) * 0.2;
              nodeEl.setAttribute("transform", `translate(${r.x}, ${r.y}) scale(${s.toFixed(3)})`);
            }
          }
          if (labelEl) {
            const lp = Math.max(0, Math.min(1, (sec - (routeStart + 0.55)) / 0.35));
            labelEl.style.opacity = String(lp);
          }
        });

        if (sec >= 3.9) {
          introDoneRef.current = true;
        }
      }

      // 2. Factory 3 concentric radar rings (every 3s after t=1.2s)
      if (sec >= 1.2) {
        radarRingRefs.current.forEach((ring, ri) => {
          if (!ring) return;
          const phase = ((sec - 1.2 + ri * 1.0) % 3.0) / 3.0;
          const rad = 10 + phase * 42;
          const op = Math.max(0, (1 - phase) * 0.75);
          ring.setAttribute("r", rad.toFixed(1));
          ring.setAttribute("stroke-opacity", op.toFixed(3));
        });
      }

      // 3. Rotating radar sweep (14s per rotation) & sea shimmer
      if (enableEffects && radarSweepRef.current && sec >= 1.2) {
        const angle = ((sec - 1.2) / 14) * 360;
        radarSweepRef.current.setAttribute("transform", `translate(${fx}, ${fy}) rotate(${(angle % 360).toFixed(1)})`);
      }
      if (enableEffects && shimmerRef.current) {
        const sx = Math.sin(sec * 0.25) * 120;
        shimmerRef.current.setAttribute("transform", `translate(${sx.toFixed(1)}, 0)`);
      }

      // 4. Comets (intro launch + idle staggered loop)
      routes.forEach((r, idx) => {
        const head = cometHeadRefs.current[idx];
        const tail = cometTailRefs.current[idx];
        if (!head || !tail) return;

        if (idx >= activeCometCount) {
          head.setAttribute("opacity", "0");
          tail.setAttribute("opacity", "0");
          return;
        }

        const routeStart = 1.6 + idx * 0.11;
        let t = -1;
        if (sec < routeStart + 0.55) {
          if (sec >= routeStart) {
            t = (sec - routeStart) / 0.55;
          }
        } else {
          // Calm idle staggered loop with varying speeds per route
          const period = 4.6 + (idx % 4) * 0.75;
          t = ((sec - (routeStart + 0.55) + idx * 0.42) % period) / period;
        }

        if (t < 0 || t > 1) {
          head.setAttribute("opacity", "0");
          tail.setAttribute("opacity", "0");
        } else {
          const [hx, hy] = quadPoint(fx, fy, r.cx, r.cy, r.x, r.y, t);
          const [tx, ty] = quadPoint(fx, fy, r.cx, r.cy, r.x, r.y, Math.max(0, t - 0.06));
          head.setAttribute("cx", hx.toFixed(1));
          head.setAttribute("cy", hy.toFixed(1));
          head.setAttribute("opacity", "0.95");
          tail.setAttribute("x1", tx.toFixed(1));
          tail.setAttribute("y1", ty.toFixed(1));
          tail.setAttribute("x2", hx.toFixed(1));
          tail.setAttribute("y2", hy.toFixed(1));
          tail.setAttribute("opacity", "0.7");
        }
      });

      // 5. Camera viewBox ease-in-out (600ms)
      if (cameraAnimatingRef.current && svgRef.current) {
        const cp = Math.min(1, (now - cameraAnimStartRef.current) / 600);
        const ease = cp < 0.5 ? 2 * cp * cp : 1 - Math.pow(-2 * cp + 2, 2) / 2;
        const a = animStartViewBoxRef.current;
        const b = targetViewBoxRef.current;
        const nx = a.x + (b.x - a.x) * ease;
        const ny = a.y + (b.y - a.y) * ease;
        const nw = a.w + (b.w - a.w) * ease;
        const nh = a.h + (b.h - a.h) * ease;
        curViewBoxRef.current = { x: nx, y: ny, w: nw, h: nh };
        svgRef.current.setAttribute(
          "viewBox",
          `${nx.toFixed(1)} ${ny.toFixed(1)} ${nw.toFixed(1)} ${nh.toFixed(1)}`
        );
        if (cp >= 1) cameraAnimatingRef.current = false;
      }

      // 6. Desktop mouse parallax tilt (max ±2 deg, damped)
      if (enableEffects && !isMobile && mapStageRef.current) {
        mouseCurRef.current.rx += (mouseTargetRef.current.rx - mouseCurRef.current.rx) * 0.08;
        mouseCurRef.current.ry += (mouseTargetRef.current.ry - mouseCurRef.current.ry) * 0.08;
        mapStageRef.current.style.transform = `perspective(1200px) rotateX(${mouseCurRef.current.rx.toFixed(2)}deg) rotateY(${mouseCurRef.current.ry.toFixed(2)}deg)`;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion, inView, isMobile, lowPower, perfDegraded, routes, fx, fy]);

  // Stats count-up when entering viewport
  useEffect(() => {
    if (!hasEntered) return;
    if (reducedMotion) {
      setCounts({ projects: totalProjects, countries: totalCountries, factories: totalFactories });
      return;
    }
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      const eased = 1 - Math.pow(1 - t, 3);
      setCounts({
        projects: Math.round(eased * totalProjects),
        countries: Math.round(eased * totalCountries),
        factories: Math.round(eased * totalFactories),
      });
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [hasEntered, reducedMotion, totalProjects, totalCountries]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion || isMobile || lowPower || perfDegraded) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    mouseTargetRef.current = { rx: -ny * 3.2, ry: nx * 3.2 }; // max ~1.6 deg
  };

  const handleMouseLeave = () => {
    mouseTargetRef.current = { rx: 0, ry: 0 };
  };

  const copy = useMemo(
    () =>
      isRtl
        ? {
            eyebrow: "نطاق عملنا",
            title: "نخدم المشاريع الكبرى في دول مجلس التعاون الخليجي",
            subtitle: "من مصنعنا في جدة إلى مواقع المشاريع في المملكة العربية السعودية والإمارات.",
            projectsLabel: "موقع مشروع",
            countriesLabel: "دول",
            factoryLabel: "مصنع واحد",
            allRegions: "الكل",
            resetView: "إعادة العرض",
            exploreAll: "استعرض جميع المشاريع",
            showAllMobile: (n: number) => `عرض جميع المشاريع (${n})`,
            hideAllMobile: "إخفاء قائمة المشاريع",
            waterRedSea: "البحر الأحمر",
            waterGulf: "الخليج العربي",
            countrySA: "المملكة العربية السعودية",
            countryAE: "الإمارات العربية المتحدة",
            mapAria: "خريطة مشاريع شركة ميتالو أرابيا في المملكة العربية السعودية والإمارات انطلاقاً من مصنع جدة",
            closeCard: "إغلاق البطاقة",
            distanceFmt: (km: number) => `حوالي ${km} كم من مصنعنا في جدة (خط مستقيم)`,
            footerItems: [
              "منتجات مصنّعة من الصلب وPVC وGRP وFRP",
              "الجودة والموثوقية",
              "التسليم في الموعد",
              "شريكك الموثوق في التصنيع",
            ],
            closing: "نبني غداً أقوى معاً",
          }
        : {
            eyebrow: "OUR REACH",
            title: "Serving Major Projects Across GCC",
            subtitle: "From our Jeddah factory to project sites across Saudi Arabia and the UAE.",
            projectsLabel: "project locations",
            countriesLabel: "countries",
            factoryLabel: "factory",
            allRegions: "All",
            resetView: "Reset view",
            exploreAll: "Explore all projects",
            showAllMobile: (n: number) => `Show all ${n} projects`,
            hideAllMobile: "Hide project list",
            waterRedSea: "Red Sea",
            waterGulf: "Persian Gulf",
            countrySA: "Saudi Arabia",
            countryAE: "U.A.E",
            mapAria: "Interactive map of MAC Factory in Jeddah and 13 major project locations across Saudi Arabia and the UAE",
            closeCard: "Close project details",
            distanceFmt: (km: number) => `Approx. ${km} km from our Jeddah factory (straight line)`,
            footerItems: [
              "Steel | PVC | GRP | FRP Fabricated Products",
              "Quality & Reliability",
              "On-Time Delivery",
              "Your Trusted Fabrication Partner",
            ],
            closing: "Building a Stronger Tomorrow Together",
          },
    [isRtl]
  );

  const groupedProjects = useMemo(() => {
    return PROJECT_REGIONS.map((reg) => ({
      ...reg,
      items: GCC_PROJECTS.filter((p) => p.region === reg.key),
    })).filter((g) => selectedRegion === "all" || g.key === selectedRegion);
  }, [selectedRegion]);

  const isHighlighted = (p: ProjectLocation) => {
    if (activeId) return p.id === activeId;
    if (selectedRegion !== "all") return p.region === selectedRegion;
    return true;
  };

  const isZoomed = selectedId !== null || selectedRegion !== "all";
  const [saLabelX, saLabelY] = useMemo(() => project(44.2, 23.4), []);
  const [aeLabelX, aeLabelY] = useMemo(() => project(54.0, 22.8), []);
  const [redSeaX, redSeaY] = useMemo(() => project(37.6, 21.8), []);
  const [gulfX, gulfY] = useMemo(() => project(52.2, 26.0), []);
  const footerIcons = [Cog, ShieldCheck, Truck, Handshake];

  return (
    <Section
      world="carbon"
      aria-labelledby={headingId}
      className="relative py-16 sm:py-24 overflow-hidden border-y border-carbon-border bg-gradient-to-b from-[#122A27] via-[#1A3A36] to-[#122A27]"
    >
      <div ref={sectionRef} className="relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #CEC49E 1px, transparent 1px), linear-gradient(to bottom, #CEC49E 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />

        <Container className="relative z-10 space-y-8">
          {/* Header + Computed Stats */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-carbon-border/80 pb-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 font-tech text-xs tracking-widest text-accent-copper uppercase font-bold">
                <span className="w-1.5 h-1.5 bg-accent-copper inline-block" />
                <span>{copy.eyebrow}</span>
              </div>
              <h2 id={headingId} className="font-display text-3xl sm:text-5xl text-bone uppercase tracking-tight leading-none">
                {copy.title}
              </h2>
              <p className="font-body text-sm text-[#C4D1CC] leading-relaxed">
                {copy.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-6 sm:gap-8 font-tech">
              <div>
                <span className="font-display text-3xl sm:text-4xl text-[#C8A94A] block leading-none">
                  {hasEntered ? counts.projects : totalProjects}
                </span>
                <span className="text-[11px] uppercase tracking-wider text-bone/90">
                  {copy.projectsLabel}
                </span>
              </div>
              <div className="h-8 w-px bg-carbon-border" />
              <div>
                <span className="font-display text-3xl sm:text-4xl text-[#C8A94A] block leading-none">
                  {hasEntered ? counts.countries : totalCountries}
                </span>
                <span className="text-[11px] uppercase tracking-wider text-bone/90">
                  {copy.countriesLabel}
                </span>
              </div>
              <div className="h-8 w-px bg-carbon-border" />
              <div>
                <span className="font-display text-3xl sm:text-4xl text-[#C8A94A] block leading-none">
                  {hasEntered ? counts.factories : totalFactories}
                </span>
                <span className="text-[11px] uppercase tracking-wider text-bone/90">
                  {copy.factoryLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Region Filter Chips (full variant only) + Reset View */}
          {(!isCompact || isZoomed) && (
            <div className={`flex flex-wrap items-center gap-3 ${isCompact ? "justify-end" : "justify-between"}`}>
              {!isCompact && (
                <div
                  role="group"
                  aria-label={isRtl ? "تصفية حسب المنطقة" : "Filter projects by region"}
                  className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar max-w-full"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRegion("all");
                      setSelectedId(null);
                      setHoveredId(null);
                    }}
                    aria-pressed={selectedRegion === "all"}
                    className={`shrink-0 px-3.5 py-2 min-h-[44px] font-tech text-xs uppercase tracking-wider border transition-colors rounded-sm focus:outline-none focus:ring-2 focus:ring-[#C8A94A] ${
                      selectedRegion === "all"
                        ? "bg-[#C8A94A] text-[#122A27] border-[#C8A94A] font-bold"
                        : "bg-[#122A27]/80 text-bone border-carbon-border hover:border-accent-copper"
                    }`}
                  >
                    {copy.allRegions} ({totalProjects})
                  </button>
                  {PROJECT_REGIONS.map((reg) => {
                    const count = GCC_PROJECTS.filter((p) => p.region === reg.key).length;
                    const isSelected = selectedRegion === reg.key;
                    return (
                      <button
                        key={reg.key}
                        type="button"
                        onClick={() => {
                          setSelectedRegion(isSelected ? "all" : reg.key);
                          setSelectedId(null);
                          setHoveredId(null);
                        }}
                        aria-pressed={isSelected}
                        className={`shrink-0 px-3.5 py-2 min-h-[44px] font-tech text-xs uppercase tracking-wider border transition-colors rounded-sm focus:outline-none focus:ring-2 focus:ring-[#C8A94A] ${
                          isSelected
                            ? "bg-[#C8A94A] text-[#122A27] border-[#C8A94A] font-bold"
                            : "bg-[#122A27]/80 text-bone border-carbon-border hover:border-accent-copper"
                        }`}
                      >
                        {isRtl ? reg.labelAr : reg.label} ({count})
                      </button>
                    );
                  })}
                </div>
              )}

              {isZoomed && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRegion("all");
                    setSelectedId(null);
                    setHoveredId(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] font-tech text-xs uppercase tracking-wider border border-[#CEC49E]/60 bg-[#122A27] text-[#CEC49E] hover:bg-[#CEC49E] hover:text-[#122A27] transition-colors rounded-sm focus:outline-none focus:ring-2 focus:ring-[#C8A94A]"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>{copy.resetView}</span>
                </button>
              )}
            </div>
          )}

          {/* Map + Project List Grid */}
          <div className={isCompact ? "grid grid-cols-1 gap-6" : "grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"}>
            {/* Interactive SVG Map (always LTR geography) */}
            <div
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
              className={`${isCompact ? "w-full max-w-5xl mx-auto" : "lg:col-span-8"} relative border border-carbon-border bg-[#0B1F1D] rounded-sm overflow-hidden shadow-2xl`}
            >
              <div
                ref={mapStageRef}
                dir="ltr"
                className="relative w-full transition-transform duration-150 ease-out will-change-transform"
                style={{ aspectRatio: `${MAP_VIEWBOX.width} / ${MAP_VIEWBOX.height}` }}
              >
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${MAP_VIEWBOX.width} ${MAP_VIEWBOX.height}`}
                  role="img"
                  aria-label={copy.mapAria}
                  className="w-full h-full block select-none"
                  style={{ touchAction: "pan-y" }}
                >
                  <defs>
                    {/* Shared filter 1: glowing coastline */}
                    <filter id="mac-coast-glow" x="-15%" y="-15%" width="130%" height="130%">
                      <feGaussianBlur stdDeviation="3.2" />
                    </filter>
                    {/* Shared filter 2: soft gold route glow */}
                    <filter id="mac-route-glow" x="-20%" y="-20%" width="140%" height="140%">
                      <feGaussianBlur stdDeviation="2.5" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                    <radialGradient id="mac-sea-grad" cx="35%" cy="55%" r="75%">
                      <stop offset="0%" stopColor="#133430" />
                      <stop offset="60%" stopColor="#0B1F1D" />
                      <stop offset="100%" stopColor="#071513" />
                    </radialGradient>
                    <linearGradient id="mac-sa-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#2F5A4E" />
                      <stop offset="100%" stopColor="#3A6A5B" />
                    </linearGradient>
                    <linearGradient id="mac-shimmer-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#4EA898" stopOpacity="0" />
                      <stop offset="50%" stopColor="#4EA898" stopOpacity="0.06" />
                      <stop offset="100%" stopColor="#4EA898" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id="mac-sweep-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#C8A94A" stopOpacity="0.09" />
                      <stop offset="100%" stopColor="#C8A94A" stopOpacity="0" />
                    </linearGradient>
                    <pattern id="mac-land-hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
                      <line x1="0" y1="0" x2="0" y2="12" stroke="#CEC49E" strokeWidth="0.6" strokeOpacity="0.09" />
                    </pattern>
                    <radialGradient id="mac-vignette" cx="50%" cy="50%" r="70%">
                      <stop offset="65%" stopColor="#071513" stopOpacity="0" />
                      <stop offset="100%" stopColor="#05100E" stopOpacity="0.65" />
                    </radialGradient>
                  </defs>

                  {/* Sea + Graticule + Shimmer */}
                  <g ref={seaGroupRef} style={{ opacity: reducedMotion ? 1 : 0 }}>
                    <rect width={MAP_VIEWBOX.width} height={MAP_VIEWBOX.height} fill="url(#mac-sea-grad)" />
                    <g stroke="#CEC49E" strokeOpacity="0.04" strokeWidth="1" fill="none">
                      <line x1="0" y1="152" x2="1000" y2="152" />
                      <line x1="0" y1="304" x2="1000" y2="304" />
                      <line x1="0" y1="456" x2="1000" y2="456" />
                      <line x1="0" y1="608" x2="1000" y2="608" />
                      <line x1="200" y1="0" x2="200" y2="760" />
                      <line x1="400" y1="0" x2="400" y2="760" />
                      <line x1="600" y1="0" x2="600" y2="760" />
                      <line x1="800" y1="0" x2="800" y2="760" />
                    </g>
                    {!reducedMotion && !lowPower && !perfDegraded && (
                      <rect
                        ref={shimmerRef}
                        x="-200"
                        y="0"
                        width="420"
                        height={MAP_VIEWBOX.height}
                        fill="url(#mac-shimmer-grad)"
                        className="pointer-events-none"
                      />
                    )}
                  </g>

                  {/* Glowing Coastline Underlay (one shared filter on group) */}
                  <g filter="url(#mac-coast-glow)" fill="none" stroke="#4EA898" strokeOpacity="0.32" strokeWidth="3.5">
                    {GCC_COUNTRY_PATHS.filter((c) => c.key === "SA" || c.key === "AE").map((c) => (
                      <path key={`glow-${c.key}`} d={c.d} />
                    ))}
                  </g>

                  {/* Land Fills + Hatch Pattern */}
                  <g ref={landFillGroupRef} style={{ opacity: reducedMotion ? 1 : 0 }}>
                    {GCC_COUNTRY_PATHS.map((c) => {
                      const isSA = c.key === "SA";
                      const isAE = c.key === "AE";
                      return (
                        <g key={`fill-${c.key}`}>
                          <path
                            d={c.d}
                            fill={isSA ? "url(#mac-sa-grad)" : isAE ? "#274E45" : "#1D3B36"}
                          />
                          {isSA && <path d={c.d} fill="url(#mac-land-hatch)" />}
                        </g>
                      );
                    })}
                  </g>

                  {/* Country Outlines (drawn in during intro) */}
                  <g fill="none" strokeLinejoin="round">
                    {GCC_COUNTRY_PATHS.map((c, idx) => {
                      const isSA = c.key === "SA";
                      const isAE = c.key === "AE";
                      return (
                        <path
                          key={`line-${c.key}`}
                          ref={(el) => {
                            countryOutlineRefs.current[idx] = el;
                          }}
                          data-len="1800"
                          d={c.d}
                          stroke="#CEC49E"
                          strokeOpacity={isSA || isAE ? 0.55 : 0.22}
                          strokeWidth={isSA || isAE ? 1.3 : 0.8}
                          strokeDasharray={reducedMotion ? undefined : "1800"}
                          strokeDashoffset={reducedMotion ? "0" : "1800"}
                        />
                      );
                    })}
                  </g>

                  {/* Water & Country Labels (scaled for >=12px at 1440px) */}
                  <g className="pointer-events-none" fontFamily="var(--font-ibm-plex), var(--font-ibm-plex-arabic), sans-serif">
                    <text
                      x={redSeaX}
                      y={redSeaY}
                      textAnchor="middle"
                      fill="#9DB0A9"
                      fillOpacity="0.72"
                      fontSize={16 * labelScale}
                      fontStyle="italic"
                      letterSpacing="2"
                    >
                      {copy.waterRedSea}
                    </text>
                    <text
                      x={gulfX}
                      y={gulfY}
                      textAnchor="middle"
                      fill="#9DB0A9"
                      fillOpacity="0.72"
                      fontSize={16 * labelScale}
                      fontStyle="italic"
                      letterSpacing="2"
                    >
                      {copy.waterGulf}
                    </text>
                    <text
                      x={saLabelX}
                      y={saLabelY}
                      textAnchor="middle"
                      fill="#EEE9DA"
                      fillOpacity="0.38"
                      fontSize={20 * labelScale}
                      fontWeight="700"
                      letterSpacing="3"
                    >
                      {copy.countrySA.toUpperCase()}
                    </text>
                    <text
                      x={aeLabelX}
                      y={aeLabelY}
                      textAnchor="middle"
                      fill="#EEE9DA"
                      fillOpacity="0.48"
                      fontSize={16 * labelScale}
                      fontWeight="700"
                      letterSpacing="2"
                    >
                      {copy.countryAE}
                    </text>
                  </g>

                  {/* Curved Gold Routes (shared glow filter on group) */}
                  <g fill="none" filter="url(#mac-route-glow)">
                    {routes.map((r, idx) => {
                      const highlighted = isHighlighted(r.project);
                      const isSelected = activeId === r.project.id;
                      return (
                        <path
                          key={`route-${r.project.id}`}
                          ref={(el) => {
                            routeStrokeRefs.current[idx] = el;
                          }}
                          d={r.d}
                          stroke="#C8A94A"
                          strokeWidth={isSelected ? 3 : highlighted ? 1.8 : 1.2}
                          strokeOpacity={highlighted ? (isSelected ? 1 : 0.78) : 0.22}
                          strokeDasharray={reducedMotion ? undefined : String(Math.ceil(r.approxLength))}
                          strokeDashoffset={reducedMotion ? "0" : String(Math.ceil(r.approxLength))}
                        />
                      );
                    })}
                  </g>

                  {/* Comets (bright head + fading tail) */}
                  {!reducedMotion && (
                    <g className="pointer-events-none">
                      {routes.map((r, idx) => {
                        const highlighted = isHighlighted(r.project);
                        return (
                          <g key={`comet-${r.project.id}`} style={{ opacity: highlighted ? 1 : 0.2 }}>
                            <line
                              ref={(el) => {
                                cometTailRefs.current[idx] = el;
                              }}
                              x1={fx}
                              y1={fy}
                              x2={fx}
                              y2={fy}
                              stroke="#FFF1CC"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              opacity="0"
                            />
                            <circle
                              ref={(el) => {
                                cometHeadRefs.current[idx] = el;
                              }}
                              cx={fx}
                              cy={fy}
                              r="3.2"
                              fill="#FFF1CC"
                              opacity="0"
                            />
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {/* Factory Radar Sweep + 3 Concentric Rings + Drop Pin */}
                  {!reducedMotion && !lowPower && !perfDegraded && (
                    <g ref={radarSweepRef} transform={`translate(${fx}, ${fy})`} className="pointer-events-none">
                      <path d="M 0 0 L 140 -42 A 146 146 0 0 1 140 42 Z" fill="url(#mac-sweep-grad)" />
                    </g>
                  )}
                  {!reducedMotion && (
                    <g className="pointer-events-none">
                      {[0, 1, 2].map((ri) => (
                        <circle
                          key={`ring-${ri}`}
                          ref={(el) => {
                            radarRingRefs.current[ri] = el;
                          }}
                          cx={fx}
                          cy={fy}
                          r="12"
                          fill="none"
                          stroke="#C8A94A"
                          strokeWidth="1.4"
                          strokeOpacity="0"
                        />
                      ))}
                    </g>
                  )}
                  <g
                    ref={factoryPinRef}
                    transform={`translate(${fx}, ${fy}) scale(${reducedMotion ? 1 : 0})`}
                    className="pointer-events-none"
                  >
                    <circle cx="0" cy="0" r="11" fill="#122A27" stroke="#C8A94A" strokeWidth="2.5" />
                    <circle cx="0" cy="0" r="5" fill="#C8A94A" />
                  </g>

                  {/* Thin leader line from factory pin to glass factory card */}
                  <line
                    x1={fx}
                    y1={fy}
                    x2={185}
                    y2={535}
                    stroke="#CEC49E"
                    strokeOpacity="0.45"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    className="pointer-events-none"
                  />

                  {/* 13 Interactive Project Nodes + Collision-Free Labels */}
                  <g>
                    {routes.map((r, idx) => {
                      const p = r.project;
                      const highlighted = isHighlighted(p);
                      const isActive = activeId === p.id;
                      const labelText = isRtl ? p.nameAr : p.name;

                      return (
                        <g
                          key={p.id}
                          role="button"
                          tabIndex={0}
                          aria-label={`${p.num}. ${labelText} — ${isRtl ? p.regionAr : p.regionLabel}`}
                          aria-pressed={isActive}
                          onClick={() => setSelectedId(p.id)}
                          onMouseEnter={() => setHoveredId(p.id)}
                          onMouseLeave={() => setHoveredId((cur) => (cur === p.id ? null : cur))}
                          onFocus={() => setSelectedId(p.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedId(p.id);
                            }
                          }}
                          className="cursor-pointer focus:outline-none group"
                          style={{ opacity: highlighted ? 1 : 0.25 }}
                        >
                          {/* Invisible >=44px mobile tap target */}
                          <circle cx={r.x} cy={r.y} r="48" fill="transparent" />

                          {/* Animated pop node group */}
                          <g
                            ref={(el) => {
                              nodeGroupRefs.current[idx] = el;
                            }}
                            transform={`translate(${r.x}, ${r.y}) scale(${reducedMotion ? 1 : 0})`}
                          >
                            <circle
                              cx="0"
                              cy="0"
                              r={isActive ? 15 : 11}
                              fill="none"
                              stroke="#FFF1CC"
                              strokeWidth={isActive ? 2 : 0}
                              className="group-focus-visible:stroke-2"
                            />
                            <circle
                              cx="0"
                              cy="0"
                              r={isActive ? 10 : 8.5}
                              fill="#122A27"
                              stroke="#CEC49E"
                              strokeWidth="1.5"
                            />
                            <circle cx="0" cy="0" r={isActive ? 7.8 : 6.4} fill="#C8A94A" />
                            <text
                              x="0"
                              y="3.2"
                              textAnchor="middle"
                              fill="#122A27"
                              fontSize="8.8"
                              fontWeight="800"
                              className="pointer-events-none"
                            >
                              {p.num}
                            </text>
                          </g>

                          {/* Desktop always; Tablet only when active; Mobile hidden */}
                          <g
                            ref={(el) => {
                              nodeLabelRefs.current[idx] = el;
                            }}
                            style={{ opacity: reducedMotion ? 1 : 0 }}
                            className={
                              isActive
                                ? "hidden md:block pointer-events-none"
                                : "hidden lg:block pointer-events-none"
                            }
                          >
                            {r.needsLeader && (
                              <line
                                x1={r.x}
                                y1={r.y}
                                x2={r.labelX}
                                y2={r.labelY - 3}
                                stroke="#CEC49E"
                                strokeOpacity="0.45"
                                strokeWidth="1"
                              />
                            )}
                            <text
                              x={r.labelX}
                              y={r.labelY}
                              textAnchor={r.anchor}
                              fill={isActive ? "#FFF1CC" : "#EEE9DA"}
                              stroke="#0B1F1D"
                              strokeWidth="4.5"
                              strokeLinejoin="round"
                              style={{ paintOrder: "stroke" }}
                              fontSize={15.5 * labelScale}
                              fontWeight="700"
                              fontFamily="var(--font-ibm-plex), var(--font-ibm-plex-arabic), sans-serif"
                            >
                              {labelText}
                            </text>
                          </g>
                        </g>
                      );
                    })}
                  </g>

                  {/* Soft Map Edge Vignette */}
                  <rect
                    width={MAP_VIEWBOX.width}
                    height={MAP_VIEWBOX.height}
                    fill="url(#mac-vignette)"
                    className="pointer-events-none"
                  />
                </svg>

                {/* Glass Factory Card (anchored in open Red Sea/Egypt corner, never collides) */}
                <div
                  dir={isRtl ? "rtl" : "ltr"}
                  className="hidden sm:block absolute left-3 bottom-3 max-w-[235px] bg-[#122A27]/80 backdrop-blur-md border border-[#CEC49E]/60 px-3.5 py-2.5 rounded-sm shadow-lg pointer-events-none z-10"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#C8A94A] shrink-0" />
                    <span className="font-display text-sm text-bone tracking-wide uppercase leading-none">
                      {isRtl ? FACTORY_LOCATION.nameAr : FACTORY_LOCATION.name}
                    </span>
                  </div>
                  <div className="font-tech text-[11px] text-[#CEC49E] mt-1 leading-snug">
                    {isRtl ? FACTORY_LOCATION.subtitleAr : FACTORY_LOCATION.subtitle}
                  </div>
                </div>

                {/* Active Project Glass Detail Card (with Haversine distance) */}
                {activeRoute && (
                  <div
                    dir={isRtl ? "rtl" : "ltr"}
                    className="absolute top-3 start-3 end-3 sm:end-auto sm:w-80 bg-[#122A27]/85 backdrop-blur-md border border-[#C8A94A] p-3.5 rounded-sm shadow-xl z-20 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="font-tech text-[11px] text-[#C8A94A] font-bold uppercase tracking-wider">
                        #{String(activeRoute.project.num).padStart(2, "0")} ·{" "}
                        {isRtl ? activeRoute.project.regionAr : activeRoute.project.regionLabel}
                      </div>
                      <div className="font-display text-lg text-bone leading-tight uppercase">
                        {isRtl ? activeRoute.project.nameAr : activeRoute.project.name}
                      </div>
                      <div className="font-tech text-xs text-[#C4D1CC]">
                        {isRtl ? activeRoute.project.countryAr : activeRoute.project.countryLabel} (
                        {activeRoute.project.country})
                      </div>
                      <div className="font-body text-xs text-[#CEC49E] pt-1 border-t border-carbon-border/60">
                        {copy.distanceFmt(activeRoute.haversineKmRounded)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(null);
                        setHoveredId(null);
                      }}
                      aria-label={copy.closeCard}
                      className="shrink-0 w-8 h-8 flex items-center justify-center border border-carbon-border text-bone hover:border-[#C8A94A] text-xs focus:outline-none focus:ring-2 focus:ring-[#C8A94A]"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Grouped Project Directory List */}
            {(!isCompact || mobileListOpen) && (
              <div className={`${isCompact ? "md:hidden" : "lg:col-span-4"} relative flex flex-col min-h-0`}>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label={isRtl ? "قائمة المشاريع" : "Project list"}
                  data-lenis-prevent
                  data-lenis-prevent-wheel
                  data-lenis-prevent-touch
                  className={`mac-slim-scroll space-y-4 pe-1 py-1 min-h-0 focus:outline-none focus:ring-2 focus:ring-[#C8A94A] rounded-sm ${
                    isCompact ? "" : "mac-list-mask lg:pe-2 lg:py-2 lg:absolute lg:inset-0 lg:overflow-y-auto"
                  }`}
                >
                {groupedProjects.map((group) => {
                  const isGroupOpen = selectedRegion !== "all" || Boolean(openRegions[group.key]);
                  return (
                    <div
                      key={group.key}
                      className="border border-carbon-border bg-[#122A27]/85 rounded-sm overflow-hidden"
                    >
                      {/* Mobile/Tablet Accordion Header (<1024px) */}
                      <button
                        type="button"
                        aria-expanded={isGroupOpen}
                        onClick={() =>
                          setOpenRegions((prev) => ({ ...prev, [group.key]: !isGroupOpen }))
                        }
                        className="lg:hidden w-full min-h-[44px] px-3.5 py-2 border-b border-carbon-border bg-[#1A3A36] flex items-center justify-between gap-2 text-start focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#C8A94A]"
                      >
                        <span className="font-tech text-[11px] font-bold uppercase tracking-wider text-accent-copper">
                          {isRtl ? group.labelAr : group.label}
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-[11px] text-[#C4D1CC]">
                            [{group.items.length}]
                          </span>
                          <ChevronDown
                            size={15}
                            className={`text-accent-copper transition-transform duration-200 ${
                              isGroupOpen ? "rotate-180" : ""
                            }`}
                            aria-hidden="true"
                          />
                        </span>
                      </button>

                      {/* Desktop Static Header (>=1024px) */}
                      <div className="hidden lg:flex px-3.5 py-2 border-b border-carbon-border bg-[#1A3A36] items-center justify-between">
                        <span className="font-tech text-[11px] font-bold uppercase tracking-wider text-accent-copper">
                          {isRtl ? group.labelAr : group.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#C4D1CC]">
                          [{group.items.length}]
                        </span>
                      </div>

                      <ul className={`divide-y divide-carbon-border/50 ${isGroupOpen ? "block" : "hidden lg:block"}`}>
                        {group.items.map((item) => {
                          const isActive = activeId === item.id;
                          return (
                            <li key={item.id}>
                              <button
                                ref={(el) => {
                                  listBtnRefs.current[item.id] = el;
                                }}
                                type="button"
                                onClick={() => setSelectedId(selectedId === item.id ? null : item.id)}
                                aria-pressed={isActive}
                                className={`w-full text-start px-3.5 py-2.5 min-h-[44px] flex items-center justify-between gap-3 transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#C8A94A] ${
                                  isActive
                                    ? "bg-[#C8A94A]/20 text-bone"
                                    : "hover:bg-carbon-surface/70 text-bone/90"
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center font-mono text-[11px] font-bold border ${
                                      isActive
                                        ? "bg-[#C8A94A] text-[#122A27] border-[#C8A94A]"
                                        : "bg-carbon text-accent-copper border-carbon-border"
                                    }`}
                                  >
                                    {item.num}
                                  </span>
                                  <span className="font-body text-xs sm:text-sm font-medium truncate">
                                    {isRtl ? item.nameAr : item.name}
                                  </span>
                                </div>
                                <span className="font-mono text-[11px] text-[#C4D1CC] shrink-0">
                                  {item.country}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>
            )}
          </div>

          {/* Compact Variant: Mobile Project List Toggle + Centred CTA */}
          {isCompact && (
            <div className="flex flex-col items-center gap-4 pt-2">
              <button
                type="button"
                aria-expanded={mobileListOpen}
                onClick={() => setMobileListOpen((v) => !v)}
                className="md:hidden inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] font-tech text-xs uppercase tracking-wider border border-carbon-border bg-[#122A27] text-[#CEC49E] hover:border-[#C8A94A] rounded-sm focus:outline-none focus:ring-2 focus:ring-[#C8A94A]"
              >
                <span>{mobileListOpen ? copy.hideAllMobile : copy.showAllMobile(totalProjects)}</span>
                <ChevronDown
                  size={15}
                  className={`transition-transform duration-200 ${mobileListOpen ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>
              <Link
                href={`/${locale}/about#projects`}
                className="inline-flex items-center justify-center px-7 py-3.5 min-h-[44px] bg-[#C8A94A] text-[#122A27] hover:bg-[#EEE9DA] font-tech text-xs font-bold uppercase tracking-widest rounded-sm transition-colors focus:outline-none focus:ring-2 focus:ring-[#EEE9DA]"
              >
                {copy.exploreAll}
              </Link>
            </div>
          )}

          {/* Client Footer Strip + Closing Tagline (full variant only) */}
          {!isCompact && (
            <div className="border-t border-carbon-border pt-6 flex flex-col xl:flex-row items-start xl:items-center justify-between gap-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full xl:w-auto flex-1">
                {copy.footerItems.map((label, i) => {
                  const Icon = footerIcons[i];
                  return (
                    <div
                      key={label}
                      className="flex items-center gap-3 border border-carbon-border/70 bg-[#122A27]/70 px-3.5 py-3 rounded-sm"
                    >
                      <Icon size={18} className="text-[#C8A94A] shrink-0" aria-hidden="true" />
                      <span className="font-tech text-xs text-bone leading-snug">{label}</span>
                    </div>
                  );
                })}
              </div>
              <p className="font-display italic text-xl sm:text-2xl text-[#C8A94A] tracking-wide shrink-0">
                {copy.closing}
              </p>
            </div>
          )}
        </Container>
      </div>

      <style jsx>{`
        .mac-slim-scroll::-webkit-scrollbar {
          width: 5px;
        }
        .mac-slim-scroll::-webkit-scrollbar-track {
          background: #0d201d;
        }
        .mac-slim-scroll::-webkit-scrollbar-thumb {
          background: #cec49e;
          border-radius: 3px;
        }
        .mac-slim-scroll {
          scrollbar-width: thin;
          scrollbar-color: #cec49e #0d201d;
        }
        @media (min-width: 1024px) {
          .mac-list-mask {
            -webkit-mask-image: linear-gradient(
              to bottom,
              transparent 0px,
              black 14px,
              black calc(100% - 14px),
              transparent 100%
            );
            mask-image: linear-gradient(
              to bottom,
              transparent 0px,
              black 14px,
              black calc(100% - 14px),
              transparent 100%
            );
          }
        }
      `}</style>
    </Section>
  );
}
