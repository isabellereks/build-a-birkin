import {
  getColour, getHardware, getLeather, getModel, getSize, getStitching, pricing,
} from "./catalogue";
import type { BirkinConfig } from "./types";

export interface EstimateLine { label: string; factor: number; note: string }

export interface Estimate {
  retail: number | null;       // boutique, if the atelier would make it today
  resaleLow: number;
  resaleHigh: number;
  resaleMid: number;
  lines: EstimateLine[];        // what moves the number, in order
}

/** Auction houses publish estimates on round increments. */
export function roundEstimate(n: number): number {
  const step = n < 10_000 ? 500 : n < 50_000 ? 1_000 : n < 200_000 ? 5_000 : n < 1_000_000 ? 10_000 : 100_000;
  return Math.round(n / step) * step;
}

export function estimate(c: BirkinConfig): Estimate {
  const size = getSize(c.size);
  const model = getModel(c.model);
  const leather = getLeather(c.leather);
  const colour = getColour(c.colour);
  const hw = getHardware(c.hardware);
  const stitch = getStitching(c.stitching);

  const base = size?.retailUSD ?? null;
  const lines: EstimateLine[] = [];

  let retail: number | null = null;
  let resale: number;

  if (base != null) {
    const l = leather?.priceModifier ?? 1;
    const m = model?.priceModifier ?? 1;
    const h = hw?.priceModifier ?? 1;
    const s = stitch?.priceModifier ?? 1;
    retail = base * l * m * h * s;
    lines.push({ label: size!.name, factor: base, note: "Boutique price in Togo, United States, 2026." });
    if (l !== 1) lines.push({ label: leather!.name, factor: l, note: leather!.category === "exotic" ? "Exotic skins are priced by the skin." : "Leather relative to Togo." });
    if (m !== 1) lines.push({ label: model!.name, factor: m, note: model!.description });
    if (h !== 1) lines.push({ label: hw!.name, factor: h, note: "Hardware finish." });
    lines.push({ label: "Boutique, this build", factor: roundEstimate(retail), note: "The base with the factors above, rounded. An estimate." });

    const sizePremium = size?.resaleMultiplier ?? 1;
    // Exotics carry a much smaller secondary premium over boutique than calf.
    const rm = leather?.category === "exotic" ? 1 + (sizePremium - 1) * 0.3 : sizePremium;
    const ra = leather?.resaleAdjust ?? 1;
    const cm = colour?.priceModifier ?? 1;
    resale = retail * rm * ra * cm * (pricing.marketFactor?.current2026 ?? 1);
    lines.push({ label: "Secondary market", factor: rm, note: "Premium over boutique for this size, new in box." });
    if (ra !== 1) lines.push({ label: `${leather!.name} on resale`, factor: ra, note: "How this leather holds its value." });
    if (cm !== 1) lines.push({ label: colour!.name, factor: cm, note: cm > 1 ? "A sought-after colour." : "A harder colour to place." });
  } else {
    resale = (size as { resaleUSDTypical?: number })?.resaleUSDTypical ?? 14_000;
    lines.push({ label: size?.name ?? "Birkin", factor: resale, note: "Discontinued; priced from typical resale." });
  }

  return {
    retail: retail != null ? roundEstimate(retail) : null,
    resaleLow: roundEstimate(resale * 0.85),
    resaleHigh: roundEstimate(resale * 1.15),
    resaleMid: roundEstimate(resale),
    lines,
  };
}

/** How close a bid came. 1 = on the hammer. */
export function scoreBid(bid: number, est: Estimate) {
  const target = est.resaleMid;
  const error = Math.abs(bid - target) / target;
  const accuracy = Math.max(0, 1 - error);
  const withinEstimate = bid >= est.resaleLow && bid <= est.resaleHigh;
  const under = bid < target;
  const verdict =
    error <= 0.05 ? "Spot on!" :
    withinEstimate ? "Good deal!" :
    under ? (error > 0.5 ? "Way too low. It would never sell." : "Too low. You’d be outbid.") :
    error > 0.5 ? "You’ve overpriced it." : "A little high. You’d overpay.";
  return { accuracy, error, withinEstimate, verdict };
}
