"use client";

import { useId } from "react";

export interface Option { value: string; label: string; group?: string }

/** A drawn chevron, 1px. */
export function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 10 6" className={`h-[6px] w-[10px] ${className}`} aria-hidden="true">
      <path d="M0.5 0.5 L5 5 L9.5 0.5" fill="none" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

/** An index entry: label in the margin voice, the value underlined like a catalogue link. */
export function IndexSelect({
  label, value, options, allLabel, onChange,
}: {
  label: string;
  value: string;
  options: Option[];
  allLabel?: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  const groups = [...new Set(options.map((o) => o.group).filter(Boolean))] as string[];
  const render = (list: Option[]) => list.map((o) => <option key={o.value} value={o.value}>{o.label}</option>);
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <label htmlFor={id} className="shrink-0 text-folio text-ink-mute">{label}</label>
      <span className="relative min-w-0">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full max-w-[16rem] cursor-pointer appearance-none truncate border-0 border-b bg-transparent py-0.5 pr-5 text-fact transition-colors duration-200 ease-hammer hover:border-ink focus-visible:border-ink ${value ? "border-ink text-ink" : "border-rule-strong text-ink-soft"}`}
        >
          {allLabel && <option value="">{allLabel}</option>}
          {groups.length
            ? groups.map((g) => (
                <optgroup key={g} label={g}>{render(options.filter((o) => o.group === g))}</optgroup>
              ))
            : render(options)}
        </select>
        <Chevron className="pointer-events-none absolute top-1/2 right-0.5 -translate-y-1/2 text-ink-mute" />
      </span>
    </div>
  );
}

/** A text toggle with a drawn 1px box; checked draws a tick. */
export function TextToggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="group flex cursor-pointer items-baseline gap-2 text-fact">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <svg viewBox="0 0 11 11" className="size-[11px] shrink-0 translate-y-[1px] text-ink peer-focus-visible:outline peer-focus-visible:outline-1 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ink" aria-hidden="true">
        <rect x="0.5" y="0.5" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1" className={checked ? "" : "text-rule-strong group-hover:text-ink"} />
        {checked && <path d="M2.5 5.6 L4.6 7.6 L8.6 3.2" fill="none" stroke="currentColor" strokeWidth="1" />}
      </svg>
      <span className={checked ? "text-ink" : "text-ink-soft group-hover:text-ink"}>{children}</span>
    </label>
  );
}
