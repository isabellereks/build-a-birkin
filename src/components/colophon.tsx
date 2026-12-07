/** Back-matter of the catalogue. */
export function Colophon() {
  return (
    <footer className="mt-auto border-t border-rule px-(--margin) py-8 text-folio text-ink-mute">
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
        <p className="max-w-[62ch]">
          An independent catalogue. Not affiliated with, endorsed by, or connected to Hermès International.
          Colour and leather names are used descriptively. Every estimate is an estimate.
        </p>
        <p className="provenance text-fact text-ink-soft">Conditions of sale: none. Nothing here is for sale.</p>
      </div>
    </footer>
  );
}
