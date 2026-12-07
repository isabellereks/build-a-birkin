/* Formatting and small specialist helpers for the builder. Pure functions only. */
import {
  colours, getColour, getHardware, getLeather, getModel, getPattern, getSize,
  hardware, isPlausible, leathers, models, patterns, sizes, stitching,
} from "./catalogue";
import type { BirkinConfig } from "./types";

const grouped = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const formatNumber = (n: number) => grouped.format(n);
/** Lot numbers group in thin spaces, so a lot never reads as a sum of money. */
export const formatLot = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u2009");
export const formatUSD = (n: number) => `$${grouped.format(n)}`;
/** "$23,000 – 31,000": the auction convention, currency once. */
export const formatRange = (lo: number, hi: number) => `$${grouped.format(lo)} – ${grouped.format(hi)}`;

/** Strip trailing parentheticals: "Gold-plated (GHW)" → "Gold-plated". */
export const plain = (name: string) => name.replace(/\s*\(.*\)\s*$/, "");

export const RARITY_WORDS: Record<number, string> = {
  1: "Offered every season",
  2: "Regularly offered",
  3: "Occasionally offered",
  4: "Rarely offered",
  5: "Almost never offered",
};

export const FAMILY_ORDER = [
  "white", "neutral", "yellow", "orange", "brown", "red", "pink",
  "purple", "blue", "green", "grey", "black",
];

/** Patterns that call for a second colour. */
export const SECONDARY_PATTERNS = new Set([
  "bi-color", "tri-color", "verso", "touch", "casaque", "colormatic", "cut-out",
]);

export const needsSecondary = (pattern: string) => SECONDARY_PATTERNS.has(pattern);

/** "25 × 20 × 13 cm", or null when the house has not published dimensions. */
export function dimensions(sizeId: string): string | null {
  const s = getSize(sizeId);
  if (!s || s.widthCm == null || s.heightCm == null) return null;
  return `${s.widthCm} × ${s.heightCm} × ${s.depthCm} cm`;
}

/** Plate caption: "Swift, Rose Sakura, gold-plated hardware." */
export function plateCaption(c: BirkinConfig): string {
  const leather = plain(getLeather(c.leather)?.name ?? "");
  const colour = getColour(c.colour)?.name ?? "";
  const second = getColour(c.secondaryColour)?.name;
  const hw = plain(getHardware(c.hardware)?.name ?? "");
  const hwLower = hw.charAt(0).toLowerCase() + hw.slice(1);
  return `${leather}, ${second ? `${colour} and ${second}` : colour}, ${hwLower} hardware.`;
}

/** The size family a size belongs to, for the graded outlines. */
export function sizeFamily(id: string): "birkin" | "hac" | "shoulder" {
  if (id.startsWith("hac")) return "hac";
  if (id.startsWith("shoulder")) return "shoulder";
  return "birkin";
}

/** Short label for the compact size list: "25", "HAC 32", "Shoulder 42". */
export function sizeShort(id: string): string {
  const s = getSize(id);
  if (!s) return id;
  if (id === "shoulder-birkin-2024") return "Shoulder 2024";
  if (id.startsWith("shoulder")) return "Shoulder 42";
  return s.name.replace(/^Birkin\s*/, "").replace(/\s*\(.*\)/, "");
}

/** Models that offer this size, for the reason on a disabled size. */
export function modelsOffering(sizeId: string): string[] {
  return models.filter((m) => m.sizesAvailable?.includes(sizeId)).map((m) => plain(m.name));
}

export function sizeAllowed(sizeId: string, modelId: string): boolean {
  const m = getModel(modelId);
  if (!m || !m.sizesAvailable?.length) return true;
  return m.sizesAvailable.includes(sizeId);
}

/** Keep a config sensible after one option changes. */
export function reconcile(next: BirkinConfig, changed: keyof BirkinConfig): BirkinConfig {
  const out = { ...next };
  if (changed === "model" && !sizeAllowed(out.size, out.model)) {
    const m = getModel(out.model)!;
    const cur = getSize(out.size);
    // the closest offered size by width
    const options = m.sizesAvailable.map((id) => getSize(id)!).filter(Boolean);
    options.sort((a, b) => Math.abs((a.widthCm ?? 40) - (cur?.widthCm ?? 30)) - Math.abs((b.widthCm ?? 40) - (cur?.widthCm ?? 30)));
    if (options[0]) out.size = options[0].id;
  }
  if (changed === "pattern") {
    if (!needsSecondary(out.pattern)) out.secondaryColour = undefined;
    else if (!out.secondaryColour) out.secondaryColour = out.colour === "craie" ? "noir" : "craie";
  }
  if (changed === "leather") {
    const l = getLeather(out.leather);
    out.finish = l?.finishes?.[0];
  }
  return out;
}

/* ── A plausible lot at random (event handlers only) ─────────────────────── */

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

export function randomPlausibleConfig(): BirkinConfig {
  for (let attempt = 0; attempt < 200; attempt++) {
    const model = Math.random() < 0.55
      ? getModel(Math.random() < 0.7 ? "standard-retourne" : "sellier")!
      : pick(models.filter((m) => m.sizesAvailable?.length));
    const size = pick(model.sizesAvailable);
    const exotic = Math.random() < 0.18;
    const leatherPool = leathers.filter((l) =>
      exotic ? l.category === "exotic" : l.category === "calf" || l.category === "goat");
    const leather = pick(leatherPool);
    const colourPool = colours.filter((c) => !c.exoticOnly || leather.category === "exotic");
    const colour = pick(colourPool);
    const patternPool = patterns.filter((p) => {
      const a = p.appliesTo as unknown;
      return Array.isArray(a) ? a.includes(leather.category) || a.includes("all") : a === "all";
    });
    const pattern = Math.random() < 0.72 ? getPattern("solid")! : pick(patternPool);
    const hw = Math.random() < 0.75 ? pick(hardware.filter((h) => h.rarity <= 2)) : pick(hardware);
    const st = Math.random() < 0.7 ? stitching[0] : pick(stitching);
    const config: BirkinConfig = {
      size, model: model.id, leather: leather.id, colour: colour.id,
      pattern: pattern.id, hardware: hw.id, stitching: st.id,
      finish: leather.finishes?.[0],
    };
    if (needsSecondary(pattern.id)) {
      const others = colourPool.filter((c) => c.id !== colour.id);
      config.secondaryColour = pick(others).id;
    }
    if (isPlausible(config)) return config;
  }
  return { size: sizes[1].id, model: models[0].id, leather: leathers[0].id, colour: colours[0].id, pattern: "solid", hardware: "gold", stitching: "tonal" };
}
