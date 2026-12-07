import raw from "./birkin-data.json";
import type {
  BirkinConfig, Colour, Hardware, Leather, Model, Pattern, Size, Stitching,
} from "./types";

type Raw = typeof raw;

export const sizes = raw.sizes as unknown as (Size & { retailUSD: number | null; resaleMultiplier: number | null; resaleUSDTypical?: number; retailEstimated?: boolean })[];
export const models = raw.models as unknown as Model[];
export const leathers = raw.leathers as unknown as (Leather & { resaleAdjust?: number })[];
export const colours = raw.colors as unknown as (Colour & { confidence?: string })[];
export const hardware = raw.hardware as unknown as (Hardware & { notes?: string })[];
export const stitching = raw.stitching as unknown as (Stitching & { description?: string; priceModifier?: number })[];
export const patterns = raw.patterns as unknown as (Pattern & { appliesTo?: string[] })[];
export const stamps = raw.stamps as { letter: string; year: number; shape: string }[];
export const pricing = raw.pricing as Raw["pricing"];

const by = <T extends { id: string }>(list: T[]) => {
  const map = new Map(list.map((x) => [x.id, x]));
  return (id: string | undefined) => (id ? map.get(id) : undefined);
};
export const getSize = by(sizes);
export const getModel = by(models);
export const getLeather = by(leathers);
export const getColour = by(colours);
export const getHardware = by(hardware);
export const getStitching = by(stitching);
export const getPattern = by(patterns);

export const DEFAULT_CONFIG: BirkinConfig = {
  size: "birkin-25",
  model: "standard-retourne",
  leather: "swift",
  colour: "rose-sakura",
  pattern: "solid",
  hardware: "gold",
  stitching: "tonal",
};

/* ── Lot numbers ──────────────────────────────────────────────────────────
   Every combination of the seven primary dimensions has one lot number:
   a mixed-radix index, so the catalogue is literally every Birkin, in order.
   An optional secondary colour rides in the URL as ?with=<colour id>. */

const DIMENSIONS = [
  ["size", sizes],
  ["model", models],
  ["leather", leathers],
  ["colour", colours],
  ["hardware", hardware],
  ["stitching", stitching],
  ["pattern", patterns],
] as const;

type DimKey = (typeof DIMENSIONS)[number][0];

export const TOTAL_LOTS = DIMENSIONS.reduce((n, [, list]) => n * list.length, 1);

export function lotNumber(config: BirkinConfig): number {
  let n = 0;
  for (const [key, list] of DIMENSIONS) {
    const i = Math.max(0, (list as { id: string }[]).findIndex((x) => x.id === config[key as DimKey]));
    n = n * list.length + i;
  }
  return n + 1;
}

export function configFromLot(lot: number, secondaryColour?: string): BirkinConfig | null {
  if (!Number.isInteger(lot) || lot < 1 || lot > TOTAL_LOTS) return null;
  let n = lot - 1;
  const out: Partial<Record<DimKey, string>> = {};
  for (let d = DIMENSIONS.length - 1; d >= 0; d--) {
    const [key, list] = DIMENSIONS[d];
    out[key] = (list as { id: string }[])[n % list.length].id;
    n = Math.floor(n / list.length);
  }
  return { ...(out as Record<DimKey, string>), secondaryColour: secondaryColour || undefined } as BirkinConfig;
}

export function lotHref(config: BirkinConfig) {
  const base = `/lot/${lotNumber(config)}`;
  return config.secondaryColour ? `${base}?with=${config.secondaryColour}` : base;
}

/* ── Validity: what the atelier has actually made ───────────────────────── */

export function isPlausible(c: BirkinConfig): boolean {
  const model = getModel(c.model);
  const leather = getLeather(c.leather);
  const colour = getColour(c.colour);
  if (!model || !leather || !colour) return false;
  // An empty size list means the edition is not documented in any regular size.
  if (!model.sizesAvailable?.length || !model.sizesAvailable.includes(c.size)) return false;
  if (colour.exoticOnly && leather.category !== "exotic") return false;
  return true;
}

/* ── The catalogue description, written the way a specialist would ─────── */

export function lotTitle(c: BirkinConfig): string {
  const size = getSize(c.size)?.name ?? "Birkin";
  const model = getModel(c.model);
  const bare = model ? model.name.replace(/\s*\(.*\)/, "") : "";
  const firstWord = bare.split(" ")[0]?.toLowerCase() ?? "";
  const repeats = !!firstWord && size.toLowerCase().includes(firstWord);
  const modelName = model && model.id !== "standard-retourne" && !repeats ? ` ${bare}` : "";
  return `${size}${modelName}`;
}

export function lotDescription(c: BirkinConfig): string {
  const colour = getColour(c.colour)?.name ?? "";
  const second = getColour(c.secondaryColour)?.name;
  const leather = getLeather(c.leather)?.name ?? "";
  const hw = (getHardware(c.hardware)?.name ?? "").replace(/\s*\(.*\)/, "");
  const pattern = getPattern(c.pattern);
  const colourPart = second ? `${colour} and ${second}` : colour;
  const patternPart = pattern && pattern.id !== "solid" ? ` ${pattern.name}` : "";
  const rest = `${colourPart}${patternPart} ${leather} leather ${lotTitle(c)} with ${hw} hardware`;
  const article = /^[aeiouéèêà]/i.test(rest) ? "An" : "A";
  return `${article} ${rest}`.toUpperCase();
}
