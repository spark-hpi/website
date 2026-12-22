/**
 * club.ts — small pure helpers for the club pages (events, blog, team).
 * Kept free of astro:content imports so vitest can test them.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "20–21 Nov 2026", "30 Nov – 2 Dec 2026", "1 Jul 2026". Dates are read in UTC. */
export function formatDateRange(start: Date, end?: Date): string {
  const d = (x: Date) => x.getUTCDate();
  const m = (x: Date) => MONTHS[x.getUTCMonth()];
  const y = (x: Date) => x.getUTCFullYear();
  if (!end || end.getTime() === start.getTime()) return `${d(start)} ${m(start)} ${y(start)}`;
  if (y(start) !== y(end)) return `${d(start)} ${m(start)} ${y(start)} – ${d(end)} ${m(end)} ${y(end)}`;
  if (m(start) !== m(end)) return `${d(start)} ${m(start)} – ${d(end)} ${m(end)} ${y(end)}`;
  return `${d(start)}–${d(end)} ${m(end)} ${y(end)}`;
}

/** ISO date (YYYY-MM-DD) for <time datetime>. */
export const isoDate = (x: Date) => x.toISOString().slice(0, 10);

/**
 * How an event's date reads: its `when` ("Fall 2027") if only that much is
 * known, else the exact range. `iso` is for <time datetime>, and only as
 * precise as the label (the year, for a `when`).
 */
export function eventDate(e: { date: Date; endDate?: Date; when?: string }): { label: string; iso: string } {
  if (e.when) return { label: e.when, iso: String(e.date.getUTCFullYear()) };
  return { label: formatDateRange(e.date, e.endDate), iso: isoDate(e.date) };
}

/** The date for an axis that shows the year once: "14 Apr", "20–21 Nov", "Fall". */
export function axisDate(e: Parameters<typeof eventDate>[0]): string {
  const { label } = eventDate(e);
  return label.replace(/ ?\b\d{4}\b/g, "").trim() || label;
}

/** "Workshop", or nothing if the title already says so ("Spark × TRMNL Hackathon"). */
export function kindLabel({ title, kind }: { title: string; kind: string }): string {
  return title.toLowerCase().includes(kind) ? "" : kind.charAt(0).toUpperCase() + kind.slice(1);
}

interface Listed {
  name: string;
  text?: string;
  links: [string, string][];
}

/** The homepage's list of things to build: `builds`, then every workshop they leave out. */
export function listBuilds(
  builds: { name: string; text: string; guide?: string; code?: [string, string][] }[],
  workshops: { slug: string; url: string; title: string; text?: string }[],
): Listed[] {
  const url = new Map(workshops.map((w) => [w.slug, w.url]));
  const guide = (slug?: string): [string, string][] => (slug && url.has(slug) ? [["Guide", url.get(slug)!]] : []);
  const listed = new Set(builds.map((b) => b.guide));
  return [
    ...builds.map(({ name, text, guide: g, code = [] }) => ({ name, text, links: [...guide(g), ...code] })),
    ...workshops
      .filter((w) => !listed.has(w.slug))
      .map((w) => ({ name: w.title, text: w.text, links: guide(w.slug) })),
  ].filter((b) => b.links.length > 0);
}

interface Dated {
  data: { date: Date; endDate?: Date; draft?: boolean };
}

/** Published entries, newest first. */
export function newestFirst<T extends Dated>(entries: T[]): T[] {
  return entries
    .filter((e) => !e.data.draft)
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

/** Split events into upcoming (soonest first) and past (newest first) relative to `now`. */
export function splitByTime<T extends Dated>(entries: T[], now = new Date()): { upcoming: T[]; past: T[] } {
  const sorted = newestFirst(entries);
  const ends = (e: T) => (e.data.endDate ?? e.data.date).getTime();
  // An event counts as upcoming until the end of its last day.
  const cutoff = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return {
    upcoming: sorted.filter((e) => ends(e) >= cutoff).reverse(),
    past: sorted.filter((e) => ends(e) < cutoff),
  };
}

/** 8×8 Bayer matrix, values 0..63. */
export const BAYER8 = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
];

/**
 * Ordered-dither a value l in [0,1] at cell (x,y) onto n palette steps. Same
 * scripts/spark-lens.ts uses it too, so avatars match the Lens photos.
 */
export function ditherIndex(l: number, x: number, y: number, n: number): number {
  const t = (BAYER8[y % 8][x % 8] + 0.5) / 64 - 0.5;
  return Math.min(n - 1, Math.max(0, Math.round(l * (n - 1) + t)));
}
