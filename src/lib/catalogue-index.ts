/* The catalogue index: every lot, filtered and ordered without enumeration.

   Lot numbers are a mixed-radix index over (size, model, leather, colour,
   hardware, stitching, pattern). The only plausibility rules pair adjacent
   dimensions: (size, model) and (leather, colour). So any filtered space is a
   product of five factors: valid (size, model) pairs, valid (leather, colour)
   pairs, hardware, stitching, pattern. Walking that product in order walks lot
   numbers in ascending order; a keyed permutation over it gives a varied sale
   order. Counts are products of factor lengths. Nothing is ever enumerated. */

import {
  colours, getColour, getLeather, getModel, getPattern, hardware, isPlausible, leathers,
  lotNumber, models, patterns, sizes, stitching,
} from "./catalogue";
import { estimate } from "./estimate";
import type { BirkinConfig } from "./types";

export type SortKey = "sale" | "lot" | "estimate-desc" | "estimate-asc";

export interface IndexFilters {
  size?: string;
  leather?: string;
  family?: string;
  hardware?: string;
  model?: string;
  made?: boolean; // only what the atelier has made (isPlausible)
}

export const SORTS: { id: SortKey; label: string }[] = [
  { id: "sale", label: "In sale order" },
  { id: "lot", label: "By lot" },
  { id: "estimate-desc", label: "Estimate, high to low" },
  { id: "estimate-asc", label: "Estimate, low to high" },
];

/** Colour families in the order a nuancier is read: light to dark, then the spectrum. */
export const FAMILY_ORDER = [
  "white", "neutral", "grey", "black", "brown", "red", "pink", "purple",
  "blue", "green", "yellow", "orange",
] as const;

export const FAMILY_NAMES: Record<string, string> = {
  white: "Whites", neutral: "Neutrals", grey: "Greys", black: "Black",
  brown: "Browns", red: "Reds", pink: "Pinks", purple: "Purples",
  blue: "Blues", green: "Greens", yellow: "Yellows", orange: "Oranges",
};

export const families = FAMILY_ORDER.filter((f) => colours.some((c) => c.family === f));

interface Space {
  sm: [number, number][]; // (size index, model index), ascending
  lc: [number, number][]; // (leather index, colour index), ascending
  hw: number[];
  st: number[];
  pt: number[];
  total: number;
}

const allowed = <T extends { id: string }>(list: T[], pick?: (x: T) => boolean) =>
  list.flatMap((x, i) => (!pick || pick(x) ? [i] : []));

export function buildSpace(f: IndexFilters): Space {
  const si = allowed(sizes, f.size ? (x) => x.id === f.size : undefined);
  const mi = allowed(models, f.model ? (x) => x.id === f.model : undefined);
  const li = allowed(leathers, f.leather ? (x) => x.id === f.leather : undefined);
  const ci = allowed(colours, f.family ? (x) => x.family === f.family : undefined);
  const hw = allowed(hardware, f.hardware ? (x) => x.id === f.hardware : undefined);
  const st = allowed(stitching);
  const pt = allowed(patterns);

  const sm: [number, number][] = [];
  for (const s of si) {
    for (const m of mi) {
      if (f.made) {
        const avail = models[m].sizesAvailable;
        if (!avail?.length || !avail.includes(sizes[s].id)) continue;
      }
      sm.push([s, m]);
    }
  }
  const lc: [number, number][] = [];
  for (const l of li) {
    for (const c of ci) {
      if (f.made && colours[c].exoticOnly && leathers[l].category !== "exotic") continue;
      lc.push([l, c]);
    }
  }
  const total = sm.length * lc.length * hw.length * st.length * pt.length;
  return { sm, lc, hw, st, pt, total };
}

/** The k-th lot of a space in ascending lot order. */
export function configAt(space: Space, k: number): BirkinConfig {
  let n = k;
  const p = space.pt[n % space.pt.length]; n = Math.floor(n / space.pt.length);
  const t = space.st[n % space.st.length]; n = Math.floor(n / space.st.length);
  const h = space.hw[n % space.hw.length]; n = Math.floor(n / space.hw.length);
  const [l, c] = space.lc[n % space.lc.length]; n = Math.floor(n / space.lc.length);
  const [s, m] = space.sm[n % space.sm.length];
  return {
    size: sizes[s].id,
    model: models[m].id,
    leather: leathers[l].id,
    colour: colours[c].id,
    hardware: hardware[h].id,
    stitching: stitching[t].id,
    pattern: patterns[p].id,
  };
}

/* ── A keyed permutation of [0, n): a small Feistel network, cycle-walked ── */

function mix(x: number, key: number) {
  let h = Math.imul(x ^ key, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca77);
  h ^= h >>> 13;
  return h >>> 0;
}

export function makePermutation(n: number, seed: number) {
  if (n <= 1) return (i: number) => i;
  let bits = Math.max(2, Math.ceil(Math.log2(n)));
  if (bits % 2) bits++;
  const half = bits / 2;
  const mask = 2 ** half - 1;
  const keys = [0, 1, 2, 3].map((r) => mix(seed + r * 7919, 0x51ed270b));
  const once = (x: number) => {
    let L = Math.floor(x / 2 ** half);
    let R = x % 2 ** half;
    for (const k of keys) {
      const next = (L ^ (mix(R, k) & mask)) >>> 0;
      L = R;
      R = next;
    }
    return L * 2 ** half + R;
  };
  return (i: number) => {
    let x = once(i);
    while (x >= n) x = once(x);
    return x;
  };
}

/* ── Results ──────────────────────────────────────────────────────────── */

export interface IndexLot {
  lot: number;
  config: BirkinConfig;
  low: number;
  high: number;
  mid: number;
  plausible: boolean;
}

function toLot(config: BirkinConfig): IndexLot {
  const e = estimate(config);
  return {
    lot: lotNumber(config),
    config,
    low: e.resaleLow,
    high: e.resaleHigh,
    mid: e.resaleMid,
    plausible: isPlausible(config),
  };
}

/** Lots sorted by estimate are drawn from a fixed, deterministic sample. */
export const ESTIMATE_SAMPLE = 4000;

export function filterKey(f: IndexFilters) {
  return [f.size, f.model, f.leather, f.family, f.hardware, f.made ? 1 : 0].join("|");
}

function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface IndexCursor {
  total: number;
  /** How many lots this ordering can show (all of them, or the estimate sample). */
  length: number;
  sampled: boolean;
  slice: (start: number, end: number) => IndexLot[];
}

export function openIndex(f: IndexFilters, sort: SortKey): IndexCursor {
  const space = buildSpace(f);
  const total = space.total;
  const perm = makePermutation(total, hashString(filterKey(f)));

  if (sort === "lot") {
    return {
      total, length: total, sampled: false,
      slice: (a, b) => range(a, Math.min(b, total)).map((k) => toLot(configAt(space, k))),
    };
  }
  if (sort === "sale") {
    // Walk the permutation, favouring lots a specialist would recognise: made by
    // the atelier, a pattern the leather takes, mostly solid colour. A rare walk
    // keeps whatever it finds (about one lot in ten), so speculative lots still appear.
    const kept: number[] = [];
    let scan = 0;
    const fill = (want: number) => {
      let budget = 20000 + want * 200;
      while (kept.length < want && scan < total) {
        const k = perm(scan);
        const keep = budget-- <= 0 || mix(scan, 0x2c1b3c6d) % 900 === 0 || fits(configAt(space, k));
        if (keep) kept.push(k);
        scan++;
      }
    };
    return {
      total, length: total, sampled: false,
      slice: (a, b) => {
        fill(Math.min(b, total));
        return kept.slice(a, b).map((k) => toLot(configAt(space, k)));
      },
    };
  }
  const n = Math.min(total, ESTIMATE_SAMPLE);
  let sorted: IndexLot[] | null = null;
  const get = () => {
    if (!sorted) {
      sorted = range(0, n).map((k) => toLot(configAt(space, perm(k))));
      sorted.sort((x, y) => (sort === "estimate-desc" ? y.mid - x.mid : x.mid - y.mid) || x.lot - y.lot);
    }
    return sorted;
  };
  return { total, length: n, sampled: total > n, slice: (a, b) => get().slice(a, b) };
}

/* What a specialist would recognise. Stricter than isPlausible; used only to
   order the default walk, never to count or exclude. */
const MODEL_MATERIAL: Record<string, (leather: string, category: string) => boolean> = {
  himalaya: (l) => l === "himalaya-niloticus",
  cargo: (l) => l === "toile-goeland",
  picnic: (l) => l === "osier-wicker",
  "toile-leather": (l) => l === "toile-h",
  "fray-fray": (l) => l === "toile-h" || l === "toile-goeland",
  "felt-feutre": (l) => l === "felt-feutre",
  vibrato: (l) => l === "vibrato",
  "ombre-lizard": (l) => l.startsWith("lizard"),
  "lizard-touch": (_, c) => c === "calf",
  touch: (_, c) => c === "calf",
  faubourg: (l) => l === "barenia-faubourg" || l === "box",
  ...Object.fromEntries(
    ["shadow", "ghillies", "tressage", "casaque", "colormatic", "in-and-out", "cut-out", "club", "so-black"]
      .map((id) => [id, (_: string, c: string) => c === "calf"]),
  ),
};
const MODEL_PATTERN: Record<string, string> = {
  tressage: "tressage", ghillies: "ghillies", shadow: "shadow", casaque: "casaque",
  colormatic: "colormatic", "himalaya-gradient": "himalaya", ombre: "ombre-lizard",
  "toile-leather": "toile-leather", "fray-fray": "fray-fray", cargo: "cargo",
  faubourg: "faubourg", "picnic-wicker": "picnic", "cut-out": "cut-out",
  "in-and-out": "in-and-out", touch: "touch",
};
const SCALE_PATTERN: Record<string, (texture: string) => boolean> = {
  "croc-scales": (t) => t === "croc" || t === "alligator",
  "lizard-scales": (t) => t === "lizard",
  "ostrich-quills": (t) => t === "ostrich",
};

const getHardwareRarity = (id: string) => hardware.find((h) => h.id === id)?.rarity;

function fits(c: BirkinConfig) {
  if (!isPlausible(c)) return false;
  const model = getModel(c.model);
  const leather = getLeather(c.leather);
  if (!model?.sizesAvailable?.length || !leather) return false; // one-off pieces
  if (model.id === "himalaya" || leather.id === "himalaya-niloticus") {
    if (c.colour !== "himalaya") return false;
  } else if (c.colour === "himalaya") return false;
  const material = MODEL_MATERIAL[model.id];
  if (material ? !material(leather.id, leather.category) : leather.category === "other" || leather.id === "toile-goeland") return false;
  if (model.id === "so-black" && (c.hardware !== "so-black" || c.colour !== "noir")) return false;
  if (c.hardware === "so-black" && model.id !== "so-black") return false;
  const hw = c.hardware;
  if (hw.startsWith("diamond") && leather.category !== "exotic") return false;
  if ((getHardwareRarity(hw) ?? 1) >= 4 && hashString(c.colour + hw + c.size) % 3 !== 0) return false;
  const p = c.pattern;
  if (MODEL_PATTERN[p]) return MODEL_PATTERN[p] === model.id;
  if (SCALE_PATTERN[p]) return SCALE_PATTERN[p](leather.texture) && hashString(JSON.stringify(c)) % 2 === 0;
  if (p === "solid") return true;
  const applies = getPattern(p)?.appliesTo as string[] | undefined;
  if (applies && !applies.includes("all") && !applies.includes(leather.category)) return false;
  return hashString(JSON.stringify(c)) % 4 === 0;
}

function range(a: number, b: number) {
  const out: number[] = [];
  for (let i = a; i < b; i++) out.push(i);
  return out;
}

/* ── Formatting ───────────────────────────────────────────────────────── */

const nf = new Intl.NumberFormat("en-US");
export const fmt = (n: number) => nf.format(n);
export const fmtEstimate = (low: number, high: number) => `$${fmt(low)} – ${fmt(high)}`;

export const RARITY_WORDS: Record<number, string> = {
  1: "Common", 2: "Regular", 3: "Uncommon", 4: "Rare", 5: "Very rare",
};

/** Exotic-only colours are sent to the builder on a skin they are actually made in. */
export function colourConfig(base: BirkinConfig, colourId: string): BirkinConfig {
  const c = getColour(colourId);
  const cfg = { ...base, colour: colourId };
  if (c?.exoticOnly && getLeather(cfg.leather)?.category !== "exotic") {
    cfg.leather = colourId === "himalaya" ? "himalaya-niloticus" : "niloticus-crocodile-shiny";
    if (colourId === "himalaya") cfg.pattern = "himalaya-gradient";
  }
  if (!getModel(cfg.model)) cfg.model = "standard-retourne";
  return cfg;
}

/** Pick ink or stock for marks drawn on a colour. */
export function inkOn(hex: string) {
  const v = parseInt(hex.slice(1), 16);
  const ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  // contrast against ink #141211 (L≈0.0063) vs stock #F6F3EE (L≈0.90)
  return (L + 0.05) / 0.0563 >= 0.95 / (L + 0.05) ? "#141211" : "#F6F3EE";
}

export function hexToHsl(hex: string) {
  const v = parseInt(hex.slice(1), 16);
  const r = ((v >> 16) & 255) / 255, g = ((v >> 8) & 255) / 255, b = (v & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}
