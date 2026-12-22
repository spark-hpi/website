/**
 * trace-lens.ts — the shape of the homepage's lens: a field of cells on the
 * 24 px blueprint grid.
 *
 * WHAT: a cell is on (1) while a lens covers its centre and off (0) otherwise,
 *   easing in between. The outline is the .5 contour through the cell centres.
 *   Between two cells at rest that is exactly halfway, so every straight edge
 *   comes to rest on a blueprint line and every corner is a 45° mitre: the lens
 *   is drawn the way a PCB trace is routed.
 * WHY: a cell the lens has left stays on for a moment, every other row (or
 *   column) of them longer, so a moving lens trails off in parallel traces
 *   along its path without any extra geometry.
 * Pure geometry, no DOM (tested). reveal.ts drives it.
 */

/** Pitch of the blueprint grid (background-size of .drawing and .lens-field). */
export const CELL = 24;

export type Point = [number, number];
export interface Lens {
  x: number;
  y: number;
  r: number;
}

/** Distance in the metric whose circle is a regular octagon. */
export function octagon(dx: number, dy: number): number {
  const a = Math.abs(dx), b = Math.abs(dy);
  return Math.max(a, b, (a + b) * Math.SQRT1_2);
}

/** Radii, in cells, at which the grid gives a regular octagon; from 5.5 on, every half cell does. */
const REGULAR = [2.5, 4, 4.5];

/**
 * The lens closest to this one that comes to rest as a regular octagon. For a
 * lens that stays put: at any other size or place its corners come out uneven.
 */
export function onGrid({ x, y, r }: Lens): Lens {
  const want = r / CELL;
  const size = want > 5
    ? Math.max(5.5, Math.round(want * 2) / 2)
    : REGULAR.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
  // Centred on a grid line if it is an even number of cells wide, else on a cell.
  const shift = (size % 1) * CELL;
  const snap = (n: number) => Math.round((n - shift) / CELL) * CELL + shift;
  return { x: snap(x), y: snap(y), r: size * CELL };
}

/** Time constant of a cell on its way between off and on. */
const EASE_MS = 38;
/** Closer than this to its target, a cell is there. */
const DONE = 0.02;

// Cells are kept in one map under row * STRIDE + column, both shifted so that
// the margin left of and above the grid stays positive.
const STRIDE = 4096;
const SHIFT = 8;
const key = (i: number, j: number) => (j + SHIFT) * STRIDE + i + SHIFT;

/** How long lane n of a wake stays on: every other one a while, each its own length. */
function hold(n: number): number {
  if (n % 2) return 30;
  const x = Math.sin(n * 127.1) * 43758.5453;
  return 110 + 190 * (x - Math.floor(x));
}

interface Cell {
  /** 0 off … 1 on */
  v: number;
  /** ms it stays on after the lens has left it; undefined while covered */
  wait?: number;
}

export class LensField {
  private cells = new Map<number, Cell>();
  /** Limits in cells; the lens may reach one cell past them, so its outline leaves the picture. */
  constructor(private bounds: { cols: number; rows: number } = { cols: Infinity, rows: Infinity }) {}

  resize(cols: number, rows: number) {
    this.bounds = { cols, rows };
  }

  /** Visit every cell a lens covers. */
  private cover(lenses: Lens[], visit: (k: number) => void) {
    const { cols, rows } = this.bounds;
    for (const { x, y, r } of lenses) {
      const i0 = Math.max(-1, Math.floor((x - r) / CELL)), i1 = Math.min(cols, Math.floor((x + r) / CELL));
      const j0 = Math.max(-1, Math.floor((y - r) / CELL)), j1 = Math.min(rows, Math.floor((y + r) / CELL));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          if (octagon((i + 0.5) * CELL - x, (j + 0.5) * CELL - y) < r) visit(key(i, j));
        }
      }
    }
  }

  /** Jump to the rest state. */
  settle(lenses: Lens[]) {
    this.cells.clear();
    this.cover(lenses, (k) => this.cells.set(k, { v: 1 }));
  }

  /**
   * Move on by dt ms; true while a cell is still on its way. `along` is the
   * axis the lens moves on: its wake trails off in lanes parallel to it.
   * Without one, cells close as soon as they are left.
   */
  step(dt: number, lenses: Lens[], along?: "x" | "y"): boolean {
    const on = new Set<number>();
    this.cover(lenses, (k) => {
      on.add(k);
      if (!this.cells.has(k)) this.cells.set(k, { v: 0 });
    });
    const ease = Math.exp(-dt / EASE_MS);
    let moving = false;
    for (const [k, cell] of this.cells) {
      if (on.has(k)) {
        cell.wait = undefined;
        if (cell.v === 1) continue;
        cell.v = 1 - (1 - cell.v) * ease;
        if (cell.v > 1 - DONE) cell.v = 1;
      } else {
        const lane = along === "x" ? Math.floor(k / STRIDE) : k % STRIDE;
        cell.wait = (cell.wait ?? (along ? hold(lane) : 0)) - dt;
        if (cell.wait <= 0) cell.v *= ease;
        if (cell.v < DONE) this.cells.delete(k);
      }
      if (cell.v < 1 || cell.wait !== undefined) moving = true;
    }
    return moving;
  }

  /** The .5 contour as closed loops in px (marching squares over the cell centres). */
  outline(): Point[][] {
    const cells = this.cells;
    if (!cells.size) return [];
    let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
    for (const k of cells.keys()) {
      const i = (k % STRIDE) - SHIFT, j = Math.floor(k / STRIDE) - SHIFT;
      if (i < i0) i0 = i;
      if (i > i1) i1 = i;
      if (j < j0) j0 = j;
      if (j > j1) j1 = j;
    }
    const at = (i: number, j: number) => cells.get(key(i, j))?.v ?? 0;
    const mid = (n: number) => (n + 0.5) * CELL;
    // How far from the first to the second of two neighbours the value .5 lies.
    const cross = (a: number, b: number) => (0.5 - a) / (b - a);
    // Each crossing is named by the pair of cells it lies between: "h" to the
    // right neighbour, "v" to the one below. A crossing starts one segment only.
    const next = new Map<string, string>();
    const where = new Map<string, Point>();

    for (let j = j0 - 1; j <= j1; j++) {
      for (let i = i0 - 1; i <= i1; i++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
        const code = +(a > 0.5) | (+(b > 0.5) << 1) | (+(c > 0.5) << 2) | (+(d > 0.5) << 3);
        if (code === 0 || code === 15) continue;
        const top = `${i},${j}h`, bottom = `${i},${j + 1}h`, left = `${i},${j}v`, right = `${i + 1},${j}v`;
        const join = (from: string, to: string) => {
          next.set(from, to);
          for (const p of [from, to]) {
            if (where.has(p)) continue;
            where.set(
              p,
              p === top ? [mid(i) + CELL * cross(a, b), mid(j)]
              : p === bottom ? [mid(i) + CELL * cross(d, c), mid(j + 1)]
              : p === left ? [mid(i), mid(j) + CELL * cross(a, d)]
              : [mid(i + 1), mid(j) + CELL * cross(b, c)],
            );
          }
        };
        // Inside is always on the same hand. Two cells that only touch at a
        // corner stay apart, like two pads.
        if (code === 1) join(left, top);
        else if (code === 2) join(top, right);
        else if (code === 3) join(left, right);
        else if (code === 4) join(right, bottom);
        else if (code === 5) join(left, top), join(right, bottom);
        else if (code === 6) join(top, bottom);
        else if (code === 7) join(left, bottom);
        else if (code === 8) join(bottom, left);
        else if (code === 9) join(bottom, top);
        else if (code === 10) join(top, right), join(bottom, left);
        else if (code === 11) join(bottom, right);
        else if (code === 12) join(right, left);
        else if (code === 13) join(right, top);
        else join(top, left);
      }
    }

    const loops: Point[][] = [];
    for (const start of next.keys()) {
      if (!next.has(start)) continue;
      const loop: Point[] = [];
      let p = start;
      while (next.has(p)) {
        loop.push(where.get(p)!);
        const q = next.get(p)!;
        next.delete(p);
        p = q;
      }
      loops.push(straighten(loop));
    }
    return loops;
  }
}

/** Drop the points in the middle of a straight run. */
function straighten(loop: Point[]): Point[] {
  return loop.filter(([x, y], i) => {
    const [ax, ay] = loop[(i + loop.length - 1) % loop.length];
    const [bx, by] = loop[(i + 1) % loop.length];
    return Math.abs((x - ax) * (by - y) - (y - ay) * (bx - x)) > 1e-6;
  });
}

/** SVG path data, relative to an origin (for elements that don't start at the field's corner). */
export function toPath(loops: Point[][], ox = 0, oy = 0): string {
  const n = (v: number) => String(Math.round(v * 10) / 10);
  return loops.map((loop) => "M" + loop.map(([x, y]) => `${n(x - ox)} ${n(y - oy)}`).join("L") + "Z").join("");
}
