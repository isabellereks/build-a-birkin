"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { BirkinStage } from "@/components/bag/birkin-stage";
import {
  getColour, getHardware, getLeather, getModel, getPattern, getSize, getStitching,
  hardware, isPlausible, leathers, lotDescription, lotHref, lotNumber, lotTitle,
  models, patterns, sizes, stitching,
} from "@/lib/catalogue";
import {
  dimensions, formatLot, modelsOffering, needsSecondary, plain, plateCaption,
  randomPlausibleConfig, reconcile, sizeAllowed, sizeFamily, sizeShort,
} from "@/lib/lot-format";
import type { BirkinConfig } from "@/lib/types";
import { BidSection } from "./bid";
import { LotNotes } from "./lot-notes";
import { LotNumeral } from "./lot-numeral";
import { ColourName, Nuancier } from "./nuancier";
import { RunIn } from "./option-list";
import { SizeOutlines } from "./size-outlines";

const LEATHER_GROUPS: { label: string; match: (c: string) => boolean }[] = [
  { label: "Calf", match: (c) => c === "calf" },
  { label: "Goat", match: (c) => c === "goat" },
  { label: "Exotic", match: (c) => c === "exotic" },
  { label: "Canvas & other", match: (c) => c === "canvas" || c === "other" },
];

const SIZE_ROWS: { label: string | null; ids: string[] }[] = [
  { label: null, ids: sizes.filter((s) => !s.id.startsWith("hac") && !s.id.startsWith("shoulder")).map((s) => s.id) },
  { label: "HAC", ids: sizes.filter((s) => s.id.startsWith("hac")).map((s) => s.id) },
  { label: null, ids: sizes.filter((s) => s.id.startsWith("shoulder")).map((s) => s.id) },
];

/* The names most often asked for; the rest open in place. */
const COMMON_MODELS = [
  "standard-retourne", "sellier", "hac-haut-a-courroies", "shoulder-birkin", "faubourg",
  "cargo", "touch", "shadow", "himalaya", "picnic",
];
const COMMON_LEATHERS = [
  "togo", "epsom", "clemence", "swift", "box", "chevre-mysore", "barenia",
  ...leathers.filter((l) => l.category === "exotic").map((l) => l.id),
];
const COMMON_PATTERNS = ["solid", "bi-color", "tri-color", "verso", "touch"];
const COMMON_HARDWARE = [
  "gold", "palladium", "rose-gold", "permabrass", "brushed-gold", "brushed-palladium", "ruthenium", "so-black",
];

/** The model a size is made in, when the current model does not offer it. */
function modelForSize(sizeId: string, current: string): string {
  if (sizeAllowed(sizeId, current)) return current;
  const prefs = { hac: ["hac-haut-a-courroies"], shoulder: ["shoulder-birkin"], birkin: ["standard-retourne", "faubourg", "sellier"] }[sizeFamily(sizeId)];
  const offering = models.filter((m) => m.sizesAvailable?.includes(sizeId)).map((m) => m.id);
  return prefs.find((id) => offering.includes(id)) ?? offering[0] ?? current;
}

const either = (names: string[]) =>
  names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
const both = (names: string[]) =>
  names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** Why a size is not in this model, in one line. */
function sizeReason(sizeId: string): string {
  const label = sizeShort(sizeId);
  const offered = modelsOffering(sizeId);
  if (offered.length === 0) return `${label} is not offered in any model on record.`;
  if (offered.length > 3) return `${label} is made in ${offered.length} other models; choosing it switches to the ${plain(getModel(modelForSize(sizeId, ""))?.name ?? "")}.`;
  return `${label} is made ${offered.length === 1 ? "only " : ""}as the ${either(offered)}; choosing it switches the model.`;
}

/** The quiet standing line under the sizes, for the current model. */
function sizeStanding(modelId: string): string {
  const m = getModel(modelId);
  const name = plain(m?.name ?? "");
  const fam = m?.sizesAvailable?.[0] ? sizeFamily(m.sizesAvailable[0]) : "birkin";
  if (fam !== "birkin") return `The ${name} has its own sizes; a Birkin size returns to the Standard.`;
  const out = sizes.filter((s) => sizeFamily(s.id) === "birkin" && !sizeAllowed(s.id, modelId));
  const tail = "HAC and Shoulder are their own models.";
  if (out.length === 0) return tail;
  if (out.length === 1) {
    const offered = modelsOffering(out[0].id);
    return `${sizeShort(out[0].id)} is made ${offered.length === 1 ? "only " : ""}as the ${either(offered)}; ${tail}`;
  }
  const inn = m!.sizesAvailable.filter((id) => sizeFamily(id) === "birkin").map(sizeShort);
  return `The ${name} is made in ${both(inn)} only; ${tail}`;
}

const HEAD = "3.5rem"; // running head height, for the sticky plate

export function Builder({ initial }: { initial: BirkinConfig }) {
  const [config, setConfig] = useState<BirkinConfig>(initial);
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState(true);
  const firstConfig = useRef(initial);

  const set = <K extends keyof BirkinConfig>(key: K, value: BirkinConfig[K]) =>
    setConfig((c) => reconcile({ ...c, [key]: value }, key));

  // Keep the address bar on the lot without navigating.
  useEffect(() => {
    if (config === firstConfig.current) return;
    const href = lotHref(config);
    window.history.replaceState(null, "", href);
    document.title = `Lot ${formatLot(lotNumber(config))} · Build a Birkin`;
  }, [config]);

  const lot = lotNumber(config);
  const plausible = isPlausible(config);
  const size = getSize(config.size);
  const model = getModel(config.model);
  const leather = getLeather(config.leather);
  const pattern = getPattern(config.pattern);
  const hw = getHardware(config.hardware);
  const stitch = getStitching(config.stitching);
  const exotic = leather?.category === "exotic";
  const dims = dimensions(config.size);
  const provenance =
    model && model.id !== "standard-retourne"
      ? `${plain(model.name)}. ${model.description}`
      : leather
        ? `${plain(leather.name)}. ${leather.grain}`
        : "";

  const anotherLot = () => {
    setConfig(randomPlausibleConfig());
    document.getElementById("lot-head")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <main className="flex-1">
      <div className="lg:grid lg:grid-cols-[58fr_42fr]">
        {/* Left page: the plate */}
        <div className="relative">
          <figure
            className="relative m-0 aspect-[4/5] w-full bg-seamless sm:aspect-[5/4] lg:sticky lg:top-0 lg:aspect-auto lg:h-[calc(100dvh-var(--head))]"
            style={{ ["--head" as string]: HEAD }}
          >
            <BirkinStage config={config} open={open} showNotes={notes} className="absolute inset-0" />
            <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-(--margin) pb-4 lg:pb-6">
              <p className="pointer-events-auto max-w-[44ch] text-fact text-ink-soft">
                Plate {formatLot(lot)}. {plateCaption(config)}
              </p>
              <p className="pointer-events-auto flex gap-5 text-fact">
                <button type="button" onClick={() => setOpen((o) => !o)} aria-pressed={open} className="catalogue-link cursor-pointer">
                  {open ? "Close the flap" : "Open the flap"}
                </button>
                <button type="button" onClick={() => setNotes((n) => !n)} aria-pressed={notes} className="catalogue-link cursor-pointer">
                  Plate notes{notes ? "" : ", hidden"}
                </button>
              </p>
            </figcaption>
          </figure>
        </div>

        {/* Right page: the specialist's entry */}
        <article
          aria-labelledby="lot-title"
          className="@container px-(--margin) pt-8 pb-16 lg:pt-10 lg:pr-(--margin) lg:pl-[calc(var(--gutter)*1.75)]"
        >
          <header id="lot-head" className="scroll-mt-6">
            <p className="flex items-baseline gap-3 whitespace-nowrap">
              <span className="text-fact font-medium">Lot</span>
              <LotNumeral lot={lot} className="lot-numeral text-[clamp(3rem,12.5cqi,7.5rem)]" />
            </p>
            <h1 id="lot-title" className="mt-6 font-display text-[clamp(2rem,6cqi,2.75rem)] leading-[1.05] tracking-[-0.01em]">
              {lotTitle(config)}
            </h1>
            <p className="catalogue-caps mt-3 max-w-[58ch] text-folio leading-[1.6] text-ink" aria-live="polite">
              {lotDescription(config)}
            </p>
            <p className="provenance mt-3 max-w-[60ch] text-[0.9375rem] leading-normal text-ink-soft">
              {provenance}
            </p>
            {!plausible && (
              <p className="provenance mt-2 text-[0.9375rem] text-ink">The atelier has not made this one.</p>
            )}
          </header>

          <div className="mt-8">
            <Section
              title="Size"
              value={
                <>
                  {size?.name}
                  {dims ? <span className="text-ink-mute">, {dims}</span> : <span className="text-ink-mute">, dimensions unconfirmed</span>}
                </>
              }
            >
              {(labelId) => (
                <SizePicker
                  labelId={labelId}
                  config={config}
                  onSelect={(id) => setConfig((c) => ({ ...c, size: id, model: modelForSize(id, c.model) }))}
                />
              )}
            </Section>

            <Section title="Model" value={plain(model?.name ?? "")}>
              {(labelId) => (
                <>
                  <RunIn
                    name="model"
                    labelledBy={labelId}
                    value={config.model}
                    onChange={(id) => set("model", id)}
                    common={COMMON_MODELS}
                    noun="models"
                    groups={[{ options: models.map((m) => ({ id: m.id, label: plain(m.name), name: m.name })) }]}
                  />
                  {model && <Aside>{model.description}{model.years ? ` ${model.years}.` : ""}</Aside>}
                </>
              )}
            </Section>

            <Section title="Leather" value={leather?.name}>
              {(labelId) => (
                <>
                  <RunIn
                    name="leather"
                    labelledBy={labelId}
                    value={config.leather}
                    onChange={(id) => set("leather", id)}
                    common={COMMON_LEATHERS}
                    noun="leathers"
                    groups={LEATHER_GROUPS.map((g) => ({
                      label: g.label,
                      options: leathers.filter((l) => g.match(l.category)).map((l) => ({ id: l.id, label: l.name })),
                    }))}
                  />
                  {leather && <Aside>{leather.grain}</Aside>}
                </>
              )}
            </Section>

            <Section title="Colour" value={getColour(config.colour)?.name}>
              {(labelId) => (
                <>
                  <Nuancier name="colour" labelledBy={labelId} value={config.colour} onChange={(id) => set("colour", id)} exotic={exotic} />
                  <ColourName id={config.colour} />
                  {getColour(config.colour)?.exoticOnly && !exotic && (
                    <p className="provenance mt-1 text-[0.875rem]">Dyed for exotic skins only. The atelier has not made this one.</p>
                  )}
                </>
              )}
            </Section>

            <Section title="Pattern" value={pattern?.name}>
              {(labelId) => (
                <>
                  <RunIn
                    name="pattern"
                    labelledBy={labelId}
                    value={config.pattern}
                    onChange={(id) => set("pattern", id)}
                    common={COMMON_PATTERNS}
                    noun="patterns"
                    groups={[{ options: patterns.map((p) => ({ id: p.id, label: p.name })) }]}
                  />
                  {pattern && <Aside>{pattern.description}</Aside>}
                  {needsSecondary(config.pattern) && (
                    <SecondColour config={config} exotic={exotic} onChange={(id) => set("secondaryColour", id)} />
                  )}
                </>
              )}
            </Section>

            <Section title="Hardware" value={plain(hw?.name ?? "")}>
              {(labelId) => (
                <>
                  <RunIn
                    name="hardware"
                    labelledBy={labelId}
                    value={config.hardware}
                    onChange={(id) => set("hardware", id)}
                    common={COMMON_HARDWARE}
                    noun="finishes"
                    groups={[{
                      options: hardware.map((h) => ({ id: h.id, label: plain(h.name), name: h.name, lead: <MetalDot hex={h.hex} /> })),
                    }]}
                  />
                  {hw?.notes && <Aside>{hw.notes}</Aside>}
                </>
              )}
            </Section>

            <Section title="Stitching" value={plain(stitch?.name ?? "")}>
              {(labelId) => (
                <>
                  <RunIn
                    name="stitching"
                    labelledBy={labelId}
                    value={config.stitching}
                    onChange={(id) => set("stitching", id)}
                    groups={[{ options: stitching.map((s) => ({ id: s.id, label: plain(s.name), name: s.name })) }]}
                  />
                  {stitch?.description && <Aside>{stitch.description}</Aside>}
                </>
              )}
            </Section>
          </div>

          <div className="mt-4">
            <BidSection key={lotHref(config)} config={config} plausible={plausible} onAnotherLot={anotherLot} />
          </div>
        </article>
      </div>

      <LotNotes config={config} />
      <MobileBar lot={lot} />
    </main>
  );
}

/* ── Pieces ──────────────────────────────────────────────────────────────── */

function Section({
  title, value, children,
}: { title: string; value?: ReactNode; children: (labelId: string) => ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border-t border-rule pt-3 pb-5">
      <div className="mb-2.5 flex items-baseline justify-between gap-6">
        <h2 id={id} className="text-fact font-medium">{title}</h2>
        {value && <p className="truncate text-right text-fact text-ink-soft">{value}</p>}
      </div>
      {children(id)}
    </section>
  );
}

function Aside({ children }: { children: ReactNode }) {
  return <p className="provenance mt-2 max-w-[62ch] text-[0.875rem] leading-snug text-ink-soft">{children}</p>;
}

function MetalDot({ hex }: { hex: string }) {
  return (
    <span
      aria-hidden
      className="mr-1.5 inline-block size-2 shrink-0 translate-y-[-0.05rem] rounded-full border border-ink/20"
      style={{ background: hex }}
    />
  );
}

/** The sizes: graded outlines, a short list, and one quiet line on why some sit elsewhere. */
function SizePicker({
  labelId, config, onSelect,
}: { labelId: string; config: BirkinConfig; onSelect: (id: string) => void }) {
  const [hint, setHint] = useState<string | null>(null);
  const reasonId = useId();
  const line = hint && !sizeAllowed(hint, config.model) ? sizeReason(hint) : sizeStanding(config.model);
  return (
    <>
      <div className="mx-auto w-full max-w-[26rem] sm:w-[72%]">
        <SizeOutlines
          selected={config.size}
          isAllowed={(id) => sizeAllowed(id, config.model)}
          onSelect={onSelect}
        />
      </div>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={reasonId}
        className="mt-2 flex flex-col"
        onMouseLeave={() => setHint(null)}
        onBlur={() => setHint(null)}
      >
        {SIZE_ROWS.map((row, i) => (
          <div key={i} className="flex flex-wrap items-baseline gap-x-4 text-[0.875rem] leading-[1.625rem]">
            {row.label && <span className="w-10 font-medium text-ink">{row.label}</span>}
            {row.ids.map((id) => {
              const allowed = sizeAllowed(id, config.model);
              const checked = id === config.size;
              const label = row.label ? sizeShort(id).replace(/^HAC\s*/, "") : sizeShort(id);
              return (
                <label
                  key={id}
                  onMouseEnter={() => setHint(id)}
                  className={[
                    "relative cursor-pointer tabular-nums transition-colors duration-150 ease-hammer",
                    "has-[:focus-visible]:outline has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink",
                    checked
                      ? "text-ink underline decoration-ink decoration-1 underline-offset-[0.3em]"
                      : allowed ? "text-ink-soft hover:text-ink" : "text-ink-mute/80 hover:text-ink",
                  ].join(" ")}
                >
                  <input
                    type="radio"
                    name="size"
                    value={id}
                    checked={checked}
                    onChange={() => onSelect(id)}
                    onFocus={() => setHint(id)}
                    aria-label={allowed ? getSize(id)?.name : `${getSize(id)?.name}, another model`}
                    className="sr-only"
                  />
                  {label}
                </label>
              );
            })}
          </div>
        ))}
      </div>
      <p id={reasonId} className="mt-2 max-w-[62ch] text-folio text-ink-mute" aria-live="polite">{line}</p>
    </>
  );
}

function SecondColour({
  config, exotic, onChange,
}: { config: BirkinConfig; exotic: boolean; onChange: (id: string) => void }) {
  const id = useId();
  const second = getColour(config.secondaryColour);
  return (
    <div className="mt-6 border-t border-rule pt-3">
      <div className="mb-3 flex items-baseline justify-between gap-6">
        <h3 id={id} className="text-fact font-medium">Second colour</h3>
        <p className="text-fact text-ink-soft">{second?.name ?? "None chosen"}</p>
      </div>
      <Nuancier
        name="secondary-colour"
        labelledBy={id}
        value={config.secondaryColour}
        onChange={onChange}
        exotic={exotic}
        filterable={false}
        exclude={config.colour}
      />
    </div>
  );
}

/** Mobile only: the lot and a way down to the bid, while the sections scroll. */
function MobileBar({ lot }: { lot: number }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const head = document.getElementById("lot-head");
    const bid = document.getElementById("bid");
    const notes = document.getElementById("notes-heading");
    if (!head || !bid || !notes) return;
    const state = { headGone: false, bidSeen: false, notesSeen: false };
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === head) state.headGone = !e.isIntersecting && e.boundingClientRect.top < 0;
        if (e.target === bid) state.bidSeen = e.isIntersecting;
        if (e.target === notes) state.notesSeen = e.isIntersecting || e.boundingClientRect.top < 0;
      }
      setVisible(state.headGone && !state.bidSeen && !state.notesSeen);
    });
    io.observe(head);
    io.observe(bid);
    io.observe(notes);
    return () => io.disconnect();
  }, []);

  return (
    <div
      aria-hidden={!visible}
      inert={!visible}
      className={[
        "fixed inset-x-0 bottom-0 z-10 border-t border-rule bg-stock px-(--margin) lg:hidden",
        "transition-[transform,opacity] duration-300 ease-hammer",
        visible ? "translate-y-0 opacity-100" : "translate-y-full opacity-0",
      ].join(" ")}
    >
      <div className="flex items-baseline justify-between py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <p className="flex items-baseline gap-2">
          <span className="text-folio font-medium">Lot</span>
          <span className="lot-numeral text-[1.5rem]">{formatLot(lot)}</span>
        </p>
        <a href="#bid" className="catalogue-link text-fact">Bid</a>
      </div>
    </div>
  );
}
