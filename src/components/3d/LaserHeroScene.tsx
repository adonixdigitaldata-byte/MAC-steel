"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment } from "@react-three/drei";
import * as THREE from "three";

interface LaserHeroSceneProps {
  progressRef: React.MutableRefObject<number>;
  reducedMotion?: boolean;
  isMobile?: boolean;
  lowPerf?: boolean;
  onLowPerf?: () => void;
  onCutProgress?: (p: number) => void;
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

/** Build a rounded-rectangle THREE.Shape or Path centered at (0,0). */
function addRoundedRectToPath(path: THREE.Path | THREE.Shape, w: number, h: number, r: number, ccw = false) {
  const hw = w / 2;
  const hh = h / 2;
  if (!ccw) {
    path.moveTo(-hw + r, -hh);
    path.lineTo(hw - r, -hh);
    path.absarc(hw - r, -hh + r, r, -Math.PI / 2, 0, false);
    path.lineTo(hw, hh - r);
    path.absarc(hw - r, hh - r, r, 0, Math.PI / 2, false);
    path.lineTo(-hw + r, hh);
    path.absarc(-hw + r, hh - r, r, Math.PI / 2, Math.PI, false);
    path.lineTo(-hw, -hh + r);
    path.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, false);
  } else {
    path.moveTo(-hw + r, -hh);
    path.absarc(-hw + r, -hh + r, r, -Math.PI / 2, -Math.PI, true);
    path.lineTo(-hw, hh - r);
    path.absarc(-hw + r, hh - r, r, Math.PI, Math.PI / 2, true);
    path.lineTo(hw - r, hh);
    path.absarc(hw - r, hh - r, r, Math.PI / 2, 0, true);
    path.lineTo(hw, -hh + r);
    path.absarc(hw - r, -hh + r, r, 0, -Math.PI / 2, true);
    path.lineTo(-hw + r, -hh);
  }
}

/** Build a stadium/slot THREE.Path centered at (cx, cy). */
function createSlotPath(cx: number, cy: number, length: number, width: number): THREE.Path {
  const p = new THREE.Path();
  const r = width / 2;
  const halfStraight = Math.max(0, length / 2 - r);
  p.moveTo(cx - halfStraight, cy - r);
  p.absarc(cx - halfStraight, cy, r, -Math.PI / 2, Math.PI / 2, true);
  p.lineTo(cx + halfStraight, cy + r);
  p.absarc(cx + halfStraight, cy, r, Math.PI / 2, -Math.PI / 2, true);
  p.lineTo(cx - halfStraight, cy - r);
  return p;
}

/** Build an arch-shaped slot path centered at (0, cy) echoing the MAC logo arch. */
function createArchSlotPath(cy: number, outerR: number, innerR: number): THREE.Path {
  const p = new THREE.Path();
  const capR = (outerR - innerR) / 2;
  const midR = (outerR + innerR) / 2;
  p.absarc(-midR, cy, capR, Math.PI, 0, true);
  p.absarc(0, cy, innerR, Math.PI, 0, true);
  p.absarc(midR, cy, capR, Math.PI, 0, true);
  p.absarc(0, cy, outerR, 0, Math.PI, false);
  return p;
}

function sampleClosedPoints(pts: THREE.Vector2[], segments: number): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * (pts.length - 1);
    const idx = Math.floor(t);
    const frac = t - idx;
    const a = pts[idx];
    const b = pts[Math.min(pts.length - 1, idx + 1)];
    out.push(new THREE.Vector2(lerp(a.x, b.x, frac), lerp(a.y, b.y, frac)));
  }
  return out;
}

/** Inject heat-affected zone (HAZ) shader tint near the active laser tip. */
function applyHeatShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: { uTipPos: { value: THREE.Vector3 }; uHeatStrength: { value: number } }
) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTipPos = uniforms.uTipPos;
    shader.uniforms.uHeatStrength = uniforms.uHeatStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vLocalPos;"
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvLocalPos = position;"
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uTipPos;
        uniform float uHeatStrength;
        varying vec3 vLocalPos;`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        if (uHeatStrength > 0.01) {
          float d = distance(vLocalPos.xz, uTipPos.xz);
          float zone = clamp(1.0 - d / 0.42, 0.0, 1.0) * uHeatStrength;
          vec3 temperBlue = vec3(0.17, 0.23, 0.30);
          vec3 strawOrange = vec3(0.88, 0.50, 0.20);
          vec3 whiteGold = vec3(1.00, 0.95, 0.80);
          vec3 heatCol = mix(diffuseColor.rgb, temperBlue, smoothstep(0.0, 0.35, zone) * 0.55);
          heatCol = mix(heatCol, strawOrange, smoothstep(0.30, 0.72, zone) * 0.75);
          heatCol = mix(heatCol, whiteGold, smoothstep(0.72, 1.0, zone) * 0.95);
          diffuseColor.rgb = heatCol;
        }`
      );
  };
  mat.customProgramCacheKey = () => "laser-heat-haz-v1";
}

export default function LaserHeroScene({
  progressRef,
  reducedMotion = false,
  isMobile = false,
  lowPerf = false,
  onLowPerf,
  onCutProgress,
}: LaserHeroSceneProps) {
  const { camera } = useThree();

  const groupRef = useRef<THREE.Group>(null);
  const partRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const beamCoreRef = useRef<THREE.Mesh>(null);
  const tipLightRef = useRef<THREE.PointLight>(null);
  const tipGlowRef = useRef<THREE.Mesh>(null);
  const sparksRef = useRef<THREE.InstancedMesh>(null);
  const hazeRef = useRef<THREE.InstancedMesh>(null);

  // Smooth, frame-rate-independent damped state
  const introTimeRef = useRef(0);
  const elapsedRef = useRef(0);
  const dampedPRef = useRef(0);
  const dampedHeadPos = useRef(new THREE.Vector3(-1.16, 0.92, 0.5));
  const dampedPartLift = useRef(0);
  const dampedPartRot = useRef(new THREE.Vector3(0, 0, 0));
  const dampedTipIntensity = useRef(0.5);
  const dampedHeat = useRef(0);

  // Pierce dwell state (0.15s pause + stronger spark burst at each hole start)
  const lastLoopIdxRef = useRef(-1);
  const pierceTimerRef = useRef(0);

  // Performance monitor rolling 2s window
  const perfRef = useRef({ frames: 0, elapsed: 0, tripped: false });

  // Mouse gimbal & camera damping
  const mouseRef = useRef({ x: 0, y: 0 });
  const gimbalRef = useRef({ yaw: 0, pitch: 0 });
  const camPos = useRef(new THREE.Vector3(0.35, 2.65, isMobile ? 5.6 : 4.55));
  const camLook = useRef(new THREE.Vector3(0.45, 0.08, 0));

  useEffect(() => {
    if (reducedMotion || isMobile) return;
    const onMove = (e: MouseEvent) => {
      mouseRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseRef.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, [reducedMotion, isMobile]);

  // 512px procedural brushed-steel CanvasTextures (albedo, roughness, bump) + soft haze texture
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
          const v = Math.max(0, Math.min(255, Math.round(base + n * contrast + ((y * 29) % 14) - 7)));
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(0, y, 512, 1);
        }
        ctx.fillStyle = "rgba(255,255,255,0.045)";
        for (let i = 0; i < 420; i++) {
          const x = (i * 97) % 512;
          const y = (i * 151) % 512;
          const w = 36 + (i % 120);
          ctx.fillRect(x, y, w, 1);
        }
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      return tex;
    };

    const brushedMap = makeBrushed(18, 178);
    const roughnessMap = makeBrushed(28, 110);
    const bumpMap = makeBrushed(34, 128);

    // Soft radial smoke/haze billboard texture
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

    return { brushedMap, roughnessMap, bumpMap, hazeTex };
  }, []);

  // Geometries: sheet with cutout, bevelled bracket part, kerf line, dark slag line
  const { sheetGeo, partGeo, internalLoops, outerLoop, totalKerfPoints, kerfGeo, slagGeo } = useMemo(() => {
    const partW = 3.0;
    const partH = 1.6;
    const cornerR = 0.16;
    const extrudeDepth = 0.085;

    const sheetShape = new THREE.Shape();
    addRoundedRectToPath(sheetShape, 5.4, 3.3, 0.12, false);
    const sheetHole = new THREE.Path();
    addRoundedRectToPath(sheetHole, partW + 0.032, partH + 0.032, cornerR + 0.01, true);
    sheetShape.holes.push(sheetHole);

    const sGeo = new THREE.ExtrudeGeometry(sheetShape, {
      depth: extrudeDepth,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 24,
    });
    sGeo.rotateX(-Math.PI / 2);

    const partShape = new THREE.Shape();
    addRoundedRectToPath(partShape, partW, partH, cornerR, false);

    const holePositions: [number, number][] = [
      [-1.16, -0.5],
      [1.16, -0.5],
      [1.16, 0.5],
      [-1.16, 0.5],
    ];
    const holeRadius = 0.095;
    holePositions.forEach(([hx, hy]) => {
      const hp = new THREE.Path();
      hp.absarc(hx, hy, holeRadius, 0, Math.PI * 2, true);
      partShape.holes.push(hp);
    });

    const slotLeft = createSlotPath(-0.78, 0, 0.42, 0.13);
    const slotRight = createSlotPath(0.78, 0, 0.42, 0.13);
    const archSlot = createArchSlotPath(-0.14, 0.36, 0.24);
    partShape.holes.push(slotLeft, slotRight, archSlot);

    const pGeo = new THREE.ExtrudeGeometry(partShape, {
      depth: extrudeDepth,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 3,
      curveSegments: 28,
    });
    pGeo.rotateX(-Math.PI / 2);

    const iLoops: THREE.Vector2[][] = [];
    holePositions.forEach(([hx, hy]) => {
      const cPath = new THREE.Path();
      cPath.absarc(hx, hy, holeRadius, 0, Math.PI * 2, false);
      iLoops.push(cPath.getSpacedPoints(28));
    });
    iLoops.push(slotLeft.getSpacedPoints(32));
    iLoops.push(slotRight.getSpacedPoints(32));
    iLoops.push(archSlot.getSpacedPoints(48));

    const oPath = new THREE.Path();
    addRoundedRectToPath(oPath, partW, partH, cornerR, false);
    const oLoop = sampleClosedPoints(oPath.getSpacedPoints(140), 140);

    const allLoops = [...iLoops, oLoop];
    const segPositions: number[] = [];
    const slagPositions: number[] = [];
    let segCursor = 0;

    for (const loop of allLoops) {
      for (let i = 0; i < loop.length - 1; i++) {
        const a = loop[i];
        const b = loop[i + 1];
        segPositions.push(a.x, extrudeDepth + 0.018, -a.y);
        segPositions.push(b.x, extrudeDepth + 0.018, -b.y);
        slagPositions.push(a.x, extrudeDepth + 0.016, -a.y);
        slagPositions.push(b.x, extrudeDepth + 0.016, -b.y);
        segCursor++;
      }
    }

    const kGeo = new THREE.BufferGeometry();
    kGeo.setAttribute("position", new THREE.Float32BufferAttribute(segPositions, 3));
    kGeo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(segPositions.length), 3));
    kGeo.setDrawRange(0, 0);

    const slGeo = new THREE.BufferGeometry();
    slGeo.setAttribute("position", new THREE.Float32BufferAttribute(slagPositions, 3));
    slGeo.setDrawRange(0, 0);

    return {
      sheetGeo: sGeo,
      partGeo: pGeo,
      internalLoops: iLoops,
      outerLoop: oLoop,
      totalKerfPoints: segCursor,
      kerfGeo: kGeo,
      slagGeo: slGeo,
    };
  }, []);

  const heatUniforms = useMemo(
    () => ({
      uTipPos: { value: new THREE.Vector3(-1.16, 0, 0.5) },
      uHeatStrength: { value: 0 },
    }),
    []
  );

  // Materials
  const materials = useMemo(() => {
    const steelSheetMat = new THREE.MeshStandardMaterial({
      color: "#8e979b",
      map: textures.brushedMap,
      roughnessMap: textures.roughnessMap,
      bumpMap: textures.bumpMap,
      bumpScale: 0.004,
      metalness: 0.9,
      roughness: 0.36,
    });
    applyHeatShader(steelSheetMat, heatUniforms);

    const steelPartMat = new THREE.MeshStandardMaterial({
      color: "#b8bfc3",
      map: textures.brushedMap,
      roughnessMap: textures.roughnessMap,
      bumpMap: textures.bumpMap,
      bumpScale: 0.004,
      metalness: 0.92,
      roughness: 0.31,
    });
    applyHeatShader(steelPartMat, heatUniforms);

    const kerfMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
    });

    const slagMat = new THREE.LineBasicMaterial({
      color: "#141A19",
      transparent: true,
      opacity: 0.85,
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

    return { steelSheetMat, steelPartMat, kerfMat, slagMat, sparkMat, hazeMat };
  }, [textures, heatUniforms]);

  // Spark pool (velocity-aligned stretched quads, max 150 / 50 on isMobile)
  const MAX_SPARKS = isMobile ? 50 : 150;
  const sparkState = useMemo(() => {
    return {
      pos: new Float32Array(MAX_SPARKS * 3),
      vel: new Float32Array(MAX_SPARKS * 3),
      life: new Float32Array(MAX_SPARKS),
      maxLife: new Float32Array(MAX_SPARKS),
      bounced: new Uint8Array(MAX_SPARKS),
      cursor: 0,
      dummy: new THREE.Object3D(),
      dir: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      quat: new THREE.Quaternion(),
      coolColor: new THREE.Color("#2A2C2A"),
      midColor: new THREE.Color("#C8A94A"),
      hotColor: new THREE.Color("#FFF1CC"),
      sparkBirth: new THREE.Color("#FFF1CC"),
      sparkMid: new THREE.Color("#E57C23"),
      sparkDead: new THREE.Color("#2B180E"),
      tmpColor: new THREE.Color(),
      tmpCamPos: new THREE.Vector3(),
      tmpLookPos: new THREE.Vector3(),
    };
  }, [MAX_SPARKS]);

  // Haze pool (20 soft smoke billboards)
  const MAX_HAZE = 20;
  const hazeState = useMemo(() => {
    return {
      pos: new Float32Array(MAX_HAZE * 3),
      vel: new Float32Array(MAX_HAZE * 3),
      life: new Float32Array(MAX_HAZE),
      maxLife: new Float32Array(MAX_HAZE),
      cursor: 0,
      spawnAcc: 0,
      dummy: new THREE.Object3D(),
    };
  }, []);

  const sparkGeo = useMemo(() => new THREE.PlaneGeometry(0.012, 0.085), []);
  const hazeGeo = useMemo(() => new THREE.PlaneGeometry(0.26, 0.26), []);

  // Dispose everything on unmount
  useEffect(() => {
    return () => {
      textures.brushedMap.dispose();
      textures.roughnessMap.dispose();
      textures.bumpMap.dispose();
      textures.hazeTex.dispose();
      sheetGeo.dispose();
      partGeo.dispose();
      kerfGeo.dispose();
      slagGeo.dispose();
      sparkGeo.dispose();
      hazeGeo.dispose();
      materials.steelSheetMat.dispose();
      materials.steelPartMat.dispose();
      materials.kerfMat.dispose();
      materials.slagMat.dispose();
      materials.sparkMat.dispose();
      materials.hazeMat.dispose();
    };
  }, [textures, sheetGeo, partGeo, kerfGeo, slagGeo, sparkGeo, hazeGeo, materials]);

  const pivotX = isMobile ? 0 : 1.05;

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    elapsedRef.current += dt;

    // Performance Guard: if average FPS < 45 for 2s, step down quality once
    if (!perfRef.current.tripped && onLowPerf) {
      perfRef.current.frames += 1;
      perfRef.current.elapsed += rawDelta;
      if (perfRef.current.elapsed >= 2.0) {
        const avgFps = perfRef.current.frames / perfRef.current.elapsed;
        if (avgFps < 45) {
          perfRef.current.tripped = true;
          onLowPerf();
        }
        perfRef.current.frames = 0;
        perfRef.current.elapsed = 0;
      }
    }

    // Smooth intro + scroll handover via damped progress
    introTimeRef.current = Math.min(3.0, introTimeRef.current + dt);
    const introProgress = smoothstep(introTimeRef.current / 3.0) * 0.14;
    const targetP = Math.max(progressRef.current, introProgress);
    dampedPRef.current = THREE.MathUtils.damp(dampedPRef.current, targetP, 6.0, dt);
    const p = dampedPRef.current;

    if (onCutProgress) onCutProgress(p);

    let totalActiveSegs = 0;
    let tipX = internalLoops[0][0].x;
    let tipZ = -internalLoops[0][0].y;
    let isCutting = false;
    let headOpacity = 1;
    let headLiftY = 0;
    let activeLoopIdx = -1;

    if (p < 0.05) {
      const firstPt = internalLoops[0][0];
      tipX = firstPt.x;
      tipZ = -firstPt.y;
      headLiftY = 0.07 + Math.sin(elapsedRef.current * 3.5) * 0.02;
      isCutting = false;
    } else if (p < 0.45) {
      isCutting = true;
      const localP = (p - 0.05) / 0.40;
      const nInt = internalLoops.length;
      const scaled = localP * nInt;
      activeLoopIdx = Math.min(nInt - 1, Math.floor(scaled));
      const rawLoopFrac = scaled - activeLoopIdx;
      const easedLoopFrac = smoothstep(rawLoopFrac);

      for (let i = 0; i < activeLoopIdx; i++) {
        totalActiveSegs += internalLoops[i].length - 1;
      }
      const activeLoop = internalLoops[activeLoopIdx];
      const segsInLoop = activeLoop.length - 1;
      const drawnInLoop = Math.min(segsInLoop, Math.floor(easedLoopFrac * segsInLoop));
      totalActiveSegs += drawnInLoop;

      const ptIdx = Math.min(segsInLoop - 1, drawnInLoop);
      const frac = easedLoopFrac * segsInLoop - drawnInLoop;
      const a = activeLoop[ptIdx];
      const b = activeLoop[Math.min(activeLoop.length - 1, ptIdx + 1)];
      tipX = lerp(a.x, b.x, frac);
      tipZ = -lerp(a.y, b.y, frac);
    } else if (p < 0.75) {
      isCutting = true;
      activeLoopIdx = internalLoops.length;
      for (let i = 0; i < internalLoops.length; i++) {
        totalActiveSegs += internalLoops[i].length - 1;
      }
      const rawLocalP = (p - 0.45) / 0.30;
      const easedOuterP = smoothstep(rawLocalP);
      const segsInOuter = outerLoop.length - 1;
      const drawnInOuter = Math.min(segsInOuter, Math.floor(easedOuterP * segsInOuter));
      totalActiveSegs += drawnInOuter;

      const ptIdx = Math.min(segsInOuter - 1, drawnInOuter);
      const frac = easedOuterP * segsInOuter - drawnInOuter;
      const a = outerLoop[ptIdx];
      const b = outerLoop[Math.min(outerLoop.length - 1, ptIdx + 1)];
      tipX = lerp(a.x, b.x, frac);
      tipZ = -lerp(a.y, b.y, frac);
    } else {
      isCutting = false;
      totalActiveSegs = totalKerfPoints;
      const retractP = smoothstep((p - 0.75) / 0.25);
      const lastPt = outerLoop[outerLoop.length - 1];
      tipX = lerp(lastPt.x, lastPt.x + 0.65, retractP);
      tipZ = lerp(-lastPt.y, -lastPt.y - 0.45, retractP);
      headLiftY = retractP * 1.45;
      headOpacity = 1 - retractP;
    }

    // Detect hole/profile start -> 0.15s pierce pause + burst
    if (isCutting && activeLoopIdx !== lastLoopIdxRef.current) {
      lastLoopIdxRef.current = activeLoopIdx;
      pierceTimerRef.current = 0.15;
    }
    if (pierceTimerRef.current > 0) {
      pierceTimerRef.current = Math.max(0, pierceTimerRef.current - dt);
    }
    const isPiercing = isCutting && pierceTimerRef.current > 0;

    // Damp laser head position smoothly
    dampedHeadPos.current.x = THREE.MathUtils.damp(dampedHeadPos.current.x, tipX, 16, dt);
    dampedHeadPos.current.y = THREE.MathUtils.damp(dampedHeadPos.current.y, 0.92 + headLiftY, 12, dt);
    dampedHeadPos.current.z = THREE.MathUtils.damp(dampedHeadPos.current.z, tipZ, 16, dt);

    // Update heat-affected zone shader uniforms
    heatUniforms.uTipPos.value.set(dampedHeadPos.current.x, 0, dampedHeadPos.current.z);
    const targetHeat = isCutting ? 1.0 : p > 0.75 ? Math.max(0, 1 - (p - 0.75) * 4) : 0.25;
    dampedHeat.current = THREE.MathUtils.damp(dampedHeat.current, targetHeat, 6, dt);
    heatUniforms.uHeatStrength.value = dampedHeat.current;

    // Update kerf + slag BufferGeometries
    kerfGeo.setDrawRange(0, totalActiveSegs * 2);
    slagGeo.setDrawRange(0, totalActiveSegs * 2);
    const colAttr = kerfGeo.getAttribute("color") as THREE.BufferAttribute;
    const hotWindow = 26;
    for (let s = 0; s < totalActiveSegs; s++) {
      const distFromTip = totalActiveSegs - 1 - s;
      if (distFromTip < hotWindow && isCutting) {
        const heat = 1 - distFromTip / hotWindow;
        if (heat > 0.65) {
          sparkState.tmpColor.lerpColors(sparkState.midColor, sparkState.hotColor, (heat - 0.65) / 0.35);
        } else {
          sparkState.tmpColor.lerpColors(sparkState.coolColor, sparkState.midColor, heat / 0.65);
        }
      } else {
        sparkState.tmpColor.copy(sparkState.coolColor);
      }
      const v0 = s * 2;
      const v1 = v0 + 1;
      colAttr.setXYZ(v0, sparkState.tmpColor.r, sparkState.tmpColor.g, sparkState.tmpColor.b);
      colAttr.setXYZ(v1, sparkState.tmpColor.r, sparkState.tmpColor.g, sparkState.tmpColor.b);
    }
    colAttr.needsUpdate = true;

    // Position laser head, beam & tip light
    if (headRef.current) {
      headRef.current.position.copy(dampedHeadPos.current);
      headRef.current.visible = headOpacity > 0.02;
    }
    if (beamRef.current && beamCoreRef.current) {
      const beamMat = beamRef.current.material as THREE.MeshBasicMaterial;
      const coreMat = beamCoreRef.current.material as THREE.MeshBasicMaterial;
      const pulse = 0.8 + Math.sin(elapsedRef.current * 14.0) * 0.2;
      beamMat.opacity = (isCutting ? 0.42 : 0.16) * headOpacity * pulse;
      coreMat.opacity = (isCutting ? 0.95 : 0.35) * headOpacity;
    }
    if (tipGlowRef.current) {
      tipGlowRef.current.position.set(dampedHeadPos.current.x, 0.10, dampedHeadPos.current.z);
      tipGlowRef.current.visible = isCutting || p < 0.05;
      const s = isPiercing
        ? 1.45 + Math.sin(elapsedRef.current * 45.0) * 0.25
        : isCutting
        ? 0.95 + Math.sin(elapsedRef.current * 30.0) * 0.2
        : 0.55;
      tipGlowRef.current.scale.setScalar(s);
    }
    if (tipLightRef.current) {
      tipLightRef.current.position.set(dampedHeadPos.current.x, 0.20, dampedHeadPos.current.z);
      const rawInt = isPiercing
        ? 3.2 + Math.sin(elapsedRef.current * 48.0) * 0.8
        : isCutting
        ? 2.2 + Math.sin(elapsedRef.current * 36.0) * 0.55
        : 0.45 * headOpacity;
      dampedTipIntensity.current = THREE.MathUtils.damp(dampedTipIntensity.current, rawInt, 18, dt);
      tipLightRef.current.intensity = dampedTipIntensity.current;
    }

    // Damped finished part lift & slow rotation
    const targetLift = p > 0.75 ? smoothstep((p - 0.75) / 0.25) * 0.54 : 0;
    const targetRotX = p > 0.75 ? smoothstep((p - 0.75) / 0.25) * 0.34 : 0;
    const targetRotY = p > 0.75 ? smoothstep((p - 0.75) / 0.25) * 0.52 : 0;
    const targetRotZ = p > 0.75 ? smoothstep((p - 0.75) / 0.25) * 0.08 : 0;
    dampedPartLift.current = THREE.MathUtils.damp(dampedPartLift.current, targetLift, 6, dt);
    dampedPartRot.current.x = THREE.MathUtils.damp(dampedPartRot.current.x, targetRotX, 6, dt);
    dampedPartRot.current.y = THREE.MathUtils.damp(dampedPartRot.current.y, targetRotY, 6, dt);
    dampedPartRot.current.z = THREE.MathUtils.damp(dampedPartRot.current.z, targetRotZ, 6, dt);
    if (partRef.current) {
      partRef.current.position.set(0, dampedPartLift.current, 0);
      partRef.current.rotation.set(dampedPartRot.current.x, dampedPartRot.current.y, dampedPartRot.current.z);
    }

    // Sparks InstancedMesh (velocity-aligned stretched quads, 1 bounce off sheet)
    const activeSparkCap = lowPerf ? Math.floor(MAX_SPARKS / 2) : MAX_SPARKS;
    if (sparksRef.current) {
      if (isCutting) {
        const emitCount = isPiercing ? (isMobile ? 4 : 9) : isMobile ? 2 : 5;
        for (let e = 0; e < emitCount; e++) {
          const idx = sparkState.cursor;
          sparkState.cursor = (sparkState.cursor + 1) % activeSparkCap;
          sparkState.pos[idx * 3] = dampedHeadPos.current.x;
          sparkState.pos[idx * 3 + 1] = 0.105;
          sparkState.pos[idx * 3 + 2] = dampedHeadPos.current.z;
          const angle = Math.random() * Math.PI * 2;
          const speed = (isPiercing ? 1.1 : 0.7) + Math.random() * 2.2;
          sparkState.vel[idx * 3] = Math.cos(angle) * speed;
          sparkState.vel[idx * 3 + 1] = (isPiercing ? 1.4 : 0.9) + Math.random() * 2.3;
          sparkState.vel[idx * 3 + 2] = Math.sin(angle) * speed;
          const life = 0.4 + Math.random() * 0.5;
          sparkState.life[idx] = life;
          sparkState.maxLife[idx] = life;
          sparkState.bounced[idx] = 0;
        }
      }

      for (let i = 0; i < MAX_SPARKS; i++) {
        if (i < activeSparkCap && sparkState.life[i] > 0) {
          sparkState.life[i] -= dt;
          sparkState.vel[i * 3 + 1] -= 6.8 * dt;
          sparkState.pos[i * 3] += sparkState.vel[i * 3] * dt;
          sparkState.pos[i * 3 + 1] += sparkState.vel[i * 3 + 1] * dt;
          sparkState.pos[i * 3 + 2] += sparkState.vel[i * 3 + 2] * dt;

          // Bounce once off the steel sheet
          if (sparkState.pos[i * 3 + 1] < 0.088 && sparkState.bounced[i] === 0) {
            sparkState.pos[i * 3 + 1] = 0.088;
            sparkState.vel[i * 3 + 1] *= -0.38;
            sparkState.vel[i * 3] *= 0.82;
            sparkState.vel[i * 3 + 2] *= 0.82;
            sparkState.bounced[i] = 1;
          }

          const t = Math.max(0, sparkState.life[i] / sparkState.maxLife[i]);
          sparkState.dir.set(sparkState.vel[i * 3], sparkState.vel[i * 3 + 1], sparkState.vel[i * 3 + 2]);
          const spd = sparkState.dir.length();
          if (spd > 0.001) {
            sparkState.dir.divideScalar(spd);
            sparkState.quat.setFromUnitVectors(sparkState.up, sparkState.dir);
          }

          sparkState.dummy.position.set(
            sparkState.pos[i * 3],
            sparkState.pos[i * 3 + 1],
            sparkState.pos[i * 3 + 2]
          );
          sparkState.dummy.quaternion.copy(sparkState.quat);
          sparkState.dummy.scale.set(t, t * (0.7 + spd * 0.45), t);
          sparkState.dummy.updateMatrix();
          sparksRef.current.setMatrixAt(i, sparkState.dummy.matrix);

          if (t > 0.65) {
            sparkState.tmpColor.lerpColors(sparkState.sparkMid, sparkState.sparkBirth, (t - 0.65) / 0.35);
          } else {
            sparkState.tmpColor.lerpColors(sparkState.sparkDead, sparkState.sparkMid, t / 0.65);
          }
          sparksRef.current.setColorAt(i, sparkState.tmpColor);
        } else {
          sparkState.dummy.position.set(0, -10, 0);
          sparkState.dummy.scale.setScalar(0.0001);
          sparkState.dummy.updateMatrix();
          sparksRef.current.setMatrixAt(i, sparkState.dummy.matrix);
        }
      }
      sparksRef.current.instanceMatrix.needsUpdate = true;
      if (sparksRef.current.instanceColor) sparksRef.current.instanceColor.needsUpdate = true;
    }

    // Haze / smoke billboards (disabled in lowPerf)
    if (hazeRef.current) {
      hazeRef.current.visible = !lowPerf;
      if (!lowPerf) {
        if (isCutting) {
          hazeState.spawnAcc += dt;
          if (hazeState.spawnAcc >= 0.08) {
            hazeState.spawnAcc = 0;
            const hIdx = hazeState.cursor;
            hazeState.cursor = (hazeState.cursor + 1) % MAX_HAZE;
            hazeState.pos[hIdx * 3] = dampedHeadPos.current.x + (Math.random() - 0.5) * 0.06;
            hazeState.pos[hIdx * 3 + 1] = 0.14;
            hazeState.pos[hIdx * 3 + 2] = dampedHeadPos.current.z + (Math.random() - 0.5) * 0.06;
            hazeState.vel[hIdx * 3] = (Math.random() - 0.5) * 0.14;
            hazeState.vel[hIdx * 3 + 1] = 0.24 + Math.random() * 0.22;
            hazeState.vel[hIdx * 3 + 2] = (Math.random() - 0.5) * 0.14;
            const hl = 1.4 + Math.random() * 1.1;
            hazeState.life[hIdx] = hl;
            hazeState.maxLife[hIdx] = hl;
          }
        }

        for (let i = 0; i < MAX_HAZE; i++) {
          if (hazeState.life[i] > 0) {
            hazeState.life[i] -= dt;
            hazeState.pos[i * 3] += hazeState.vel[i * 3] * dt;
            hazeState.pos[i * 3 + 1] += hazeState.vel[i * 3 + 1] * dt;
            hazeState.pos[i * 3 + 2] += hazeState.vel[i * 3 + 2] * dt;
            const age = 1 - Math.max(0, hazeState.life[i] / hazeState.maxLife[i]);
            const scale = (0.5 + age * 1.8) * Math.sin(age * Math.PI);
            hazeState.dummy.position.set(
              hazeState.pos[i * 3],
              hazeState.pos[i * 3 + 1],
              hazeState.pos[i * 3 + 2]
            );
            hazeState.dummy.quaternion.copy(camera.quaternion);
            hazeState.dummy.scale.setScalar(Math.max(0.001, scale));
          } else {
            hazeState.dummy.position.set(0, -10, 0);
            hazeState.dummy.scale.setScalar(0.0001);
          }
          hazeState.dummy.updateMatrix();
          hazeRef.current.setMatrixAt(i, hazeState.dummy.matrix);
        }
        hazeRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    // Smooth damped camera slow dolly + slight orbit + tiny idle drift
    if (!reducedMotion && !isMobile) {
      gimbalRef.current.yaw = THREE.MathUtils.damp(gimbalRef.current.yaw, mouseRef.current.x * 0.032, 5, dt);
      gimbalRef.current.pitch = THREE.MathUtils.damp(gimbalRef.current.pitch, -mouseRef.current.y * 0.02, 5, dt);
    }

    const idleDriftX = Math.sin(elapsedRef.current * 0.35) * 0.035;
    const idleDriftY = Math.cos(elapsedRef.current * 0.27) * 0.022;
    const orbitAngle = p * 0.24;
    const pullBack = p > 0.75 ? smoothstep((p - 0.75) / 0.25) * 0.85 : 0;

    sparkState.tmpCamPos.set(
      pivotX * 0.35 + Math.sin(orbitAngle) * 0.65 + gimbalRef.current.yaw * 1.4 + idleDriftX,
      2.65 + pullBack * 0.42 + gimbalRef.current.pitch * 0.9 + idleDriftY,
      (isMobile ? 5.5 : 4.55) + pullBack - (1 - Math.cos(orbitAngle)) * 0.35
    );
    sparkState.tmpLookPos.set(pivotX * 0.42, p > 0.75 ? 0.22 : 0.06, 0);

    camPos.current.x = THREE.MathUtils.damp(camPos.current.x, sparkState.tmpCamPos.x, 4.5, dt);
    camPos.current.y = THREE.MathUtils.damp(camPos.current.y, sparkState.tmpCamPos.y, 4.5, dt);
    camPos.current.z = THREE.MathUtils.damp(camPos.current.z, sparkState.tmpCamPos.z, 4.5, dt);
    camLook.current.x = THREE.MathUtils.damp(camLook.current.x, sparkState.tmpLookPos.x, 4.5, dt);
    camLook.current.y = THREE.MathUtils.damp(camLook.current.y, sparkState.tmpLookPos.y, 4.5, dt);
    camLook.current.z = THREE.MathUtils.damp(camLook.current.z, sparkState.tmpLookPos.z, 4.5, dt);

    camera.position.copy(camPos.current);
    camera.lookAt(camLook.current);
  });

  return (
    <>
      <fog attach="fog" args={["#122A27", 9, 24]} />
      <hemisphereLight args={["#EEE9DA", "#122A27", 0.5]} />
      <directionalLight
        position={[4.5, 7.5, 4.0]}
        intensity={2.2}
        color="#FAF6EC"
        castShadow={!isMobile}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0002}
      />
      <directionalLight position={[-4.5, 4.0, -3.5]} intensity={1.25} color="#9DB0A9" />
      <directionalLight position={[1.0, 3.0, 5.5]} intensity={0.85} color="#CEC49E" />

      {/* Offline procedural softbox environment for long brushed-steel highlights */}
      <Environment background={false} resolution={256} frames={1}>
        <mesh position={[0, 10, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[28, 18, 1]}>
          <planeGeometry />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 4, 12]} rotation={[0, Math.PI, 0]} scale={[24, 14, 1]}>
          <planeGeometry />
          <meshBasicMaterial color="#EEE9DA" />
        </mesh>
        <mesh position={[-12, 3, -5]} rotation={[0, Math.PI / 3, 0]} scale={[14, 20, 1]}>
          <planeGeometry />
          <meshBasicMaterial color="#9DB0A9" />
        </mesh>
        <mesh position={[12, 4, 4]} rotation={[0, -Math.PI / 3, 0]} scale={[14, 18, 1]}>
          <planeGeometry />
          <meshBasicMaterial color="#C8A94A" />
        </mesh>
      </Environment>

      {/* Dark green work table + subtle beige grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.025, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#122A27" roughness={0.92} metalness={0.08} />
      </mesh>
      <gridHelper args={[16, 32, "#CEC49E", "#2E5750"]} position={[pivotX, -0.02, 0]} />

      {/* Soft contact shadows under sheet and lifted part */}
      <ContactShadows
        position={[pivotX, -0.012, 0]}
        opacity={0.62}
        scale={9}
        blur={2.0}
        far={2.2}
        resolution={isMobile ? 128 : 256}
        color="#081412"
      />

      {/* Main Laser Cutting Assembly positioned right/center so headline stays readable */}
      <group ref={groupRef} position={[pivotX, 0, 0]} rotation={[0.16, -0.18, 0]}>
        <mesh geometry={sheetGeo} material={materials.steelSheetMat} receiveShadow castShadow />

        <group ref={partRef}>
          <mesh geometry={partGeo} material={materials.steelPartMat} castShadow receiveShadow />
        </group>

        {/* Dark slag line + glowing kerf path */}
        <lineSegments geometry={slagGeo} material={materials.slagMat} />
        <lineSegments geometry={kerfGeo} material={materials.kerfMat} />

        {/* Laser Tip Surface Glow + Flickering PointLight */}
        <mesh ref={tipGlowRef}>
          <sphereGeometry args={[0.045, 12, 12]} />
          <meshBasicMaterial color="#FFF1CC" transparent opacity={0.92} blending={THREE.AdditiveBlending} />
        </mesh>
        <pointLight ref={tipLightRef} color="#FFF1CC" intensity={2.0} distance={3.5} decay={2} />

        {/* Detailed Multi-Part Laser Head & Volumetric-Looking Beam */}
        <group ref={headRef} position={[0, 0.92, 0]}>
          {/* Upper cooling housing */}
          <mesh position={[0, 0.34, 0]} castShadow>
            <cylinderGeometry args={[0.11, 0.11, 0.24, 20]} />
            <meshStandardMaterial color="#1A3A36" metalness={0.85} roughness={0.3} />
          </mesh>
          {/* Cooling ring */}
          <mesh position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.045, 20]} />
            <meshStandardMaterial color="#9DB0A9" metalness={0.9} roughness={0.22} />
          </mesh>
          {/* Gold collar */}
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[0.085, 0.072, 0.08, 20]} />
            <meshStandardMaterial color="#C8A94A" metalness={0.88} roughness={0.22} />
          </mesh>
          {/* Tapered nozzle cone */}
          <mesh position={[0, 0.03, 0]}>
            <coneGeometry args={[0.06, 0.12, 20]} />
            <meshStandardMaterial color="#4F6661" metalness={0.9} roughness={0.24} />
          </mesh>
          {/* Emissive tip ring */}
          <mesh position={[0, -0.025, 0]}>
            <cylinderGeometry args={[0.014, 0.01, 0.02, 12]} />
            <meshBasicMaterial color="#FFF1CC" />
          </mesh>

          {/* Beam core + additive volumetric outer cone */}
          <mesh ref={beamCoreRef} position={[0, -0.43, 0]}>
            <cylinderGeometry args={[0.005, 0.003, 0.82, 8]} />
            <meshBasicMaterial color="#FFF1CC" transparent opacity={0.92} blending={THREE.AdditiveBlending} />
          </mesh>
          <mesh ref={beamRef} position={[0, -0.43, 0]}>
            <cylinderGeometry args={[0.018, 0.034, 0.82, 14, 1, true]} />
            <meshBasicMaterial
              color="#C8A94A"
              transparent
              opacity={0.38}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>

        {/* Velocity-aligned Sparks InstancedMesh */}
        <instancedMesh
          ref={sparksRef}
          args={[sparkGeo, materials.sparkMat, MAX_SPARKS]}
          frustumCulled={false}
        />

        {/* Subtle Smoke / Haze Billboards */}
        <instancedMesh
          ref={hazeRef}
          args={[hazeGeo, materials.hazeMat, MAX_HAZE]}
          frustumCulled={false}
        />
      </group>
    </>
  );
}
