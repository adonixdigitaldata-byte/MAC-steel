"use client";

import React, { useEffect, useState, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import {
  EffectComposer,
  Bloom,
  DepthOfField,
  Noise,
  Vignette,
  BrightnessContrast,
} from "@react-three/postprocessing";
import * as THREE from "three";
import AssemblyHeroScene, { getHeroTune } from "./AssemblyHeroScene";
import { useCart } from "@/components/cart";

interface HeroCanvasProps {
  progressRef: React.MutableRefObject<number>;
}

/** Static inline SVG fallback of the finished L-shaped shelf bracket assembly. */
function BracketAssemblyFallbackSvg() {
  return (
    <div className="absolute inset-0 flex items-center justify-end pr-8 lg:pr-20 pointer-events-none select-none bg-[#122A27]">
      <div className="relative w-full max-w-[480px] aspect-[4/3] flex items-center justify-center">
        <div className="absolute inset-10 rounded-full bg-[#C8A94A]/15 blur-3xl" />
        <svg
          viewBox="0 0 360 280"
          className="relative w-full h-full drop-shadow-[0_0_24px_rgba(200,169,74,0.32)]"
          role="img"
          aria-label="Assembled L-shaped steel shelf bracket"
        >
          <defs>
            <linearGradient id="bracketSteel" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#CFD6D8" />
              <stop offset="50%" stopColor="#949EA2" />
              <stop offset="100%" stopColor="#697477" />
            </linearGradient>
          </defs>

          {/* Vertical Base Plate (wall plate) */}
          <rect
            x="95"
            y="88"
            width="170"
            height="135"
            rx="10"
            fill="url(#bracketSteel)"
            stroke="#C8A94A"
            strokeWidth="1.6"
            strokeOpacity="0.7"
          />
          {/* Base plate central slot + 4 corner bolts */}
          <rect x="160" y="148" width="40" height="12" rx="6" fill="#122A27" stroke="#CEC49E" strokeWidth="1.2" />
          {[
            [116, 108],
            [244, 108],
            [116, 204],
            [244, 204],
          ].map(([cx, cy], idx) => (
            <g key={idx}>
              <circle cx={cx} cy={cy} r="9" fill="#4F6661" stroke="#CEC49E" strokeWidth="1.2" />
              <polygon
                points={`${cx},${cy - 5} ${cx + 4.5},${cy - 2.5} ${cx + 4.5},${cy + 2.5} ${cx},${cy + 5} ${cx - 4.5},${cy + 2.5} ${cx - 4.5},${cy - 2.5}`}
                fill="#D4D8DA"
              />
            </g>
          ))}

          {/* Horizontal Top Plate (perspective top shelf) */}
          <polygon
            points="95,88 265,88 290,52 120,52"
            fill="url(#bracketSteel)"
            stroke="#FFF1CC"
            strokeWidth="1.6"
          />
          {/* Central arch slot on top plate */}
          <path
            d="M 164 74 A 18 14 0 0 1 200 74 L 193 74 A 11 8 0 0 0 171 74 Z"
            fill="#122A27"
            stroke="#CEC49E"
            strokeWidth="1.1"
          />

          {/* Left & Right Welded Gussets */}
          <polygon points="128,88 128,176 146,112" fill="#8B9498" stroke="#C8A94A" strokeWidth="1.2" />
          <polygon points="232,88 232,176 250,112" fill="#8B9498" stroke="#C8A94A" strokeWidth="1.2" />
        </svg>
      </div>
    </div>
  );
}

export default function HeroCanvas({ progressRef }: HeroCanvasProps) {
  const { miniCartOpen } = useCart();
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [webglFailed, setWebglFailed] = useState(false);
  const [lowPerf, setLowPerf] = useState(false);
  const [tune] = useState(() => getHeroTune());
  const [bloomIntensity, setBloomIntensity] = useState(tune.bloomIntensity);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const testCanvas = document.createElement("canvas");
      const ctx = testCanvas.getContext("webgl2") || testCanvas.getContext("webgl");
      if (!ctx) setWebglFailed(true);
    } catch {
      setWebglFailed(true);
    }

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);

    const checkViewport = () => setIsMobile(window.innerWidth < 840);
    checkViewport();
    window.addEventListener("resize", checkViewport, { passive: true });

    const el = containerRef.current;
    if (el && typeof IntersectionObserver !== "undefined") {
      const observer = new IntersectionObserver(
        ([entry]) => setIsVisible(entry.isIntersecting),
        { root: null, rootMargin: "100px", threshold: 0 }
      );
      observer.observe(el);
      return () => {
        observer.disconnect();
        mq.removeEventListener("change", onChange);
        window.removeEventListener("resize", checkViewport);
      };
    }

    return () => {
      mq.removeEventListener("change", onChange);
      window.removeEventListener("resize", checkViewport);
    };
  }, []);

  if (reducedMotion || webglFailed) {
    return (
      <div ref={containerRef} className="absolute inset-0 select-none pointer-events-none">
        <BracketAssemblyFallbackSvg />
      </div>
    );
  }

  return (
    <div ref={containerRef} className="absolute inset-0 select-none pointer-events-none">
      <Canvas
        frameloop={isVisible && !miniCartOpen ? "always" : "never"}
        dpr={lowPerf ? 1 : [1, isMobile ? 1.25 : 2]}
        camera={{
          position: [0.4, 1.5, isMobile ? 4.2 : 3.2],
          fov: isMobile ? 46 : 36,
          near: 0.3,
          far: 40,
        }}
        gl={{
          antialias: !isMobile && !lowPerf,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: tune.exposure,
        }}
        shadows={!isMobile}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            setWebglFailed(true);
          });
        }}
        className="w-full h-full"
      >
        <color attach="background" args={["#17352F"]} />
        <React.Suspense fallback={null}>
          <AssemblyHeroScene
            progressRef={progressRef}
            reducedMotion={reducedMotion}
            isMobile={isMobile}
            lowPerf={lowPerf}
            onLowPerf={() => setLowPerf(true)}
            onBloomChange={(b) => {
              if (Math.abs(b - bloomIntensity) > 0.05) {
                setBloomIntensity(b);
              }
            }}
          />

          {/* Desktop-only Post-processing */}
          {!reducedMotion && !isMobile && (
            <EffectComposer multisampling={lowPerf ? 0 : 4} enableNormalPass={false}>
              <Bloom
                luminanceThreshold={tune.bloomThreshold}
                luminanceSmoothing={0.25}
                intensity={bloomIntensity}
                mipmapBlur
              />
              {!lowPerf ? (
                <DepthOfField focusDistance={0.0} focalLength={0.02} bokehScale={1.0} />
              ) : (
                <></>
              )}
              <Noise opacity={0.015} />
              <BrightnessContrast brightness={0} contrast={0.04} />
              <Vignette eskil={false} offset={0.28} darkness={0.30} />
            </EffectComposer>
          )}
        </React.Suspense>
      </Canvas>
    </div>
  );
}
