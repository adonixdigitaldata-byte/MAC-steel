"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment } from "@react-three/drei";
import * as THREE from "three";

interface ScanToSteelSceneProps {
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

/** Build a slotted C-channel 2D THREE.Shape (width w, height h, wall t, slotOpening s on +Y face). */
function createChannelShape(w: number, h: number, t: number, s: number): THREE.Shape {
  const hw = w / 2;
  const hh = h / 2;
  const hs = s / 2;
  const lip = 0.05;

  const shape = new THREE.Shape();
  // Start at inner-left of top slot, trace outer perimeter counter-clockwise
  shape.moveTo(-hs, hh);
  shape.lineTo(-hw, hh);
  shape.lineTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(hs, hh);
  shape.lineTo(hs, hh - lip);
  shape.lineTo(hs + t, hh - lip);
  shape.lineTo(hs + t, hh - t);
  shape.lineTo(hw - t, hh - t);
  shape.lineTo(hw - t, -hh + t);
  shape.lineTo(-hw + t, -hh + t);
  shape.lineTo(-hw + t, hh - t);
  shape.lineTo(-hs - t, hh - t);
  shape.lineTo(-hs - t, hh - lip);
  shape.lineTo(-hs, hh - lip);
  shape.closePath();
  return shape;
}

/** Inject scan-front clip + hot glowing rim shader onto MeshStandardMaterial. */
function applyScanShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: { uScanY: { value: number }; uScanActive: { value: number } },
  key: string
) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uScanY = uniforms.uScanY;
    shader.uniforms.uScanActive = uniforms.uScanActive;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vScanWorldY;")
      .replace(
        "#include <worldpos_vertex>",
        "#include <worldpos_vertex>\nvScanWorldY = (modelMatrix * vec4(transformed, 1.0)).y;"
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uScanY;
        uniform float uScanActive;
        varying float vScanWorldY;`
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        if (vScanWorldY > uScanY) discard;`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        if (uScanActive > 0.01) {
          float distBelow = uScanY - vScanWorldY;
          if (distBelow >= 0.0 && distBelow < 0.18) {
            float t = 1.0 - distBelow / 0.18;
            vec3 orangeGlow = vec3(0.90, 0.48, 0.14);
            vec3 goldWhite = vec3(1.00, 0.95, 0.80);
            vec3 rimCol = mix(orangeGlow, goldWhite, smoothstep(0.45, 1.0, t));
            totalEmissiveRadiance += rimCol * (t * t * 2.8 * uScanActive);
          }
        }`
      );
  };
  mat.customProgramCacheKey = () => key;
}

const ARM_Y_POSITIONS = [3.0, -0.6, -4.2]; // 25%, 55%, 85% along 12.0 unit rail (y: +6 to -6)

export default function ScanToSteelScene({
  progressRef,
  reducedMotion = false,
  isMobile = false,
  lowPerf = false,
  onLowPerf,
  onCutProgress,
}: ScanToSteelSceneProps) {
  const { camera } = useThree();

  const assemblyRef = useRef<THREE.Group>(null);
  const scanPlaneRef = useRef<THREE.Mesh>(null);
  const scanCoreRef = useRef<THREE.Mesh>(null);
  const scanLightRef = useRef<THREE.PointLight>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const sparksRef = useRef<THREE.InstancedMesh>(null);
  const pointsRef = useRef<THREE.Points>(null);

  // Damped animation state
  const introTimeRef = useRef(0);
  const elapsedRef = useRef(0);
  const dampedPRef = useRef(0);
  const dampedScanY = useRef(6.8);
  const prevScanY = useRef(6.8);
  const dampedTurnY = useRef(0);
  const dampedScanGlow = useRef(0);
  const armFlareRef = useRef(0);

  // Performance monitor
  const perfRef = useRef({ frames: 0, elapsed: 0, tripped: false });

  // Mouse parallax + camera damping
  const mouseRef = useRef({ x: 0, y: 0 });
  const gimbalRef = useRef({ yaw: 0, pitch: 0 });
  const camPos = useRef(new THREE.Vector3(1.5, 1.8, isMobile ? 16.5 : 14.5));
  const camLook = useRef(new THREE.Vector3(isMobile ? 0 : 2.3, 0, 0));

  useEffect(() => {
    if (reducedMotion || isMobile) return;
    const onMove = (e: MouseEvent) => {
      mouseRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseRef.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, [reducedMotion, isMobile]);

  // 512px procedural brushed roughnessMap
  const brushedRoughnessMap = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "rgb(112,112,112)";
      ctx.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y++) {
        const n = Math.sin(y * 1.41) * 0.5 + Math.sin(y * 3.97) * 0.5;
        const v = Math.max(0, Math.min(255, Math.round(112 + n * 28 + ((y * 31) % 16) - 8)));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, 512, 1);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 4);
    return tex;
  }, []);

  // Shared scan uniforms
  const scanUniforms = useMemo(
    () => ({
      uScanY: { value: 6.8 },
      uScanActive: { value: 0 },
    }),
    []
  );

  const blueprintUniforms = useMemo(
    () => ({
      uScanY: { value: 6.8 },
      uRevealY: { value: 6.8 },
      uOpacity: { value: 0 },
    }),
    []
  );

  // Build geometries (1 mm = 0.01 units):
  // Rail: 41x41x3mm, L=1200mm (12.0 units)
  // Arm: 51x41x3mm, L=250mm (2.5 units) + Base Plate 61x60x6mm + Bolt + Porcelain Saddle + Power Cable
  const geometries = useMemo(() => {
    const railShape = createChannelShape(0.41, 0.41, 0.03, 0.14);
    const railGeo = new THREE.ExtrudeGeometry(railShape, {
      depth: 12.0,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
    });
    railGeo.rotateX(-Math.PI / 2);
    railGeo.translate(0, -6.0, 0);

    const armShape = createChannelShape(0.41, 0.51, 0.03, 0.14);
    const armGeo = new THREE.ExtrudeGeometry(armShape, {
      depth: 2.5,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
    });
    // Arm extends along +Z from z=0.235 to z=2.735

    const basePlateGeo = new THREE.BoxGeometry(0.61, 0.60, 0.06);
    const boltHeadGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 6);
    boltHeadGeo.rotateX(Math.PI / 2);
    const springNutGeo = new THREE.BoxGeometry(0.14, 0.08, 0.03);
    const saddleGeo = new THREE.BoxGeometry(0.26, 0.15, 0.28);
    const cableGeo = new THREE.CylinderGeometry(0.10, 0.10, 10.6, 16);

    // Blueprint EdgesGeometry for each part
    const railEdges = new THREE.EdgesGeometry(railGeo, 24);
    const armEdges = new THREE.EdgesGeometry(armGeo, 24);
    const basePlateEdges = new THREE.EdgesGeometry(basePlateGeo, 20);
    const saddleEdges = new THREE.EdgesGeometry(saddleGeo, 20);

    // Dimension lines (vertical rail length + arm projection ticks, NO text)
    const dimPts: number[] = [];
    // Vertical dimension line on left of rail (x = -0.65)
    dimPts.push(-0.65, -6.0, 0, -0.65, 6.0, 0);
    // Top & bottom ticks
    dimPts.push(-0.82, 6.0, 0, -0.45, 6.0, 0);
    dimPts.push(-0.82, -6.0, 0, -0.45, -6.0, 0);
    // Arm level ticks
    ARM_Y_POSITIONS.forEach((ay) => {
      dimPts.push(-0.74, ay, 0, -0.56, ay, 0);
    });
    // Horizontal arm projection dimension line under top arm
    dimPts.push(0.24, 2.45, 0.24, 0.24, 2.45, 2.74);
    dimPts.push(0.24, 2.35, 0.24, 0.24, 2.55, 0.24);
    dimPts.push(0.24, 2.35, 2.74, 0.24, 2.55, 2.74);

    const dimGeo = new THREE.BufferGeometry();
    dimGeo.setAttribute("position", new THREE.Float32BufferAttribute(dimPts, 3));

    return {
      railGeo,
      armGeo,
      basePlateGeo,
      boltHeadGeo,
      springNutGeo,
      saddleGeo,
      cableGeo,
      railEdges,
      armEdges,
      basePlateEdges,
      saddleEdges,
      dimGeo,
    };
  }, []);

  // Materials (Solid with scan shader, Porcelain, Dark Cable, Blueprint ShaderMaterial, Particles)
  const materials = useMemo(() => {
    const steelMat = new THREE.MeshStandardMaterial({
      color: "#b7c0c2",
      roughnessMap: brushedRoughnessMap,
      metalness: 0.9,
      roughness: 0.3,
    });
    applyScanShader(steelMat, scanUniforms, "scan-steel-v1");

    const darkHardwareMat = new THREE.MeshStandardMaterial({
      color: "#6d7876",
      roughnessMap: brushedRoughnessMap,
      metalness: 0.88,
      roughness: 0.34,
    });
    applyScanShader(darkHardwareMat, scanUniforms, "scan-hardware-v1");

    const porcelainMat = new THREE.MeshStandardMaterial({
      color: "#EEE9DA",
      metalness: 0.08,
      roughness: 0.22,
    });
    applyScanShader(porcelainMat, scanUniforms, "scan-porcelain-v1");

    const cableMat = new THREE.MeshStandardMaterial({
      color: "#1B2624",
      metalness: 0.15,
      roughness: 0.65,
    });
    applyScanShader(cableMat, scanUniforms, "scan-cable-v1");

    const blueprintMat = new THREE.ShaderMaterial({
      uniforms: {
        uScanY: blueprintUniforms.uScanY,
        uRevealY: blueprintUniforms.uRevealY,
        uOpacity: blueprintUniforms.uOpacity,
        uColor: { value: new THREE.Color("#CEC49E") },
      },
      vertexShader: `
        varying float vWorldY;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldY = wp.y;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uScanY;
        uniform float uRevealY;
        uniform float uOpacity;
        uniform vec3 uColor;
        varying float vWorldY;
        void main() {
          if (vWorldY < uRevealY) discard;
          float aboveScan = smoothstep(-0.15, 0.35, vWorldY - uScanY);
          float alpha = uOpacity * mix(0.08, 1.0, aboveScan);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const sparkMat = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    return { steelMat, darkHardwareMat, porcelainMat, cableMat, blueprintMat, sparkMat };
  }, [brushedRoughnessMap, scanUniforms, blueprintUniforms]);

  // 6000 Particles (2500 on isMobile) with 2 target sets: MAC Arch + Product Silhouette Edges
  const MAX_PARTICLES = isMobile ? 2500 : 6000;
  const particleResources = useMemo(() => {
    const startPos = new Float32Array(MAX_PARTICLES * 3);
    const targetArch = new Float32Array(MAX_PARTICLES * 3);
    const targetEdge = new Float32Array(MAX_PARTICLES * 3);
    const seeds = new Float32Array(MAX_PARTICLES);

    // Sample product edge vertices for targetEdge
    const edgePosAttr = geometries.railEdges.getAttribute("position") as THREE.BufferAttribute;
    const armEdgeAttr = geometries.armEdges.getAttribute("position") as THREE.BufferAttribute;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      // 1. Noise cloud start
      const r = 1.8 + Math.random() * 4.8;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      startPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      startPos[i * 3 + 1] = (Math.random() - 0.5) * 9.5;
      startPos[i * 3 + 2] = r * Math.cos(phi);

      // 2. MAC-style arch + 2 inner slanted roof lines
      if (i < MAX_PARTICLES * 0.72) {
        const u = Math.random() * Math.PI; // 0..pi arch
        const archR = 2.8 + (Math.random() - 0.5) * 0.22;
        targetArch[i * 3] = Math.cos(u) * archR;
        targetArch[i * 3 + 1] = Math.sin(u) * 2.2 - 0.5 + (Math.random() - 0.5) * 0.14;
        targetArch[i * 3 + 2] = (Math.random() - 0.5) * 0.25;
      } else {
        const side = i % 2 === 0 ? -1 : 1;
        const t = Math.random();
        targetArch[i * 3] = lerp(0, side * 1.9, t) + (Math.random() - 0.5) * 0.1;
        targetArch[i * 3 + 1] = lerp(1.3, -0.35, t) + (Math.random() - 0.5) * 0.1;
        targetArch[i * 3 + 2] = (Math.random() - 0.5) * 0.2;
      }

      // 3. Product silhouette edges (65% rail, 35% 3 arms)
      if (i < MAX_PARTICLES * 0.65) {
        const idx = Math.floor(Math.random() * edgePosAttr.count);
        targetEdge[i * 3] = edgePosAttr.getX(idx);
        targetEdge[i * 3 + 1] = edgePosAttr.getY(idx);
        targetEdge[i * 3 + 2] = edgePosAttr.getZ(idx);
      } else {
        const armIdx = i % ARM_Y_POSITIONS.length;
        const idx = Math.floor(Math.random() * armEdgeAttr.count);
        targetEdge[i * 3] = armEdgeAttr.getX(idx);
        targetEdge[i * 3 + 1] = armEdgeAttr.getY(idx) + ARM_Y_POSITIONS[armIdx];
        targetEdge[i * 3 + 2] = armEdgeAttr.getZ(idx) + 0.235;
      }

      seeds[i] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(startPos, 3));
    geo.setAttribute("aTargetArch", new THREE.BufferAttribute(targetArch, 3));
    geo.setAttribute("aTargetEdge", new THREE.BufferAttribute(targetEdge, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMorph1: { value: 0 },
        uMorph2: { value: 0 },
        uOpacity: { value: 1 },
        uColorGold: { value: new THREE.Color("#C8A94A") },
        uColorBeige: { value: new THREE.Color("#CEC49E") },
      },
      vertexShader: `
        attribute vec3 aTargetArch;
        attribute vec3 aTargetEdge;
        attribute float aSeed;
        uniform float uTime;
        uniform float uMorph1;
        uniform float uMorph2;
        varying float vHeat;

        void main() {
          float delay = aSeed * 0.35;
          float m1 = smoothstep(0.0, 1.0, clamp((uMorph1 - delay * 0.5) / (1.0 - delay * 0.5), 0.0, 1.0));
          float m2 = smoothstep(0.0, 1.0, clamp((uMorph2 - delay * 0.4) / (1.0 - delay * 0.4), 0.0, 1.0));

          vec3 p1 = mix(position, aTargetArch, m1);
          vec3 p2 = mix(p1, aTargetEdge, m2);

          // Curl-like drift (fades out as particles lock onto blueprint)
          float driftAmp = (1.0 - m2 * 0.85) * 0.22;
          p2.x += sin(uTime * 1.1 + aSeed * 18.0 + p2.y * 0.6) * driftAmp;
          p2.y += cos(uTime * 0.9 + aSeed * 14.0 + p2.x * 0.7) * driftAmp;
          p2.z += sin(uTime * 1.3 + aSeed * 22.0) * driftAmp;

          vHeat = aSeed;
          vec4 mvPosition = modelViewMatrix * vec4(p2, 1.0);
          gl_PointSize = (18.0 / max(1.0, -mvPosition.z)) * (0.65 + aSeed * 0.75);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColorGold;
        uniform vec3 uColorBeige;
        varying float vHeat;
        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;
          float alpha = smoothstep(0.5, 0.05, d) * uOpacity * 0.85;
          vec3 col = mix(uColorBeige, uColorGold, vHeat);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { geo, mat };
  }, [MAX_PARTICLES, geometries.railEdges, geometries.armEdges]);

  // Sparks InstancedMesh pool (max 120 / 40 on isMobile)
  const MAX_SPARKS = isMobile ? 40 : 120;
  const sparkState = useMemo(() => {
    return {
      pos: new Float32Array(MAX_SPARKS * 3),
      vel: new Float32Array(MAX_SPARKS * 3),
      life: new Float32Array(MAX_SPARKS),
      maxLife: new Float32Array(MAX_SPARKS),
      cursor: 0,
      dummy: new THREE.Object3D(),
      dir: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      quat: new THREE.Quaternion(),
      birthCol: new THREE.Color("#FFF1CC"),
      midCol: new THREE.Color("#E57C23"),
      deadCol: new THREE.Color("#2A180E"),
      tmpCol: new THREE.Color(),
      tmpCamPos: new THREE.Vector3(),
      tmpLookPos: new THREE.Vector3(),
    };
  }, [MAX_SPARKS]);

  const sparkGeo = useMemo(() => new THREE.PlaneGeometry(0.025, 0.16), []);

  // Dispose all procedural resources on unmount
  useEffect(() => {
    return () => {
      brushedRoughnessMap.dispose();
      Object.values(geometries).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
      particleResources.geo.dispose();
      particleResources.mat.dispose();
      sparkGeo.dispose();
    };
  }, [brushedRoughnessMap, geometries, materials, particleResources, sparkGeo]);

  const pivotX = isMobile ? 0 : 2.35;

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

    // 4-second automatic intro (p: 0 -> 0.30), handed over smoothly via damp
    introTimeRef.current = Math.min(4.0, introTimeRef.current + dt);
    const introP = smoothstep(introTimeRef.current / 4.0) * 0.30;
    const targetP = Math.max(progressRef.current, introP);
    dampedPRef.current = THREE.MathUtils.damp(dampedPRef.current, targetP, 5.5, dt);
    const p = dampedPRef.current;

    if (onCutProgress) onCutProgress(p);

    // Phase 1 (0.00-0.18): Cloud -> MAC Arch
    const targetMorph1 = smoothstep(p / 0.18);
    // Phase 2 (0.18-0.38): Arch -> Blueprint Edges + Blueprint Draw-on
    const targetMorph2 = p > 0.18 ? smoothstep((p - 0.18) / 0.20) : 0;
    const revealP = p > 0.20 ? smoothstep((p - 0.20) / 0.18) : 0;
    const targetRevealY = lerp(6.6, -6.6, revealP);

    // Particle opacity fades out once blueprint & scan take over
    const partOpacity = p < 0.38 ? 1.0 : Math.max(0, 1.0 - smoothstep((p - 0.38) / 0.16));

    // Blueprint opacity: rises in 0.18-0.38, fades out in 0.80-0.95
    let bpOpacity = 0;
    if (p > 0.18 && p < 0.80) {
      bpOpacity = smoothstep((p - 0.18) / 0.12) * 0.55;
    } else if (p >= 0.80) {
      bpOpacity = (1 - smoothstep((p - 0.80) / 0.15)) * 0.55;
    }

    // Phase 3 (0.38-0.80): Scan front travels top (+6.4) to bottom (-6.4)
    let targetScanY = 6.6;
    if (p < 0.38) {
      targetScanY = 6.6;
    } else if (p <= 0.80) {
      const scanT = smoothstep((p - 0.38) / 0.42);
      targetScanY = lerp(6.4, -6.4, scanT);
    } else {
      targetScanY = -6.6;
    }

    dampedScanY.current = THREE.MathUtils.damp(dampedScanY.current, targetScanY, 9.0, dt);
    const scanSpeed = Math.abs(dampedScanY.current - prevScanY.current) / Math.max(0.001, dt);
    prevScanY.current = dampedScanY.current;

    const isScanning = p > 0.38 && p < 0.80;
    const targetGlow = isScanning ? 1.0 : p >= 0.80 ? Math.max(0, 1 - (p - 0.80) / 0.12) : 0;
    dampedScanGlow.current = THREE.MathUtils.damp(dampedScanGlow.current, targetGlow, 8.0, dt);

    // Detect crossing arm heights for spark burst & brief flare
    let crossingArm = false;
    for (let i = 0; i < ARM_Y_POSITIONS.length; i++) {
      if (Math.abs(dampedScanY.current - ARM_Y_POSITIONS[i]) < 0.35 && isScanning) {
        crossingArm = true;
        armFlareRef.current = Math.max(armFlareRef.current, 1.0);
      }
    }
    armFlareRef.current = THREE.MathUtils.damp(armFlareRef.current, 0, 6.0, dt);

    // Update shader uniforms
    scanUniforms.uScanY.value = dampedScanY.current;
    scanUniforms.uScanActive.value = dampedScanGlow.current;
    blueprintUniforms.uScanY.value = dampedScanY.current;
    blueprintUniforms.uRevealY.value = targetRevealY;
    blueprintUniforms.uOpacity.value = bpOpacity;

    particleResources.mat.uniforms.uTime.value = elapsedRef.current;
    particleResources.mat.uniforms.uMorph1.value = targetMorph1;
    particleResources.mat.uniforms.uMorph2.value = targetMorph2;
    particleResources.mat.uniforms.uOpacity.value = partOpacity;
    if (pointsRef.current) {
      pointsRef.current.visible = partOpacity > 0.01;
      const activeCount = lowPerf && !isMobile ? Math.min(2500, MAX_PARTICLES) : MAX_PARTICLES;
      particleResources.geo.setDrawRange(0, activeCount);
    }

    // Update scan plane & light
    if (scanPlaneRef.current && scanCoreRef.current) {
      const showScan = dampedScanGlow.current > 0.02 && p > 0.36;
      scanPlaneRef.current.visible = showScan;
      scanCoreRef.current.visible = showScan;
      scanPlaneRef.current.position.y = dampedScanY.current;
      scanCoreRef.current.position.y = dampedScanY.current;
      (scanPlaneRef.current.material as THREE.MeshBasicMaterial).opacity = 0.28 * dampedScanGlow.current;
      (scanCoreRef.current.material as THREE.MeshBasicMaterial).opacity = 0.95 * dampedScanGlow.current;
    }
    if (scanLightRef.current) {
      scanLightRef.current.position.set(pivotX, dampedScanY.current, 1.6);
      scanLightRef.current.intensity = (2.8 + armFlareRef.current * 2.5) * dampedScanGlow.current;
    }

    // Turntable rotation in Phase 4 (0.80-1.00)
    const targetTurnY = p > 0.80 ? ((p - 0.80) / 0.20) * 0.45 + Math.sin(elapsedRef.current * 0.35) * 0.12 : 0;
    dampedTurnY.current = THREE.MathUtils.damp(dampedTurnY.current, targetTurnY, 4.0, dt);
    if (assemblyRef.current) {
      assemblyRef.current.rotation.y = -0.35 + dampedTurnY.current;
    }
    if (rimLightRef.current) {
      rimLightRef.current.intensity = p > 0.80 ? smoothstep((p - 0.80) / 0.20) * 1.8 : 0.4;
    }

    // Sparks along scan line
    const activeSparkCap = lowPerf ? Math.floor(MAX_SPARKS / 2) : MAX_SPARKS;
    if (sparksRef.current) {
      if (isScanning && scanSpeed > 0.02) {
        const emitCount = crossingArm ? (isMobile ? 4 : 8) : isMobile ? 1 : 3;
        for (let e = 0; e < emitCount; e++) {
          const idx = sparkState.cursor;
          sparkState.cursor = (sparkState.cursor + 1) % activeSparkCap;
          const zSpread = crossingArm ? Math.random() * 2.5 : (Math.random() - 0.5) * 0.5;
          sparkState.pos[idx * 3] = (Math.random() - 0.5) * 0.45;
          sparkState.pos[idx * 3 + 1] = dampedScanY.current;
          sparkState.pos[idx * 3 + 2] = zSpread;
          const angle = Math.random() * Math.PI * 2;
          const spd = (crossingArm ? 1.8 : 1.0) + Math.random() * 2.4;
          sparkState.vel[idx * 3] = Math.cos(angle) * spd;
          sparkState.vel[idx * 3 + 1] = (Math.random() - 0.3) * 2.2;
          sparkState.vel[idx * 3 + 2] = Math.sin(angle) * spd;
          const life = 0.35 + Math.random() * 0.45;
          sparkState.life[idx] = life;
          sparkState.maxLife[idx] = life;
        }
      }

      for (let i = 0; i < MAX_SPARKS; i++) {
        if (i < activeSparkCap && sparkState.life[i] > 0) {
          sparkState.life[i] -= dt;
          sparkState.vel[i * 3 + 1] -= 5.5 * dt;
          sparkState.pos[i * 3] += sparkState.vel[i * 3] * dt;
          sparkState.pos[i * 3 + 1] += sparkState.vel[i * 3 + 1] * dt;
          sparkState.pos[i * 3 + 2] += sparkState.vel[i * 3 + 2] * dt;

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
          sparkState.dummy.scale.set(t, t * (0.6 + spd * 0.4), t);
          sparkState.dummy.updateMatrix();
          sparksRef.current.setMatrixAt(i, sparkState.dummy.matrix);

          if (t > 0.6) {
            sparkState.tmpCol.lerpColors(sparkState.midCol, sparkState.birthCol, (t - 0.6) / 0.4);
          } else {
            sparkState.tmpCol.lerpColors(sparkState.deadCol, sparkState.midCol, t / 0.6);
          }
          sparksRef.current.setColorAt(i, sparkState.tmpCol);
        } else {
          sparkState.dummy.position.set(0, -30, 0);
          sparkState.dummy.scale.setScalar(0.0001);
          sparkState.dummy.updateMatrix();
          sparksRef.current.setMatrixAt(i, sparkState.dummy.matrix);
        }
      }
      sparksRef.current.instanceMatrix.needsUpdate = true;
      if (sparksRef.current.instanceColor) sparksRef.current.instanceColor.needsUpdate = true;
    }

    // Damped camera trajectory across all 4 phases + mouse parallax
    if (!reducedMotion && !isMobile) {
      gimbalRef.current.yaw = THREE.MathUtils.damp(gimbalRef.current.yaw, mouseRef.current.x * 0.04, 5, dt);
      gimbalRef.current.pitch = THREE.MathUtils.damp(gimbalRef.current.pitch, -mouseRef.current.y * 0.025, 5, dt);
    }

    const baseDist = isMobile ? 17.0 : 14.5;
    let orbitAz = 0.25;
    let camY = 1.6;
    let dist = baseDist;

    if (p < 0.18) {
      const t = smoothstep(p / 0.18);
      dist = lerp(baseDist + 2.2, baseDist + 0.6, t);
      orbitAz = lerp(0.05, 0.18, t);
      camY = lerp(0.8, 1.4, t);
    } else if (p < 0.38) {
      const t = smoothstep((p - 0.18) / 0.20);
      dist = lerp(baseDist + 0.6, baseDist, t);
      orbitAz = lerp(0.18, 0.42, t);
      camY = lerp(1.4, 2.0, t);
    } else if (p < 0.80) {
      const t = smoothstep((p - 0.38) / 0.42);
      orbitAz = lerp(0.42, 0.72, t);
      camY = lerp(2.0, 1.0, t);
      dist = lerp(baseDist, baseDist - 0.5, Math.sin(t * Math.PI));
    } else {
      const t = smoothstep((p - 0.80) / 0.20);
      orbitAz = lerp(0.72, 0.48, t);
      camY = lerp(1.0, 1.5, t);
      dist = lerp(baseDist, baseDist + 0.8, t);
    }

    sparkState.tmpCamPos.set(
      pivotX * 0.55 + Math.sin(orbitAz) * dist * 0.45 + gimbalRef.current.yaw * 2.2,
      camY + gimbalRef.current.pitch * 1.4,
      Math.cos(orbitAz) * dist
    );
    sparkState.tmpLookPos.set(pivotX * 0.55, 0, 0.6);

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
      <fog attach="fog" args={["#122A27", 14, 38]} />
      <hemisphereLight args={["#EEE9DA", "#122A27", 0.52]} />
      <directionalLight
        position={[7, 12, 9]}
        intensity={2.0}
        color="#FAF6EC"
        castShadow={!isMobile}
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[-7, 6, -5]} intensity={1.1} color="#9DB0A9" />
      <pointLight ref={rimLightRef} position={[pivotX + 3.5, 2.0, -3.5]} color="#C8A94A" intensity={0.6} distance={16} />

      {/* Offline procedural softbox environment */}
      <Environment background={false} resolution={256} frames={1}>
        <mesh position={[0, 14, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[34, 22, 1]}>
          <planeGeometry />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 4, 16]} rotation={[0, Math.PI, 0]} scale={[28, 18, 1]}>
          <planeGeometry />
          <meshBasicMaterial color="#EEE9DA" />
        </mesh>
        <mesh position={[-14, 3, -6]} rotation={[0, Math.PI / 3, 0]} scale={[16, 24, 1]}>
          <planeGeometry />
          <meshBasicMaterial color="#9DB0A9" />
        </mesh>
        <mesh position={[14, 4, 4]} rotation={[0, -Math.PI / 3, 0]} scale={[16, 20, 1]}>
          <planeGeometry />
          <meshBasicMaterial color="#C8A94A" />
        </mesh>
      </Environment>

      {/* Subtle contact shadow on ground below rail */}
      <ContactShadows
        position={[pivotX, -6.2, 0.8]}
        opacity={0.48}
        scale={14}
        blur={2.4}
        far={4}
        resolution={isMobile ? 128 : 256}
        color="#071210"
      />

      {/* Main Product Assembly centered-right so hero headline remains unobstructed */}
      <group ref={assemblyRef} position={[pivotX, 0, 0]}>
        {/* LAYER 1: SOLID BRUSHED STEEL */}
        <mesh geometry={geometries.railGeo} material={materials.steelMat} castShadow receiveShadow />
        {ARM_Y_POSITIONS.map((ay, idx) => (
          <group key={`solid-arm-${idx}`} position={[0, ay, 0]}>
            <mesh geometry={geometries.basePlateGeo} material={materials.darkHardwareMat} position={[0, 0, 0.235]} castShadow />
            <mesh geometry={geometries.armGeo} material={materials.steelMat} position={[0, 0, 0.265]} castShadow receiveShadow />
            <mesh geometry={geometries.springNutGeo} material={materials.darkHardwareMat} position={[0, 0.18, 0.205]} />
            <mesh geometry={geometries.boltHeadGeo} material={materials.darkHardwareMat} position={[0, 0.18, 0.28]} />
            <mesh geometry={geometries.boltHeadGeo} material={materials.darkHardwareMat} position={[0, -0.18, 0.28]} />
            <mesh geometry={geometries.saddleGeo} material={materials.porcelainMat} position={[0, 0.33, 1.65]} castShadow />
          </group>
        ))}
        {/* Thick dark power cable resting across the 3 porcelain saddles */}
        <mesh geometry={geometries.cableGeo} material={materials.cableMat} position={[0, -0.5, 1.65]} castShadow />

        {/* LAYER 2: BLUEPRINT EDGES + DIMENSION LINES */}
        <lineSegments geometry={geometries.railEdges} material={materials.blueprintMat} />
        <lineSegments geometry={geometries.dimGeo} material={materials.blueprintMat} />
        {ARM_Y_POSITIONS.map((ay, idx) => (
          <group key={`bp-arm-${idx}`} position={[0, ay, 0]}>
            <lineSegments geometry={geometries.basePlateEdges} material={materials.blueprintMat} position={[0, 0, 0.235]} />
            <lineSegments geometry={geometries.armEdges} material={materials.blueprintMat} position={[0, 0, 0.265]} />
            <lineSegments geometry={geometries.saddleEdges} material={materials.blueprintMat} position={[0, 0.33, 1.65]} />
          </group>
        ))}

        {/* LAYER 3: SCAN FRONT (Glowing plane + core + PointLight) */}
        <mesh ref={scanPlaneRef} position={[0, 6.4, 1.2]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
          <planeGeometry args={[2.2, 3.8]} />
          <meshBasicMaterial
            color="#C8A94A"
            transparent
            opacity={0.28}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh ref={scanCoreRef} position={[0, 6.4, 1.2]} visible={false}>
          <boxGeometry args={[1.4, 0.03, 3.4]} />
          <meshBasicMaterial color="#FFF1CC" transparent opacity={0.95} blending={THREE.AdditiveBlending} />
        </mesh>

        {/* Particles (Arch morph -> Blueprint Edges) */}
        <points ref={pointsRef} geometry={particleResources.geo} material={particleResources.mat} frustumCulled={false} />

        {/* Sparks along scan line */}
        <instancedMesh ref={sparksRef} args={[sparkGeo, materials.sparkMat, MAX_SPARKS]} frustumCulled={false} />
      </group>

      <pointLight ref={scanLightRef} color="#FFF1CC" intensity={0} distance={8} decay={2} />
    </>
  );
}
