"use client";

import { renderThumbnail } from "@/components/bag/thumbnail";
import type { BirkinConfig } from "@/lib/types";

/* Thumbnails are requested only for plates near the screen and cached. A render
   costs the main thread a frame or four, so the queue waits for the page to be
   still: nothing renders while the reader is scrolling, and each render waits for
   an idle moment. A plate that scrolls away before its turn leaves the queue. */

const CONCURRENCY = 1;

/* Renders are kept between visits in Cache Storage, so a returning reader's
   catalogue develops instantly. Bump the version when the bag's look changes. */
const DISK = "birkin-plates-v1";
const diskUrl = (key: string) => `/__plates/${encodeURIComponent(key)}`;

async function fromDisk(key: string): Promise<string | null> {
  try {
    if (typeof caches === "undefined") return null;
    const hit = await (await caches.open(DISK)).match(diskUrl(key));
    return hit ? URL.createObjectURL(await hit.blob()) : null;
  } catch {
    return null;
  }
}

async function toDisk(key: string, src: string) {
  try {
    if (typeof caches === "undefined") return;
    const blob = await (await fetch(src)).blob();
    await (await caches.open(DISK)).put(diskUrl(key), new Response(blob, { headers: { "content-type": blob.type } }));
  } catch {
    /* storage full or unavailable: the in-memory cache still serves this visit */
  }
}
const SCROLL_QUIET_MS = 140;

let lastScroll = 0;
let scrollHooked = false;
function hookScroll() {
  if (scrollHooked || typeof window === "undefined") return;
  scrollHooked = true;
  window.addEventListener("scroll", () => { lastScroll = performance.now(); }, { passive: true });
}

let pumpScheduled = false;
/** Run pump when the page is still and the main thread is idle. */
function schedulePump() {
  if (pumpScheduled) return;
  pumpScheduled = true;
  const attempt = () => {
    const quietFor = performance.now() - lastScroll;
    if (quietFor < SCROLL_QUIET_MS) {
      window.setTimeout(attempt, SCROLL_QUIET_MS - quietFor + 10);
      return;
    }
    const run = () => { pumpScheduled = false; pump(); };
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 250 });
    else window.setTimeout(run, 16);
  };
  attempt();
}
const cache = new Map<string, string | null>();
const waiting = new Map<string, { config: BirkinConfig; size: number; listeners: Set<(src: string | null) => void> }>();
const order: string[] = [];
const inflight = new Map<string, Set<(src: string | null) => void>>();

function pump() {
  while (inflight.size < CONCURRENCY && order.length) {
    const key = order.shift()!;
    const job = waiting.get(key);
    waiting.delete(key);
    if (!job || job.listeners.size === 0) continue;
    inflight.set(key, job.listeners);
    fromDisk(key)
      .then((hit) => hit ?? renderThumbnail(job.config, job.size).then((src) => { if (src) void toDisk(key, src); return src; }))
      .catch(() => null)
      .then((src) => {
        cache.set(key, src);
        const ls = inflight.get(key);
        inflight.delete(key);
        ls?.forEach((fn) => fn(src));
        schedulePump();
      });
  }
}

export function thumbnailKey(config: BirkinConfig, size: number) {
  return `${config.size}/${config.model}/${config.leather}/${config.colour}/${config.secondaryColour ?? ""}/${config.pattern}/${config.hardware}/${config.stitching}@${size}`;
}

/** Ask for a thumbnail; returns a cancel function. */
export function requestThumbnail(config: BirkinConfig, size: number, onReady: (src: string | null) => void) {
  const key = thumbnailKey(config, size);
  if (cache.has(key)) {
    onReady(cache.get(key)!);
    return () => {};
  }
  const running = inflight.get(key);
  if (running) {
    running.add(onReady);
    return () => running.delete(onReady);
  }
  let job = waiting.get(key);
  if (!job) {
    job = { config, size, listeners: new Set() };
    waiting.set(key, job);
    order.push(key);
  }
  job.listeners.add(onReady);
  const j = job;
  hookScroll();
  schedulePump();
  return () => {
    j.listeners.delete(onReady);
    if (j.listeners.size === 0 && waiting.get(key) === j) {
      waiting.delete(key);
      const i = order.indexOf(key);
      if (i >= 0) order.splice(i, 1);
    }
  };
}

/* One shared IntersectionObserver for every plate. */
type Watcher = (visible: boolean) => void;
const watchers = new Map<Element, Watcher>();
let observer: IntersectionObserver | null = null;

export function watchVisibility(el: Element, fn: Watcher) {
  if (typeof IntersectionObserver === "undefined") {
    fn(true);
    return () => {};
  }
  observer ??= new IntersectionObserver(
    (entries) => entries.forEach((e) => watchers.get(e.target)?.(e.isIntersecting)),
    { rootMargin: "640px 0px" },
  );
  watchers.set(el, fn);
  observer.observe(el);
  return () => {
    watchers.delete(el);
    observer?.unobserve(el);
  };
}

/* Reveals are spaced in the order they arrive, so a row develops left to right
   instead of popping in at random. */
let nextReveal = 0;
export function revealSlot(): number {
  const now = performance.now();
  const at = Math.max(now, nextReveal);
  nextReveal = at + 90;
  return at - now;
}
