"use client";

import { useEffect, useRef, useState } from "react";
import { getColour, getModel, getSize } from "@/lib/catalogue";
import { bodyPath, detailPaths, handlePath } from "@/lib/outline";
import type { BirkinConfig } from "@/lib/types";
import { requestThumbnail, revealSlot, watchVisibility } from "./thumbnail-queue";

/** Shared drawing scale: every plate is 60 × 80 cm, base 16 cm above the foot. */
export function Outline({ config, stroke }: { config: BirkinConfig; stroke: string }) {
  const size = getSize(config.size);
  const w = size?.widthCm ?? 36;
  const h = size?.heightCm ?? 28;
  const model = getModel(config.model);
  const shoulder = config.size.startsWith("shoulder") || model?.id.includes("shoulder");
  const d = detailPaths(w, h);
  const noHardware = config.model === "shadow";
  return (
    <svg viewBox="-30 -64 60 80" className="absolute inset-0 size-full" aria-hidden="true">
      <g fill="none" stroke={stroke} strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinejoin="round">
        <path d={handlePath(w, h, { handle: shoulder ? 0.9 : 0.36 })} vectorEffect="non-scaling-stroke" />
        <path d={bodyPath(w, h)} vectorEffect="non-scaling-stroke" />
        <path d={d.flap} vectorEffect="non-scaling-stroke" />
        {!noHardware && <path d={d.straps} vectorEffect="non-scaling-stroke" />}
        {!noHardware && <path d={d.lock} vectorEffect="non-scaling-stroke" />}
      </g>
    </svg>
  );
}

/**
 * A lot plate. Before its render arrives it is the same studio seamless the render
 * is made on, with the size drawn to scale in a faint 1px line and a chip of the
 * leather's colour, so the render develops in place rather than replacing a
 * different picture.
 */
export function Plate({ config, thumbSize = 480, className = "" }: { config: BirkinConfig; thumbSize?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const colour = getColour(config.colour);
  const hex = colour?.hex ?? "#E8E5E0";

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancel: (() => void) | null = null;
    let stop = () => {};
    stop = watchVisibility(el, (visible) => {
      if (visible && !cancel) {
        cancel = requestThumbnail(config, thumbSize, (s) => {
          if (s) setSrc(s);
          else setUnavailable(true);
          stop();
        });
      } else if (!visible && cancel) {
        cancel();
        cancel = null;
      }
    });
    return () => {
      stop();
      cancel?.();
    };
  }, [config, thumbSize]);

  const onLoad = () => {
    window.setTimeout(() => setLoaded(true), revealSlot());
  };

  return (
    <div ref={ref} className={`relative aspect-[3/4] overflow-hidden bg-seamless ${className}`}>
      <div
        className="absolute inset-0 transition-opacity duration-500 ease-hammer"
        style={{ opacity: loaded ? 0 : 1 }}
        aria-hidden
      >
        <div className="absolute inset-0 opacity-50">
          <Outline config={config} stroke="var(--color-rule-strong)" />
        </div>
        {!unavailable && <span aria-hidden className="plate-loader absolute inset-x-[30%] top-[78%] block h-px overflow-hidden bg-rule" />}
        <p className="absolute bottom-3 left-3.5 flex items-center gap-2 text-folio text-ink-mute">
          <span className="inline-block size-2.5 ring-1 ring-black/10" style={{ backgroundColor: hex }} />
          {colour?.name}
        </p>
      </div>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element -- blob URL from the offscreen renderer
        <img
          src={src}
          alt=""
          onLoad={onLoad}
          className="absolute inset-0 size-full object-cover transition-[opacity,filter] duration-700 ease-hammer"
          style={{ opacity: loaded ? 1 : 0, filter: loaded ? "none" : "blur(6px)" }}
        />
      )}
    </div>
  );
}
