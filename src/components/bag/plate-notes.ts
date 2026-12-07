import type { NoteId } from "@/lib/bag/rig";

export interface PlateNote {
  number: number;
  id: NoteId;
  french: string;
  english: string;
  note: string;
}

/** The numbered plate notes pinned to the bag, in plate order. */
export const PLATE_NOTES: readonly PlateNote[] = [
  { number: 1, id: "touret", french: "Touret", english: "Turn-lock", note: "The swivel that holds both sangles; a quarter turn opens the flap." },
  { number: 2, id: "clochette", french: "Clochette", english: "Key bell", note: "A leather bell hung from the handle, carrying the padlock key." },
  { number: 3, id: "cadenas", french: "Cadenas", english: "Padlock", note: "Stamped with a number its key matches; it rarely locks anything." },
  { number: 4, id: "poignees", french: "Poignées", english: "Handles", note: "Rolled leather over a core, shaped by hand and finished at the tabs." },
  { number: 5, id: "sangles", french: "Sangles", english: "Straps", note: "Two straps cross the flap and meet at the touret." },
  { number: 6, id: "clous", french: "Clous", english: "Feet", note: "Four metal studs that keep the base off the table." },
  { number: 7, id: "point-sellier", french: "Point sellier", english: "Saddle stitch", note: "Two needles, one waxed linen thread, every stitch pulled by hand." },
] as const;
