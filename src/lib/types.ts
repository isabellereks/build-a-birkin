/** Shared contracts. Every module agrees on these shapes. */

export type TextureKind =
  | "togo" | "epsom" | "clemence" | "swift" | "chevre" | "box"
  | "croc" | "alligator" | "ostrich" | "lizard" | "barenia"
  | "evercolor" | "novillo" | "fjord" | "vache" | "toile";

export interface Size {
  id: string;            // "25"
  name: string;          // "Birkin 25"
  widthCm: number;
  heightCm: number;
  depthCm: number;
  introduced?: number;
  notes?: string;
  retailUSD: number;     // boutique, Togo, 2025–26 US
  resaleMultiplier: number;
}

export interface Model {
  id: string;            // "retourne", "sellier", "hac", "shoulder", ...
  name: string;
  description: string;
  years?: string;
  sizesAvailable: string[];
  priceModifier: number;
  rarity: 1 | 2 | 3 | 4 | 5;
}

export interface Leather {
  id: string;
  name: string;
  category: "calf" | "goat" | "exotic" | "canvas" | "other";
  grain: string;
  texture: TextureKind;
  priceModifier: number;
  finishes?: string[];   // e.g. ["shiny", "matte"]
}

export interface Colour {
  id: string;
  name: string;
  hex: string;           // "#F2CBD0"
  family: string;
  introduced?: number;
  rarity: 1 | 2 | 3 | 4 | 5;
  priceModifier: number;
  exoticOnly?: boolean;
}

export interface Hardware {
  id: string;
  name: string;
  hex: string;
  roughness: number;
  priceModifier: number;
  rarity: 1 | 2 | 3 | 4 | 5;
}

export interface Stitching { id: string; name: string; hex?: string; }

export interface Pattern {
  id: string;            // "solid", "bicolor", "verso", "touch", ...
  name: string;
  description: string;
  appliesTo?: string;
}

/** One composed Birkin. Serialises deterministically into a lot code / URL. */
export interface BirkinConfig {
  size: string;
  model: string;
  leather: string;
  finish?: string;       // shiny | matte, exotics only
  colour: string;
  secondaryColour?: string; // bi-colour, verso interior, touch exotic, etc.
  pattern: string;
  hardware: string;
  stitching: string;
}
