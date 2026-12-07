import { hardware, leathers, models, sizes } from "@/lib/catalogue";
import { families, SORTS, type IndexFilters, type SortKey } from "@/lib/catalogue-index";

export interface IndexState { filters: IndexFilters; sort: SortKey }

export function parseIndexState(params: URLSearchParams | null): IndexState {
  const get = (k: string) => params?.get(k) || undefined;
  const sort = get("sort") as SortKey | undefined;
  return {
    filters: {
      size: sizes.some((x) => x.id === get("size")) ? get("size") : undefined,
      model: models.some((x) => x.id === get("model")) ? get("model") : undefined,
      leather: leathers.some((x) => x.id === get("leather")) ? get("leather") : undefined,
      family: families.includes(get("family") as never) ? get("family") : undefined,
      hardware: hardware.some((x) => x.id === get("hardware")) ? get("hardware") : undefined,
      made: get("made") === "1",
    },
    sort: SORTS.some((s) => s.id === sort) ? sort! : "sale",
  };
}

export function toQuery({ filters: f, sort }: IndexState) {
  const q = new URLSearchParams();
  if (f.size) q.set("size", f.size);
  if (f.model) q.set("model", f.model);
  if (f.leather) q.set("leather", f.leather);
  if (f.family) q.set("family", f.family);
  if (f.hardware) q.set("hardware", f.hardware);
  if (f.made) q.set("made", "1");
  if (sort !== "sale") q.set("sort", sort);
  const s = q.toString();
  return s ? `?${s}` : "";
}

