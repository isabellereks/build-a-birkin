import type { Metadata } from "next";
import { Nuancier } from "@/components/catalogue/nuancier";
import { colours } from "@/lib/catalogue";

export const metadata: Metadata = {
  title: "Nuancier",
  description: "Every Birkin colour on the card, by family: swatches, years, rarity.",
};

export default function NuancierPage() {
  return (
    <main className="px-(--margin) pb-24">
      <header className="grid gap-x-(--gutter) gap-y-6 pt-14 pb-10 sm:pt-20 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-6">
          <h1 className="font-display text-[clamp(3rem,8vw,6rem)] leading-[0.9] tracking-[-0.03em]">Nuancier</h1>
          <p className="mt-4 font-display text-[clamp(1.5rem,2.6vw,2.125rem)] leading-tight tabular-nums lining-nums">
            {colours.length} colours
          </p>
        </div>
        <p className="provenance max-w-[60ch] text-[0.9375rem] leading-[1.6] text-ink-soft lg:col-span-6 lg:pb-1">
          Hermès names its colours in French, and often after things: Craie is chalk, Gris Mouette a gull,
          Bleu Brume a mist, Rose Sakura the cherry blossom. The card changes by season. A few names stay on it
          year after year; most are offered for a season or a few, then set aside, and some return. One name reads
          differently on Togo, on Epsom and on crocodile, so every swatch here is an approximation, and those
          marked approx. are less certain still.
        </p>
      </header>
      <Nuancier />
    </main>
  );
}
