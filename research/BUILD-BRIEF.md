# Build brief for every agent (read fully before writing code)

## Project
Next.js 16.5 App Router + TS + Tailwind v4 + pnpm, at /Users/isabellereksopuro/projects/build-a-birkin.
- READ `AGENTS.md`: this Next version differs from training data. Check `node_modules/next/dist/docs/` before using any Next API you're unsure of. `cacheComponents: true` is on in next.config.ts: reading searchParams/params or other dynamic data in a server component needs a `<Suspense>` boundary; prefer client components for interactive state.
- Product truth: `PRODUCT.md`. Direction contract: `.impeccable/surfaces/src-app-page-tsx.md`. Both are binding.
- Shared contracts (do not change their signatures; you may add exports): `src/lib/types.ts`, `src/lib/catalogue.ts` (data, lot numbers, plausibility, catalogue descriptions), `src/lib/estimate.ts` (pricing + bid scoring), `src/components/bag/birkin-stage.tsx` (`<BirkinStage config open showNotes className/>`, the live 3D plate, currently a stub being replaced by the 3D agent), `src/components/bag/thumbnail.ts` (`renderThumbnail(config, size)`, stub).
- Data: `src/lib/birkin-data.json` (copy of `research/birkin-data.json`); notes and uncertainty in `research/birkin-notes.md`. 159 colours, 38 leathers, 13 sizes, 29 models, 16 hardware, 6 stitching, 22 patterns, 43 year stamps. `TOTAL_LOTS` ≈ 4.8 billion: every combination has a lot number.
- Layout shell exists: `src/app/layout.tsx` (fonts, RunningHead, Colophon), `src/app/globals.css` (tokens + utilities `lot-numeral`, `catalogue-caps`, `provenance`, `catalogue-link`). Use these tokens: `bg-stock`, `bg-stock-deep`, `bg-seamless`, `text-ink`, `text-ink-soft`, `text-ink-mute`, `border-rule`, `border-rule-strong`, `text-oxblood`, `font-display` (Bodoni Moda), `font-sans` (Hanken Grotesk), `text-folio`, `text-fact`, `ease-hammer`, `px-(--margin)`, `--gutter`.

## The world: The Sale Catalogue
Every Birkin is a lot in an endless auction sale. Builder = a catalogue spread. Index = the catalogue. Price game = a bid against the estimate. It must feel like a top auction house's printed handbag catalogue crossed with Apple-level precision and Hermès-level restraint. Editorial. It must NOT look AI-generated.

Grammar:
- Coated stock ground #F6F3EE, ink #141211, studio seamless #E8E5E0 behind every bag, hairlines #D9D3C9. Oxblood #7A1F1F appears ONLY at the hammer moment (estimate reveal / verdict). Colour on the page comes from the leathers themselves (swatches, renders), never from UI chrome.
- Lot numerals huge in Bodoni Moda (`lot-numeral`), tabular lining figures for all numbers. Titles in sentence case Didone. Provenance / asides in Didone italic. Facts in Hanken at 11–13px. Small caps-tracked text (`catalogue-caps`) only for the catalogue description line itself (auction convention: "A ROSE SAKURA SWIFT LEATHER BIRKIN 25 WITH GOLD HARDWARE").
- Prices plain: "$23,000 – 31,000", "Estimate", "Boutique, 2026". Same weight as the name, no badges.
- Flat: radii 0–2px, no box shadows on UI, no cards-with-shadows, no pills (except tiny chips if unavoidable), no glass, no gradients, no gradient text.
- Links: text with 1px underline (`catalogue-link`). One solid ink button per screen for the primary action, 0–2px radius, sentence case.
- Motion: quiet. Opacity/clip-path/transform, ease `--ease-hammer`. No scroll-triggered fade-ups on every block, no parallax, no hover zoom on cards. One authored moment per page (on the builder: the estimate turning over digit by digit in fixed cells).
- Copy voice: a specialist's, short, literary, factual; French Hermès terms used without explanation (nuancier, sellier, retourne, clochette, touret, savoir-faire). No exclamation marks, no salesy copy ("timeless elegance", "indulge"), no emoji.

## Absolute bans (from the impeccable craft floor)
- NO eyebrow/kicker label above a heading. Ever.
- No section numbers 01/02/03 unless they carry information (lot numbers do; plate note numbers do).
- No grid of identical icon+heading+text cards. No hero-metric template. No nested cards.
- No colored border-left/right accents >1px. No hard offset shadows. No unicode/emoji as icons (draw SVG icons, 1px stroke, consistent). No decorative SVG "illustrations"; precise geometry (size outlines, diagrams) is fine. No repeating-gradient stripes or grid overlays. No glass/blur decoration.
- Monospace is not used at all.
- Tracking never tighter than -0.04em. Body measure 65–75ch. Display max ~6rem except the lot numeral which can be as large as the spread allows.
- Theme browser surfaces: selection, focus rings (1px ink outline offset 3px is global), scrollbars, caret (set globally already).
- States: hover, focus-visible, disabled, empty, loading must all be designed.
- Responsive: test 390px and 1440px. Spread collapses to plate-then-page on mobile.
- Accessible: semantic HTML, labelled controls, radiogroups for option sets, keyboard operable, contrast ≥4.5:1 for text.
- Never fabricate sale records, quotes, or testimonials. Prices are labelled estimates. Not affiliated with Hermès (colophon handles it). Do not use the Hermès logo, carriage mark, or orange box.

## Verify before you finish
`pnpm exec tsc --noEmit` and `pnpm lint` clean, `pnpm build` succeeds (coordinate: if another agent's files break the build, report it, do not edit their files). Run the dev server on your own port (`pnpm dev --port <yours>`) and screenshot your pages at 1440 and 390 wide with whatever browser tools you have (yab-browser MCP via ToolSearch, or `npx playwright screenshot` style tools) and fix what you see. Only edit files in your own scope.
