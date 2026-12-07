import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Builder } from "@/components/builder/builder";
import { BuilderFallback } from "@/components/builder/builder-fallback";
import { configFromLot, getColour } from "@/lib/catalogue";

export const metadata: Metadata = {
  title: "A lot in the sale",
};

export default function LotPage({ params, searchParams }: PageProps<"/lot/[lot]">) {
  return (
    <Suspense fallback={<BuilderFallback />}>
      <Lot params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Lot({
  params, searchParams,
}: Pick<PageProps<"/lot/[lot]">, "params" | "searchParams">) {
  const { lot } = await params;
  const query = await searchParams;
  if (!/^\d{1,12}$/.test(lot)) notFound();
  const raw = Array.isArray(query.with) ? query.with[0] : query.with;
  const secondary = raw && getColour(raw) ? raw : undefined;
  const config = configFromLot(Number(lot), secondary);
  if (!config) notFound();
  return <Builder key={`${lot}:${secondary ?? ""}`} initial={config} />;
}
