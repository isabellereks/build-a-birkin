"use client";

import { useEffect, useState } from "react";

export interface ContentsEntry { id: string; label: string }

/** The reference's contents: sticky in the left margin on wide screens, the current section marked. */
export function Contents({ entries }: { entries: ContentsEntry[] }) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = window.innerHeight * 0.3;
      let current: string | null = null;
      for (const e of entries) {
        const el = document.getElementById(e.id);
        if (el && el.getBoundingClientRect().top <= line) current = e.id;
      }
      setActive(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(measure); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [entries]);

  return (
    <nav aria-label="Contents" className="lg:sticky lg:top-8">
      <h2 className="font-display text-[1.375rem] leading-none">Contents</h2>
      <ol className="mt-4 grid grid-cols-2 border-t border-rule sm:grid-cols-3 lg:grid-cols-1">
        {entries.map((e, i) => {
          const on = active === e.id;
          return (
            <li key={e.id} className="border-b border-rule">
              <a
                href={`#${e.id}`}
                aria-current={on ? "location" : undefined}
                className={`group flex items-baseline gap-3 py-2 text-fact transition-colors duration-200 ease-hammer ${on ? "text-ink" : "text-ink-soft hover:text-ink"}`}
              >
                <span className="w-5 shrink-0 text-folio text-ink-mute tabular-nums">{i + 1}</span>
                <span className={`underline decoration-1 underline-offset-[0.28em] ${on ? "decoration-ink" : "decoration-transparent group-hover:decoration-rule-strong"}`}>
                  {e.label}
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
