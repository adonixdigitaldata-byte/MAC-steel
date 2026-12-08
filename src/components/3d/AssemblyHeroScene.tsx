"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";

interface AssemblyHeroSceneProps {
  progressRef: React.MutableRefObject<number>;
  reducedMotion?: boolean;
  isMobile?: boolean;
  lowPerf?: boolean;
  onLowPerf?: () => void;
  onBloomChange?: (intensity: number) => void;
}

export const TUNE = {
  environmentIntensity: 1.0,
  exposure: 1.0,
  sheetRoughness: 0.36,
  sheetMetalness: 0.75,
  partRoughness: 0.28,
  partMetalness: 0.80,
  strip1Intensity: 3.0,
  bloomIntensity: 0.55,
  bloomThreshold: 1.0,
  keyLightIntensity: 2.0,
};

export function getHeroTune() {
  const t = { ...TUNE };
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
    const q = new URLSearchParams(window.location.search);
    const num = (k: string, cur: number) => {
      const v = q.get(k);
      if (v === null) return cur;
      const n = Number(v);
      return Number.isFinite(n) ? n : cur;
    };
    t.environmentIntensity = num("envI", t.environmentIntensity);
    t.exposure = num("exp", t.exposure);
    t.sheetRoughness = num("sheetR", t.sheetRoughness);
    t.sheetMetalness = num("sheetM", t.sheetMetalness);
    t.partRoughness = num("partR", t.partRoughness);
    t.partMetalness = num("partM", t.partMetalness);
    t.strip1Intensity = num("strip1", t.strip1Intensity);
    t.bloomIntensity = num("bloom", t.bloomIntensity);
    t.bloomThreshold = num("bloomT", t.bloomThreshold);
    t.keyLightIntensity = num("keyI", t.keyLightIntensity);
  }
  return t;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(t: number) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function cubicBezier(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, t: number, out: THREE.Vector3) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  out.set(
    uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
    uuu * p0.z + 3 * uu * t * p1.z + 3 * u * tt * p2.z + ttt * p3.z
  );
  return out;
}

/** Add a rounded-rectangle perimeter to a Shape or Path centered at (cx, cy). */
function addRoundedRect(path: THREE.Path | THREE.Shape, cx: number, cy: number, w: number, h: number, r: number, ccw = false) {
  const hw = w / 2;
  const hh = h / 2;
  if (!ccw) {
    path.moveTo(cx - hw + r, cy - hh);
    path.lineTo(cx + hw - r, cy - hh);
    path.absarc(cx + hw - r, cy - hh + r, r, -Math.PI / 2, 0, false);
    path.lineTo(cx + hw, cy + hh - r);
    path.absarc(cx + hw - r, cy + hh - r, r, 0, Math.PI / 2, false);
    path.lineTo(cx - hw + r, cy + hh);
    path.absarc(cx - hw + r, cy + hh - r, r, Math.PI / 2, Math.PI, false);
    path.lineTo(cx - hw, cy - hh + r);
    path.absarc(cx - hw + r, cy - hh + r, r, Math.PI, Math.PI * 1.5, false);
  } else {
    path.moveTo(cx - hw + r, cy - hh);
    path.absarc(cx - hw + r, cy - hh + r, r, -Math.PI / 2, -Math.PI, true);
    path.lineTo(cx - hw, cy + hh - r);
    path.absarc(cx - hw + r, cy + hh - r, r, Math.PI, Math.PI / 2, true);
    path.lineTo(cx + hw - r, cy + hh);
    path.absarc(cx + hw - r, cy + hh - r, r, Math.PI / 2, 0, true);
    path.lineTo(cx + hw, cy - hh + r);
    path.absarc(cx + hw - r, cy - hh + r, r, 0, -Math.PI / 2, true);
    path.lineTo(cx - hw + r, cy - hh);
  }
}

function createSlotPath(cx: number, cy: number, length: number, width: number): THREE.Path {
  const p = new THREE.Path();
  const r = width / 2;
  const hs = Math.max(0, length / 2 - r);
  p.moveTo(cx - hs, cy - r);
  p.absarc(cx - hs, cy, r, -Math.PI / 2, Math.PI / 2, true);
  p.lineTo(cx + hs, cy + r);
  p.absarc(cx + hs, cy, r, Math.PI / 2, -Math.PI / 2, true);
  p.lineTo(cx - hs, cy - r);
  return p;
}

function createArchSlotPath(cx: number, cy: number, outerR: number, innerR: number): THREE.Path {
  const p = new THREE.Path();
  const capR = (outerR - innerR) / 2;
  const midR = (outerR + innerR) / 2;
  p.absarc(cx - midR, cy, capR, Math.PI, 0, true);
  p.absarc(cx, cy, innerR, Math.PI, 0, true);
  p.absarc(cx + midR, cy, capR, Math.PI, 0, true);
  p.absarc(cx, cy, outerR, 0, Math.PI, false);
  return p;
}

/** Right-triangle gusset shape with right-angle at (0,0), vertical leg down (0,-h), horizontal leg right (w,0), chamfered hypotenuse corners. */
function addGussetShape(path: THREE.Path | THREE.Shape, ox: number, oy: number, w: number, h: number, c = 0.06, ccw = false) {
  if (!ccw) {
    path.moveTo(ox, oy);
    path.lineTo(ox, oy - h + c);
    path.lineTo(ox + c, oy - h);
    path.lineTo(ox + w, oy - c);
    path.lineTo(ox + w - c, oy);
    path.closePath();
  } else {
    path.moveTo(ox, oy);
    path.lineTo(ox + w - c, oy);
    path.lineTo(ox + w, oy - c);
    path.lineTo(ox + c, oy - h);
    path.lineTo(ox, oy - h + c);
    path.closePath();
  }
}

export default function AssemblyHeroScene({
  progressRef,
  reducedMotion = false,
  isMobile = false,
  lowPerf = false,
  onLowPerf,
  onBloomChange,
}: AssemblyHeroSceneProps) {
  const { camera, scene, gl } = useThree();
  const tune = useMemo(() => getHeroTune(), []);

  const sheetGroupRef = useRef<THREE.Group>(null);
  const assemblyGroupRef = useRef<THREE.Group>(null);
  const baseRef = useRef<THREE.Mesh>(null);
  const topRef = useRef<THREE.Mesh>(null);
  const gussetARef = useRef<THREE.Mesh>(null);
  const gussetBRef = useRef<THREE.Mesh>(null);
  const boltRefs = useRef<(THREE.Group | null)[]>([null, null, null, null]);

  const headRef = useRef<THREE.Group>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const beamCoreRef = useRef<THREE.Mesh>(null);
  const tipGlowRef = useRef<THREE.Mesh>(null);
  const tipLightRef = useRef<THREE.PointLight>(null);
  const weldLightRef = useRef<THREE.PointLight>(null);
  const sparksRef = useRef<THREE.InstancedMesh>(null);
  const hazeRef = useRef<THREE.InstancedMesh>(null);

  // Damped state
  const introTimeRef = useRef(0);
  const elapsedRef = useRef(0);
  const dampedPRef = useRef(0);
  const dampedHeadPos = useRef(new THREE.Vector3(-1.35, 0.9, 0.35));
  const dampedTurnY = useRef(0);
  const lastLoopIdxRef = useRef(-1);
  const pierceTimerRef = useRef(0);
  const snapFlashesRef = useRef([0, 0, 0, 0]);
  const prevArrivedRef = useRef([false, false, false, false]);
  const boltArrivedRef = useRef([false, false, false, false]);
  const cameraNudgeRef = useRef(0);

  const perfRef = useRef({ frames: 0, elapsed: 0, tripped: false });
  const mouseRef = useRef({ x: 0, y: 0 });
  const gimbalRef = useRef({ yaw: 0, pitch: 0 });
  const camPos = useRef(new THREE.Vector3(0.4, 1.5, 3.2));
  const camLook = useRef(new THREE.Vector3(0.4, 0.1, 0));

  useEffect(() => {
    if (reducedMotion || isMobile) return;
    const onMove = (e: MouseEvent) => {
      mouseRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseRef.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, [reducedMotion, isMobile]);

  // 512px procedural brushed-steel CanvasTexture + soft haze texture
  const textures = useMemo(() => {
    const makeBrushed = (contrast: number, base: number) => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = `rgb(${base},${base},${base})`;
        ctx.fillRect(0, 0, 512, 512);
        for (let y = 0; y < 512; y++) {
          const n = Math.sin(y * 1.37) * 0.5 + Math.sin(y * 4.13) * 0.5;
          const v = Math.max(0, Math.min(255, Math.round(base + n * contrast + ((y * 29) % 24) - 12)));
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(0, y, 512, 1);
        }
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        for (let i = 0; i < 420; i++) {
          const x = (i * 97) % 512;
          const y = (i * 151) % 512;
          ctx.fillRect(x, y, 36 + (i % 120), 1);
        }
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      return tex;
    };

    const brushedMap = makeBrushed(34, 196);
    const roughnessMap = makeBrushed(44, 128);

    const hazeCanvas = document.createElement("canvas");
    hazeCanvas.width = 128;
    hazeCanvas.height = 128;
    const hctx = hazeCanvas.getContext("2d");
    if (hctx) {
      const grad = hctx.createRadialGradient(64, 64, 4, 64, 64, 60);
      grad.addColorStop(0, "rgba(238, 233, 218, 0.65)");
      grad.addColorStop(0.45, "rgba(206, 196, 158, 0.25)");
      grad.addColorStop(1, "rgba(206, 196, 158, 0.0)");
      hctx.fillStyle = grad;
      hctx.fillRect(0, 0, 128, 128);
    }
    const hazeTex = new THREE.CanvasTexture(hazeCanvas);

    return { brushedMap, roughnessMap, hazeTex };
  }, []);

  // Sheet nested layout coordinates (in sheet XY, lying flat on XZ via -PI/2 X rotation):
  // Base Plate nested at (-1.15, +0.42), Top Plate at (-1.15, -0.62), Gusset A at (+0.42, +0.62), Gusset B at (+0.42, -0.35)
  const {
    sheetGeo,
    baseGeo,
    topGeo,
    gussetGeo,
    boltShaftGeo,
    boltHeadGeo,
    washerGeo,
    kerfGeo,
    slagGeo,
    precutGeo,
    cutLoops,
    totalKerfSegs,
    nestedStarts,
    explodedTargets,
    assemblyTargets,
    bezierControls,
    boltTargets,
  } = useMemo(() => {
    const T = 0.05; // extrude depth; bevelThickness 0.007 -> total thickness ~0.064
    const extrudeOpts = {
      depth: T,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.007,
      bevelSegments: 3,
      curveSegments: 24,
    };

    const sheetCenter = {
      base: new THREE.Vector2(-1.12, 0.48),
      top: new THREE.Vector2(-1.12, -0.62),
      gussetA: new THREE.Vector2(0.32, 0.92),
      gussetB: new THREE.Vector2(0.32, -0.10),
    };

    // 1. Sheet (4.2 x 2.6) with 4 nested cutout holes
    const sShape = new THREE.Shape();
    addRoundedRect(sShape, 0, 0, 4.2, 2.6, 0.08, false);
    const hBase = new THREE.Path();
    addRoundedRect(hBase, sheetCenter.base.x, sheetCenter.base.y, 1.33, 1.03, 0.11, true);
    const hTop = new THREE.Path();
    addRoundedRect(hTop, sheetCenter.top.x, sheetCenter.top.y, 1.33, 0.78, 0.11, true);
    const hGA = new THREE.Path();
    addGussetShape(hGA, sheetCenter.gussetA.x, sheetCenter.gussetA.y, 0.78, 0.83, 0.06, true);
    const hGB = new THREE.Path();
    addGussetShape(hGB, sheetCenter.gussetB.x, sheetCenter.gussetB.y, 0.78, 0.83, 0.06, true);
    sShape.holes.push(hBase, hTop, hGA, hGB);

    const sGeo = new THREE.ExtrudeGeometry(sShape, extrudeOpts);
    sGeo.translate(0, 0, -0.03);

    // 2. Base Plate (1.3 x 1.0, 4 corner holes, 1 central slot)
    const bShape = new THREE.Shape();
    addRoundedRect(bShape, 0, 0, 1.3, 1.0, 0.1, false);
    const baseHoleCoords: [number, number][] = [
      [-0.50, 0.35],
      [0.50, 0.35],
      [0.50, -0.35],
      [-0.50, -0.35],
    ];
    baseHoleCoords.forEach(([hx, hy]) => {
      const hp = new THREE.Path();
      hp.absarc(hx, hy, 0.055, 0, Math.PI * 2, true);
      bShape.holes.push(hp);
    });
    const bSlot = createSlotPath(0, 0, 0.36, 0.09);
    bShape.holes.push(bSlot);
    const bGeo = new THREE.ExtrudeGeometry(bShape, extrudeOpts);
    bGeo.translate(0, 0, -0.03);

    // 3. Top Plate (1.3 x 0.75, 2 slots + central MAC arch slot)
    const tShape = new THREE.Shape();
    addRoundedRect(tShape, 0, 0, 1.3, 0.75, 0.1, false);
    const tSlotL = createSlotPath(-0.42, 0, 0.28, 0.08);
    const tSlotR = createSlotPath(0.42, 0, 0.28, 0.08);
    const tArch = createArchSlotPath(0, -0.06, 0.19, 0.12);
    tShape.holes.push(tSlotL, tSlotR, tArch);
    const tGeo = new THREE.ExtrudeGeometry(tShape, extrudeOpts);
    tGeo.translate(0, 0, -0.03);

    // 4. Gusset (0.75 horizontal x 0.80 vertical right triangle with round hole & chamfered corners)
    const gShape = new THREE.Shape();
    addGussetShape(gShape, 0, 0, 0.75, 0.80, 0.06, false);
    const gHole = new THREE.Path();
    gHole.absarc(0.24, -0.26, 0.065, 0, Math.PI * 2, true);
    gShape.holes.push(gHole);
    const gGeo = new THREE.ExtrudeGeometry(gShape, extrudeOpts);
    gGeo.translate(0, 0, -0.03);

    // 5. Bolts (shaft + hex head + washer)
    const bShaftGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.16, 12);
    bShaftGeo.rotateX(Math.PI / 2);
    const bHeadGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.045, 6);
    bHeadGeo.rotateX(Math.PI / 2);
    const wGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.014, 16);
    wGeo.rotateX(Math.PI / 2);

    // 6. Ordered laser cut loops in sheet-group space (flat on XZ: (x, y) -> (x, 0.035, -y))
    const loops: THREE.Vector2[][] = [];
    // Internal holes/slots first
    baseHoleCoords.forEach(([hx, hy]) => {
      const p = new THREE.Path();
      p.absarc(sheetCenter.base.x + hx, sheetCenter.base.y + hy, 0.055, 0, Math.PI * 2, false);
      loops.push(p.getSpacedPoints(20));
    });
    loops.push(createSlotPath(sheetCenter.base.x, sheetCenter.base.y, 0.36, 0.09).getSpacedPoints(24));
    loops.push(createSlotPath(sheetCenter.top.x - 0.42, sheetCenter.top.y, 0.28, 0.08).getSpacedPoints(20));
    loops.push(createSlotPath(sheetCenter.top.x + 0.42, sheetCenter.top.y, 0.28, 0.08).getSpacedPoints(20));
    loops.push(createArchSlotPath(sheetCenter.top.x, sheetCenter.top.y - 0.06, 0.19, 0.12).getSpacedPoints(32));
    const pGAH = new THREE.Path();
    pGAH.absarc(sheetCenter.gussetA.x + 0.24, sheetCenter.gussetA.y - 0.26, 0.065, 0, Math.PI * 2, false);
    loops.push(pGAH.getSpacedPoints(20));
    const pGBH = new THREE.Path();
    pGBH.absarc(sheetCenter.gussetB.x + 0.24, sheetCenter.gussetB.y - 0.26, 0.065, 0, Math.PI * 2, false);
    loops.push(pGBH.getSpacedPoints(20));

    // Outer profiles next
    const oBase = new THREE.Path();
    addRoundedRect(oBase, sheetCenter.base.x, sheetCenter.base.y, 1.3, 1.0, 0.1, false);
    loops.push(oBase.getSpacedPoints(64));

    const oTop = new THREE.Path();
    addRoundedRect(oTop, sheetCenter.top.x, sheetCenter.top.y, 1.3, 0.75, 0.1, false);
    loops.push(oTop.getSpacedPoints(56));

    const oGA = new THREE.Path();
    addGussetShape(oGA, sheetCenter.gussetA.x, sheetCenter.gussetA.y, 0.75, 0.80, 0.06, false);
    loops.push(oGA.getSpacedPoints(48));

    const oGB = new THREE.Path();
    addGussetShape(oGB, sheetCenter.gussetB.x, sheetCenter.gussetB.y, 0.75, 0.80, 0.06, false);
    loops.push(oGB.getSpacedPoints(48));

    const segPos: number[] = [];
    const slagPos: number[] = [];
    let segCount = 0;
    for (const lp of loops) {
      for (let i = 0; i < lp.length - 1; i++) {
        const a = lp[i];
        const b = lp[i + 1];
        segPos.push(a.x, 0.036, -a.y, b.x, 0.036, -b.y);
        slagPos.push(a.x, 0.034, -a.y, b.x, 0.034, -b.y);
        segCount++;
      }
    }

    const kGeo = new THREE.BufferGeometry();
    kGeo.setAttribute("position", new THREE.Float32BufferAttribute(segPos, 3));
    kGeo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(segPos.length), 3));
    kGeo.setDrawRange(0, 0);

    const slGeo = new THREE.BufferGeometry();
    slGeo.setAttribute("position", new THREE.Float32BufferAttribute(slagPos, 3));
    slGeo.setDrawRange(0, 0);

    const pcGeo = new THREE.BufferGeometry();
    pcGeo.setAttribute("position", new THREE.Float32BufferAttribute(slagPos, 3));

    // Transforms: nested (flat on table) -> exploded (floating) -> assembled (exact edge-to-edge L-bracket)
    const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const nStarts = [
      { pos: new THREE.Vector3(sheetCenter.base.x, 0, -sheetCenter.base.y), quat: flatQ.clone() },
      { pos: new THREE.Vector3(sheetCenter.top.x, 0, -sheetCenter.top.y), quat: flatQ.clone() },
      { pos: new THREE.Vector3(sheetCenter.gussetA.x, 0, -sheetCenter.gussetA.y), quat: flatQ.clone() },
      { pos: new THREE.Vector3(sheetCenter.gussetB.x, 0, -sheetCenter.gussetB.y), quat: flatQ.clone() },
    ];

    const eTargets = [
      { pos: new THREE.Vector3(-0.95, 0.72, -0.45), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0.25, 0.12)) },
      { pos: new THREE.Vector3(-0.35, 1.38, 0.65), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.1, -0.2, 0.15)) },
      { pos: new THREE.Vector3(0.68, 0.85, -0.35), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, -0.7, 0.2)) },
      { pos: new THREE.Vector3(0.95, 0.62, 0.55), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.4, -1.1, -0.15)) },
    ];

    // Exact assembly transforms (Base Plate Z:[-0.06, 0], Y:[0,1]; Top Plate Y:[1.00,1.06], Z:[0,0.75]; Gussets X:±0.42, Y:[0.20,1.00], Z:[0,0.75])
    const aTargets = [
      { pos: new THREE.Vector3(0, 0.50, -0.03), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)) },
      { pos: new THREE.Vector3(0, 1.03, 0.375), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)) },
      { pos: new THREE.Vector3(-0.42, 1.00, 0.0), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0)) },
      { pos: new THREE.Vector3(0.42, 1.00, 0.0), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0)) },
    ];

    // Bezier control points for curved flight from exploded -> assembled
    const bCtrls = [
      { c1: new THREE.Vector3(-0.9, 1.3, -0.1), c2: new THREE.Vector3(-0.3, 0.9, -0.15) },
      { c1: new THREE.Vector3(-0.3, 2.0, 0.9), c2: new THREE.Vector3(0.0, 1.55, 0.55) },
      { c1: new THREE.Vector3(0.2, 1.5, 0.3), c2: new THREE.Vector3(-0.45, 1.25, 0.25) },
      { c1: new THREE.Vector3(1.1, 1.4, 0.8), c2: new THREE.Vector3(0.55, 1.25, 0.25) },
    ];

    const bTargets = baseHoleCoords.map(([hx, hy]) => new THREE.Vector3(hx, 0.50 + hy, 0.02));

    return {
      sheetGeo: sGeo,
      baseGeo: bGeo,
      topGeo: tGeo,
      gussetGeo: gGeo,
      boltShaftGeo: bShaftGeo,
      boltHeadGeo: bHeadGeo,
      washerGeo: wGeo,
      kerfGeo: kGeo,
      slagGeo: slGeo,
      precutGeo: pcGeo,
      cutLoops: loops,
      totalKerfSegs: segCount,
      nestedStarts: nStarts,
      explodedTargets: eTargets,
      assemblyTargets: aTargets,
      bezierControls: bCtrls,
      boltTargets: bTargets,
    };
  }, []);

  // Standard materials only (no custom shaders, no onBeforeCompile)
  const materials = useMemo(() => {
    const sheetMat = new THREE.MeshStandardMaterial({
      color: "#7E868A",
      map: textures.brushedMap,
      roughnessMap: textures.roughnessMap,
      metalness: tune.sheetMetalness,
      roughness: tune.sheetRoughness,
      transparent: true,
      opacity: 1,
    });

    const partMats = [0, 1, 2, 3].map(
      () =>
        new THREE.MeshStandardMaterial({
          color: "#A8AEB1",
          map: textures.brushedMap,
          roughnessMap: textures.roughnessMap,
          metalness: tune.partMetalness,
          roughness: tune.partRoughness,
          emissive: new THREE.Color("#C8A94A"),
          emissiveIntensity: 0,
        })
    );

    const boltMat = new THREE.MeshStandardMaterial({
      color: "#C9D0D3",
      metalness: 0.85,
      roughness: 0.25,
      emissive: new THREE.Color("#C8A94A"),
      emissiveIntensity: 0,
    });

    const kerfMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
    });

    const slagMat = new THREE.LineBasicMaterial({
      color: "#101A18",
      transparent: true,
      opacity: 0.85,
    });

    const precutAoMat = new THREE.LineBasicMaterial({
      color: "#0E1816",
      transparent: true,
      opacity: 0.55,
    });

    const precutRimMat = new THREE.LineBasicMaterial({
      color: "#DCE3E6",
      transparent: true,
      opacity: 0.38,
    });

    const sparkMat = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const hazeMat = new THREE.MeshBasicMaterial({
      map: textures.hazeTex,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { sheetMat, partMats, boltMat, kerfMat, slagMat, precutAoMat, precutRimMat, sparkMat, hazeMat };
  }, [textures]);

  const MAX_SPARKS = isMobile ? 50 : 150;
  const MAX_HAZE = 20;

  const pools = useMemo(() => {
    return {
      sPos: new Float32Array(MAX_SPARKS * 3),
      sVel: new Float32Array(MAX_SPARKS * 3),
      sLife: new Float32Array(MAX_SPARKS),
      sMax: new Float32Array(MAX_SPARKS),
      sCursor: 0,
      hPos: new Float32Array(MAX_HAZE * 3),
      hVel: new Float32Array(MAX_HAZE * 3),
      hLife: new Float32Array(MAX_HAZE),
      hMax: new Float32Array(MAX_HAZE),
      hCursor: 0,
      hSpawn: 0,
      dummy: new THREE.Object3D(),
      dir: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      quat: new THREE.Quaternion(),
      tmpPos: new THREE.Vector3(),
      tmpCamPos: new THREE.Vector3(),
      tmpLook: new THREE.Vector3(),
      coolCol: new THREE.Color("#2A2C2A"),
      midCol: new THREE.Color("#C8A94A"),
      hotCol: new THREE.Color("#FFF1CC"),
      sparkMid: new THREE.Color("#E57C23"),
      sparkDead: new THREE.Color("#2B180E"),
      tmpCol: new THREE.Color(),
    };
  }, [MAX_SPARKS]);

  const sparkGeo = useMemo(() => new THREE.PlaneGeometry(0.012, 0.085), []);
  const hazeGeo = useMemo(() => new THREE.PlaneGeometry(0.26, 0.26), []);

  useEffect(() => {
    return () => {
      textures.brushedMap.dispose();
      textures.roughnessMap.dispose();
      textures.hazeTex.dispose();
      sheetGeo.dispose();
      baseGeo.dispose();
      topGeo.dispose();
      gussetGeo.dispose();
      boltShaftGeo.dispose();
      boltHeadGeo.dispose();
      washerGeo.dispose();
      kerfGeo.dispose();
      slagGeo.dispose();
      precutGeo.dispose();
      sparkGeo.dispose();
      hazeGeo.dispose();
      materials.sheetMat.dispose();
      materials.partMats.forEach((m) => m.dispose());
      materials.boltMat.dispose();
      materials.kerfMat.dispose();
      materials.slagMat.dispose();
      materials.precutAoMat.dispose();
      materials.precutRimMat.dispose();
      materials.sparkMat.dispose();
      materials.hazeMat.dispose();
    };
  }, [
    textures,
    sheetGeo,
    baseGeo,
    topGeo,
    gussetGeo,
    boltShaftGeo,
    boltHeadGeo,
    washerGeo,
    kerfGeo,
    slagGeo,
    precutGeo,
    sparkGeo,
    hazeGeo,
    materials,
  ]);

  const pivotX = isMobile ? 0 : 1.05;

  // Ensure scene.environmentIntensity and exposure are applied once on mount
  useEffect(() => {
    scene.environmentIntensity = tune.environmentIntensity;
    gl.toneMappingExposure = tune.exposure;
    const raf = requestAnimationFrame(() => {
      const lights: Array<{ type: string; intensity: number; position: number[] }> = [];
      scene.traverse((obj) => {
        if ((obj as THREE.Light).isLight) {
          const l = obj as THREE.Light;
          lights.push({
            type: l.type,
            intensity: Number(l.intensity.toFixed(2)),
            position: l.position.toArray().map((v) => Number(v.toFixed(2))),
          });
        }
      });
      console.info("[AssemblyHeroScene] Runtime Lighting Diagnostics:", {
        hasEnvironment: Boolean(scene.environment),
        environmentIntensity: scene.environmentIntensity,
        toneMappingExposure: gl.toneMappingExposure,
        tune,
        lights,
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [scene, gl, tune]);

  const spawnSparks = (x: number, y: number, z: number, count: number, boost = 1) => {
    const cap = lowPerf ? Math.floor(MAX_SPARKS / 2) : MAX_SPARKS;
    for (let e = 0; e < count; e++) {
      const idx = pools.sCursor;
      pools.sCursor = (pools.sCursor + 1) % cap;
      pools.sPos[idx * 3] = x;
      pools.sPos[idx * 3 + 1] = y;
      pools.sPos[idx * 3 + 2] = z;
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.7 + Math.random() * 2.1) * boost;
      pools.sVel[idx * 3] = Math.cos(ang) * spd;
      pools.sVel[idx * 3 + 1] = (0.9 + Math.random() * 2.2) * boost;
      pools.sVel[idx * 3 + 2] = Math.sin(ang) * spd;
      const l = 0.4 + Math.random() * 0.45;
      pools.sLife[idx] = l;
      pools.sMax[idx] = l;
    }
  };

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    elapsedRef.current += dt;

    // Performance Guard (< 45 FPS for 2s -> step down once)
    if (!perfRef.current.tripped && onLowPerf) {
      perfRef.current.frames += 1;
      perfRef.current.elapsed += rawDelta;
      if (perfRef.current.elapsed >= 2.0) {
        if (perfRef.current.frames / perfRef.current.elapsed < 45) {
          perfRef.current.tripped = true;
          onLowPerf();
        }
        perfRef.current.frames = 0;
        perfRef.current.elapsed = 0;
      }
    }

    // 3s intro (0 -> 0.12) + smooth damped scroll
    introTimeRef.current = Math.min(3.0, introTimeRef.current + dt);
    const introP = smoothstep(introTimeRef.current / 3.0) * 0.12;
    const targetP = Math.max(progressRef.current, introP);
    dampedPRef.current = THREE.MathUtils.damp(dampedPRef.current, targetP, 5.5, dt);
    const p = dampedPRef.current;

    // --- PHASE 1: CUTTING (p 0.00 - 0.38) ---
    let activeSegs = 0;
    let tipX = cutLoops[0][0].x;
    let tipZ = -cutLoops[0][0].y;
    let isCutting = false;
    let activeLoopIdx = -1;

    if (p < 0.02) {
      isCutting = false;
    } else if (p < 0.38) {
      isCutting = true;
      const cutT = (p - 0.02) / 0.36;
      const nLoops = cutLoops.length;
      const scaled = cutT * nLoops;
      activeLoopIdx = Math.min(nLoops - 1, Math.floor(scaled));
      const loopFrac = smoothstep(scaled - activeLoopIdx);

      for (let i = 0; i < activeLoopIdx; i++) activeSegs += cutLoops[i].length - 1;
      const lp = cutLoops[activeLoopIdx];
      const segs = lp.length - 1;
      const drawn = Math.min(segs, Math.floor(loopFrac * segs));
      activeSegs += drawn;

      const ptIdx = Math.min(segs - 1, drawn);
      const frac = loopFrac * segs - drawn;
      const a = lp[ptIdx];
      const b = lp[Math.min(lp.length - 1, ptIdx + 1)];
      tipX = lerp(a.x, b.x, frac);
      tipZ = -lerp(a.y, b.y, frac);
    } else {
      activeSegs = totalKerfSegs;
    }

    if (isCutting && activeLoopIdx !== lastLoopIdxRef.current) {
      lastLoopIdxRef.current = activeLoopIdx;
      pierceTimerRef.current = 0.12;
    }
    if (pierceTimerRef.current > 0) pierceTimerRef.current = Math.max(0, pierceTimerRef.current - dt);
    const isPiercing = isCutting && pierceTimerRef.current > 0;

    // Retract laser head in Phase 2 (p 0.38 - 0.48)
    const retractT = p > 0.38 ? smoothstep((p - 0.38) / 0.10) : 0;
    const headOpacity = 1 - retractT;
    dampedHeadPos.current.x = THREE.MathUtils.damp(dampedHeadPos.current.x, tipX + retractT * 0.6, 16, dt);
    dampedHeadPos.current.y = THREE.MathUtils.damp(dampedHeadPos.current.y, 0.88 + retractT * 1.4, 12, dt);
    dampedHeadPos.current.z = THREE.MathUtils.damp(dampedHeadPos.current.z, tipZ - retractT * 0.4, 16, dt);

    if (headRef.current) {
      headRef.current.position.copy(dampedHeadPos.current);
      headRef.current.visible = headOpacity > 0.02;
    }
    if (beamRef.current && beamCoreRef.current) {
      (beamRef.current.material as THREE.MeshBasicMaterial).opacity = (isCutting ? 0.42 : 0.15) * headOpacity;
      (beamCoreRef.current.material as THREE.MeshBasicMaterial).opacity = (isCutting ? 0.95 : 0.3) * headOpacity;
    }
    if (tipGlowRef.current) {
      tipGlowRef.current.position.set(dampedHeadPos.current.x, 0.04, dampedHeadPos.current.z);
      tipGlowRef.current.visible = isCutting || p < 0.02;
    }
    if (tipLightRef.current) {
      tipLightRef.current.position.set(dampedHeadPos.current.x, 0.18, dampedHeadPos.current.z);
      const flicker = 3.8 + Math.sin(elapsedRef.current * 38.0) * 0.75;
      tipLightRef.current.intensity = isCutting ? (isPiercing ? 4.8 : flicker) : 0.65 * headOpacity;
    }

    // Update kerf + slag lines (fade out with sheet in Phase 2)
    const sheetFade = p > 0.46 ? 1 - smoothstep((p - 0.46) / 0.12) : 1;
    materials.sheetMat.opacity = sheetFade;
    materials.kerfMat.opacity = 0.96 * sheetFade;
    materials.slagMat.opacity = 0.85 * sheetFade;
    materials.precutAoMat.opacity = 0.55 * sheetFade;
    materials.precutRimMat.opacity = 0.38 * sheetFade;
    if (sheetGroupRef.current) {
      const slide = p > 0.46 ? smoothstep((p - 0.46) / 0.12) : 0;
      sheetGroupRef.current.position.set(-slide * 1.6, 0, -slide * 1.1);
      sheetGroupRef.current.visible = sheetFade > 0.01;
    }

    kerfGeo.setDrawRange(0, activeSegs * 2);
    slagGeo.setDrawRange(0, activeSegs * 2);
    const colAttr = kerfGeo.getAttribute("color") as THREE.BufferAttribute;
    const hotWindow = 24;
    for (let s = 0; s < activeSegs; s++) {
      const dist = activeSegs - 1 - s;
      if (dist < hotWindow && isCutting) {
        const heat = 1 - dist / hotWindow;
        if (heat > 0.65) pools.tmpCol.lerpColors(pools.midCol, pools.hotCol, (heat - 0.65) / 0.35);
        else pools.tmpCol.lerpColors(pools.coolCol, pools.midCol, heat / 0.65);
      } else {
        pools.tmpCol.copy(pools.coolCol);
      }
      const v0 = s * 2;
      colAttr.setXYZ(v0, pools.tmpCol.r, pools.tmpCol.g, pools.tmpCol.b);
      colAttr.setXYZ(v0 + 1, pools.tmpCol.r, pools.tmpCol.g, pools.tmpCol.b);
    }
    colAttr.needsUpdate = true;

    // --- PHASE 2 (RELEASE 0.38-0.58) & PHASE 3 (ASSEMBLY 0.58-0.88) ---
    const partRefs = [baseRef.current, topRef.current, gussetARef.current, gussetBRef.current];
    let maxFlash = 0;

    for (let i = 0; i < 4; i++) {
      const mesh = partRefs[i];
      if (!mesh) continue;

      const relStart = 0.38 + i * 0.03;
      const relT = p > relStart ? smoothstep((p - relStart) / 0.11) : 0;

      const asmStart = 0.58 + i * 0.06;
      const asmT = p > asmStart ? smoothstep((p - asmStart) / 0.10) : 0;

      if (p <= 0.38) {
        mesh.position.copy(nestedStarts[i].pos);
        mesh.quaternion.copy(nestedStarts[i].quat);
        mesh.scale.setScalar(1);
        prevArrivedRef.current[i] = false;
      } else if (p < 0.58) {
        // Release: lift +0.25 with settle bounce -> float to exploded target
        const lift = Math.sin(Math.min(1, relT * 1.4) * Math.PI) * 0.18 + Math.sin(elapsedRef.current * 1.4 + i) * 0.04 * relT;
        mesh.position.lerpVectors(nestedStarts[i].pos, explodedTargets[i].pos, relT);
        mesh.position.y += lift;
        mesh.quaternion.slerpQuaternions(nestedStarts[i].quat, explodedTargets[i].quat, relT);
        mesh.scale.setScalar(1);
        prevArrivedRef.current[i] = false;
      } else {
        // Curved Bezier flight from exploded -> exact assembly transform
        cubicBezier(
          explodedTargets[i].pos,
          bezierControls[i].c1,
          bezierControls[i].c2,
          assemblyTargets[i].pos,
          asmT,
          pools.tmpPos
        );
        mesh.position.copy(pools.tmpPos);
        mesh.quaternion.slerpQuaternions(explodedTargets[i].quat, assemblyTargets[i].quat, asmT);

        // Snap & weld flash on arrival
        if (asmT >= 0.99 && !prevArrivedRef.current[i]) {
          prevArrivedRef.current[i] = true;
          snapFlashesRef.current[i] = 1.0;
          cameraNudgeRef.current = 0.04;
          spawnSparks(assemblyTargets[i].pos.x, assemblyTargets[i].pos.y, assemblyTargets[i].pos.z, isMobile ? 8 : 18, 1.25);
        } else if (asmT < 0.95) {
          prevArrivedRef.current[i] = false;
        }

        // Short squash/overshoot (~4%) right after arrival
        const bounce = snapFlashesRef.current[i] > 0.1 ? 1 + Math.sin(snapFlashesRef.current[i] * Math.PI) * 0.04 : 1;
        mesh.scale.setScalar(bounce);
      }

      snapFlashesRef.current[i] = THREE.MathUtils.damp(snapFlashesRef.current[i], 0, 7.0, dt);
      const edgeGlow = p > 0.38 && p < 0.58 ? 0.12 * relT : 0;
      const warmSeam = p > 0.88 ? Math.max(0, 0.15 * (1 - (p - 0.88) / 0.10)) : 0;
      materials.partMats[i].emissiveIntensity = snapFlashesRef.current[i] * 1.4 + edgeGlow + warmSeam;
      maxFlash = Math.max(maxFlash, snapFlashesRef.current[i]);
    }

    // 4 Bolts descend & screw into base plate holes (p 0.80 - 0.88)
    let boltGlow = 0;
    for (let b = 0; b < 4; b++) {
      const bg = boltRefs.current[b];
      if (!bg) continue;
      const bStart = 0.80 + b * 0.015;
      const bt = p > bStart ? smoothstep((p - bStart) / 0.045) : 0;
      bg.visible = p > 0.78;
      const tgt = boltTargets[b];
      bg.position.set(tgt.x, lerp(tgt.y + 0.95, tgt.y, bt), lerp(tgt.z + 0.45, tgt.z, bt));
      bg.rotation.z = bt * Math.PI * 4;
      if (bt >= 0.99 && !boltArrivedRef.current[b]) {
        boltArrivedRef.current[b] = true;
        boltGlow = 0.8;
        spawnSparks(tgt.x, tgt.y, tgt.z, 6, 0.7);
      } else if (bt < 0.95) {
        boltArrivedRef.current[b] = false;
      }
    }
    materials.boltMat.emissiveIntensity = THREE.MathUtils.damp(materials.boltMat.emissiveIntensity, boltGlow, 10, dt);

    if (weldLightRef.current) {
      weldLightRef.current.intensity = maxFlash * 3.5;
    }

    // Phase 4 (0.88 - 1.00): Turntable rotation & bloom ease down
    const targetTurn = p > 0.88 ? ((p - 0.88) / 0.12) * 0.45 + Math.sin(elapsedRef.current * 0.35) * 0.1 : 0;
    dampedTurnY.current = THREE.MathUtils.damp(dampedTurnY.current, targetTurn, 4.5, dt);
    if (assemblyGroupRef.current) {
      assemblyGroupRef.current.rotation.y = dampedTurnY.current;
    }
    if (onBloomChange) {
      const baseBloom = tune.bloomIntensity;
      const releasePulse = p > 0.54 && p < 0.60 ? baseBloom + 0.14 : baseBloom;
      const bInt = p > 0.88 ? lerp(releasePulse, Math.min(0.28, baseBloom * 0.5), (p - 0.88) / 0.12) : Math.max(releasePulse, maxFlash * 0.75);
      onBloomChange(bInt);
    }

    // Sparks emission during cutting + update pool
    if (isCutting) {
      spawnSparks(dampedHeadPos.current.x, 0.04, dampedHeadPos.current.z, isPiercing ? (isMobile ? 4 : 8) : isMobile ? 1 : 3, isPiercing ? 1.2 : 0.95);
    }
    const activeCap = lowPerf ? Math.floor(MAX_SPARKS / 2) : MAX_SPARKS;
    if (sparksRef.current) {
      for (let i = 0; i < MAX_SPARKS; i++) {
        if (i < activeCap && pools.sLife[i] > 0) {
          pools.sLife[i] -= dt;
          pools.sVel[i * 3 + 1] -= 6.5 * dt;
          pools.sPos[i * 3] += pools.sVel[i * 3] * dt;
          pools.sPos[i * 3 + 1] += pools.sVel[i * 3 + 1] * dt;
          pools.sPos[i * 3 + 2] += pools.sVel[i * 3 + 2] * dt;
          if (pools.sPos[i * 3 + 1] < 0.03) {
            pools.sPos[i * 3 + 1] = 0.03;
            pools.sVel[i * 3 + 1] *= -0.35;
          }
          const t = Math.max(0, pools.sLife[i] / pools.sMax[i]);
          pools.dir.set(pools.sVel[i * 3], pools.sVel[i * 3 + 1], pools.sVel[i * 3 + 2]);
          const spd = pools.dir.length();
          if (spd > 0.001) {
            pools.dir.divideScalar(spd);
            pools.quat.setFromUnitVectors(pools.up, pools.dir);
          }
          pools.dummy.position.set(pools.sPos[i * 3], pools.sPos[i * 3 + 1], pools.sPos[i * 3 + 2]);
          pools.dummy.quaternion.copy(pools.quat);
          pools.dummy.scale.set(t, t * (0.7 + spd * 0.45), t);
          pools.dummy.updateMatrix();
          sparksRef.current.setMatrixAt(i, pools.dummy.matrix);
          if (t > 0.65) pools.tmpCol.lerpColors(pools.sparkMid, pools.hotCol, (t - 0.65) / 0.35);
          else pools.tmpCol.lerpColors(pools.sparkDead, pools.sparkMid, t / 0.65);
          sparksRef.current.setColorAt(i, pools.tmpCol);
        } else {
          pools.dummy.position.set(0, -20, 0);
          pools.dummy.scale.setScalar(0.0001);
          pools.dummy.updateMatrix();
          sparksRef.current.setMatrixAt(i, pools.dummy.matrix);
        }
      }
      sparksRef.current.instanceMatrix.needsUpdate = true;
      if (sparksRef.current.instanceColor) sparksRef.current.instanceColor.needsUpdate = true;
    }

    // Haze billboards
    if (hazeRef.current) {
      hazeRef.current.visible = !lowPerf;
      if (!lowPerf) {
        if (isCutting) {
          pools.hSpawn += dt;
          if (pools.hSpawn >= 0.09) {
            pools.hSpawn = 0;
            const hi = pools.hCursor;
            pools.hCursor = (pools.hCursor + 1) % MAX_HAZE;
            pools.hPos[hi * 3] = dampedHeadPos.current.x;
            pools.hPos[hi * 3 + 1] = 0.08;
            pools.hPos[hi * 3 + 2] = dampedHeadPos.current.z;
            pools.hVel[hi * 3] = (Math.random() - 0.5) * 0.12;
            pools.hVel[hi * 3 + 1] = 0.22 + Math.random() * 0.18;
            pools.hVel[hi * 3 + 2] = (Math.random() - 0.5) * 0.12;
            const hl = 1.4 + Math.random();
            pools.hLife[hi] = hl;
            pools.hMax[hi] = hl;
          }
        }
        for (let i = 0; i < MAX_HAZE; i++) {
          if (pools.hLife[i] > 0) {
            pools.hLife[i] -= dt;
            pools.hPos[i * 3] += pools.hVel[i * 3] * dt;
            pools.hPos[i * 3 + 1] += pools.hVel[i * 3 + 1] * dt;
            pools.hPos[i * 3 + 2] += pools.hVel[i * 3 + 2] * dt;
            const age = 1 - Math.max(0, pools.hLife[i] / pools.hMax[i]);
            pools.dummy.position.set(pools.hPos[i * 3], pools.hPos[i * 3 + 1], pools.hPos[i * 3 + 2]);
            pools.dummy.quaternion.copy(camera.quaternion);
            pools.dummy.scale.setScalar(Math.max(0.001, (0.5 + age * 1.6) * Math.sin(age * Math.PI)));
          } else {
            pools.dummy.position.set(0, -20, 0);
            pools.dummy.scale.setScalar(0.0001);
          }
          pools.dummy.updateMatrix();
          hazeRef.current.setMatrixAt(i, pools.dummy.matrix);
        }
        hazeRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    // Keyframed damped camera trajectory across all 4 phases + tiny nudge + mouse parallax
    if (!reducedMotion && !isMobile) {
      gimbalRef.current.yaw = THREE.MathUtils.damp(gimbalRef.current.yaw, mouseRef.current.x * 0.035, 5, dt);
      gimbalRef.current.pitch = THREE.MathUtils.damp(gimbalRef.current.pitch, -mouseRef.current.y * 0.02, 5, dt);
    }
    cameraNudgeRef.current = THREE.MathUtils.damp(cameraNudgeRef.current, 0, 10, dt);

    if (p < 0.38) {
      const t = smoothstep(p / 0.38);
      pools.tmpCamPos.set(lerp(0.0, 0.7, t), lerp(1.35, 2.8, t), lerp(2.8, 4.7, t));
      pools.tmpLook.set(lerp(-0.4, pivotX * 0.55, t), 0.1, 0);
    } else if (p < 0.58) {
      const t = smoothstep((p - 0.38) / 0.20);
      pools.tmpCamPos.set(lerp(0.7, 1.35, t), lerp(2.8, 2.0, t), lerp(4.7, 4.2, t));
      pools.tmpLook.set(pivotX * 0.55, lerp(0.1, 0.75, t), 0.1);
    } else if (p < 0.88) {
      const t = smoothstep((p - 0.58) / 0.30);
      pools.tmpCamPos.set(lerp(1.35, 1.65, t), lerp(2.0, 1.45, t), lerp(4.2, 3.25, t));
      pools.tmpLook.set(pivotX * 0.55, lerp(0.75, 0.65, t), 0.2);
    } else {
      const t = smoothstep((p - 0.88) / 0.12);
      pools.tmpCamPos.set(lerp(1.65, 1.45, t), lerp(1.45, 1.35, t), lerp(3.25, 3.1, t));
      pools.tmpLook.set(pivotX * 0.45, 0.62, 0.2);
    }

    pools.tmpCamPos.x += gimbalRef.current.yaw * 1.4;
    pools.tmpCamPos.y += gimbalRef.current.pitch * 0.9 + cameraNudgeRef.current;

    camPos.current.x = THREE.MathUtils.damp(camPos.current.x, pools.tmpCamPos.x, 4.8, dt);
    camPos.current.y = THREE.MathUtils.damp(camPos.current.y, pools.tmpCamPos.y, 4.8, dt);
    camPos.current.z = THREE.MathUtils.damp(camPos.current.z, pools.tmpCamPos.z, 4.8, dt);
    camLook.current.x = THREE.MathUtils.damp(camLook.current.x, pools.tmpLook.x, 4.8, dt);
    camLook.current.y = THREE.MathUtils.damp(camLook.current.y, pools.tmpLook.y, 4.8, dt);
    camLook.current.z = THREE.MathUtils.damp(camLook.current.z, pools.tmpLook.z, 4.8, dt);

    camera.position.copy(camPos.current);
    camera.lookAt(camLook.current);
  });

  return (
    <>
      <fog attach="fog" args={["#17352F", 18, 52]} />
      <hemisphereLight args={["#F5F0E3", "#1F4A43", 0.5]} />
      {/* Warm grazing key light for brushed grain & bevel highlights */}
      <directionalLight position={[5.5, 4.2, 4.5]} intensity={tune.keyLightIntensity} color="#FFE9C4" castShadow={!isMobile} shadow-mapSize={[1024, 1024]} />
      {/* Cool rim light from behind */}
      <directionalLight position={[-4.5, 3.8, -4.5]} intensity={1.2} color="#9FD3C7" />
      {/* Gentle overhead spot light for centre-bright sheet gradient */}
      <spotLight position={[pivotX, 6.2, 0.4]} angle={0.65} penumbra={0.95} intensity={8} distance={16} decay={1.6} color="#FFF6E5" />
      <pointLight ref={weldLightRef} position={[pivotX, 0.9, 0.4]} color="#FFF1CC" intensity={0} distance={5} decay={2} />

      {/* Controlled narrow-strip Lightformer Environment for gradient reflections */}
      <Environment background={false} resolution={256} frames={1} environmentIntensity={tune.environmentIntensity}>
        {/* Dark neutral base so unlit reflection directions stay dark */}
        <color attach="background" args={["#0B1412"]} />
        {/* Very dim ambient ring */}
        <Lightformer form="ring" intensity={0.3} color="#1F4A43" scale={36} position={[0, -5, 0]} rotation={[-Math.PI / 2, 0, 0]} />
        {/* 1. Long thin overhead strip positioned in camera reflection zone (z -10..-16, y +6..+9) */}
        <Lightformer form="rect" intensity={tune.strip1Intensity} color="#FFF8EB" scale={[30, 2.5, 1]} position={[1.2, 7.5, -13]} target={[1.0, 0, 0]} />
        {/* 2. Medium cooler strip offset left */}
        <Lightformer form="rect" intensity={1.5} color="#9FD3C7" scale={[12, 3.5, 1]} position={[-9, 5.5, -7]} target={[0, 0, 0]} />
        {/* 3. Small warm accent right */}
        <Lightformer form="rect" intensity={1.5} color="#FFE9C4" scale={[6, 3, 1]} position={[10, 4.5, 2]} target={[1.0, 0, 0]} />
      </Environment>

      {/* Lighter, slightly reflective deep-green work table + more visible beige grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#1F4A43" roughness={0.5} metalness={0.18} envMapIntensity={0.9} />
      </mesh>
      <gridHelper args={[16, 32, "#CEC49E", "#35685E"]} position={[pivotX, -0.035, 0]} />

      <ContactShadows position={[pivotX, -0.025, 0]} opacity={0.52} scale={10} blur={2.2} far={2.6} resolution={isMobile ? 128 : 256} color="#091815" />

      {/* Center-right assembly group */}
      <group position={[pivotX, 0, 0]}>
        {/* Leftover Sheet + Subtle Pre-Cut Gap/Highlight + Kerf + Slag */}
        <group ref={sheetGroupRef}>
          <mesh geometry={sheetGeo} material={materials.sheetMat} rotation={[-Math.PI / 2, 0, 0]} receiveShadow castShadow />
          {/* Permanent subtle dark AO gap & bright edge highlight around cut paths */}
          <lineSegments geometry={precutGeo} material={materials.precutAoMat} position={[0, 0.001, 0]} />
          <lineSegments geometry={precutGeo} material={materials.precutRimMat} position={[0, -0.002, 0]} />
          <lineSegments geometry={slagGeo} material={materials.slagMat} />
          <lineSegments geometry={kerfGeo} material={materials.kerfMat} />
        </group>

        {/* Turntable Assembly Group */}
        <group ref={assemblyGroupRef}>
          <mesh ref={baseRef} geometry={geometriesForMesh(baseGeo)} material={materials.partMats[0]} castShadow receiveShadow />
          <mesh ref={topRef} geometry={geometriesForMesh(topGeo)} material={materials.partMats[1]} castShadow receiveShadow />
          <mesh ref={gussetARef} geometry={geometriesForMesh(gussetGeo)} material={materials.partMats[2]} castShadow receiveShadow />
          <mesh ref={gussetBRef} geometry={geometriesForMesh(gussetGeo)} material={materials.partMats[3]} castShadow receiveShadow />

          {boltTargets.map((_, idx) => (
            <group
              key={`bolt-${idx}`}
              ref={(el) => {
                boltRefs.current[idx] = el;
              }}
              visible={false}
            >
              <mesh geometry={boltShaftGeo} material={materials.boltMat} position={[0, 0, -0.05]} />
              <mesh geometry={boltHeadGeo} material={materials.boltMat} position={[0, 0, 0.03]} />
              <mesh geometry={washerGeo} material={materials.boltMat} position={[0, 0, 0.002]} />
            </group>
          ))}
        </group>

        {/* Laser Head & Volumetric Beam */}
        <mesh ref={tipGlowRef}>
          <sphereGeometry args={[0.042, 12, 12]} />
          <meshBasicMaterial color="#FFF1CC" transparent opacity={0.92} blending={THREE.AdditiveBlending} />
        </mesh>
        <pointLight ref={tipLightRef} color="#FFF1CC" intensity={2.0} distance={3.5} decay={2} />

        <group ref={headRef} position={[0, 0.88, 0]}>
          <mesh position={[0, 0.32, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.1, 0.22, 18]} />
            <meshStandardMaterial color="#1A3A36" metalness={0.85} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.19, 0]}>
            <cylinderGeometry args={[0.11, 0.11, 0.04, 18]} />
            <meshStandardMaterial color="#9DB0A9" metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.11, 0]}>
            <cylinderGeometry args={[0.08, 0.068, 0.07, 18]} />
            <meshStandardMaterial color="#C8A94A" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.03, 0]}>
            <coneGeometry args={[0.055, 0.11, 18]} />
            <meshStandardMaterial color="#4F6661" metalness={0.9} roughness={0.24} />
          </mesh>
          <mesh ref={beamCoreRef} position={[0, -0.43, 0]}>
            <cylinderGeometry args={[0.005, 0.003, 0.82, 8]} />
            <meshBasicMaterial color="#FFF1CC" transparent opacity={0.92} blending={THREE.AdditiveBlending} />
          </mesh>
          <mesh ref={beamRef} position={[0, -0.43, 0]}>
            <cylinderGeometry args={[0.016, 0.03, 0.82, 14, 1, true]} />
            <meshBasicMaterial color="#C8A94A" transparent opacity={0.38} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>

        <instancedMesh ref={sparksRef} args={[sparkGeo, materials.sparkMat, MAX_SPARKS]} frustumCulled={false} />
        <instancedMesh ref={hazeRef} args={[hazeGeo, materials.hazeMat, MAX_HAZE]} frustumCulled={false} />
      </group>
    </>
  );
}

function geometriesForMesh(g: THREE.BufferGeometry) {
  return g;
}
