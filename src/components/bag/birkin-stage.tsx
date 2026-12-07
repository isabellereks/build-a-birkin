"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Outline } from "@/components/catalogue/plate";
import { lotDescription } from "@/lib/catalogue";
import type { BirkinConfig } from "@/lib/types";

export interface BirkinStageProps {
  config: BirkinConfig;
  /** Flap open (true) or closed. */
  open?: boolean;
  /** Numbered plate notes pinned to the bag's parts. */
  showNotes?: boolean;
  className?: string;
}

/* The WebGL plate is client-only; the loader holds the seamless until its first frame. */
const StageCanvas = dynamic(() => import("./stage-canvas"), { ssr: false, loading: () => null });

const noSubscribe = () => () => {};
let webglSupport: boolean | null = null;
function canDrawWebGL() {
  if (webglSupport !== null) return webglSupport;
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") ?? c.getContext("webgl");
    webglSupport = !!gl;
    (gl as WebGLRenderingContext | null)?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webglSupport = false;
  }
  return webglSupport;
}

/** If the 3D plate throws (lost context, driver refusal), the page keeps working on the drawn plate. */
class PlateBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {}
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** The bag drawn to scale in a 1px line: the loader's ground, and the plate where WebGL is unavailable. */
function DrawnPlate({ config, note, busy }: { config: BirkinConfig; note: string; busy?: boolean }) {
  return (
    <div className="absolute inset-x-0 top-0 bottom-32 flex flex-col items-center justify-center" role={busy ? "status" : undefined}>
      <div className="relative aspect-[3/4] h-[62%] max-h-[30rem] opacity-60">
        <Outline config={config} stroke="var(--color-rule-strong)" />
      </div>
      <div className="mt-4 flex flex-col items-center gap-2">
        {busy && <span aria-hidden className="plate-loader block h-px w-24 overflow-hidden bg-rule" />}
        <p className="text-folio text-ink-mute">{note}</p>
      </div>
    </div>
  );
}

/** The live 3D plate: the bag on the studio seamless, turned by dragging. */
export function BirkinStage({ config, open = false, showNotes = false, className }: BirkinStageProps) {
  // null on the server and during hydration; the browser's answer afterwards.
  const supported = useSyncExternalStore(noSubscribe, canDrawWebGL, () => null);
  const [ready, setReady] = useState(false);
  const [showLoader, setShowLoader] = useState(false);

  useEffect(() => {
    // Only show the loader if the plate is not there almost at once.
    const t = window.setTimeout(() => setShowLoader(true), 180);
    return () => window.clearTimeout(t);
  }, []);

  const label = `Plate: ${lotDescription(config).toLowerCase()}`;
  const fallback = <DrawnPlate config={config} note="This browser cannot draw the bag in three dimensions." />;

  return (
    <div className={className} style={{ background: "var(--color-seamless)" }}>
      <div className="relative size-full overflow-hidden">
        {supported === false ? (
          fallback
        ) : (
          <>
            <div
              aria-hidden={ready}
              className="pointer-events-none absolute inset-0 transition-opacity duration-500 ease-hammer"
              style={{ opacity: !ready && showLoader ? 1 : 0 }}
            >
              <DrawnPlate config={config} note="Preparing the plate" busy={!ready} />
            </div>
            {supported && (
              <PlateBoundary fallback={fallback}>
                <StageCanvas config={config} open={open} showNotes={showNotes} label={label} onReady={() => setReady(true)} />
              </PlateBoundary>
            )}
          </>
        )}
      </div>
    </div>
  );
}
