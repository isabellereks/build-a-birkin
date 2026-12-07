"use client";

import { useSyncExternalStore } from "react";

/** One bid the visitor placed on this device. Nothing here is fabricated. */
export interface SaleEntry {
  lot: number;
  href: string;
  title: string;
  bid: number;
  mid: number;
  accuracy: number;
  at: number;
}

const KEY = "build-a-birkin:sale-record";
const EVENT = "build-a-birkin:sale-record";
const LIMIT = 8;
const EMPTY: SaleEntry[] = [];

let cachedRaw: string | null = null;
let cached: SaleEntry[] = EMPTY;

function read(): SaleEntry[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    const parsed = raw ? (JSON.parse(raw) as SaleEntry[]) : EMPTY;
    cached = Array.isArray(parsed) ? parsed : EMPTY;
  } catch {
    cached = EMPTY;
  }
  return cached;
}

function subscribe(onChange: () => void) {
  const handler = () => onChange();
  window.addEventListener("storage", handler);
  window.addEventListener(EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(EVENT, handler);
  };
}

export function recordBid(entry: SaleEntry) {
  try {
    const next = [entry, ...read()].slice(0, LIMIT);
    window.localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* private mode: the record simply is not kept */
  }
}

export function clearRecord() {
  try {
    window.localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* nothing to clear */
  }
}

export function useSaleRecord(): SaleEntry[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
