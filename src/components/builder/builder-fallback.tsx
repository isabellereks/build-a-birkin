/** The spread before the lot is known: the seamless, and an empty page. */
export function BuilderFallback() {
  return (
    <main className="flex-1" aria-busy="true">
      <div className="lg:grid lg:grid-cols-[58fr_42fr]">
        <div className="aspect-[4/5] w-full bg-seamless sm:aspect-[5/4] lg:aspect-auto lg:h-[calc(100dvh-3.5rem)]" />
        <div className="px-(--margin) pt-8 lg:pt-10 lg:pl-[calc(var(--gutter)*1.75)]">
          <p className="flex items-baseline gap-3">
            <span className="text-fact font-medium">Lot</span>
            <span className="provenance text-[0.9375rem] text-ink-mute">Finding the lot in the catalogue</span>
          </p>
        </div>
      </div>
    </main>
  );
}
