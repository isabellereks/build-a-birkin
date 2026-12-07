import type { Metadata } from "next";
import { Contents } from "@/components/catalogue/contents";
import { PriceChart, SizeDrawing, StampTable } from "@/components/catalogue/reference-figures";
import { hardware, leathers, models, patterns, pricing, sizes, stamps, stitching } from "@/lib/catalogue";
import { fmt, RARITY_WORDS } from "@/lib/catalogue-index";

export const metadata: Metadata = {
  title: "Reference",
  description: "The specialist's reference: sizes, models, leathers, hardware, stitching, patterns, year stamps, prices and records.",
};

const ENTRIES = [
  { id: "sizes", label: "Sizes" },
  { id: "models", label: "Models and editions" },
  { id: "leathers", label: "Leathers" },
  { id: "hardware", label: "Hardware" },
  { id: "stitching", label: "Stitching" },
  { id: "patterns", label: "Patterns" },
  { id: "stamps", label: "Year stamps" },
  { id: "prices", label: "Price history" },
  { id: "records", label: "Records at auction" },
  { id: "sources", label: "Sources and uncertainty" },
];

const times = (n: number) => `× ${n >= 10 ? fmt(n) : n.toFixed(2)}`;
const sizeLabel = (id: string) => {
  const s = sizes.find((x) => x.id === id);
  return s ? s.name.replace(/^Birkin\s*/, "").replace(/\s*\(.*\)/, "") : id;
};
const UNCERTAIN_HARDWARE = new Set(["champagne-gold", "bi-metal", "lizard-hardware", "diamond-yellow-gold"]);
const LEATHER_CATEGORIES = [
  { id: "calf", title: "Calf" },
  { id: "goat", title: "Goat" },
  { id: "exotic", title: "Exotic skins" },
  { id: "canvas", title: "Canvas" },
  { id: "other", title: "Other materials" },
];

/* Typographic primitives for this page */
function Section({ id, title, intro, children }: { id: string; title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-8 border-t border-ink pt-6 pb-20 sm:pb-24">
      <h2 id={`${id}-title`} className="font-display text-[clamp(2rem,4vw,3.25rem)] leading-[0.95] tracking-[-0.02em]">{title}</h2>
      {intro && <div className="provenance mt-4 max-w-[62ch] text-[0.9375rem] leading-[1.6] text-ink-soft">{intro}</div>}
      <div className="mt-10">{children}</div>
    </section>
  );
}

const th = "py-2.5 pr-6 text-left align-bottom text-folio font-normal text-ink-mute";
const td = "py-3 pr-6 align-baseline";

export default function ReferencePage() {
  const recordSales = [...pricing.recordSales].sort((a, b) => b.priceUSD - a.priceUSD);
  const history = pricing.retailHistory as { year: number; birkin25Togo: number | null; birkin30Togo: number | null; birkin35Togo: number | null; note?: string }[];

  return (
    <main className="px-(--margin) pb-16">
      <header className="pt-14 pb-12 sm:pt-20 sm:pb-16">
        <h1 className="font-display text-[clamp(3rem,8vw,6rem)] leading-[0.9] tracking-[-0.03em]">Reference</h1>
        <p className="provenance mt-5 max-w-[56ch] text-[0.9375rem] leading-[1.6] text-ink-soft">
          The specialist&rsquo;s tables: every size, edition, leather, metal, thread, pattern and year letter in this
          catalogue, with what is known of prices and records, and where the knowledge runs thin.
        </p>
      </header>

      <div className="grid gap-x-(--gutter) gap-y-12 lg:grid-cols-12">
        <aside className="lg:col-span-3 xl:col-span-2">
          <Contents entries={ENTRIES} />
        </aside>

        <div className="min-w-0 lg:col-span-9 xl:col-span-10">
          {/* ── Sizes ─────────────────────────────────────────── */}
          <Section id="sizes" title="Sizes" intro="Width, height and depth in centimetres, as the bag stands. Boutique prices are for Togo or Epsom in the United States; those marked est. are estimates.">
            <div className="grid gap-x-(--gutter) gap-y-10 md:grid-cols-2">
              <SizeDrawing ids={["birkin-20", "birkin-25", "birkin-30", "birkin-35", "birkin-40", "birkin-50"]} caption="Birkin 20 to 50, front elevations on a shared baseline." />
              <SizeDrawing ids={["hac-32", "hac-36", "hac-40", "hac-45", "hac-50"]} caption="Haut à Courroies 32 to 50, at the same scale." handle={0.4} />
            </div>
            <table className="mt-14 w-full border-collapse text-fact max-sm:[&_td]:pr-3 max-sm:[&_th]:pr-3">
              <thead className="border-b border-ink">
                <tr>
                  <th scope="col" className={th}>Size</th>
                  <th scope="col" className={`${th} text-right`}><span className="sm:hidden">cm</span><span className="max-sm:hidden">W × H × D cm</span></th>
                  <th scope="col" className={`${th} hidden text-right sm:table-cell`}>Introduced</th>
                  <th scope="col" className={`${th} pr-0 text-right lg:pr-6`}>Boutique, 2026</th>
                  <th scope="col" className={`${th} hidden lg:table-cell`}>Notes</th>
                </tr>
              </thead>
              <tbody>
                {sizes.map((s) => (
                  <tr key={s.id} className="border-b border-rule">
                    <th scope="row" className={`${td} text-left font-normal`}>
                      <span className="font-medium">{s.name}</span>
                      <span className="mt-1 block text-folio text-ink-mute lg:hidden">{s.notes}</span>
                    </th>
                    <td className={`${td} text-right whitespace-nowrap tabular-nums`}>
                      {s.widthCm ? `${s.widthCm} × ${s.heightCm} × ${s.depthCm}` : <span className="provenance text-ink-mute">unconfirmed</span>}
                    </td>
                    <td className={`${td} hidden text-right tabular-nums sm:table-cell`}>{s.introduced ?? <span className="text-ink-mute">–</span>}</td>
                    <td className={`${td} pr-0 text-right whitespace-nowrap tabular-nums lg:pr-6`}>
                      {s.retailUSD ? (
                        <>${fmt(s.retailUSD)}{s.retailEstimated && <span className="provenance text-ink-mute max-sm:block sm:ml-1">est.</span>}</>
                      ) : (
                        <span className="provenance text-ink-mute">discontinued</span>
                      )}
                    </td>
                    <td className={`${td} hidden max-w-[48ch] text-ink-soft lg:table-cell`}>{s.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>

          {/* ── Models ─────────────────────────────────────────── */}
          <Section id="models" title="Models and editions" intro="Rarity is relative to the regular line; the price factor is against a standard Birkin of the same size and leather.">
            <dl className="border-t border-rule">
              {models.map((m) => (
                <div key={m.id} className="grid gap-x-(--gutter) gap-y-1.5 border-b border-rule py-5 md:grid-cols-12">
                  <dt className="md:col-span-4">
                    <span className="text-[0.9375rem] font-medium leading-tight">{m.name}</span>
                    <span className="mt-1 block text-fact text-ink-mute tabular-nums">{m.years}</span>
                  </dt>
                  <dd className="max-w-[65ch] text-fact text-ink-soft md:col-span-5">{m.description}</dd>
                  <dd className="text-fact tabular-nums md:col-span-3 md:text-right">
                    <span className="block">{m.sizesAvailable.length ? m.sizesAvailable.map(sizeLabel).join(", ") : "One piece"}</span>
                    <span className="block text-ink-mute">{RARITY_WORDS[m.rarity]}, {times(m.priceModifier)}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </Section>

          {/* ── Leathers ─────────────────────────────────────────── */}
          <Section id="leathers" title="Leathers" intro="Each leather's boutique price against Togo at the same size, and, where it differs, how it holds its value on resale.">
            <div className="flex flex-col gap-12">
              {LEATHER_CATEGORIES.map((cat) => {
                const list = leathers.filter((l) => l.category === cat.id);
                if (!list.length) return null;
                return (
                  <table key={cat.id} className="w-full border-collapse text-fact">
                    <caption className="pb-2 text-left font-display text-[1.375rem] leading-tight">{cat.title}</caption>
                    <thead className="border-b border-ink">
                      <tr>
                        <th scope="col" className={`${th} w-[28%]`}>Leather</th>
                        <th scope="col" className={`${th} hidden md:table-cell`}>Grain</th>
                        <th scope="col" className={`${th} text-right whitespace-nowrap`}>Boutique</th>
                        <th scope="col" className={`${th} pr-0 text-right whitespace-nowrap`}>Resale</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((l) => (
                        <tr key={l.id} className="border-b border-rule">
                          <th scope="row" className={`${td} text-left font-normal`}>
                            <span className="font-medium">{l.name}</span>
                            <span className="mt-1 block text-folio text-ink-mute md:hidden">{l.grain}</span>
                          </th>
                          <td className={`${td} hidden max-w-[60ch] text-ink-soft md:table-cell`}>{l.grain}</td>
                          <td className={`${td} text-right whitespace-nowrap tabular-nums`}>{times(l.priceModifier)}</td>
                          <td className={`${td} pr-0 text-right whitespace-nowrap tabular-nums`}>
                            {l.resaleAdjust ? times(l.resaleAdjust) : <span className="text-ink-mute">–</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })}
            </div>
          </Section>

          {/* ── Hardware ─────────────────────────────────────────── */}
          <Section id="hardware" title="Hardware" intro="The turn-lock, clochette, padlock and key, in the metals the atelier has used. Swatches are approximate.">
            <ul className="grid border-t border-rule sm:grid-cols-2">
              {hardware.map((h) => (
                <li key={h.id} className="flex gap-4 border-b border-rule py-4 sm:pr-8">
                  <span className="mt-1 size-10 shrink-0 border border-ink/10" style={{ backgroundColor: h.hex }} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[0.9375rem] font-medium leading-tight">
                      {h.name}
                      {UNCERTAIN_HARDWARE.has(h.id) && <span className="provenance ml-2 text-fact text-ink-mute">possible</span>}
                    </p>
                    <p className="mt-0.5 text-folio text-ink-mute tabular-nums">{RARITY_WORDS[h.rarity]}, {times(h.priceModifier)}</p>
                    {h.notes && <p className="mt-1.5 max-w-[52ch] text-fact text-ink-soft">{h.notes}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </Section>

          {/* ── Stitching ─────────────────────────────────────────── */}
          <Section id="stitching" title="Stitching" intro="Thread is matched to the leather, unless the client asks for a contrast.">
            <ul className="border-t border-rule">
              {stitching.map((s) => (
                <li key={s.id} className="grid grid-cols-[2.5rem_1fr] gap-x-4 border-b border-rule py-4 md:grid-cols-[2.5rem_minmax(0,18rem)_1fr]">
                  <svg viewBox="0 0 40 12" className="mt-1.5 h-3 w-10" aria-hidden="true">
                    <rect x="0.5" y="0.5" width="39" height="11" className="fill-seamless stroke-ink/15" strokeWidth="1" />
                    {[0, 1, 2, 3].map((i) => (
                      <line key={i} x1={4 + i * 9.5} x2={10 + i * 9.5} y1="6" y2="6" stroke={s.hex ?? "currentColor"} strokeWidth="2" className={s.hex ? "" : "text-ink-soft"} />
                    ))}
                  </svg>
                  <p className="text-[0.9375rem] font-medium leading-tight">{s.name}</p>
                  <p className="col-start-2 mt-1 text-fact text-ink-soft md:col-start-3 md:mt-0">
                    {s.description}
                    {s.priceModifier && s.priceModifier !== 1 ? <span className="text-ink-mute tabular-nums">, {times(s.priceModifier)}</span> : null}
                  </p>
                </li>
              ))}
            </ul>
          </Section>

          {/* ── Patterns ─────────────────────────────────────────── */}
          <Section id="patterns" title="Patterns" intro="How the leather is composed: one colour or several, woven, perforated, embossed, or a skin's own scales.">
            <table className="w-full border-collapse text-fact">
              <thead className="border-b border-ink">
                <tr>
                  <th scope="col" className={`${th} w-[30%]`}>Pattern</th>
                  <th scope="col" className={th}>Description</th>
                  <th scope="col" className={`${th} hidden pr-0 text-right sm:table-cell`}>On</th>
                </tr>
              </thead>
              <tbody>
                {patterns.map((p) => (
                  <tr key={p.id} className="border-b border-rule">
                    <th scope="row" className={`${td} text-left font-normal`}><span className="font-medium">{p.name}</span></th>
                    <td className={`${td} text-ink-soft`}>
                      {p.description}
                      <span className="mt-1 block text-folio text-ink-mute sm:hidden">{(p.appliesTo ?? []).join(", ")}</span>
                    </td>
                    <td className={`${td} hidden pr-0 text-right text-ink-mute sm:table-cell`}>{(p.appliesTo ?? []).join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>

          {/* ── Year stamps ─────────────────────────────────────────── */}
          <Section
            id="stamps"
            title="Year stamps"
            intro={<>A blind stamp, pressed without ink, gives the year as a letter; the shape around it gives the era. Hermès does not publish the codes. 1984 is N in a circle, not A. The letters for 2022 to 2024 are questioned by one source, and G for 2026 is reported, not confirmed.</>}
          >
            <StampTable />
            <p className="mt-6 text-fact text-ink-mute tabular-nums">{stamps.length} letters, {stamps[0].year} to {stamps[stamps.length - 1].year}.</p>
          </Section>

          {/* ── Price history ─────────────────────────────────────────── */}
          <Section id="prices" title="Price history" intro="Boutique prices only. What a bag fetches afterwards is another market, and its premium over boutique has been falling since 2022.">
            <PriceChart />
            <table className="mt-10 w-full max-w-[36rem] border-collapse text-fact tabular-nums">
              <caption className="sr-only">Boutique price, Togo, United States</caption>
              <thead className="border-b border-ink">
                <tr>
                  <th scope="col" className={th}>Year</th>
                  <th scope="col" className={`${th} text-right`}>Birkin 25</th>
                  <th scope="col" className={`${th} text-right`}>Birkin 30</th>
                  <th scope="col" className={`${th} pr-0 text-right`}>Birkin 35</th>
                </tr>
              </thead>
              <tbody>
                {history.map((r) => (
                  <tr key={r.year} className="border-b border-rule">
                    <th scope="row" className={`${td} text-left font-normal`}>{r.year}</th>
                    {[r.birkin25Togo, r.birkin30Togo, r.birkin35Togo].map((v, i) => (
                      <td key={i} className={`${td} text-right ${i === 2 ? "pr-0" : ""}`}>{v ? `$${fmt(v)}` : <span className="text-ink-mute">–</span>}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>

          {/* ── Records ─────────────────────────────────────────── */}
          <Section id="records" title="Records at auction" intro="Prices in US dollars, with fees, as reported. Where the sources disagree or could not be checked, it says so.">
            <ol className="border-t border-ink">
              {recordSales.map((r) => {
                const doubt = /unverified|not re-verified|private sale/i.test(r.note);
                const note = RECORD_NOTES[`${r.year} ${r.house}`] ?? r.note;
                return (
                  <li key={`${r.year}-${r.priceUSD}`} className="grid gap-x-(--gutter) gap-y-2 border-b border-rule py-5 md:grid-cols-12">
                    <p className="text-fact tabular-nums md:col-span-2">
                      {r.year}
                      <span className="block text-ink-mute">{r.house}</span>
                    </p>
                    <div className="md:col-span-7">
                      <p className="text-[0.9375rem] font-medium leading-snug">{r.description}</p>
                      <p className="mt-1 max-w-[62ch] text-fact text-ink-soft">
                        {note}
                        {doubt && <span className="provenance ml-1.5 text-ink-mute">Uncertain.</span>}
                      </p>
                    </div>
                    <p className="text-[1.375rem] font-medium leading-tight tabular-nums md:col-span-3 md:text-right">
                      ${fmt(r.priceUSD)}
                    </p>
                  </li>
                );
              })}
            </ol>
          </Section>

          {/* ── Sources ─────────────────────────────────────────── */}
          <Section id="sources" title="Sources and uncertainty" intro="Every figure here is gathered from public reporting, not from Hermès, which publishes neither its prices nor its codes. Estimates in this catalogue are estimates.">
            <div className="grid gap-x-(--gutter) gap-y-12 md:grid-cols-2">
              <div>
                <h3 className="font-display text-[1.375rem] leading-tight">Sources</h3>
                <ul className="mt-4 border-t border-rule text-fact">
                  {SOURCES.map((s) => (
                    <li key={s.label} className="border-b border-rule py-3">
                      {s.href ? <a href={s.href} className="catalogue-link" rel="noreferrer" target="_blank">{s.label}</a> : s.label}
                      <span className="mt-0.5 block text-ink-soft">{s.what}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-display text-[1.375rem] leading-tight">What is uncertain</h3>
                <ul className="mt-4 border-t border-rule text-fact text-ink-soft">
                  {UNCERTAIN.map((u) => (
                    <li key={u} className="max-w-[62ch] border-b border-rule py-3">{u}</li>
                  ))}
                </ul>
              </div>
            </div>
          </Section>
        </div>
      </div>
    </main>
  );
}

/* Research notes rewritten for the page; the substance is unchanged. */
const RECORD_NOTES: Record<string, string> = {
  "2022 Sotheby's": "Sotheby's describes it as a record above $450,000; another Sotheby's page frames it as a private sale.",
  "2025 Sotheby's": "From a single Sotheby's page; details unverified.",
  "2016 Christie's Hong Kong": "Widely reported at HK$2.32 million; not re-verified for this catalogue.",
  "2017 Christie's Hong Kong": "Reported as HK$2.94 million, about $377,000 to $380,000.",
  "2018 Christie's London": "About £162,500; the size is reported variously.",
};

const SOURCES = [
  { label: "Sotheby’s, Higher Hermès Bag Prices in 2026", href: "https://www.sothebys.com/en/articles/higher-hermes-bag-prices-in-2026-what-you-need-to-know", what: "2026 boutique prices for the Birkin 25, 30 and 35, and the Birkin 25 and 30 in Togo from 2016." },
  { label: "Sotheby’s, Higher Hermès Bag Prices in 2025", href: "https://www.sothebys.com/en/articles/higher-hermes-bag-prices-in-2025-what-you-need-to-know", what: "The May 2025 increase for the United States; Birkin 35 and 40 prices." },
  { label: "PurseBop, The Hermès Birkin Price Guide 2026", href: "https://www.pursebop.com/the-hermes-birkin-price-guide-2026/", what: "Chèvre, Barenia Faubourg, Cargo, Picnic, Rock, Touch and exotic boutique prices, from which leather and model factors are taken." },
  { label: "Sotheby’s, World Record Hermès Birkin Sale", href: "https://www.sothebys.com/en/articles/world-record-hermes-birkin-sale", what: "Jane Birkin’s original, July 2025." },
  { label: "Sotheby’s, buying guide to the Himalaya Birkin", href: "https://www.sothebys.com/en/articles/complete-buying-guide-hermes-himalayan-birkin", what: "Himalaya records of 2021 and 2022." },
  { label: "South China Morning Post, 2017", href: "https://www.scmp.com/lifestyle/fashion-luxury/article/2096381/worlds-most-expensive-handbag-sells-hong-kong-over-us377000", what: "The Christie’s Hong Kong Himalaya Diamond Birkin 30." },
  { label: "Fortune, December 2025; Reuters, October 2026", href: "https://fortune.com/2025/12/17/gen-z-reality-check-birkin-resale-prices-slump-aspirational-luxury-slowdown/", what: "Bernstein’s secondhand tracker: the Birkin and Kelly premium over boutique fell from 2.2 times in 2022 to 1.4." },
  { label: "Date stamps and sizes", href: null, what: "The Luxury Closet, PurseBlog, Jane Finds, RealAuthentication, Saclab and Sotheby’s guides." },
];

const UNCERTAIN = [
  "Boutique prices for the Birkin 25, 30, 35 and 40 are sourced. The 20, the 50, every HAC and the 2024 Shoulder Birkin are estimates.",
  "Leather factors are sourced for Chèvre, Barenia Faubourg, shiny porosus and matte alligator; the rest are interpolated. Most model factors are judgement.",
  "Colour hexes approximate a leather swatch, and one colour looks different across leathers. Colours marked approx. are less certain still in name or shade. Years of introduction are approximate.",
  "There is no Birkin 15, Micro or Mini handbag; small Birkins are charms or made by others. The smallest is the 20.",
  "The Birkin 35’s boutique price before 2025 was not found.",
  "Sizes and dates for the Shoulder Birkin conflict between sources.",
  "Dates for Shadow, Ghillies, Tressage, Club, Cut-out, Fray Fray, In-and-Out, Colormatic, Casaque, Rock, Vibrato and Felt are approximate; Club and Cut-out are especially poorly documented.",
  "Champagne gold, bi-metal, lizard and enamel accents, and yellow-gold diamond hardware are possible rather than catalogued.",
  "Three records are uncertain: the 2022 Diamond Himalaya is called an auction in one place and a private sale in another; the 2016 Christie’s Hong Kong figure was not re-verified; the 2025 Diamond Birkin 25 rests on one page.",
  "Resale premiums are falling as of late 2026, and the estimates here reflect current conditions.",
];
