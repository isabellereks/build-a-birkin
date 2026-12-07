/// <reference lib="webworker" />
import { generateGrain, type GrainRecipe } from "./grain";

interface Job { id: number; recipe: GrainRecipe; size: number }

const scope = self as unknown as { onmessage: ((e: MessageEvent<Job>) => void) | null; postMessage(m: unknown, transfer: Transferable[]): void };

scope.onmessage = (e) => {
  const { id, recipe, size } = e.data;
  const g = generateGrain(recipe, size);
  scope.postMessage({ id, ...g }, [g.normal.buffer, g.level.buffer]);
};
