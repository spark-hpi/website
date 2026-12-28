// The road: TuxKart's driveline as a smooth curve, positions along and across it, and the painted ground.
import { DRIVELINE, OBJECTS, HEIGHTS } from './track-data.js';
export const ROAD = 6.4, EDGE = 9.6;          // metres from the middle: end of the road, foot of the bank
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const rand = s => () => (s = (s * 16807) % 2147483647) / 2147483647;   // the same numbers every time
export { wrap, rand };

// closed Catmull-Rom through the original points, then one sample per metre
const raw = []; { const P = DRIVELINE, n = P.length; for (let i = 0; i < n; i++) for (let k = 0; k < 40; k++) { const t = k / 40, [a, b, c, d] = [-1, 0, 1, 2].map(o => P[(i + o + n) % n]); raw.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); } }
const cum = [0]; for (let i = 1; i <= raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i % raw.length][0] - raw[i - 1][0], raw[i % raw.length][1] - raw[i - 1][1]));
export const N = Math.round(cum[raw.length]), LEN = cum[raw.length], STEP = LEN / N;
export const X = new Float32Array(N), Y = new Float32Array(N), A = new Float32Array(N), C = new Float32Array(N);   // position, direction, curvature (left +)
for (let i = 0, j = 0; i < N; i++) { const s = i * STEP; while (cum[j + 1] < s) j++; const t = (s - cum[j]) / (cum[j + 1] - cum[j]), p = raw[j], q = raw[(j + 1) % raw.length]; X[i] = p[0] + (q[0] - p[0]) * t; Y[i] = p[1] + (q[1] - p[1]) * t; }
// the hand set points have small kinks: a short running mean, twice
for (let r = 0; r < 2; r++) for (const V of [X, Y]) { const o = V.slice(); for (let i = 0; i < N; i++) { let t = 0; for (let q = -6; q <= 6; q++) t += o[(i + q + N) % N]; V[i] = t / 13; } }
{ const at = i => (i + N) % N, a = i => Math.atan2(Y[at(i + 2)] - Y[at(i - 2)], X[at(i + 2)] - X[at(i - 2)]);
  for (let i = 0; i < N; i++) A[i] = a(i);
  for (let i = 0; i < N; i++) C[i] = wrap(A[at(i + 4)] - A[at(i - 4)]) / (8 * STEP); }
// TuxKart's hills: height of the road at each sample, the steps between its models smoothed
const Z = new Float32Array(N); { const n = HEIGHTS.length; for (let i = 0, j = 0; i < N; i++) { const s = i * STEP; while (j < n - 1 && cum[(j + 1) * 40] < s) j++; const a = cum[j * 40], b = cum[(j + 1) * 40], t = Math.min(1, Math.max(0, (s - a) / (b - a))); Z[i] = HEIGHTS[j] + (HEIGHTS[(j + 1) % n] - HEIGHTS[j]) * t; }
  for (let r = 0; r < 3; r++) { const o = Z.slice(); for (let i = 0; i < N; i++) { let t = 0; for (let q = -9; q <= 9; q++) t += o[(i + q + N) % N]; Z[i] = t / 19; } } }
export const highAt = s => { const f = (((s / STEP) % N) + N) % N, i = f | 0; return Z[i] + (Z[(i + 1) % N] - Z[i]) * (f - i); };
const idx = s => ((Math.round(s / STEP) % N) + N) % N;
export const dirAt = s => A[idx(s)], curveAt = s => C[idx(s)];
// point at s metres along the road, lat metres to the right of its middle
export function point(s, lat = 0) { const f = (((s / STEP) % N) + N) % N, i = f | 0, j = (i + 1) % N, t = f - i, a = A[i] + wrap(A[j] - A[i]) * t; return [X[i] + (X[j] - X[i]) * t + Math.sin(a) * lat, Y[i] + (Y[j] - Y[i]) * t - Math.cos(a) * lat]; }
// nearest place on the road for a point in the world; hint = sample index of the last answer, -1 looks everywhere
export function locate(x, y, hint = -1) {
  let best = 1e9, k = 0; const from = hint < 0 ? 0 : hint - 14, to = hint < 0 ? N : hint + 15;
  for (let q = from; q < to; q++) { const i = (q + N) % N, d = (X[i] - x) ** 2 + (Y[i] - y) ** 2; if (d < best) { best = d; k = i; } }
  const c = Math.cos(A[k]), s = Math.sin(A[k]), dx = x - X[k], dy = y - Y[k];
  return { i: k, s: (((k * STEP + dx * c + dy * s) % LEN) + LEN) % LEN, lat: dx * s - dy * c };
}
// TuxKart's objects, pulled onto our slightly narrower road; the ones where the grid now stands are left out
const place = lim => ([x, y]) => { const p = locate(x, y), lat = Math.max(-lim, Math.min(lim, p.lat)), [a, b] = point(p.s, lat); return { x: a, y: b, s: p.s, lat }; };
export const ZIPPERS = OBJECTS.zipper.map(place(3.4)), SPARKS = OBJECTS.R.map(place(4.4)).filter(o => o.s < LEN - 45), SCREWS = OBJECTS.G.map(place(4.4)), CELLS = [...OBJECTS.S, ...OBJECTS.Y].map(place(4.4));
// bend boards: three along the outside of every bend that is tighter than 30 m
export const SIGNS = []; for (let i = 0; i < N; i++) if (Math.abs(C[i]) > 1 / 30 && Math.abs(C[(i - 1 + N) % N]) <= 1 / 30 && !SIGNS.some(o => Math.abs(o.i - i) < 40)) { const turn = Math.sign(C[i]); for (let q = 0; q < 3; q++) { const j = (i + q * 7) % N, [x, y] = point(j * STEP, turn * (EDGE + .8)); SIGNS.push({ i, x, y, turn, kind: 'sign' }); } }

// The land as a mesh for the graphics chip, built once: a strip along the road with its banks, and a wide grid of hills around it.
// Each corner carries what the ground is painted from (place across and along the road, height, light), so the paint is exact at any distance.
const PAD = 84, CELL = 3, WALL = 1, smooth = v => v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);     // metres
export const X0 = Math.min(...X) - PAD, Y0 = Math.min(...Y) - PAD, NX = Math.ceil((Math.max(...X) + PAD - X0) / CELL) + 1, NY = Math.ceil((Math.max(...Y) + PAD - Y0) / CELL) + 1;
const near = { d: 0, road: 0 };
// height of the land; near.d = distance to the road
export function landAt(wx, wy) {
  let best = 1e9, k = 0, sum = 0, all = 0;
  for (let q = 0; q < N; q += 8) { const d = (X[q] - wx) ** 2 + (Y[q] - wy) ** 2, w = 1 / (d + 60) ** 2; if (d < best) { best = d; k = q; } sum += Z[q] * w; all += w; }
  for (let o = -8, c = k; o <= 8; o++) { const q = (c + o + N) % N, d = (X[q] - wx) ** 2 + (Y[q] - wy) ** 2; if (d < best) { best = d; k = q; } }
  const d = Math.sqrt(best), road = highAt(k * STEP + (d < 24 ? (wx - X[k]) * Math.cos(A[k]) + (wy - Y[k]) * Math.sin(A[k]) : 0)); near.d = d; near.road = road;
  const wave = Math.sin(wx * .043 + 1.3) * Math.cos(wy * .037 - .6) + .6 * Math.sin(wx * .021 - wy * .029 + 2) + .35 * Math.sin(wx * .083 + wy * .071);
  return road + (sum / all - road) * smooth((d - 11) / 14) + smooth((d - 11) / 40) * (3.8 + 3.2 * wave) + 15 * smooth((d - 34) / 62);
}
// height of the ground including the bank beside the road
export function groundAt(wx, wy) { const h = landAt(wx, wy); return near.d <= EDGE ? near.road : h + WALL * Math.min(1, (near.d - EDGE) * 2); }
export function mesh() {
  const COLS = [-17, -15, -12.5, -EDGE - .5, -EDGE, 0, EDGE, EDGE + .5, 12.5, 15, 17], K = COLS.length, F = 7, v = new Float32Array(((N + 1) * K + NX * NY) * F), ix = new Uint32Array((N * (K - 1) + (NX - 1) * (NY - 1)) * 6); let p = 0, q = 0;
  // x, y, z, place across, place along, height for the tone, light
  const put = (x, y, z, lat, s, h) => { let l = 0; if (Math.abs(lat) > EDGE + .4) { const c = landAt(x, y); l = (landAt(x + 2, y) - c) * -.5 + (landAt(x, y + 2) - c) * .86; } v.set([x, y, z, lat, s, h, l], p); p += F; };
  const quad = (a, b, c, d) => { ix.set([a, b, c, b, d, c], q); q += 6; };
  for (let i = 0; i <= N; i++) { const s = i * STEP, z = highAt(s); for (let c = 0; c < K; c++) { const lat = COLS[c], m = Math.abs(lat), [x, y] = point(s, lat), h = m > EDGE + 1 ? landAt(x, y) : z; put(x, y, m <= EDGE ? z : h + WALL - (m > 16 ? .4 : 0), lat, s, h); if (i < N && c < K - 1) quad(i * K + c, i * K + c + 1, (i + 1) * K + c, (i + 1) * K + c + 1); } }
  const o = (N + 1) * K; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const x = X0 + i * CELL, y = Y0 + j * CELL, h = landAt(x, y); put(x, y, near.d < 12.5 ? near.road - 2.5 : h + WALL, 99, 0, h); if (i < NX - 1 && j < NY - 1) quad(o + j * NX + i, o + j * NX + i + 1, o + (j + 1) * NX + i, o + (j + 1) * NX + i + 1); }
  return { v, ix, stride: F * 4 };
}
export const kerbAt = i => { for (let q = -5; q <= 5; q++) if (Math.abs(C[(i + q + N) % N]) > 1 / 48) return true; return false; };
// capacitors standing on the board beside the road, never close to it
export function parts() {
  const r = rand(17), out = [];
  for (let t = 0; t < 5000 && out.length < 44; t++) {
    const s = r() * LEN, l = (r() < .5 ? -1 : 1) * (EDGE + 6 + r() * r() * 34), [x, y] = point(s, l);
    if (Math.abs(locate(x, y).lat) < EDGE + 5 || out.some(o => Math.hypot(o.x - x, o.y - y) < 13)) continue;
    out.push({ x, y, kind: 'cap', size: .8 + r() * .9 });
  }
  return out;
}
