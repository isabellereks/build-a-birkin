import {
  DEFAULT_CONFIG, getColour, getHardware, getLeather, getModel, getSize, lotHref, pricing, stamps,
} from "@/lib/catalogue";
import { fmt } from "@/lib/catalogue-index";
import type { BirkinConfig } from "@/lib/types";

export interface Interlude {
  sentence: string;
  fact: string;
  href: string;
  linkLabel: string;
}

const lot = (patch: Partial<BirkinConfig>) => lotHref({ ...DEFAULT_CONFIG, ...patch });
const dims = (id: string) => {
  const s = getSize(id);
  return s ? `${s.widthCm} × ${s.heightCm} × ${s.depthCm} cm` : "";
};
const times = (n: number) => `× ${n.toFixed(2)}`;

const history = pricing.retailHistory;
const b25 = (y: number) => history.find((r) => r.year === y)?.birkin25Togo ?? 0;
const record = [...pricing.recordSales].sort((a, b) => b.priceUSD - a.priceUSD)[0];
const stampOf = (y: number) => stamps.find((s) => s.year === y);

/** Editorial interludes, every line drawn from the data. */
export const INTERLUDES: Interlude[] = [
  {
    sentence: "The smallest true Birkin is the 20, and it has never been a regular size.",
    fact: `Birkin 20, ${dims("birkin-20")}. Made only in Faubourg and Sellier editions.`,
    href: "/reference#sizes",
    linkLabel: "Sizes",
  },
  {
    sentence: "Retourné means turned: the bag is sewn inside out, then righted.",
    fact: getModel("standard-retourne")?.description ?? "",
    href: lot({ model: "standard-retourne" }),
    linkLabel: "See a Retourné lot",
  },
  {
    sentence: "A shiny porosus skin costs nearly five Togos at the boutique.",
    fact: `${getLeather("porosus-crocodile-shiny")?.name}, ${times(getLeather("porosus-crocodile-shiny")?.priceModifier ?? 1)} the price of Togo, United States, 2026.`,
    href: lot({ leather: "porosus-crocodile-shiny", colour: "noir" }),
    linkLabel: "See the lot",
  },
  {
    sentence: "Every Birkin carries a letter for its year, and a shape around it for its era.",
    fact: `${stampOf(1984)?.letter} in a circle is 1984; ${stampOf(1997)?.letter} in a square is 1997; from 2015 the letter stands alone.`,
    href: "/reference#stamps",
    linkLabel: "Year stamps",
  },
  {
    sentence: "Neutrals hold their value; brights date.",
    fact: `On resale: Gold ${times(getColour("gold")?.priceModifier ?? 1)}, Étoupe ${times(getColour("etoupe")?.priceModifier ?? 1)}, Noir ${times(getColour("noir")?.priceModifier ?? 1)} against an ordinary colour.`,
    href: "/nuancier",
    linkLabel: "Nuancier",
  },
  {
    sentence: "Sellier is stitched from the outside, and its edges are painted.",
    fact: getModel("sellier")?.description ?? "",
    href: lot({ model: "sellier", leather: "epsom", colour: "noir" }),
    linkLabel: "See a Sellier lot",
  },
  {
    sentence: "Boutique prices have risen every year since 2022.",
    fact: `Birkin 25 in Togo, United States: $${fmt(b25(2022))} in 2022, $${fmt(b25(2026))} in 2026.`,
    href: "/reference#prices",
    linkLabel: "Price history",
  },
  {
    sentence: "The HAC came first: a saddle carrier from the 1890s, taller than the Birkin it became.",
    fact: `HAC 40, ${dims("hac-40")}. The most common HAC size.`,
    href: lot({ size: "hac-40", model: "hac-haut-a-courroies", leather: "togo", colour: "gold" }),
    linkLabel: "See an HAC lot",
  },
  {
    sentence: "Epsom is pressed, not grown.",
    fact: `Epsom: ${getLeather("epsom")?.grain}`,
    href: "/reference#leathers",
    linkLabel: "Leathers",
  },
  {
    sentence: "Himalaya is dyed by hand, white to smoky grey, on matte niloticus.",
    fact: `${getLeather("himalaya-niloticus")?.name}: ${times(getLeather("himalaya-niloticus")?.priceModifier ?? 1)} Togo at the boutique; on resale it carries a further ${times(getLeather("himalaya-niloticus")?.resaleAdjust ?? 1)}.`,
    href: lot({ leather: "himalaya-niloticus", colour: "himalaya", pattern: "himalaya-gradient", hardware: "palladium" }),
    linkLabel: "See the lot",
  },
  {
    sentence: "The most expensive handbag ever sold at auction is the first Birkin, Jane Birkin's own.",
    fact: `${record.house}, ${record.year}: ${record.note}`,
    href: "/reference#records",
    linkLabel: "Records",
  },
  {
    sentence: "Shadow wears no hardware on the outside: the straps and turn-lock are shaped in the leather.",
    fact: getModel("shadow")?.description ?? "",
    href: lot({ model: "shadow", leather: "swift", colour: "etoupe", pattern: "shadow" }),
    linkLabel: "See a Shadow lot",
  },
  {
    sentence: "Gold and palladium are the two metals of the regular line.",
    fact: `${getHardware("gold")?.name}: ${getHardware("gold")?.notes}`,
    href: "/reference#hardware",
    linkLabel: "Hardware",
  },
];
