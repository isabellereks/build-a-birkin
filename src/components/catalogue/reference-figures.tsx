import { pricing, sizes, stamps } from "@/lib/catalogue";
import { fmt } from "@/lib/catalogue-index";
import { bodyPath, handlePath } from "@/lib/outline";

/* ── Sizes: nested front elevations on one baseline, to scale ─────────────── */

const K = 10; // px per cm in the drawing

export function SizeDrawing({ ids, caption, handle = 0.36 }: { ids: string[]; caption: string; handle?: number }) {
  const list = ids.map((id) => sizes.find((s) => s.id === id)!).filter((s) => s?.widthCm && s.heightCm);
  const maxW = Math.max(...list.map((s) => s.widthCm!));
  const maxH = Math.max(...list.map((s) => s.heightCm!));
  const largest = list.reduce((a, b) => (b.widthCm! > a.widthCm! ? b : a));
  const W = maxW * K + 80;
  // one frame for every drawing, so figures set side by side share scale and baseline
  const top = Math.max(maxH * K * (1 + handle), 600) + 18;
  const H = top + 56;
  const cx = (maxW * K) / 2 + 20;
  const base = top;
  const label = (n: string) => n.replace(/^(Birkin|HAC)\s*/, "").replace(/\s*\(.*\)/, "");
  return (
    <figure className="min-w-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${caption}, drawn to scale on a shared baseline.`}>
        <g transform={`translate(${cx} ${base})`} fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke">
          <path d={handlePath(largest.widthCm! * K, largest.heightCm! * K, { handle })} className="stroke-rule-strong" vectorEffect="non-scaling-stroke" />
          {list.map((s, i) => (
            <path
              key={s.id}
              d={bodyPath(s.widthCm! * K, s.heightCm! * K)}
              className={i === list.length - 1 ? "stroke-ink" : "stroke-ink-soft"}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {list.map((s) => {
            const x = -(s.widthCm! * K * 0.88) / 2 + 7;
            const y = -s.heightCm! * K + 6;
            return (
              <text key={s.id} x={x} y={y} className="fill-ink font-sans text-[13px] tabular-nums" stroke="none" dominantBaseline="hanging">
                {label(s.name)}
              </text>
            );
          })}
        </g>
        {/* baseline and a 10 cm scale */}
        <line x1="0" x2={W} y1={base + 0.5} y2={base + 0.5} className="stroke-ink" strokeWidth="1" />
        <g transform={`translate(20 ${base + 24})`} className="stroke-ink-mute" strokeWidth="1">
          <line x1="0" x2={10 * K} y1="0.5" y2="0.5" />
          {[0, 5, 10].map((t) => (
            <line key={t} x1={t * K + 0.5} x2={t * K + 0.5} y1={t === 5 ? -2 : -4} y2="0.5" />
          ))}
          <text x={10 * K + 8} y="4.5" stroke="none" className="fill-ink-mute font-sans text-[11px]">10 cm</text>
        </g>
      </svg>
      <figcaption className="mt-3 text-fact text-ink-soft">{caption}</figcaption>
    </figure>
  );
}

/* ── Year stamps: the letter, with its enclosing shape ───────────────────── */

export function StampGlyph({ letter, shape }: { letter: string; shape: string }) {
  return (
    <svg viewBox="0 0 44 44" className="block size-11" aria-hidden="true">
      {shape === "circle" && <circle cx="22" cy="22" r="15.5" fill="none" className="stroke-ink" strokeWidth="1" />}
      {shape === "square" && <rect x="7.5" y="7.5" width="29" height="29" fill="none" className="stroke-ink" strokeWidth="1" />}
      <text x="22" y="22.5" textAnchor="middle" dominantBaseline="central" className="fill-ink font-display text-[17px]">
        {letter}
      </text>
    </svg>
  );
}

export function StampTable() {
  const eras = [
    { shape: "circle", title: "In a circle", span: "A for 1971 to Z for 1996; shown here from 1984, the Birkin's first year." },
    { shape: "square", title: "In a square", span: "A for 1997 to R for 2014." },
    { shape: "none", title: "The letter alone", span: "From 2015, no enclosing shape, and no longer in alphabetical order." },
  ];
  return (
    <div className="flex flex-col gap-10">
      {eras.map((era) => {
        const list = stamps.filter((s) => s.shape === era.shape);
        return (
          <div key={era.shape}>
            <div className="flex flex-col gap-1 border-b border-rule pb-2 sm:flex-row sm:items-baseline sm:justify-between">
              <h3 className="font-display text-[1.375rem] leading-tight">{era.title}</h3>
              <p className="text-fact text-ink-mute">{era.span}</p>
            </div>
            <ol className="grid grid-cols-5 sm:grid-cols-7 xl:grid-cols-9">
              {list.map((s) => (
                <li key={s.year} className="flex flex-col items-center border-b border-rule py-3">
                  <StampGlyph letter={s.letter} shape={s.shape} />
                  <span className="mt-1 text-fact tabular-nums">{s.year}</span>
                  <span className="provenance h-4 text-[0.6875rem] leading-4 text-ink-mute">
                    {s.year === 2026 ? "reported" : s.year >= 2022 && s.year <= 2024 ? "unconfirmed" : ""}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </div>
  );
}

/* ── Boutique price history, Birkin 25 / 30 / 35 in Togo, United States ──── */

type Key = "birkin25Togo" | "birkin30Togo" | "birkin35Togo";
const SERIES: { key: Key; label: string; className: string; width: number }[] = [
  { key: "birkin35Togo", label: "Birkin 35", className: "stroke-ink-soft", width: 1 },
  { key: "birkin30Togo", label: "Birkin 30", className: "stroke-ink-mute", width: 1.5 },
  { key: "birkin25Togo", label: "Birkin 25", className: "stroke-ink", width: 1.5 },
];

function PriceSvg({ W, H, compact, className }: { W: number; H: number; compact?: boolean; className: string }) {
  const rows = pricing.retailHistory as { year: number; birkin25Togo: number | null; birkin30Togo: number | null; birkin35Togo: number | null }[];
  const m = compact ? { l: 52, r: 74, t: 14, b: 36 } : { l: 64, r: 128, t: 16, b: 40 };
  const x0 = 2016, x1 = 2026, y0 = 8000, y1 = 18000;
  const X = (y: number) => m.l + ((y - x0) / (x1 - x0)) * (W - m.l - m.r);
  const Y = (v: number) => m.t + (1 - (v - y0) / (y1 - y0)) * (H - m.t - m.b);
  const years = Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i);
  const ticks = [8000, 10000, 12000, 14000, 16000, 18000];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`h-auto w-full ${className}`} role="img"
      aria-label="Boutique price of the Birkin 25, 30 and 35 in Togo, United States, 2016 to 2026. Table follows.">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={m.l} x2={W - m.r} y1={Y(t) + 0.5} y2={Y(t) + 0.5} className={t === y0 ? "stroke-ink" : "stroke-rule"} strokeWidth="1" />
          <text x={m.l - 8} y={Y(t)} textAnchor="end" dominantBaseline="central" className="fill-ink-mute font-sans text-[11px] tabular-nums">
            ${compact ? `${t / 1000}k` : fmt(t)}
          </text>
        </g>
      ))}
      {years.map((y) => (
        <g key={y}>
          <line x1={X(y) + 0.5} x2={X(y) + 0.5} y1={Y(y0)} y2={Y(y0) + 5} className="stroke-ink" strokeWidth="1" />
          {(!compact || y % 2 === 0) && (
            <text x={X(y)} y={Y(y0) + 20} textAnchor="middle" className="fill-ink-mute font-sans text-[11px] tabular-nums">{y}</text>
          )}
        </g>
      ))}
      {SERIES.map((s) => {
        const pts = rows.filter((r) => r[s.key] != null).map((r) => ({ year: r.year, v: r[s.key] as number }));
        const segs = pts.slice(1).map((p, i) => ({ a: pts[i], b: p, gap: p.year - pts[i].year > 1 }));
        const last = pts[pts.length - 1];
        return (
          <g key={s.key}>
            {segs.map(({ a, b, gap }) => (
              <line key={a.year} x1={X(a.year)} y1={Y(a.v)} x2={X(b.year)} y2={Y(b.v)}
                className={s.className} strokeWidth={s.width} strokeDasharray={gap ? "1 4" : undefined} strokeLinecap="round" />
            ))}
            {pts.map((p) => (
              <circle key={p.year} cx={X(p.year)} cy={Y(p.v)} r={compact ? 2 : 2.5} className={`${s.className} fill-stock`} strokeWidth="1" />
            ))}
            {compact ? (
              <text x={X(last.year) + 8} y={Y(last.v) - 6} className="fill-ink font-sans text-[11px] tabular-nums">
                <tspan className="font-sans text-[11px] font-medium">{s.label}</tspan>
                <tspan x={X(last.year) + 8} dy="13" className="fill-ink-soft">${fmt(last.v)}</tspan>
              </text>
            ) : (
              <text x={X(last.year) + 12} y={Y(last.v)} dominantBaseline="central" className="fill-ink font-sans text-[11px] tabular-nums">
                <tspan className="font-sans text-folio font-medium">{s.label}</tspan>
                <tspan dx="6" className="fill-ink-soft">${fmt(last.v)}</tspan>
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function PriceChart() {
  return (
    <figure>
      <PriceSvg W={360} H={300} compact className="block sm:hidden" />
      <PriceSvg W={720} H={360} className="hidden sm:block" />
      <figcaption className="mt-3 max-w-[70ch] text-fact text-ink-soft">
        Boutique price in Togo, United States, as reported by Sotheby&rsquo;s. No figures were found for 2017 and 2018,
        so the line is dotted across them. The Birkin 35 is charted only from 2025, the first year its price was found.
        The 2025 figure is after the May increase for the United States.
      </figcaption>
    </figure>
  );
}
