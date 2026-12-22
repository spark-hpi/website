/**
 * lens.ts — the shape of each Spark Lens image, from scripts/lens-photos.json
 * (the list `npm run lens` makes them from), so pages frame a photo the way it
 * was cropped: 4:3 unless its entry sets `aspect` (width / height).
 */
import photos from "../../scripts/lens-photos.json";

const ASPECT = new Map<string, number>(
  (photos as { out: string; aspect?: number }[]).map((p) => [p.out, p.aspect ?? 4 / 3]),
);

export function lensAspect(name: string): number {
  return ASPECT.get(name) ?? 4 / 3;
}
