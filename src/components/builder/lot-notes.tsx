import Link from "next/link";
import { colours, getColour, getLeather, getModel, getSize } from "@/lib/catalogue";
import { dimensions, formatUSD, plain, RARITY_WORDS } from "@/lib/lot-format";
import type { BirkinConfig } from "@/lib/types";

const CATEGORY_WORDS: Record<string, string> = {
  calf: "a calfskin",
  goat: "a goatskin",
  exotic: "an exotic skin",
  canvas: "a canvas",
  other: "an unusual material",
};

const sentence = (s: string) => {
  const t = s.trim();
  if (!t) return "";
  const up = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(up) ? up : `${up}.`;
};

/** Three specialist's paragraphs, written from the data and nothing else. */
function paragraphs(c: BirkinConfig): { lead: string; body: string }[] {
  const size = getSize(c.size);
  const model = getModel(c.model);
  const leather = getLeather(c.leather);
  const colour = getColour(c.colour);
  const out: { lead: string; body: string }[] = [];

  if (size) {
    const dims = dimensions(size.id);
    const parts = [
      dims ? `measures ${dims}` : "has no published dimensions",
      size.introduced ? `and has been made since ${size.introduced}` : "",
    ].filter(Boolean).join(" ");
    const retail = size.retailUSD != null
      ? ` In boutique it is ${formatUSD(size.retailUSD)} in Togo${(size as { retailEstimated?: boolean }).retailEstimated ? ", by the specialist’s reckoning" : ""}.`
      : " It is no longer made, and is priced from the secondary market.";
    const notes = size.notes ? ` ${sentence(size.notes)}` : "";
    const modelLine = model && model.id !== "standard-retourne" ? ` As a ${plain(model.name)}: ${sentence(model.description).replace(/^./, (m) => m.toLowerCase())}` : "";
    out.push({ lead: size.name, body: ` ${parts}.${retail}${notes}${modelLine}` });
  }

  if (leather) {
    const finishes = leather.finishes?.length ? ` It is offered ${leather.finishes.join(" or ")}.` : "";
    out.push({
      lead: plain(leather.name),
      body: ` is ${CATEGORY_WORDS[leather.category] ?? "a leather"}. ${sentence(leather.grain)}${finishes}`,
    });
  }

  if (colour) {
    const family = colours.filter((x) => x.family === colour.family).length;
    const since = colour.introduced
      ? ` It entered the nuancier in ${colour.introduced}${(colour as { introducedApprox?: boolean }).introducedApprox ? " or thereabouts" : ""}.`
      : "";
    const value = colour.priceModifier > 1.02
      ? " On the secondary market it carries a premium."
      : colour.priceModifier < 0.98
        ? " It is a harder colour to place on resale."
        : " It neither lifts nor weighs on the estimate.";
    out.push({
      lead: colour.name,
      body: ` is one of ${family} colours in the ${colour.family} family. ${RARITY_WORDS[colour.rarity]}.${since}${value}${colour.exoticOnly ? " It is dyed for exotic skins only." : ""}`,
    });
  }
  return out;
}

export function LotNotes({ config }: { config: BirkinConfig }) {
  const notes = paragraphs(config);
  return (
    <section aria-labelledby="notes-heading" className="border-t border-rule px-(--margin) pt-12 pb-20 lg:pt-16">
      <div className="grid gap-x-(--gutter) gap-y-8 lg:grid-cols-12">
        <h2 id="notes-heading" className="font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.05] tracking-[-0.01em] lg:col-span-4">
          Notes on this lot
        </h2>
        <div className="lg:col-span-8">
          <div className="max-w-[78rem] gap-x-[calc(var(--gutter)*2)] text-[0.9375rem] leading-[1.6] text-ink-soft md:columns-2">
            {notes.map((n, i) => (
              <p key={n.lead} className={`break-inside-avoid-column ${i > 0 ? "mt-5" : ""} max-w-[62ch]`}>
                {i === 0 && (
                  <span aria-hidden className="float-left mr-2 mt-[0.32rem] font-display text-[3.6rem] leading-[0.8] text-ink">
                    {n.lead.charAt(0)}
                  </span>
                )}
                <span className="text-ink">
                  {i === 0 ? <><span className="sr-only">{n.lead.charAt(0)}</span>{n.lead.slice(1)}</> : n.lead}
                </span>
                {n.body}
              </p>
            ))}
          </div>
          <p className="mt-10 flex flex-wrap gap-x-8 gap-y-2 text-fact">
            <Link href="/nuancier" className="catalogue-link">See all {colours.length} colours in the nuancier</Link>
            <Link href="/catalogue" className="catalogue-link">Every lot</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
