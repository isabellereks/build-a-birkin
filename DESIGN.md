---
name: Build a Birkin
description: Every Birkin as a lot in an endless sale; the builder is a catalogue spread, the index is the catalogue, the price game is a bid against the estimate.
colors:
  stock: "#f6f3ee"
  stock-deep: "#efebe4"
  seamless: "#e8e5e0"
  ink: "#141211"
  ink-soft: "#4a4542"
  ink-mute: "#6f6862"
  rule: "#d9d3c9"
  rule-strong: "#b9b1a5"
  oxblood: "#7a1f1f"
typography:
  display:
    fontFamily: "Bodoni Moda, Bodoni 72, Didot, serif"
    fontSize: "clamp(3rem, 8vw, 6rem)"
    fontWeight: 400
    lineHeight: 0.9
    letterSpacing: "-0.03em"
  lot-numeral:
    fontFamily: "Bodoni Moda, Bodoni 72, Didot, serif"
    fontSize: "clamp(3rem, 12.5cqi, 7.5rem)"
    fontWeight: 400
    lineHeight: 0.86
    letterSpacing: "-0.02em"
    fontFeature: "\"lnum\", \"tnum\""
  headline:
    fontFamily: "Bodoni Moda, Bodoni 72, Didot, serif"
    fontSize: "clamp(2rem, 4vw, 3.25rem)"
    fontWeight: 400
    lineHeight: 0.95
    letterSpacing: "-0.02em"
  lot-title:
    fontFamily: "Bodoni Moda, Bodoni 72, Didot, serif"
    fontSize: "clamp(2rem, 6cqi, 2.75rem)"
    fontWeight: 400
    lineHeight: 1.05
    letterSpacing: "-0.01em"
  verdict:
    fontFamily: "Bodoni Moda, Bodoni 72, Didot, serif"
    fontSize: "2.125rem"
    fontWeight: 400
    lineHeight: 1.05
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Bodoni Moda, Bodoni 72, Didot, serif"
    fontSize: "1.375rem"
    fontWeight: 400
    lineHeight: 1.25
  interlude:
    fontFamily: "Bodoni Moda, Bodoni 72, Didot, serif"
    fontSize: "clamp(1.5rem, 3.4vw, 2.5rem)"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Hanken Grotesk, Helvetica Neue, Helvetica, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
    fontFeature: "\"lnum\", \"tnum\""
  run-in:
    fontFamily: "Hanken Grotesk, Helvetica Neue, Helvetica, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.625rem"
  fact:
    fontFamily: "Hanken Grotesk, Helvetica Neue, Helvetica, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: "1.25rem"
  folio:
    fontFamily: "Hanken Grotesk, Helvetica Neue, Helvetica, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 400
    lineHeight: "1rem"
  catalogue-caps:
    fontFamily: "Hanken Grotesk, Helvetica Neue, Helvetica, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.6
    letterSpacing: "0.06em"
  figure:
    fontFamily: "Hanken Grotesk, Helvetica Neue, Helvetica, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 500
    lineHeight: 1
    fontFeature: "\"lnum\", \"tnum\""
  bid-figure:
    fontFamily: "Hanken Grotesk, Helvetica Neue, Helvetica, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 300
    lineHeight: 1
    fontFeature: "\"lnum\", \"tnum\""
rounded:
  none: "0px"
  hairline: "1px"
  full: "9999px"
spacing:
  plate-gap: "2px"
  margin: "clamp(1.25rem, 3.2vw, 3rem)"
  gutter: "clamp(1rem, 2vw, 2rem)"
  section: "80px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.stock}"
    typography: "{typography.fact}"
    rounded: "{rounded.hairline}"
    padding: "0 24px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.ink-soft}"
    textColor: "{colors.stock}"
  button-primary-disabled:
    backgroundColor: "{colors.rule}"
    textColor: "{colors.ink-mute}"
  run-in-option:
    textColor: "{colors.ink-mute}"
    typography: "{typography.run-in}"
  run-in-option-selected:
    textColor: "{colors.ink}"
  index-select:
    backgroundColor: "transparent"
    textColor: "{colors.ink-soft}"
    typography: "{typography.fact}"
    rounded: "{rounded.none}"
    padding: "2px 20px 2px 0"
  index-select-active:
    textColor: "{colors.ink}"
  plate:
    backgroundColor: "{colors.seamless}"
    rounded: "{rounded.none}"
  plate-note-marker:
    backgroundColor: "{colors.stock}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: "18px"
  bid-verdict:
    textColor: "{colors.oxblood}"
    typography: "{typography.verdict}"
---

# Design System: Build a Birkin

## Overview

**Creative North Star: "The Sale Catalogue"**

Every Birkin is a lot in an endless sale. The site is set like an auction house's handbag catalogue: coated stock, black ink, a studio seamless for the plates, hairline rules, and one oxblood reserved for judgement. The builder is a two-page spread (the live 3D plate on the left page, the specialist's entry on the right), the index is the catalogue itself, and the price game is a bid against a printed estimate that turns over figure by figure.

Density is that of a well-set catalogue: generous margins, tight hairline structure, many facts at small sizes, and a few very large Didone numerals and titles that carry the page. Nothing is a card, nothing floats, nothing glows. The 3D bag is the only image and the only thing with a shadow; everything else is ink on paper. The serif is a display voice only; every line a visitor reads for information is set in a quiet grotesque with lining, tabular figures.

The configurator default (render left, accordion of options right, sticky price bar at the bottom) is refused. Options are written as catalogue run-in lists, sizes are drawn as nested graded outlines, and the price is never shown before the visitor bids.

**Key Characteristics:**
- Coated-stock ground, ink type, hairline rules; flat, 0 to 1px corners.
- Bodoni Moda for display only; Hanken Grotesk for all reading text.
- Lining tabular figures everywhere numbers live; lot numbers grouped with thin spaces.
- Plates develop on the studio seamless, in order, from a faint drawn outline.
- Oxblood appears only when the page passes judgement.
- Motion is mechanical and printerly: digits slide into fixed cells, estimate figures fall like flaps.

## Colors

A warm paper-and-ink palette with one restrained red, used like a saleroom's hammer.

### Primary
- **Saleroom Ink** (ink): All type of consequence, the one solid button, 1px section rules over bid and reference sections, the selected size outline, focus outlines, text selection.

### Secondary
- **Hammer Oxblood** (oxblood): The verdict after a bid, the bid's stem and figure on the estimate scale, an entry the index refuses (the "Go to lot" error and its underline), and the text caret. Never a fill, never a link colour, never decoration.

### Neutral
- **Coated Stock** (stock): The page. Also the fill of plate-note markers and the slider thumb at rest.
- **Deep Stock** (stock-deep): A slightly darker paper for the rare recessed band; held in reserve.
- **Studio Seamless** (seamless): The ground every bag is photographed on, live and in thumbnails, and the placeholder a catalogue plate develops from. It is the same value in CSS and in the 3D studio (`SEAMLESS`), so the render and the page meet without a seam.
- **Soft Ink** (ink-soft): Secondary reading text: asides, notes, captions, row labels, the button's hover.
- **Muted Ink** (ink-mute): Folios, unselected run-in names, form labels, counts, placeholders, disabled text.
- **Hairline** (rule): Every structural divider: running head, section tops, table rows, the plate placeholder chip.
- **Strong Hairline** (rule-strong): Unchosen size outlines (dashed), link underlines at rest, unfilled field underlines, the middot separators in run-in lists, scrollbar thumb.

### Named Rules
**The Hammer Rule.** Oxblood marks judgement and nothing else: the verdict, the bid against the estimate, a refused entry. If a screen has no moment of judgement, it has no oxblood.

**The Seamless Rule.** Any surface a bag appears on, or will appear on, is the studio seamless. Plates never sit on stock, white, or a gradient.

## Typography

**Display Font:** Bodoni Moda (with Bodoni 72, Didot, serif), optical-size axis on, roman and italic.
**Body Font:** Hanken Grotesk (with Helvetica Neue, Helvetica, sans-serif).

**Character:** A high-contrast Didone set large and sparing, the way a sale catalogue sets its lot numbers and titles, against a clean, slightly warm grotesque that does all the reading work at small sizes. Figures are lining and tabular site-wide (`font-feature-settings: "lnum", "tnum"` on the root).

### Hierarchy
- **Display** (Bodoni 400, clamp 3 to 6rem, 0.9, -0.03em): Page titles: The catalogue, Nuancier, Reference.
- **Lot numeral** (Bodoni 400, clamp 3rem to 7.5rem by container width, 0.86, -0.02em, tabular): The lot number on the builder; smaller (1.5rem) in the mobile lot bar. Digits sit in fixed cells.
- **Headline** (Bodoni 400, clamp 2 to 3.25rem, 0.95, -0.02em): Reference section titles. "Notes on this lot" and the empty-catalogue line use the same voice a step down (clamp 1.75 to 2.5rem).
- **Lot title** (Bodoni 400, clamp 2 to 2.75rem by container, 1.05, -0.01em): The lot's name on the builder; 1.25 to 1.5rem on catalogue entries.
- **Verdict** (Bodoni 400, 2.125rem, 1.05, oxblood): The one line after a bid. Copy is plain and friendly: "Spot on!", "Good deal!", "You've overpriced it."
- **Title** (Bodoni 400, 1.375rem): Sub-section titles: Contents, leather categories, Sources, stamp eras, "How the estimate is made" (1.25rem), "Your bid" (2rem).
- **Interlude** (Bodoni italic, clamp 1.5 to 2.5rem, 1.15): The catalogue's editorial interludes between rows of lots. The only italic body of text on the site; the wordmark's italic "Birkin" is the only other.
- **Body** (Hanken 400, 0.9375rem, 1.6): Notes on the lot (two columns at md), page intros and asides; 62ch maximum.
- **Run-in** (Hanken 400, 0.875rem, 1.625rem line): Option lists, size rows, asides under each option section.
- **Fact** (Hanken 400 or 500, 0.8125rem, 1.25rem): Section labels (500), current values, navigation, tables, buttons, links.
- **Folio** (Hanken 400, 0.6875rem, 1rem): Lot labels on entries, scale figures, form labels, the colophon, the sale record.
- **Catalogue caps** (Hanken 500, folio size, 0.06em, uppercase, 1.6): The lot description in auction convention ("A ROSE SAKURA SWIFT LEATHER BIRKIN 25 WITH GOLD HARDWARE"). Only the lot description is set this way.
- **Figure** (Hanken 500, 1.375rem, 1, tabular): Bid, estimate and boutique figures on the results sheet. The bid field itself is Hanken 300 at 2.25rem.

### Named Rules
**The Display-Only Serif Rule.** Bodoni is for the wordmark, page and section titles, the lot numeral, lot titles, the verdict, the drop cap and the catalogue interludes. Notes, tables, figures, colour names, captions and small tags are always Hanken Grotesk. The aside voice is sans, upright, in soft ink.

**The Thin-Space Lot Rule.** Lot numbers group in threes with thin spaces (U+2009): "371 530 369". Counts and money keep commas: "12,480 lots", "$23,000–31,000". An estimate prints the currency once with an unspaced en dash.

**The Caps-Once Rule.** Uppercase is reserved for the auction-convention lot description. No uppercase labels, tags, or headings elsewhere.

## Layout

The page has two measures: `--margin` (clamp 1.25rem to 3rem) on the outside and `--gutter` (clamp 1rem to 2rem) between columns. Wide pages run on a 12-column grid: page headers split 6/6 or 7/5 with titles baseline-aligned to the end; Reference puts a sticky Contents in the left 3 (2 at xl) columns; Notes on this lot sets its title in 4 columns and two text columns in 8.

The builder is a spread at `lg`: 58fr plate, 42fr entry. The plate is sticky at full viewport height minus the running head; the entry scrolls. The entry is a size container, so the lot numeral and title scale with the page, not the viewport. Below `lg` the plate stacks above the entry (4:5 on phones, 5:4 on small tablets) and a lot bar slides up from the bottom while the lot head is out of view and before the bid is reached.

The catalogue grid is 2 columns, 4 at `lg`, with a 2px gap: plates butt together like a printed plate section. Every 12 lots an interlude spans the full row between hairlines. Sections are separated by a hairline and generous space (80 to 96px below reference sections; 48 to 64px above notes). Reading text never exceeds 62 to 68ch.

The running head is one line: wordmark left, four plain links right, one hairline below; on phones the links spread across the full width beneath the wordmark. The colophon closes every page above a hairline, in folio size.

## Elevation & Depth

The system is flat. No chrome casts a shadow; there are no cards, overlays, blurs or raised states. Depth is carried by the hairline hierarchy (rule, rule-strong, then 1px ink for the most important divisions) and by the photograph.

The single shadow in the system is the bag's, on the seamless, rendered by the 3D studio: one warm key light with a soft shadow (radius 6, intensity 0.5), a cool rim light, and a near-zero ambient fill. Catalogue thumbnails carry a baked contact shadow instead of a shadow-map pass.

### Named Rules
**The One Shadow Rule.** The only shadow on any page belongs to the bag. If an element needs separation, give it a hairline.

## Shapes

Square. Containers, plates, swatches, fields, and the slider thumb have no radius; the one solid button has a 1px corner, just enough to stop it reading as a printed block. Circles appear only as small marks: the numbered plate-note markers (18px, 1px ink ring on stock) and the hardware metal dots in run-in lists (8px). Controls are drawn in 1px lines: the chevron, the tick box, the field underline, the slider track. Size outlines are 1px, dashed 2/2 in strong hairline until chosen, then solid ink with straps and lock drawn in.

## Components

The feel is printed and exact: options are words, not widgets; controls are underlines, not boxes.

### Buttons
- **Shape:** Hairline corner (1px).
- **Primary:** Saleroom ink fill, stock text, fact size at 500, 44px tall, 24px side padding. One per view at most: "Place bid", "Bid on another lot".
- **Hover / Focus:** Fills to soft ink over 200ms on the hammer ease; focus is a 1px ink outline offset 3px.
- **Disabled:** Hairline fill, muted ink text.
- **Text actions:** Everything else ("Open the flap", "Share this lot", "Show 24 more lots", "Clear") is a catalogue link: an underline in strong hairline at 0.28em offset that darkens to ink on hover.

### Run-in option lists (signature)
- **Style:** Names set inline as one paragraph, separated by strong-hairline middots, like an index entry; an optional medium-weight run-in label ("Calf:"). Unchosen names in muted ink, darkening on hover.
- **State:** The chosen name in ink with a 1px ink underline at 0.3em offset. Common names show first; "and 21 more models" opens the rest in place. Native radios beneath carry the keyboard; focus draws a 1px ink outline around the name.

### Inputs / Fields
- **Style:** No box. A transparent field on a single underline in strong hairline; text at fact size. Select fields carry a drawn 1px chevron; checkboxes are a drawn 11px square with a 1px tick.
- **Focus:** The underline turns ink (the bid field thickens to 2px).
- **Active filter:** An index entry with a value carries an ink underline and ink text.
- **Error:** Oxblood underline and a folio-size oxblood line beneath.
- **Bid:** A $ in muted ink, the figure at 2.25rem light, and a log-scale slider: 1px ink track, 10px square thumb that fills with ink on hover.

### Navigation
- **Running head:** Wordmark in Bodoni ("Build a *Birkin*", 1.25 to 1.375rem) and four links in fact size with catalogue-link underlines. No active pill, no icons.
- **Contents (Reference):** A numbered list between hairlines; numbers in folio muted ink, the current section underlined in ink.

### Lot numeral (signature)
The lot number in fixed cells. When the lot changes, only the digits that changed slide up into their cells (460ms, hammer ease, clipped); the thin-space gaps are fixed-width and never move. Nothing moves on first paint.

### Estimate reveal (signature)
A results sheet ruled in hairlines: labels left in soft ink, figures right on one tabular edge. The estimate's figures fall like a split-flap (90ms each, a hairline split visible only while turning). Then an estimate scale draws the bid as an oxblood stem against an ink band, and the verdict fades in (700ms) below.

### Catalogue plate (signature)
A 3:4 plate on the studio seamless. Before its render arrives it shows the bag's size drawn to scale in a faint 1px outline and a small colour chip with the colour's name in folio. Renders are queued by visibility and revealed in arrival order, 90ms apart, fading and un-blurring over 700ms, so a row develops left to right. Below: "Lot 371 530 369" in folio, the lot title in Bodoni, the caps description (two lines), and the estimate in fact.

### Plate notes
Numbered 18px circular markers pinned to the 3D bag at its parts (1 touret, 2 clochette, 3 cadenas…), hidden when occluded, toggled from the plate caption.

## Do's and Don'ts

### Do:
- **Do** put every bag on the studio seamless (#E8E5E0), live, in thumbnails, and in placeholders.
- **Do** set reading text in Hanken Grotesk and keep Bodoni for display: titles, the lot numeral, the verdict, the drop cap, interludes.
- **Do** use lining tabular figures for every number, thin-space groups for lot numbers, and commas for counts and money.
- **Do** write options as run-in lists with the current choice in ink and underlined.
- **Do** divide with hairlines (#D9D3C9), stepping up to strong hairline and then 1px ink for weight.
- **Do** keep the price behind the bid: the estimate appears only after the visitor names a figure.
- **Do** label every price as an estimate.
- **Do** keep verdict copy plain and friendly ("Spot on!", "Good deal!", "You've overpriced it.").

### Don't:
- **Don't** use oxblood for links, buttons, fills, highlights, or anything that is not a judgement.
- **Don't** add shadows, cards, rounded containers, or blurs to chrome; the bag's shadow is the only one.
- **Don't** set notes, tables, captions, colour names, or tags in the serif.
- **Don't** use uppercase anywhere except the lot description.
- **Don't** build checkbox grids, segmented controls, or accordions for options.
- **Don't** use Hermès marks, the carriage logo, or the orange box as branding.
- **Don't** fabricate sale records, testimonials or quotes to fill a layout.
