"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

export interface Option {
  id: string;
  label: ReactNode;
  /** Plain-text name for assistive tech when the label is decorated. */
  name?: string;
  lead?: ReactNode;
}

export interface OptionGroup {
  /** Run-in label, set in medium before the names: "Calf: Togo · Epsom". */
  label?: string;
  options: Option[];
}

/**
 * A catalogue run-in list: the names set inline as one flowing paragraph,
 * separated by thin middots, like an index entry. One radiogroup; native
 * radios underneath carry the keyboard (arrows move, Tab leaves). The common
 * names show first; the rest open in place from a text button at the end.
 * The chosen name is always in the run.
 */
export function RunIn({
  name, labelledBy, groups, value, onChange, common, noun,
}: {
  name: string;
  labelledBy: string;
  groups: OptionGroup[];
  value: string;
  onChange: (id: string) => void;
  /** Ids shown before the run is opened. Omit to show everything. */
  common?: readonly string[];
  /** Plural noun for the toggle: "and 21 more models". */
  noun?: string;
}) {
  const [open, setOpen] = useState(false);
  const toggled = useRef(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  // The toggle may move in the run when it opens; keep focus on it.
  useEffect(() => {
    if (toggled.current) toggleRef.current?.focus();
    toggled.current = false;
  }, [open]);
  const total = groups.reduce((n, g) => n + g.options.length, 0);
  const keep = (o: Option) => open || !common || common.includes(o.id) || o.id === value;
  const shown = groups
    .map((g) => ({ ...g, options: g.options.filter(keep) }))
    .filter((g) => g.options.length > 0);
  const hidden = total - shown.reduce((n, g) => n + g.options.length, 0);
  const canToggle = !!common && (open || hidden > 0);
  
  const toggle = canToggle ? (
    <button
      key="toggle"
      ref={toggleRef}
      type="button"
      onClick={() => {
        toggled.current = true;
        setOpen((o) => !o);
      }}
      aria-expanded={open}
      className="catalogue-link cursor-pointer whitespace-nowrap text-ink-mute hover:text-ink"
    >
      {open ? "fewer" : `and ${hidden} more ${noun ?? ""}`.trim()}
    </button>
  ) : null;

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="text-[0.875rem] leading-[1.625rem]">
      {shown.map((g, gi) => {
        const last = gi === shown.length - 1;
        return (
          <p key={g.label ?? gi} className="max-w-[68ch]">
            {g.label && <span className="mr-2 font-medium text-ink">{g.label}:</span>}
            {g.options.map((o, i) => {
              const end = i === g.options.length - 1;
              return (
                <Fragment key={o.id}>
                  <span className="whitespace-nowrap">
                    <RunItem name={name} option={o} checked={o.id === value} onChange={onChange} />
                    {(!end || (last && toggle)) && <Dot />}
                  </span>{" "}
                </Fragment>
              );
            })}
            {last && toggle}
          </p>
        );
      })}
    </div>
  );
}

function Dot() {
  return <span aria-hidden className="ml-[0.4em] text-rule-strong">·</span>;
}

function RunItem({
  name, option: o, checked, onChange,
}: { name: string; option: Option; checked: boolean; onChange: (id: string) => void }) {
  return (
    <label
      className={[
        "relative cursor-pointer",
        "transition-colors duration-150 ease-hammer",
        "has-[:focus-visible]:outline has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink",
        checked
          ? "text-ink underline decoration-ink decoration-1 underline-offset-[0.3em]"
          : "text-ink-mute hover:text-ink",
      ].join(" ")}
    >
      <input
        type="radio"
        name={name}
        value={o.id}
        checked={checked}
        onChange={() => onChange(o.id)}
        className="sr-only"
        aria-label={o.name}
      />
      {o.lead}
      {o.label}
    </label>
  );
}
