"use client";

import { useState } from "react";
import { formatLot } from "@/lib/lot-format";
import styles from "./builder.module.css";

/**
 * A lot number set in fixed cells. Cells are keyed from the right, so a digit
 * that changes remounts and slides up; the digits that hold stay still.
 * Nothing moves on first paint.
 */
export function LotNumeral({ lot, className }: { lot: number; className?: string }) {
  const [shown, setShown] = useState(lot);
  const [previous, setPrevious] = useState<number | null>(null);
  if (lot !== shown) {
    setPrevious(shown);
    setShown(lot);
  }

  const chars = formatLot(lot).split("");
  const before = previous == null ? null : formatLot(previous).split("");
  const n = chars.length;

  return (
    <span className={className}>
      <span className="sr-only">{formatLot(lot)}</span>
      {chars.map((ch, i) => {
        const pos = n - i; // position from the right: stable across lengths
        const old = before ? before[before.length - pos] : ch;
        const moved = before != null && old !== ch;
        if (ch === "\u2009") {
          // the thin space between groups: a fixed gap, never animated
          return <span key={`c${pos}`} className={styles.gap} aria-hidden />;
        }
        return (
          <span key={`c${pos}`} className={styles.cell} aria-hidden>
            <span key={moved ? `${ch}-${lot}` : ch} className={moved ? styles.digitIn : undefined}>
              {ch}
            </span>
          </span>
        );
      })}
    </span>
  );
}
