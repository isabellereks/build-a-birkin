"use client";

import { useId, useMemo, useState } from "react";
import { colours, getColour } from "@/lib/catalogue";
import { FAMILY_ORDER, RARITY_WORDS } from "@/lib/lot-format";

const ordered = [...colours].sort(
  (a, b) => FAMILY_ORDER.indexOf(a.family) - FAMILY_ORDER.indexOf(b.family),
);

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * The nuancier as a dense, flowing grid of swatches, ordered by family.
 * Native radios underneath, so arrow keys walk the whole card.
 */
export function Nuancier({
  name, labelledBy, value, onChange, exotic, filterable = true, exclude,
}: {
  name: string;
  labelledBy: string;
  value: string | undefined;
  onChange: (id: string) => void;
  exotic: boolean;
  filterable?: boolean;
  exclude?: string;
}) {
  const [query, setQuery] = useState("");
  const inputId = useId();
  const q = fold(query.trim());
  const shown = useMemo(
    () => ordered.filter((c) => c.id !== exclude && (!q || fold(c.name).includes(q) || c.family.includes(q))),
    [q, exclude],
  );

  return (
    <div>
      {filterable && (
        <div className="mb-2 flex items-baseline gap-3">
          <label htmlFor={inputId} className="sr-only">Find a colour</label>
          <input
            id={inputId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a colour"
            autoComplete="off"
            spellCheck={false}
            className="w-full max-w-[16rem] appearance-none border-0 border-b border-rule-strong bg-transparent px-0 py-1 text-fact! placeholder:text-ink-mute focus:border-ink focus:outline-none focus-visible:outline-none! [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <span className="shrink-0 text-folio text-ink-mute" aria-live="polite">
              {shown.length === 0 ? "No colour by that name" : `${shown.length} of ${colours.length}`}
            </span>
          )}
        </div>
      )}
      <div
        role="radiogroup"
        aria-labelledby={labelledBy}
        className="grid grid-cols-[repeat(auto-fill,minmax(0.9375rem,1fr))] gap-[0.1875rem]"
      >
        {shown.map((c) => {
          const disabled = !!c.exoticOnly && !exotic;
          const checked = c.id === value;
          return (
            <label
              key={c.id}
              title={disabled ? `${c.name}: exotic skins only` : c.name}
              className={[
                "group/sw relative aspect-square",
                disabled ? "cursor-not-allowed" : "cursor-pointer",
              ].join(" ")}
            >
              <input
                type="radio"
                name={name}
                value={c.id}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(c.id)}
                aria-label={disabled ? `${c.name}, exotic skins only` : c.name}
                className="peer sr-only"
              />
              <span
                aria-hidden
                className={[
                  "absolute inset-0 border border-ink/10 transition-[outline-color] duration-150 ease-hammer",
                  "outline outline-1 outline-offset-2",
                  checked ? "outline-ink" : "outline-transparent group-hover/sw:outline-rule-strong",
                  "peer-focus-visible:outline-ink",
                  disabled ? "opacity-30" : "",
                ].join(" ")}
                style={{ background: c.hex }}
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}

/** The chosen colour, named under the card. */
export function ColourName({ id }: { id: string }) {
  const c = getColour(id);
  if (!c) return null;
  return (
    <p className="mt-3 flex flex-wrap items-baseline gap-x-3">
      <span className="font-display text-[1.375rem] leading-tight">{c.name}</span>
      <span className="text-fact text-ink-mute">
        {c.family.charAt(0).toUpperCase() + c.family.slice(1)} family. {RARITY_WORDS[c.rarity]}
        {c.introduced ? `, since ${c.introduced}.` : "."}
      </span>
    </p>
  );
}
