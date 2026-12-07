# Birkin research notes

Data file: `birkin-data.json` (generated 2026-12-04). All prices are USD.

## Sources
- Sotheby's, "Higher Hermès Bag Prices in 2026": 2026 US/EU retail for B25/B30/B35 and the year-by-year B25/B30 Togo retail table for 2016-2026. https://www.sothebys.com/en/articles/higher-hermes-bag-prices-in-2026-what-you-need-to-know
- Sotheby's 2025 price article and "Hermès Raises the Birkin Bag Price" (May 2025 US-only tariff increase; B35 $15,100 in 2025; B40 $20,300). https://www.sothebys.com/en/articles/higher-hermes-bag-prices-in-2025-what-you-need-to-know
- PurseBop, "The Hermès Birkin Price Guide 2026": US retail for Chèvre, Barenia Faubourg, Cargo, Picnic, Rock, Touch, Shiny Porosus B25 ($66,400), Matte Alligator B25 ($57,900), Cargo 35, B40. https://www.pursebop.com/the-hermes-birkin-price-guide-2026/
- Sotheby's, "World Record Hermès Birkin Sale": Jane Birkin's original, July 2025, EUR 8.6M with fees (about $10.1M). https://www.sothebys.com/en/articles/world-record-hermes-birkin-sale
- Sotheby's Himalaya buying guide (Diamond Himalaya B30 >$450k in 2022; Himalaya B30 $226,180 on 9 Jul 2021); SCMP and Metro for the 2017 Christie's HK Himalaya Diamond B30 (about $380k). https://www.sothebys.com/en/articles/complete-buying-guide-hermes-himalayan-birkin , https://www.scmp.com/lifestyle/fashion-luxury/article/2096381/worlds-most-expensive-handbag-sells-hong-kong-over-us377000
- Fortune, Dec 2025, and Reuters via KSL/BNN, Oct 2026: Bernstein Secondhand Pricing Tracker. Birkin/Kelly premium fell from 2.2x (2022) to 1.4x. B25 premium about 1.7x in Q3 2026, down from about 2.6x at the peak. https://fortune.com/2025/12/17/gen-z-reality-check-birkin-resale-prices-slump-aspirational-luxury-slowdown/
- Sotheby's resale anchors: pristine B25/B30 at about $28-30k; average B30 Togo sold for $22,300 in 2025; ostrich $25-35k; croc/alligator B25 $30-75k.
- Date stamps: The Luxury Closet, PurseBlog, Jane Finds, RealAuthentication, Tribune.net.ph (2026 = G).
- Size guides: Sotheby's, Saclab, PurseBlog, The Luxury Closet.

## Key assumptions and estimator design
- **Retail base** is `sizes[].retailUSD`: 2026 US, Togo/Epsom, GHW/PHW. B25, B30, B35 and B40 are sourced. B20, B50, all HAC sizes and the 2024 Shoulder Birkin are estimates, flagged with `retailEstimated: true`.
- **Leather `priceModifier`** is a retail ratio against Togo, taken from the 2026 PurseBop/Sotheby's anchors where they exist (Chèvre 1.07, Barenia Faubourg 1.12, porosus shiny 4.92, alligator matte 4.29). The rest are interpolated. The optional **`resaleAdjust`** is a secondary-market tweak applied on top of the size resale multiplier. Exotics resell near or below retail. Himalaya is the big exception at 6.0.
- **Model `priceModifier`** is relative to a standard Birkin of the same size and leather. Cargo (1.55), Touch (1.92), Picnic (2.14) and Rock (2.3) come from 2026 B25 retail ratios. The rest are judgment calls. Faubourg sets 1.0 because its price is carried by the `birkin-20` size entry (resaleMultiplier 4.0), which avoids counting it twice. Himalaya appears both as a model and as a leather. Use one of them, not both. The color "Himalaya" is set to 1.0 for the same reason.
- **Color `priceModifier`** is resale only, from market convention: Gold, Noir, Etoupe, Craie, Nata and soft pastels such as Rose Sakura and Bleu Brume command premiums, while dated brights trade slightly below. Hexes are approximations of leather swatches, and the same colour looks different across leathers. `confidence: "medium"` means the name is real or likely real, but the hex and/or the exact naming is less certain. `introduced` years are approximate (`introducedApprox`).
- **Condition, age, full set and market factor** are heuristics in `pricing`. They are not sourced.
- Suggested formula: `retail = size.retailUSD * leather.priceModifier * model.priceModifier * hardware.priceModifier`. Then `resale = retail * size.resaleMultiplier * (leather.resaleAdjust ?? 1) * color.priceModifier * condition * age * fullSet`.

## Uncertainties and corrections
- The task brief said "1984 A-in-circle". That is wrong. The circle series ran A=1971 through Z=1996, so 1984 is **N in a circle**. Squares ran A=1997 through R=2014. From 2015 there is no shape: T, X, A, C, D, Y, Z, U, B, W, K, G. G for 2026 is "reported", not confirmed. Hermès does not publish these codes. One source claims the 2022-2024 letters are unconfirmed.
- There is no official Birkin 15, "Micro Birkin" or "Mini Birkin" handbag. Small Birkins are charms or third-party items, so they are excluded. The smallest real Birkin is the 20, which exists only as Faubourg/Sellier limited editions.
- The B35 retail history before 2025 was not found, so it is set to `null`.
- The 2025 B30 baseline differs between sources: $13,300 in January and $13,900 after the May US-only increase. I used the post-May figure.
- Sizes and dates for the 2024 Shoulder Birkin conflict between sources (29/39 cm versus 40/42 cm historically).
- Dates are approximate for Shadow (2009), Ghillies, Tressage, Club, Cut-out, Fray Fray, In-and-Out (2021), Colormatic, Casaque, Rock, Vibrato and Felt. Club and Cut-out are especially poorly documented.
- These hardware entries are poorly documented: champagne gold, bi-metal, lizard/enamel accents and yellow-gold diamond. Treat them as "possible", not catalogue items.
- Exotic-only flags apply to Braise, Geranium, Rouge Exotique, Rose Scheherazade and Himalaya. They follow common usage but are not definitive.
- Some record-sale figures conflict:
  - The Diamond Himalaya B30 at about $450k (2022) is described as an auction in one place and a private sale in another.
  - The 2016 Christie's HK B35 figure ($300,168) was not re-verified in this session.
  - The Diamond B25 at $336k (2025) comes from a single Sotheby's page.
- Resale premiums are falling as of late 2026, per Bernstein and Reuters. The size multipliers reflect current conditions: B25 1.8, B30 1.55, B35 1.25, B40 1.1. For historical modelling, use `marketFactor.peak2022`.
- Name aliases: "Gris Etain" = Etain. "Taurillon Clemence" = Clemence (both kept for search). "Black Touch" is not a colour: it is a Touch model in Noir.
