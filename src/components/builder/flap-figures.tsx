"use client";

import { useEffect, useState } from "react";
import styles from "./builder.module.css";

const STEPS = 6; // each figure turns six times before it settles
const STEP_MS = 62;
const STAGGER_MS = 85;

/**
 * Figures that turn over one cell at a time, left to right, and settle.
 * Split-flap discipline in Bodoni on stock: fixed cells, tabular figures,
 * a hairline split only while a figure is turning.
 */
export function FlapFigures({
  text, className, onSettled,
}: { text: string; className?: string; onSettled?: () => void }) {
  const chars = text.split("");
  const digitOrder: number[] = [];
  let d = 0;
  for (const ch of chars) digitOrder.push(/\d/.test(ch) ? d++ : -1);
  const total = (d - 1) * STAGGER_MS + STEPS * STEP_MS;

  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const e = reduce ? Infinity : now - t0;
      setElapsed(e);
      if (e >= total) {
        onSettled?.();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per figure string
  }, [text]);

  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      {chars.map((ch, i) => {
        const j = digitOrder[i];
        if (j < 0) {
          return (
            <span
              key={i}
              aria-hidden
              className={ch === " " ? "inline-block w-[0.28em]" : ch === "–" ? "mx-[0.06em]" : undefined}
            >
              {ch === " " ? "" : ch}
            </span>
          );
        }
        const target = Number(ch);
        const step = Math.max(0, Math.min(STEPS, Math.floor((elapsed - j * STAGGER_MS) / STEP_MS)));
        const shown = (target - STEPS + step + 20) % 10;
        const turning = step > 0 && step < STEPS;
        return (
          <span key={i} aria-hidden className={styles.flapCell} data-turning={turning}>
            <span key={step} className={step > 0 ? styles.flap : undefined}>
              {shown}
            </span>
          </span>
        );
      })}
    </span>
  );
}
