"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { estimate, scoreBid, type Estimate } from "@/lib/estimate";
import { lotHref, lotNumber, lotTitle } from "@/lib/catalogue";
import { formatLot, formatNumber, formatRange, formatUSD, plain } from "@/lib/lot-format";
import type { BirkinConfig } from "@/lib/types";
import { FlapFigures } from "./flap-figures";
import { recordBid, type SaleEntry, clearRecord, useSaleRecord } from "./sale-record";
import styles from "./builder.module.css";

const MIN = 5_000;
const MAX = 1_000_000;
const STEPS = 1000;

const toSlider = (v: number) =>
  Math.round((Math.log(Math.min(MAX, Math.max(MIN, v)) / MIN) / Math.log(MAX / MIN)) * STEPS);

/** Round to the increments an auctioneer would call. */
function increment(n: number) {
  const step = n < 10_000 ? 250 : n < 50_000 ? 500 : n < 200_000 ? 2_500 : 10_000;
  return Math.round(n / step) * step;
}
const fromSlider = (s: number) => increment(MIN * Math.pow(MAX / MIN, s / STEPS));

export function BidSection({
  config, plausible, onAnotherLot,
}: { config: BirkinConfig; plausible: boolean; onAnotherLot: () => void }) {
  const est = useMemo(() => estimate(config), [config]);
  const [bid, setBid] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [placed, setPlaced] = useState(false);
  const inputId = useId();
  const sliderId = useId();
  const hintId = useId();

  const setFromText = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, "").slice(0, 9);
    const n = digits ? Number(digits) : null;
    setBid(n);
    setText(n == null ? "" : formatNumber(n));
  };

  const place = () => {
    if (bid == null || bid <= 0) return;
    setPlaced(true);
    const s = scoreBid(bid, est);
    recordBid({
      lot: lotNumber(config),
      href: lotHref(config),
      title: lotTitle(config),
      bid,
      mid: est.resaleMid,
      accuracy: s.accuracy,
      at: Date.now(),
    });
  };

  return (
    <section id="bid" aria-labelledby="bid-heading" className="scroll-mt-6 border-t border-ink pt-5">
      <h2 id="bid-heading" className="font-display text-[2rem] leading-none tracking-[-0.01em]">
        Your bid
      </h2>

      {!placed ? (
        <form
          className="mt-5"
          onSubmit={(e) => {
            e.preventDefault();
            place();
          }}
        >
          <p className="provenance text-fact text-ink-soft">
            Estimate on request.
            {!plausible && " The atelier has not made this one; the estimate is the specialist’s guess."}
          </p>

          <div className="mt-6 flex items-baseline gap-1 border-b border-ink pb-1 focus-within:border-b-2 focus-within:pb-[3px]">
            <label htmlFor={inputId} className="sr-only">Your bid in US dollars</label>
            <span aria-hidden className="text-[2.25rem] font-light leading-none text-ink-mute">$</span>
            <input
              id={inputId}
              inputMode="numeric"
              autoComplete="off"
              value={text}
              placeholder="0"
              aria-describedby={hintId}
              onChange={(e) => setFromText(e.target.value)}
              className="w-full min-w-0 bg-transparent text-[2.25rem]! font-light! leading-none! tabular-nums outline-none placeholder:text-ink-mute focus-visible:outline-none!"
            />
          </div>

          <div className="mt-5">
            <label htmlFor={sliderId} className="sr-only">Bid, on a sliding scale</label>
            <input
              id={sliderId}
              type="range"
              min={0}
              max={STEPS}
              step={1}
              value={bid == null ? toSlider(20_000) : toSlider(bid)}
              aria-valuetext={bid == null ? "No bid" : formatUSD(bid)}
              onChange={(e) => {
                const v = fromSlider(Number(e.target.value));
                setBid(v);
                setText(formatNumber(v));
              }}
              className={styles.range}
            />
            <div id={hintId} className="mt-1 flex justify-between text-folio text-ink-mute">
              <span>$5,000</span>
              <span>$50,000</span>
              <span>$1,000,000</span>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-5">
            <button
              type="submit"
              disabled={bid == null || bid <= 0}
              className="h-11 cursor-pointer rounded-[1px] bg-ink px-6 text-fact! font-medium! text-stock! transition-colors duration-200 ease-hammer hover:bg-ink-soft disabled:cursor-not-allowed disabled:bg-rule disabled:text-ink-mute!"
            >
              Place bid
            </button>
            <span className="text-folio text-ink-mute">
              {bid == null ? "Name a figure first." : `You bid ${formatUSD(bid)}.`}
            </span>
          </div>
        </form>
      ) : (
        <Reveal bid={bid!} est={est} onAnotherLot={onAnotherLot} href={lotHref(config)} />
      )}

      <SaleRecord />
    </section>
  );
}

function Reveal({
  bid, est, onAnotherLot, href,
}: { bid: number; est: Estimate; onAnotherLot: () => void; href: string }) {
  const [settled, setSettled] = useState(false);
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");
  const score = scoreBid(bid, est);
  const pct = Math.round(score.error * 100);
  const accuracy =
    pct === 0
      ? `You bid ${formatUSD(bid)}, on the middle of the estimate.`
      : `You bid ${formatUSD(bid)}, ${pct}% ${bid < est.resaleMid ? "under" : "over"} the middle of the estimate.`;

  const share = async () => {
    const url = `${window.location.origin}${href}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied("copied");
    } catch {
      setCopied("failed");
    }
    window.setTimeout(() => setCopied("idle"), 2400);
  };

  const later = (ms: number) => ({ animationDelay: `${ms}ms` });

  return (
    <div className="mt-6" aria-live="polite">
      {/* The figures, ruled like a results sheet: labels left, figures right on one tabular edge. */}
      <dl className="border-t border-rule">
        <div className="flex items-baseline justify-between gap-6 border-b border-rule py-3">
          <dt className="text-fact text-ink-soft">Bid</dt>
          <dd className="text-[1.375rem] font-medium leading-none tabular-nums">{formatUSD(bid)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-6 border-b border-rule py-3">
          <dt className="text-fact text-ink-soft">Estimate</dt>
          <dd className="whitespace-nowrap text-[1.375rem] font-medium leading-none tabular-nums">
            <FlapFigures text={formatEstimate(est.resaleLow, est.resaleHigh)} onSettled={() => setSettled(true)} />
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-6 border-b border-rule py-3">
          <dt className="text-fact text-ink-soft">Boutique, 2026, est.</dt>
          <dd className="text-[1.375rem] font-medium leading-none tabular-nums">
            {est.retail != null ? formatUSD(est.retail) : <span className="provenance text-fact text-ink-soft">Not offered in boutique</span>}
          </dd>
        </div>
      </dl>

      <EstimateScale bid={bid} est={est} settled={settled} />

      <div className={`mt-8 ${settled ? styles.reveal : "invisible"}`} style={later(520)}>
        <p className="text-balance font-display text-[2.125rem] leading-[1.05] tracking-[-0.015em] text-oxblood">
          {score.verdict}
        </p>
        <p className="mt-2 text-fact text-ink-soft">{accuracy}</p>
      </div>

      {settled && (
        <div className={styles.reveal} style={later(760)}>
          <h3 className="mt-12 font-display text-[1.375rem] leading-tight">How the estimate is made</h3>
          <table className="mt-3 w-full border-collapse text-left text-fact">
            <thead className="sr-only">
              <tr>
                <th scope="col">Factor</th>
                <th scope="col">Effect</th>
              </tr>
            </thead>
            <tbody>
              {est.lines.map((l, i) => (
                <tr key={i} className="border-t border-rule align-baseline">
                  <th scope="row" className="py-2.5 pr-6 font-medium">
                    {plain(l.label)}
                    <span className="mt-0.5 block max-w-[46ch] font-normal text-ink-soft">{l.note}</span>
                  </th>
                  <td className="whitespace-nowrap py-2.5 text-right tabular-nums">
                    {l.factor > 50 ? formatUSD(l.factor) : `× ${l.factor.toFixed(2)}`}
                  </td>
                </tr>
              ))}
              <tr className="border-y border-ink align-baseline">
                <th scope="row" className="py-2.5 pr-6 font-medium">
                  Estimate
                  <span className="mt-0.5 block font-normal text-ink-soft">Secondary market, new in box, rounded as a saleroom would.</span>
                </th>
                <td className="whitespace-nowrap py-2.5 text-right font-medium tabular-nums">
                  {formatEstimate(est.resaleLow, est.resaleHigh)}
                </td>
              </tr>
            </tbody>
          </table>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button
              type="button"
              onClick={onAnotherLot}
              className="h-11 cursor-pointer rounded-[1px] bg-ink px-6 text-fact! font-medium! text-stock! transition-colors duration-200 ease-hammer hover:bg-ink-soft"
            >
              Bid on another lot
            </button>
            <button type="button" onClick={share} className="catalogue-link cursor-pointer text-fact">
              {copied === "copied" ? "Link copied" : copied === "failed" ? href : "Share this lot"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** "$23,000–31,000": currency once, an unspaced en dash, as a saleroom prints it. */
const formatEstimate = (lo: number, hi: number) => formatRange(lo, hi).replace(" – ", "–");

/**
 * The bid set against the estimate on one measured rule (log scale, so a
 * $1,000,000 bid and a $23,000 estimate share the line honestly).
 * The marker arrives once the figures have settled: the page's one movement.
 */
function EstimateScale({ bid, est, settled }: { bid: number; est: Estimate; settled: boolean }) {
  const lo = Math.min(bid, est.resaleLow) / 1.35;
  const hi = Math.max(bid, est.resaleHigh) * 1.35;
  const at = (v: number) => (Math.log(v / lo) / Math.log(hi / lo)) * 100;
  const a = at(est.resaleLow);
  const b = at(est.resaleHigh);
  const m = at(est.resaleMid);
  const x = at(bid);
  const narrow = b - a < 34;
  const clampLabel = (p: number) => Math.min(88, Math.max(12, p));

  return (
    <figure className="mt-10" aria-hidden>
      <div className="relative h-24">
        {/* The bid: a fine oxblood stem with its figure above. */}
        <div
          className="absolute top-0 bottom-9 transition-[left,opacity] duration-[1100ms] ease-hammer"
          style={{ left: `${settled ? x : a}%`, opacity: settled ? 1 : 0 }}
        >
          <span
            className="absolute bottom-full mb-1.5 whitespace-nowrap text-folio tabular-nums text-oxblood"
            style={{ left: 0, transform: `translateX(${x < 12 ? "-12%" : x > 88 ? "-88%" : "-50%"})` }}
          >
            {formatUSD(bid)}
          </span>
          <span className="absolute inset-y-0 left-0 w-px -translate-x-1/2 bg-oxblood" />
        </div>
        {/* The rule and the estimate band. */}
        <div className="absolute inset-x-0 bottom-9 h-px bg-rule-strong" />
        <div className="absolute bottom-9 h-[3px] translate-y-px bg-ink" style={{ left: `${a}%`, width: `${b - a}%` }} />
        <div className="absolute bottom-9 h-2 w-px translate-y-[3px] bg-ink" style={{ left: `${m}%` }} />
        {/* Figures beneath the band. */}
        <div className="absolute inset-x-0 bottom-0 h-7 text-folio tabular-nums text-ink-soft">
          {narrow ? (
            <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${clampLabel(m)}%` }}>
              {formatEstimate(est.resaleLow, est.resaleHigh)}
            </span>
          ) : (
            <>
              <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${clampLabel(a)}%` }}>{formatUSD(est.resaleLow)}</span>
              <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${clampLabel(b)}%` }}>{formatUSD(est.resaleHigh)}</span>
            </>
          )}
        </div>
      </div>
    </figure>
  );
}

function SaleRecord() {
  const record = useSaleRecord();
  if (record.length === 0) return null;
  return (
    <div className="mt-12">
      <div className="flex items-baseline justify-between">
        <h3 className="text-fact font-medium">Sale record</h3>
        <button type="button" onClick={clearRecord} className="catalogue-link cursor-pointer text-folio! text-ink-mute!">
          Clear
        </button>
      </div>
      <p className="mt-1 text-folio text-ink-mute">Your last bids, kept on this device only.</p>
      <table className="mt-3 w-full border-collapse text-left text-folio tabular-nums">
        <thead>
          <tr className="border-b border-rule text-ink-mute">
            <th scope="col" className="pb-1 font-normal">Lot</th>
            <th scope="col" className="pb-1 text-right font-normal">Bid</th>
            <th scope="col" className="pb-1 text-right font-normal">Estimate, mid</th>
            <th scope="col" className="pb-1 text-right font-normal">Accuracy</th>
          </tr>
        </thead>
        <tbody>
          {record.map((r: SaleEntry) => (
            <tr key={`${r.at}-${r.lot}`} className="border-b border-rule">
              <td className="py-1.5 pr-3">
                <Link href={r.href} className="catalogue-link">{formatLot(r.lot)}</Link>
                <span className="ml-2 text-ink-mute">{r.title}</span>
              </td>
              <td className="py-1.5 text-right">{formatUSD(r.bid)}</td>
              <td className="py-1.5 text-right">{formatUSD(r.mid)}</td>
              <td className="py-1.5 text-right">{Math.round(r.accuracy * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
