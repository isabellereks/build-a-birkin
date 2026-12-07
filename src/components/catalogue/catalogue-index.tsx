"use client";

import { formatLot } from "@/lib/lot-format";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  hardware, isPlausible, leathers, lotDescription, lotHref, lotTitle, models, sizes, TOTAL_LOTS,
} from "@/lib/catalogue";
import {
  ESTIMATE_SAMPLE, FAMILY_NAMES, families, filterKey, fmt, fmtEstimate, openIndex, SORTS,
  type IndexCursor, type IndexFilters, type IndexLot, type SortKey,
} from "@/lib/catalogue-index";
import { IndexSelect, TextToggle } from "./controls";
import { type IndexState, toQuery } from "./index-state";
import { INTERLUDES } from "./interludes";
import { Plate } from "./plate";

const PAGE = 24;
const INTERLUDE_EVERY = 12;

const LEATHER_GROUPS: Record<string, string> = {
  calf: "Calf", goat: "Goat", exotic: "Exotic", canvas: "Canvas", other: "Other",
};
const clean = (s: string) => s.replace(/\s*\(([^)]*)\)/, (_, x: string) => (/^[A-Z]{3,4}$/.test(x) ? "" : `, ${x.toLowerCase()}`));

export function CatalogueIndex({ initial }: { initial: IndexState }) {
  const [state, setState] = useState<IndexState>(initial);
  const { filters, sort } = state;
  const cursor = useMemo(() => openIndex(filters, sort), [filters, sort]);
  const filtered = Object.entries(filters).some(([, v]) => Boolean(v));

  const update = (next: IndexState) => {
    setState(next);
    window.history.replaceState(null, "", `/catalogue${toQuery(next)}`);
  };
  const set = (patch: Partial<IndexFilters>) => update({ ...state, filters: { ...filters, ...patch } });

  return (
    <main className="px-(--margin) pb-24">
      <header className="grid gap-x-(--gutter) gap-y-5 pt-14 pb-10 sm:pt-20 lg:grid-cols-12 lg:items-end">
        <h1 className="font-display text-[clamp(3rem,8vw,6rem)] leading-[0.9] tracking-[-0.03em] lg:col-span-7">
          The catalogue
        </h1>
        <div className="lg:col-span-5 lg:pb-2">
          <p className="font-display text-[clamp(1.5rem,2.6vw,2.125rem)] leading-tight tabular-nums lining-nums" aria-live="polite">
            {fmt(cursor.total)} {cursor.total === 1 ? "lot" : "lots"}
            {filtered && <span className="text-ink-mute"> of {fmt(TOTAL_LOTS)}</span>}
          </p>
          <p className="provenance mt-2 max-w-[44ch] text-[0.9375rem] leading-normal text-ink-soft">
            Every combination of size, model, leather, colour, hardware, stitching and pattern, numbered.
          </p>
        </div>
      </header>

      <IndexBar state={state} set={set} update={update} filtered={filtered} />

      {cursor.sampled && (sort === "estimate-desc" || sort === "estimate-asc") && (
        <p className="provenance mt-4 text-fact text-ink-mute">
          Estimates sorted across {fmt(ESTIMATE_SAMPLE)} lots drawn evenly from the {fmt(cursor.total)}.
        </p>
      )}

      <Results key={`${filterKey(filters)}/${sort}`} cursor={cursor} onClear={() => update({ filters: {}, sort })} />
    </main>
  );
}

function IndexBar({
  state, set, update, filtered,
}: {
  state: IndexState;
  set: (p: Partial<IndexFilters>) => void;
  update: (s: IndexState) => void;
  filtered: boolean;
}) {
  const { filters: f, sort } = state;
  // On a phone the index folds behind one line, so the first lots are in view.
  const [open, setOpen] = useState(false);
  const active = Object.values(f).filter(Boolean).length;
  return (
    <section aria-label="Index" className="border-y border-rule">
      <div className="flex items-baseline justify-between py-3 text-fact sm:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="index-controls"
          onClick={() => setOpen((o) => !o)}
          className="catalogue-link cursor-pointer"
        >
          {open ? "Close the index" : active ? `Refine the index (${active})` : "Refine the index"}
        </button>
        <span className="text-folio text-ink-mute">{SORTS.find((x) => x.id === sort)?.label}</span>
      </div>
      <div id="index-controls" className={`flex flex-col gap-y-4 py-4 max-sm:border-t max-sm:border-rule lg:flex-row lg:items-baseline lg:justify-between lg:gap-x-10 ${open ? "" : "max-sm:hidden"}`}>
        <div className="grid grid-cols-2 gap-x-5 gap-y-3 sm:gap-x-8 lg:flex lg:flex-wrap lg:items-baseline lg:gap-x-8">
          <IndexSelect label="Size" value={f.size ?? ""} allLabel="All sizes" onChange={(v) => set({ size: v || undefined })}
            options={sizes.map((s) => ({ value: s.id, label: s.name }))} />
          <IndexSelect label="Leather" value={f.leather ?? ""} allLabel="All leathers" onChange={(v) => set({ leather: v || undefined })}
            options={leathers.map((l) => ({ value: l.id, label: l.name, group: LEATHER_GROUPS[l.category] }))} />
          <IndexSelect label="Colour" value={f.family ?? ""} allLabel="All colours" onChange={(v) => set({ family: v || undefined })}
            options={families.map((x) => ({ value: x, label: FAMILY_NAMES[x] }))} />
          <IndexSelect label="Hardware" value={f.hardware ?? ""} allLabel="All hardware" onChange={(v) => set({ hardware: v || undefined })}
            options={hardware.map((h) => ({ value: h.id, label: clean(h.name) }))} />
          <IndexSelect label="Model" value={f.model ?? ""} allLabel="All models" onChange={(v) => set({ model: v || undefined })}
            options={models.map((m) => ({ value: m.id, label: m.name }))} />
          <div className="col-span-2">
            <TextToggle checked={!!f.made} onChange={(v) => set({ made: v || undefined })}>
              Only what the atelier has made
            </TextToggle>
          </div>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-8 gap-y-3">
          <IndexSelect label="Order" value={sort} onChange={(v) => update({ ...state, sort: v as SortKey })}
            options={SORTS.map((s) => ({ value: s.id, label: s.label }))} />
          <GoToLot />
        </div>
      </div>
      {filtered && (
        <div className="border-t border-rule py-2.5 text-folio">
          <button type="button" onClick={() => update({ filters: {}, sort })} className="catalogue-link cursor-pointer text-ink-soft hover:text-ink">
            Clear the index
          </button>
        </div>
      )}
    </section>
  );
}

function GoToLot() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(value.replace(/[\s,.]/g, ""));
    if (!value.trim() || !Number.isInteger(n)) return setError("Enter a lot number.");
    if (n < 1 || n > TOTAL_LOTS) return setError(`Lots run from 1 to ${formatLot(TOTAL_LOTS)}.`);
    setError(null);
    router.push(`/lot/${n}`);
  };
  return (
    <form onSubmit={submit} className="relative flex items-baseline gap-2" noValidate>
      <label htmlFor="go-to-lot" className="shrink-0 text-folio text-ink-mute">Go to lot</label>
      <input
        id="go-to-lot"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        placeholder="371 530 369"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "go-to-lot-error" : undefined}
        onChange={(e) => { setValue(e.target.value); setError(null); }}
        className={`w-[8.5rem] border-0 border-b bg-transparent py-0.5 text-fact tabular-nums placeholder:text-ink-mute/70 focus:border-ink focus:outline-none focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-ink ${error ? "border-oxblood" : "border-rule-strong hover:border-ink"}`}
      />
      <button type="submit" className="catalogue-link cursor-pointer text-fact disabled:cursor-default disabled:text-ink-mute" disabled={!value.trim()}>
        Go
      </button>
      {error && (
        <p id="go-to-lot-error" role="alert" className="absolute top-full right-0 mt-1 text-folio whitespace-nowrap text-oxblood">
          {error}
        </p>
      )}
    </form>
  );
}

function Results({ cursor, onClear }: { cursor: IndexCursor; onClear: () => void }) {
  const [shown, setShown] = useState(PAGE);
  const end = Math.min(shown, cursor.length);
  const lots = useMemo(() => cursor.slice(0, end), [cursor, end]);
  const sentinel = useRef<HTMLDivElement>(null);
  const more = end < cursor.length;

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) setShown((s) => s + PAGE); },
      { rootMargin: "800px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [more, end]);

  if (cursor.total === 0) {
    return (
      <div className="py-24 text-center">
        <p className="font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-tight">No lot answers to this description.</p>
        <p className="provenance mx-auto mt-3 max-w-[48ch] text-[0.9375rem] text-ink-soft">
          The atelier has not made this combination. Loosen one entry, or
          {" "}<button type="button" onClick={onClear} className="catalogue-link cursor-pointer not-italic font-sans text-fact text-ink">clear the index</button>.
        </p>
      </div>
    );
  }

  return (
    <>
      <ol className="mt-[2px] grid grid-cols-2 gap-x-[2px] lg:grid-cols-4" aria-label="Lots">
        {lots.map((lot, i) => (
          <Fragment key={lot.lot}>
            {i > 0 && i % INTERLUDE_EVERY === 0 && <InterludeRow n={i / INTERLUDE_EVERY - 1} />}
            <LotEntry lot={lot} />
          </Fragment>
        ))}
      </ol>
      <div ref={sentinel} className="flex flex-col items-center gap-3 border-t border-rule pt-8 text-fact text-ink-mute">
        <p className="tabular-nums">
          Lots 1 to {fmt(end)} of {fmt(cursor.length)}{cursor.length < cursor.total ? " in the sample" : ""}
        </p>
        {more ? (
          <button type="button" onClick={() => setShown((s) => s + PAGE)} className="catalogue-link cursor-pointer text-ink">
            Show {PAGE} more lots
          </button>
        ) : (
          <p className="provenance text-ink-soft">End of the catalogue.</p>
        )}
      </div>
    </>
  );
}

function LotEntry({ lot }: { lot: IndexLot }) {
  const { config } = lot;
  const plausible = isPlausible(config);
  return (
    <li>
      <Link href={lotHref(config)} className="group block pb-10 focus-visible:outline-offset-[-1px]">
        <Plate config={config} />
        <div className="px-0.5 pt-3 sm:pt-4">
          <p className="flex items-baseline justify-between gap-3 text-folio text-ink-mute tabular-nums">
            <span>Lot {formatLot(lot.lot)}</span>
            {!plausible && <span className="provenance text-[0.6875rem]">Not made</span>}
          </p>
          <h2 className="mt-1 font-display text-[1.375rem] leading-tight decoration-1 underline-offset-[0.2em] group-hover:underline">
            {lotTitle(config)}
          </h2>
          <p className="catalogue-caps mt-1.5 line-clamp-2 text-[0.6875rem] leading-[1.45] text-ink-soft sm:text-folio">
            {lotDescription(config)}
          </p>
          <p className="mt-2 text-fact tabular-nums">
            <span className="sr-only">Estimate </span>
            {fmtEstimate(lot.low, lot.high)}
          </p>
        </div>
      </Link>
    </li>
  );
}

function InterludeRow({ n }: { n: number }) {
  const it = INTERLUDES[n % INTERLUDES.length];
  return (
    <li className="col-span-full mb-10 border-y border-rule py-14 sm:py-20" aria-label="Interlude">
      <div className="mx-auto max-w-[52rem] text-center">
        <p className="text-balance font-display text-[clamp(1.5rem,3.4vw,2.5rem)] italic leading-[1.15] tracking-[-0.01em]">
          {it.sentence}
        </p>
        <p className="mx-auto mt-5 max-w-[62ch] text-pretty text-fact text-ink-soft">
          {it.fact}{" "}
          <Link href={it.href} className="catalogue-link whitespace-nowrap text-ink">{it.linkLabel}</Link>
        </p>
      </div>
    </li>
  );
}
