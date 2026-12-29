/* One dither for the whole site, All settings live in V (params.js).
   pos: where a cell lies on the way of the edge, 0..1. tile: when a cell switches on inside the edge, 0..1. */
window.DITHER = (() => {
 // threshold tiles: rank of f(x, y) inside an n x n tile, so every pattern fills evenly
 const tile = (n, f) => { const v = Array.from({length: n * n}, (_, i) => [f(i % n, i / n | 0), i]).sort((a, b) => a[0] - b[0]), t = new Float32Array(n * n); v.forEach(([, i], r) => t[i] = (r + .5) / (n * n)); return {n, t}; };
 const bayer = n => n === 1 ? [[0]] : (b => Array.from({length: n}, (_, y) => Array.from({length: n}, (_, x) => 4 * b[y % (n / 2)][x % (n / 2)] + [[0, 2], [3, 1]][y < n / 2 ? 0 : 1][x < n / 2 ? 0 : 1])))(bayer(n / 2));
 const B = n => { const b = bayer(n); return tile(n, (x, y) => b[y][x]); }, grain = (x, y) => { const v = 52.9829189 * ((.06711056 * x + .00583715 * y) % 1); return v % 1; };
 const TILES = {'Bayer 4': B(4), 'Bayer 2': B(2), 'Bayer 8': B(8), Dots: tile(6, (x, y) => (x - 2.6) ** 2 + (y - 2.55) ** 2), Lines: tile(6, (x, y) => (x + y) % 6 + x * .01),
  Sparks: tile(13, (x, y) => { const X = x - 6, Y = y - 6, a = Math.atan2(X, Y); return Math.hypot(X, Y) * (1 + 2.6 * Math.abs(Math.sin(3 * a))); }), Grain: tile(32, grain)};
 // smooth noise for a rough edge
 const rnd = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }, sm = t => t * t * (3 - 2 * t);
 const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = sm(x - i), b = sm(y - j); return (rnd(i, j) * (1 - a) + rnd(i + 1, j) * a) * (1 - b) + (rnd(i, j + 1) * (1 - a) + rnd(i + 1, j + 1) * a) * b - .5; };
 const cache = new Map();
 function way(cols, rows, mid = [.5, .5], own = {}) {
  const angle = own.angle ?? V.angle, shape = own.shape ?? V.shape, rough = own.rough ?? V.rough, key = [cols, rows, angle, shape, rough, mid].join(); if (cache.has(key)) return cache.get(key);
  const p = new Float32Array(cols * rows), a = angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), D = Math.max(cols, rows); let lo = 1e9, hi = -1e9;
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) {
   const x = (i - cols * mid[0]) / D, y = (j - rows * mid[1]) / D, s = x * ca + y * sa, q = -x * sa + y * ca;
   let v = shape === 'From the Spark' ? Math.hypot(x, y) : shape === 'To the Spark' ? -Math.hypot(x, y) : shape === 'Curved' ? s + 1.6 * q * q : shape === 'Wave' ? s + .07 * Math.sin(q * 16) : s;
   if (rough) v += noise(i / 9, j / 9) * rough / 100 * .6;
   p[k] = v; if (v < lo) lo = v; if (v > hi) hi = v;
  }
  for (let k = 0; k < p.length; k++) p[k] = (p[k] - lo) / (hi - lo || 1);
  if (cache.size > 40) cache.clear(); cache.set(key, p); return p;
 }
 const on = (c, x, y) => { const {n, t} = TILES[V.pattern] || TILES['Bayer 4']; return c > t[(y % n) * n + x % n]; };
 const EASE = {'Fast, then slow': u => u < .3 ? u * u / .3 : 1 - .7 * ((1 - u) / .7) ** 2, Even: u => u, 'Soft at both ends': u => u * u * (3 - 2 * u), 'Slow, then fast': u => u * u};
 const glide = u => EASE[V.glide](Math.max(0, Math.min(1, u)));
 // state of a cell at progress w: 0 nothing, 1 first colour, 2 the picture itself, 3 (only with own.settled) the edge has passed. rest: share that stays dithered at the end. own.way: positions worked out elsewhere
 function cells(w, cols, rows, mid, rest = 0, own = {}) {
  const p = own.way || way(cols, rows, mid, own), out = new Uint8Array(cols * rows), band = Math.max(.01, V.band / 100), lead = (own.lead ?? V.lead) / 100, full = 1 + band + lead, at = w * (full - rest / 100 * (1 + lead)), st = V.steps, q = v => v <= 0 ? 0 : v >= 1 ? 1 : Math.round(v * st) / st;
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) { const a = q((at - p[k]) / band); const b = lead ? q((at - lead - p[k]) / band) : a; if (own.settled && b >= 1) out[k] = 3; else if (a && on(a, i, j)) out[k] = on(b, i, j) ? 2 : 1; }
  return out;
 }
 // small copy of an image, one pixel per cell: averaged in halves, so it stays calm. crop = [x, y, w, h] in image pixels
 const mk = () => document.createElement('canvas');
 function sprite(im, cols, rows, crop = [0, 0, im.naturalWidth, im.naturalHeight]) {
  let w = Math.max(cols, Math.round(crop[2] / 2)), h = Math.max(rows, Math.round(crop[3] / 2)), c = mk(); c.width = w; c.height = h; c.getContext('2d').drawImage(im, ...crop, 0, 0, w, h);
  while (w > cols || h > rows) { const W = Math.max(cols, w >> 1), H = Math.max(rows, h >> 1), n = mk(); n.width = W; n.height = H; n.getContext('2d').drawImage(c, 0, 0, w, h, 0, 0, W, H); c = n; w = W; h = H; }
  return c;
 }
 // draws a shape through the dither. final(ctx) paints it in CSS px; first(ctx) is what runs ahead of it by lead %
 const ink = mk(), masks = [mk(), mk()];                     // one mask per pass: Safari draws late and would use the second one twice
 function layer(target, W, H, R, w, final, {mid, rest = 0, first = null, lead = 0} = {}) {
  const s = V.cell, cols = Math.ceil(W / s), rows = Math.ceil(H / s), st = cells(w, cols, rows, mid, rest, {lead: first ? lead : 0}), k = ink.getContext('2d'), iw = Math.round(W * R), ih = Math.round(H * R);
  if (ink.width !== iw || ink.height !== ih) { ink.width = iw; ink.height = ih; }
  for (const want of first && lead ? [1, 2] : [2]) {
   const mask = masks[want - 1], m = mask.getContext('2d'); if (mask.width !== cols || mask.height !== rows) { mask.width = cols; mask.height = rows; }
   k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, iw, ih);
   const im = m.createImageData(cols, rows); for (let i = 0; i < st.length; i++) if (st[i] === want) im.data[i * 4 + 3] = 255; m.putImageData(im, 0, 0);
   k.setTransform(R, 0, 0, R, 0, 0); k.save(); (want === 1 ? first : final)(k); k.restore();
   k.globalCompositeOperation = 'destination-in'; k.imageSmoothingEnabled = false; k.drawImage(mask, 0, 0, cols * s, rows * s); k.globalCompositeOperation = 'source-over'; k.imageSmoothingEnabled = true;
   target.save(); target.setTransform(1, 0, 0, 1, 0, 0); target.drawImage(ink, 0, 0); target.restore();
  }
 }
 // ---- only what changed: the cells where `want` differs from `have` (what the canvas shows), equal neighbours as one rectangle
 function patch(want, have, cols, [x0, y0, x1, y1], emit) {
  let open = new Map();
  for (let j = y0; j <= y1; j++) {
   const next = new Map();
   if (j < y1) for (let i = x0; i < x1;) { const row = j * cols, v = want[row + i]; if (v === have[row + i]) { i++; continue; } const s = i; do have[row + i++] = v; while (i < x1 && want[row + i] === v && have[row + i] !== v); const key = (s * (cols + 1) + i - s) * 8 + v; next.set(key, open.get(key) ?? j); open.delete(key); }
   open.forEach((from, key) => { const v = key % 8, r = (key - v) / 8; emit(v, Math.floor(r / (cols + 1)), from, r % (cols + 1), j - from); }); open = next;
  }
 }
 // ---- reading a shape. Firefox with resistFingerprinting (LibreWolf, Mullvad) hands out noise instead of the pixels of a canvas: then the shape itself is asked, point by point
 const reads = (() => { const c = mk(); c.width = c.height = 8; const g = c.getContext('2d', {willReadFrequently: true}); g.fillStyle = '#285078'; g.fillRect(0, 0, 8, 8); return g.getImageData(0, 0, 8, 8).data.every((v, i) => v === [40, 80, 120, 255][i % 4]); })();
 // the pixels of a w x h canvas with `path` filled (and stroked, line wide) under the transform t; box: where it lies, all the point by point way needs
 function covers(w, h, t, path, line = 0, [x0, y0, bw, bh] = [0, 0, w, h]) {
  const s = mk(); s.width = w; s.height = h; const g = s.getContext('2d', {willReadFrequently: true}); g.setTransform(...t); if (line) g.lineWidth = line;
  if (reads) { g.fill(path); if (line) g.stroke(path); return g.getImageData(0, 0, w, h).data; }
  const d = new Uint8ClampedArray(w * h * 4); for (let y = Math.max(0, y0); y < Math.min(h, y0 + bh); y++) for (let x = Math.max(0, x0); x < Math.min(w, x0 + bw); x++) if (g.isPointInPath(path, x + .5, y + .5) || (line && g.isPointInStroke(path, x + .5, y + .5))) d[(y * w + x) * 4 + 3] = 255;
  return d;
 }
 return {cells, layer, sprite, patch, reads, covers, on, glide, way, patterns: Object.keys(TILES), eases: Object.keys(EASE)};
})();
