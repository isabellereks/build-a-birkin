"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useState, useSyncExternalStore } from "react";
import * as THREE from "three";
import { StageEngine } from "@/lib/bag/stage-engine";
import { installEnvironment, LIGHTING } from "@/lib/bag/studio";
import type { BirkinConfig } from "@/lib/types";
import { PLATE_NOTES } from "./plate-notes";

/* ── prefers-reduced-motion ───────────────────────────────────────────── */
const motionQuery = "(prefers-reduced-motion: reduce)";
function subscribeMotion(cb: () => void) {
  const mq = window.matchMedia(motionQuery);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const useReducedMotion = () =>
  useSyncExternalStore(subscribeMotion, () => window.matchMedia(motionQuery).matches, () => false);

interface StageProps {
  config: BirkinConfig;
  open: boolean;
  showNotes: boolean;
  label: string;
  /** First frame painted. */
  onReady?: () => void;
}

export default function StageCanvas({ config, open, showNotes, label, onReady }: StageProps) {
  const reduced = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [engine] = useState(() => new StageEngine(PLATE_NOTES.map((n) => n.id)));

  useEffect(() => engine.setReduced(reduced), [engine, reduced]);
  useEffect(() => engine.setConfig(config), [engine, config]);
  useEffect(() => engine.setOpen(open), [engine, open]);
  useEffect(() => engine.setNotes(showNotes), [engine, showNotes]);
  useEffect(() => {
    engine.setOnFirstFrame(() => {
      setReady(true);
      onReady?.();
    });
    return () => engine.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onReady is read once, at the first frame
  }, [engine]);

  return (
    <div
      role="group"
      aria-roledescription="turntable"
      aria-label={`${label}. Drag or use the arrow keys to turn the bag.`}
      tabIndex={0}
      className="absolute inset-0 cursor-grab touch-pan-y select-none outline-offset-[-4px] active:cursor-grabbing"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        engine.pointerDown(e.pointerId, e.clientX, e.clientY, e.currentTarget.clientWidth, e.pointerType === "mouse");
      }}
      onPointerMove={(e) => engine.pointerMove(e.pointerId, e.clientX, e.clientY)}
      onPointerUp={(e) => engine.pointerUp(e.pointerId)}
      onPointerCancel={(e) => engine.pointerUp(e.pointerId)}
      onKeyDown={(e) => { if (engine.key(e.key)) e.preventDefault(); }}
    >
      <div
        className="absolute inset-0 transition-opacity ease-hammer"
        style={{ opacity: ready ? 1 : 0, transitionDuration: reduced ? "0ms" : "700ms" }}
      >
        <Canvas
          frameloop="demand"
          dpr={[1, 2]}
          shadows={{ type: THREE.PCFShadowMap }}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          camera={{ fov: LIGHTING.fov, near: 0.1, far: 40, position: [0, 0.8, 6] }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.NeutralToneMapping;
            gl.toneMappingExposure = LIGHTING.exposure;
            gl.setClearColor(0x000000, 0);
          }}
          aria-hidden
        >
          <Scene engine={engine} />
        </Canvas>
        {/* Plate notes: positioned each frame by the engine (projected anchors, hidden when occluded). */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" style={{ visibility: showNotes ? "visible" : "hidden" }}>
          {PLATE_NOTES.map((n, i) => (
            <span
              key={n.id}
              ref={(el) => engine.setMark(i, el)}
              className="absolute top-0 left-0 flex size-[18px] items-center justify-center rounded-full border border-ink bg-stock font-sans text-[11px] leading-none text-ink tabular-nums transition-opacity duration-200 will-change-transform"
              style={{ opacity: 0 }}
            >
              {n.number}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Scene({ engine }: { engine: StageEngine }) {
  const { gl, scene, invalidate, size } = useThree();

  useEffect(() => {
    engine.setInvalidate(invalidate);
    invalidate();
    return () => engine.setInvalidate(() => {});
  }, [engine, invalidate]);

  useEffect(() => engine.setViewport(size.width, size.height), [engine, size.width, size.height]);

  // Environment: lighting only; the seamless is the page behind a transparent canvas.
  useEffect(() => {
    const cleanup = installEnvironment(scene, gl);
    invalidate();
    return cleanup;
  }, [gl, scene, invalidate]);

  useFrame(({ camera }, delta) => engine.frame(delta, camera as THREE.PerspectiveCamera), -1);

  return <primitive object={engine.root} />;
}
