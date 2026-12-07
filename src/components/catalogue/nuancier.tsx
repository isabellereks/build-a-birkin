"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { colours, DEFAULT_CONFIG, lotHref } from "@/lib/catalogue";
import { colourConfig, FAMILY_NAMES, families, fmt, hexToHsl, RARITY_WORDS } from "@/lib/catalogue-index";

type ColourRow = (typeof colours)[number] & { introducedApprox?: boolean };
type Order = "name" | "year" | "hue";

const ORDERS: { id: Order; label: string }[] = [
  { id: "name", label: "Name" },
  { id: "year", label: "Year" },
  { id: "hue", label: "Hue" },
];

const sorters: Record<Order, (a: ColourRow, b: ColourRow) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  year: (a, b) => (a.introduced ?? 9999) - (b.introduced ?? 9999) || a.name.localeCompare(b.name),
  hue: (a, b) => {
    const x = hexToHsl(a.hex), y = hexToHsl(b.hex);
    const hx = x.s < 0.08 ? -1 : x.h, hy = y.s < 0.08 ? -1 : y.h;
    return hx - hy || y.l - x.l;
  },
};

export function Nuancier() {
  const [family, setFamily] = useState<string | null>(null);
  const [order, setOrder] = useState<Order>("name");

  const groups = useMemo(
    () =>
      families
        .filter((f) => !family || f === family)
        .map((f) => ({ family: f, list: (colours as ColourRow[]).filter((c) => c.family === f).sort(sorters[order]) })),
    [family, order],
  );

  return (
    <>
      <nav aria-label="Colour families" className="border-y border-ink">
        <div className="flex flex-col gap-y-3 py-4 lg:flex-row lg:items-baseline lg:justify-between lg:gap-x-10">
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-fact">
            <li>
              <FamilyLink active={!family} onClick={() => setFamily(null)} label="All" count={colours.length} />
            </li>
            {families.map((f) => (
              <li key={f}>
                <FamilyLink
                  active={family === f}
                  onClick={() => setFamily(f)}
                  label={FAMILY_NAMES[f]}
                  count={colours.filter((c) => c.family === f).length}
                />
              </li>
            ))}
          </ul>
          <div role="radiogroup" aria-label="Order" className="flex items-baseline gap-4 text-fact">
            <span className="text-folio text-ink-mute" aria-hidden="true">Order</span>
            {ORDERS.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={order === o.id}
                onClick={() => setOrder(o.id)}
                className={`cursor-pointer underline decoration-1 underline-offset-[0.28em] transition-colors duration-200 ease-hammer ${order === o.id ? "text-ink decoration-ink" : "text-ink-soft decoration-transparent hover:text-ink hover:decoration-rule-strong"}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      </nav>

      {groups.map((g) => (
        <section key={g.family} aria-labelledby={`fam-${g.family}`} className="grid gap-x-(--gutter) border-b border-rule pt-6 pb-10 lg:grid-cols-12 lg:pt-5 lg:pb-12">
          <div className="flex items-baseline justify-between pb-4 lg:col-span-2 lg:block lg:pb-0">
            <h2 id={`fam-${g.family}`} className="font-display text-[clamp(1.75rem,2.6vw,2.25rem)] leading-none tracking-[-0.02em] lg:sticky lg:top-6">
              {FAMILY_NAMES[g.family]}
            </h2>
            <p className="text-fact text-ink-mute tabular-nums lg:mt-2">
              {fmt(g.list.length)} {g.list.length === 1 ? "colour" : "colours"}
            </p>
          </div>
          <ul className="grid grid-cols-3 gap-x-[2px] gap-y-6 sm:grid-cols-5 md:grid-cols-6 lg:col-span-10 lg:grid-cols-8 xl:grid-cols-10">
            {g.list.map((c) => (
              <li key={c.id}>
                <Swatch colour={c} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function FamilyLink({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`group cursor-pointer whitespace-nowrap transition-colors duration-200 ease-hammer ${active ? "text-ink" : "text-ink-soft hover:text-ink"}`}
    >
      <span className={`underline decoration-1 underline-offset-[0.28em] ${active ? "decoration-ink" : "decoration-transparent group-hover:decoration-rule-strong"}`}>
        {label}
      </span>
      <span className="ml-1.5 text-folio text-ink-mute tabular-nums">{count}</span>
    </button>
  );
}

function Swatch({ colour: c }: { colour: ColourRow }) {
  const year = c.introduced ? `${c.introducedApprox ? "c. " : ""}${c.introduced}` : null;
  return (
    <Link href={lotHref(colourConfig(DEFAULT_CONFIG, c.id))} className="group block" aria-label={`${c.name}: build a Birkin in this colour`}>
      <span className="block aspect-[2/3] border border-ink/[0.07]" style={{ backgroundColor: c.hex }} />
      <span className="block px-0.5 pt-2.5">
        <span className="block text-fact font-medium leading-[1.2] decoration-1 underline-offset-[0.2em] group-hover:underline">
          {c.name}
        </span>
        <span className="mt-1 block text-folio text-ink-mute tabular-nums">
          {[year, RARITY_WORDS[c.rarity]].filter(Boolean).join(" · ")}
        </span>
        {(c.confidence === "medium" || c.exoticOnly) && (
          <span className="provenance block text-[0.6875rem] leading-4 text-ink-mute">
            {[c.exoticOnly && "exotics only", c.confidence === "medium" && "approx."].filter(Boolean).join(", ")}
          </span>
        )}
      </span>
    </Link>
  );
}
