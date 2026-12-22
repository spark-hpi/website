import { describe, expect, it } from "vitest";
import { CELL, LensField, octagon, onGrid, toPath, type Point } from "./trace-lens";

/** Every edge of a closed loop, as [dx, dy]. */
const edges = (loop: Point[]) =>
  loop.map(([x, y], i) => {
    const [nx, ny] = loop[(i + 1) % loop.length];
    return [nx - x, ny - y];
  });
const at = (x: number, y: number, r: number) => [{ x, y, r }];

describe("octagon", () => {
  it("measures straight and diagonal distances alike", () => {
    expect(octagon(10, 0)).toBe(10);
    expect(octagon(0, -10)).toBe(10);
    expect(octagon(10, 10)).toBeCloseTo(14.142, 2);
    expect(octagon(-3, 4)).toBeCloseTo(4.95, 2);
  });
});

describe("LensField at rest", () => {
  const field = new LensField();
  // An odd position on purpose: the pointer never sits on the grid.
  field.settle(at(317.3, 208.8, 131));
  const [loop, ...rest] = field.outline();

  it("is one closed outline", () => {
    expect(rest).toHaveLength(0);
    expect(loop.length).toBeGreaterThanOrEqual(8);
  });

  it("runs only along the grid or at 45 degrees, like a routed trace", () => {
    for (const [dx, dy] of edges(loop)) {
      expect(dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)).toBe(true);
    }
  });

  it("lies on the blueprint's lines", () => {
    for (const [dx, dy] of edges(loop).map((e, i) => (e[0] === 0 ? [loop[i][0], 0] : e[1] === 0 ? [0, loop[i][1]] : [0, 0]))) {
      expect(dx % CELL).toBe(0);
      expect(dy % CELL).toBe(0);
    }
  });

  it("covers about the lens radius on every side", () => {
    const xs = loop.map(([x]) => x), ys = loop.map(([, y]) => y);
    for (const reach of [317.3 - Math.min(...xs), Math.max(...xs) - 317.3, 208.8 - Math.min(...ys), Math.max(...ys) - 208.8]) {
      expect(Math.abs(reach - 131)).toBeLessThanOrEqual(CELL / 2);
    }
  });

  it("draws a single cell as a diamond pad", () => {
    const one = new LensField();
    one.settle(at(12, 12, 5));
    expect(one.outline()).toHaveLength(1);
    expect(new Set(one.outline()[0].map(String))).toEqual(new Set(["12,0", "24,12", "12,24", "0,12"]));
  });

  it("is empty without a lens", () => {
    const none = new LensField();
    none.settle([]);
    expect(none.outline()).toEqual([]);
    expect(toPath(none.outline())).toBe("");
  });
});

describe("onGrid", () => {
  it("gives a regular octagon at any size, close to the one asked for", () => {
    for (let r = 50; r < 320; r += 3) {
      const lens = onGrid({ x: 517.3, y: 508.8, r });
      const field = new LensField();
      field.settle([lens]);
      const [loop, ...rest] = field.outline();
      expect(rest).toHaveLength(0);
      expect(loop).toHaveLength(8);
      const sides = edges(loop).map(([dx, dy]) => Math.hypot(dx, dy));
      expect(Math.max(...sides) / Math.min(...sides), `r ${r}`).toBeLessThan(1.3);
      expect(Math.max(...loop.map(([x]) => x)) - lens.x).toBe(lens.r);
      expect(Math.abs(lens.r - r)).toBeLessThanOrEqual(CELL * 0.75);
      expect(Math.abs(lens.x - 517.3)).toBeLessThanOrEqual(CELL / 2);
      expect(Math.abs(lens.y - 508.8)).toBeLessThanOrEqual(CELL / 2);
    }
  });
});

describe("LensField in motion", () => {
  it("opens, comes to rest on the settled outline, and closes again", () => {
    const moving = new LensField(), still = new LensField();
    const lens = at(200, 200, 90);
    let frames = 0;
    while (moving.step(16, lens)) if (++frames > 200) throw new Error("never settles");
    still.settle(lens);
    expect(toPath(moving.outline())).toBe(toPath(still.outline()));
    frames = 0;
    while (moving.step(16, [])) if (++frames > 200) throw new Error("never closes");
    expect(moving.outline()).toEqual([]);
  });

  it("trails off in lanes along its path, and closes at once without one", () => {
    const wake = new LensField(), clean = new LensField();
    for (const f of [wake, clean]) f.settle(at(200, 204, 90));
    for (let i = 0; i < 9; i++) {
      wake.step(16, at(600, 204, 90), "x");
      clean.step(16, at(600, 204, 90));
    }
    const left = (f: LensField) => f.outline().filter((loop) => loop.some(([x]) => x < 400));
    expect(left(clean)).toHaveLength(0);
    // Several separate lanes, each one cell high.
    expect(left(wake).length).toBeGreaterThan(1);
    for (const lane of left(wake)) {
      const ys = lane.map(([, y]) => y);
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(CELL + 1);
    }
  });

  it("stays inside its bounds, however large the lens", () => {
    const field = new LensField({ cols: 10, rows: 5 });
    field.settle(at(120, 60, 9999));
    const [loop, ...rest] = field.outline();
    expect(rest).toHaveLength(0);
    // One cell of margin, so the outline itself stays out of sight.
    expect(Math.min(...loop.map(([x]) => x))).toBe(-CELL);
    expect(Math.max(...loop.map(([x]) => x))).toBe(11 * CELL);
    expect(Math.max(...loop.map(([, y]) => y))).toBe(6 * CELL);
  });
});

describe("toPath", () => {
  it("closes every loop and can move the origin", () => {
    const one = new LensField();
    one.settle(at(12, 12, 5));
    expect(toPath(one.outline())).toMatch(/^M[\d.]+ [\d.]+(L[\d.]+ [\d.]+){3}Z$/);
    expect(toPath([[[10, 20], [30, 20], [30, 40]]], 10, 20)).toBe("M0 0L20 0L20 20Z");
  });
});
