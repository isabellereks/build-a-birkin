"use client";

import { sizes } from "@/lib/catalogue";
import { sizeFamily, sizeShort } from "@/lib/lot-format";
import styles from "./builder.module.css";

/* Front elevation of a Birkin, in centimetres, drawn to scale.
   Body: a shallow trapezoid (the gussets flare toward the base).
   Flap: a line across the upper third. Handle: one rolled arc. */

const U = 7; // drawing units per centimetre
const MAX_W = 50;
const MAX_H = 42;
const HANDLE_ROOM = 22; // the shoulder handle rises highest
const PAD = 2;
const VB_W = (MAX_W + PAD * 2) * U;
const BASE_Y = (MAX_H + HANDLE_ROOM + PAD) * U;

interface Geometry {
  body: string;
  flap: string;
  handle: string;
  straps: string;
  lock: { x: number; y: number; s: number };
}

function geometry(w: number, h: number, family: "birkin" | "hac" | "shoulder"): Geometry {
  const W = w * U;
  const H = h * U;
  const cx = VB_W / 2;
  const left = cx - W / 2;
  const right = cx + W / 2;
  const inset = W * 0.045;
  const top = BASE_Y - H;
  const body = `M${left} ${BASE_Y} L${right} ${BASE_Y} L${right - inset} ${top} L${left + inset} ${top} Z`;

  // The flap sits over the top third and ends in a straight edge.
  const flapY = top + H * (family === "hac" ? 0.26 : 0.32);
  const t = (flapY - top) / H; // fraction down the side
  const fl = left + inset * (1 - t);
  const fr = right - inset * (1 - t);
  const flap = `M${fl} ${flapY} L${fr} ${flapY}`;

  // Handle anchored on the flap's top edge, rising h × drop.
  const drop = family === "shoulder" ? 0.72 : family === "hac" ? 0.34 : 0.42;
  const a = W * (family === "shoulder" ? 0.24 : 0.2);
  const rise = H * drop;
  const k = rise * (4 / 3);
  const handle = `M${cx - a} ${top} C${cx - a} ${top - k} ${cx + a} ${top - k} ${cx + a} ${top}`;

  // Sangles: the two straps from the flap edge down to the turn-lock.
  const sy = flapY + H * 0.12;
  const sx = W * 0.13;
  const straps = `M${cx - sx} ${flapY} L${cx - sx * 0.55} ${sy} M${cx + sx} ${flapY} L${cx + sx * 0.55} ${sy}`;
  const s = Math.max(5, W * 0.07);
  return { body, flap, handle, straps, lock: { x: cx - s / 2, y: sy - s * 0.2, s } };
}

export interface SizeOutlinesProps {
  selected: string;
  isAllowed: (id: string) => boolean;
  onSelect: (id: string) => void;
}

/** Nested graded outlines for the selected size's family, on one baseline. */
export function SizeOutlines({ selected, isAllowed, onSelect }: SizeOutlinesProps) {
  const family = sizeFamily(selected);
  const drawn = sizes
    .filter((s) => sizeFamily(s.id) === family && s.widthCm != null && s.heightCm != null)
    .sort((a, b) => (b.widthCm! * b.heightCm!) - (a.widthCm! * a.heightCm!));

  // Crop the drawing to what this family needs, keeping the shared baseline.
  const tallest = Math.max(...drawn.map((s) => s.heightCm! * (1 + (family === "shoulder" ? 0.72 : family === "hac" ? 0.34 : 0.42))));
  const minY = BASE_Y - (tallest + PAD) * U;
  const vbH = BASE_Y - minY + U * 0.5;

  return (
    <svg
      viewBox={`0 ${minY} ${VB_W} ${vbH}`}
      className="mx-auto block h-auto max-h-[min(24rem,44vh)] w-full"
      aria-hidden
      focusable="false"
    >
      <line x1={0} x2={VB_W} y1={BASE_Y} y2={BASE_Y} stroke="var(--color-rule)" vectorEffect="non-scaling-stroke" />
      {drawn.map((s) => {
        const g = geometry(s.widthCm!, s.heightCm!, family);
        const on = s.id === selected;
        const allowed = isAllowed(s.id);
        const cls = [styles.outline, on ? styles.outlineSelected : "", !allowed && !on ? styles.outlineDisabled : ""].join(" ");
        return (
          <g
            key={s.id}
            className={cls}
            onClick={() => onSelect(s.id)}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          >
            <title>{allowed ? sizeShort(s.id) : `${sizeShort(s.id)}: another model; choosing it switches`}</title>
            <path d={g.body} vectorEffect="non-scaling-stroke" />
            <path d={g.flap} vectorEffect="non-scaling-stroke" fill="none" />
            <path d={g.handle} vectorEffect="non-scaling-stroke" fill="none" pointerEvents="stroke" />
            {on && (
              <>
                <path d={g.straps} vectorEffect="non-scaling-stroke" fill="none" />
                <rect x={g.lock.x} y={g.lock.y} width={g.lock.s} height={g.lock.s * 0.8} vectorEffect="non-scaling-stroke" />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
