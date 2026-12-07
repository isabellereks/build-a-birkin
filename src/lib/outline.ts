/* Front elevation of a Birkin as exact geometry, in centimetres.
   Origin at the centre of the base, y grows downward (SVG), so the base is y = 0
   and the top edge is y = -height. Used for the size drawings and lot plates. */

export interface OutlineOptions {
  /** Handle rise above the top edge as a fraction of height. */
  handle?: number;
}

const r = (n: number) => Math.round(n * 100) / 100;

/** Body: a trapezoid narrowing toward the top, base corners softly rounded. */
export function bodyPath(w: number, h: number) {
  const bw = w / 2;
  const tw = (w * 0.88) / 2;
  const rad = Math.min(w, h) * 0.05;
  return [
    `M ${r(-tw)} ${r(-h)}`,
    `L ${r(tw)} ${r(-h)}`,
    `L ${r(bw)} ${r(-rad)}`,
    `Q ${r(bw)} 0 ${r(bw - rad)} 0`,
    `L ${r(-bw + rad)} 0`,
    `Q ${r(-bw)} 0 ${r(-bw)} ${r(-rad)}`,
    "Z",
  ].join(" ");
}

/** Flap line, strap tabs and the turn-lock, drawn as the specialist would mark them. */
export function detailPaths(w: number, h: number) {
  const tw = (w * 0.88) / 2;
  const flapY = -h + h * 0.3;
  // x of the body edge at a given y (linear taper)
  const edge = (y: number) => tw + ((w / 2 - tw) * (h + y)) / h;
  const fx = edge(flapY);
  const strap = w * 0.06;
  const sx = w * 0.17;
  const lockW = w * 0.075;
  const lockH = h * 0.075;
  return {
    flap: `M ${r(-fx)} ${r(flapY)} L ${r(fx)} ${r(flapY)}`,
    straps: [-1, 1]
      .map((s) => `M ${r(s * sx - strap / 2)} ${r(-h)} L ${r(s * sx - strap / 2)} ${r(flapY + lockH * 0.6)} L ${r(s * sx + strap / 2)} ${r(flapY + lockH * 0.6)} L ${r(s * sx + strap / 2)} ${r(-h)}`)
      .join(" "),
    lock: `M ${r(-lockW / 2)} ${r(flapY - lockH / 2)} h ${r(lockW)} v ${r(lockH)} h ${r(-lockW)} Z`,
  };
}

/** One handle: a flattened arch rising from the top edge. */
export function handlePath(w: number, h: number, opts: OutlineOptions = {}) {
  const rise = h * (opts.handle ?? 0.36);
  const foot = w * 0.2;
  const y = -h;
  return `M ${r(-foot)} ${r(y)} C ${r(-foot)} ${r(y - rise * 1.3)} ${r(foot)} ${r(y - rise * 1.3)} ${r(foot)} ${r(y)}`;
}
