"use client";

import { useSearchParams } from "next/navigation";
import { CatalogueIndex } from "./catalogue-index";
import { parseIndexState } from "./index-state";

/** Reads the index from the URL so a filtered catalogue is shareable. */
export function CatalogueFromUrl() {
  const params = useSearchParams();
  return <CatalogueIndex initial={parseIndexState(params)} />;
}
