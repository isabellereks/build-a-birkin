import type { Metadata } from "next";
import { Suspense } from "react";
import { CatalogueFromUrl } from "@/components/catalogue/catalogue-from-url";
import { CatalogueIndex } from "@/components/catalogue/catalogue-index";
import { parseIndexState } from "@/components/catalogue/index-state";

export const metadata: Metadata = {
  title: "The catalogue",
  description: "Every Birkin, as lots: every combination of size, model, leather, colour, hardware, stitching and pattern, numbered.",
};

export default function CataloguePage() {
  return (
    <Suspense fallback={<CatalogueIndex initial={parseIndexState(null)} />}>
      <CatalogueFromUrl />
    </Suspense>
  );
}
