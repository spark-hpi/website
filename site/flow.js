/* The living ground inside the big Spark: the Commodore 64 main board, drawn from its source file (assets/board/art.json, tools/board_art.py): both
   copper layers, pads, holes. It stands still. What the cursor touches fires: a signal runs along exactly that net, both ways, branching where the
   copper branches, dives through vias onto the other side and comes up again, and the pads it reaches flash. Nothing runs while no signal does.
   Signals, letters and puddle live on a grid of cells and read the same board as a cell map (board.png, nets*.png), once the page is idle or the
   cursor comes.
   Its lines run in stairs of 2 px, light falls on it from the upper right in dither, the copper stands off the board with a shadow and a bright flank
   (Vadim, 28.12.: "now i like the spark the way it is. lets keep it that way").
   Everything is painted once, then only the cells signals touch. */
window.flow = (() => {
 const still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('t'), cv = document.createElement('canvas'), c = cv.getContext('2d');
 const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
 const SUB = '#1c3268', CU = '#25458c', FAR = '#20397a', NIGHT = '#0c1327';                 // substrate, copper, copper of the other layer, page
 // the colour of the waves: head, tail, and how they are cut into the light blue letters. Gold lies opposite the blues of the page
 const SIGNALS = {White: ['#ffffff', '#85b3ff', '#0c1327'], 'Pale gold': ['#ffe9b8', '#c2a468', '#4d3a10'], Gold: ['#ffd36b', '#b98a2f', '#5a3c00'], Amber: ['#ffb347', '#b3701c', '#5e3300'], Copper: ['#ffb08a', '#b8694a', '#5c2512'], Coral: ['#ff9d8f', '#b5584f', '#5e1c1c']};
 const signal = () => SIGNALS[V.sig] || [V.sigA, V.sigB, NIGHT];
 const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16), mod = (a, n) => (a % n + n) % n;
 // classes of a cell, in the order of the greys of board.png: 0 outside, 1 substrate, 2 pour, 3 trace, 4 wide, 5 pad, 6 via, 7 hole, 8 silk (not shown: substrate)
 const GREYS = [0, 40, 80, 120, 160, 200, 220, 240, 255], copper = k => k >= 3 && k <= 6;
 const RAW = [.2, .7, 1];                                           // substrate, copper, pad: the puddle shows the board at full range
 const TAIL = 46, REACH = 620;                                       // of a signal, in 6 px cells: how long it is and how far it gets
 // the picture: n x m cells of PX device px, q of them per 6 px cell; the board's cell 0 lies at X, Y. list: the cells inside the Spark, shown: the same as a map. SX, SY: its centre in px
 const AT = [1108, 80], STAIR = 2;                                    // the board's cell under the centre of the Spark, and the size of the stairs in px
 let n = 0, m = 0, PX = 6, q = 1, X = 0, Y = 0, list = [], shown = [], below = false, star, SX = 0, SY = 0, radius = 1, hot = [], stale = true;
 let raf = 0, last = 0, seen = true, live = false, board;
 let waves = [], lit = [], at = null, under = 0, fired = new Map(), idle = 0;

 // ---- the board: classes, nets on both sides, the part of it that is shown
 // without net maps: copper that touches edge to edge is one net
 function label(b) {
  const {w, h, k} = b, net = new Uint16Array(w * h), line = []; let id = 0;
  for (let s = 0; s < w * h; s++) { if (net[s] || !copper(k[s])) continue; net[s] = ++id; line.push(s); while (line.length) { const i = line.pop(); for (const j of around(b, i)) if (!net[j] && copper(k[j])) { net[j] = id; line.push(j); } } }
  return net;
 }
 const around = ({w, h}, i) => { const x = i % w, row = i - x; return [row + (x + 1) % w, row + (x + w - 1) % w, (i + w) % (w * h), (i + w * h - w) % (w * h)]; };
 const empty = (w, h, k) => ({w, h, k, net: new Uint16Array(w * h), top: new Uint16Array(w * h), heat: new Uint8Array(w * h), ghost: new Uint8Array(w * h)});
 board = empty(1, 1, Uint8Array.of(1));                               // bare substrate until the board has arrived
 // a picture as numbers, one per pixel, read a strip at a time so that no single task is long
 async function read(name, out, value) {
  const p = new Image(); p.src = 'assets/board/' + name; await p.decode(); const s = document.createElement('canvas'); s.width = p.width; s.height = p.height;
  const g = s.getContext('2d', {willReadFrequently: true}), a = new out(p.width * p.height); g.drawImage(p, 0, 0);
  for (let y = 0; y < p.height; y += 128) { const d = g.getImageData(0, y, p.width, Math.min(128, p.height - y)).data; for (let i = 0, k = y * p.width; i < d.length; i += 4, k++) a[k] = value(d[i], d[i + 1]); await new Promise(ok => setTimeout(ok)); }
  return {w: p.width, h: p.height, a};
 }
 // grey -> class
 const CLASS = Uint8Array.from({length: 256}, (_, g) => { let q = 0; while (q < 8 && g > (GREYS[q] + GREYS[q + 1]) / 2) q++; return q === 8 ? 1 : q; });
 let asked = null, wired = null;
 // the cells; then the two net maps, which only signals need
 const loadBoard = () => asked ||= read('board.png', Uint8Array, g => CLASS[g]).then(({w, h, a}) => { board = empty(w, h, a); api.moved?.(); return board; });
 const want = () => wired ||= loadBoard().then(b => still || Promise.all(['nets.png', 'nets-top.png'].map(f => read(f, Uint16Array, (r, g) => r + 256 * g))).then(([a, z]) => { b.net = a.a; b.top = z.a; }, () => { b.net = label(b); })).catch(() => {});
 const idly = f => window.requestIdleCallback ? requestIdleCallback(f, {timeout: 3000}) : setTimeout(f, 1500), settled = () => setTimeout(() => idly(want), 2000);
 document.readyState === 'complete' ? settled() : addEventListener('load', settled);
 const boardAt = (i, j) => mod(j - Y, board.h) * board.w + mod(i - X, board.w);

 // ---- signals
 // every cell of the net within reach of s, in the order the signal gets there. Cells >= w*h lie on the other side
 function walk(b, s, reach) {
  const WH = b.w * b.h, id = b.net[s], cells = [s], dist = [0], got = new Set(cells);
  const add = (j, d) => { if (!got.has(j)) { got.add(j); cells.push(j); dist.push(d); } };
  for (let a = 0; a < cells.length && cells.length < 40000 * q; a++) {
   const c = cells[a], d = dist[a], top = c >= WH, i = top ? c - WH : c; if (d >= reach) continue;
   for (const j of around(b, i)) if (top ? b.top[j] === id : b.net[j] === id && copper(b.k[j])) add(top ? j + WH : j, d + 1);
   if (b.k[i] >= 5 && b.net[i] === id && b.top[i] === id) add(top ? i : i + WH, d + 1);       // through a via or a pin
  }
  return {cells, dist, id};
 }
 function fire(s, reach = REACH, power = 1, wait = 0) {
  reach *= q; const w = walk(board, s, reach); if (w.cells.length < 4) return; w.born = performance.now() + wait; w.power = power; w.reach = reach; w.lo = 0; waves.push(w); if (waves.length > 32) waves.shift(); go();
 }
 // where the signals are at time t, written into heat (this side) and ghost (the other); lit: the cells that are on
 function heat(t) {
  const b = board, WH = b.w * b.h; for (const c of lit) if (c < WH) b.heat[c] = 0; else b.ghost[c - WH] = 0; lit = [];
  waves = waves.filter(w => {
   const front = Math.max(0, t - w.born) / 1000 * V.wave * q, tail = TAIL * q, {cells, dist, id} = w; if (t < w.born) return true; while (w.lo < cells.length && dist[w.lo] < front - tail * 2.4) w.lo++;
   for (let a = w.lo; a < cells.length && dist[a] <= front; a++) {
    const c = cells[a], top = c >= WH, i = top ? c - WH : c, pad = b.k[i] >= 5, u = (front - dist[a]) / (tail * (pad ? 2.4 : 1)); if (u >= 1) continue;   // pads stay lit: they flash
    const v = 255 * w.power * Math.min(1, (1 - u) * (pad ? 1.5 : 1.35)) * (1 - .5 * (dist[a] / w.reach) ** 2) | 0, to = top ? b.ghost : b.heat; if (v > to[i]) { if (!to[i]) lit.push(c); to[i] = v; }
   }
   return w.lo < cells.length;
  });
 }
 function drop() { waves = []; lit = []; halo = []; board.heat.fill(0); board.ghost.fill(0); under = 0; fired.clear(); }
 // the cell of copper that shows at i, j of the picture (or right beside it), -1 if there is none
 function hit(i, j, far = 1) {
  const b = board; if (below && !shown[j * n + i]) return -1; far++;                                                // a finger or cursor finds the thin lines a cell further off
  for (let r = 0; r <= far; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
   const x = i + dx, y = j + dy; if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || x < 0 || y < 0 || x >= n || y >= m) continue;
   const s = boardAt(x, y); if (b.net[s] && copper(b.k[s])) return s;
  }
  return -1;
 }
 function touch(i, j, far) {
  const s = hit(i, j, far), id = s < 0 ? 0 : board.net[s]; if (id && id !== under) { const t = performance.now(); if (t - (fired.get(id) || 0) > 420) { fired.set(id, t); fire(s); } } under = id;
 }
 // cell of the picture under a pointer, none while the ground is not shown. The Spark reaches into the next section: there only its own shape answers, links and photos never
 const cell = e => { const r = cv.getBoundingClientRect(); below = !e.target.closest?.('.hero, .site'); return r.width && live && !still && !e.target.closest?.('a, button, .menu') ? [(e.clientX - r.left) / r.width * n, (e.clientY - r.top) / r.height * m] : null; };
 // a moving cursor strums: every net the way since the last event has crossed
 addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return; want(); const to = cell(e); if (to) { const from = at || to, steps = Math.min(240, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) * 1.5)) || 1; for (let s = 1; s <= steps; s++) touch(Math.floor(from[0] + (to[0] - from[0]) * s / steps), Math.floor(from[1] + (to[1] - from[1]) * s / steps), 0); } else under = 0; at = to;
 }, {passive: true});
 document.documentElement.addEventListener('pointerleave', () => { at = null; under = 0; });
 // a tap or click plucks whatever lies under the finger
 addEventListener('pointerdown', e => {
  want(); const p = cell(e); if (!p) return; const done = new Set(); for (let r = 0; r <= 5 && done.size < 4; r++) for (let a = 0; a < 8 && done.size < 4; a++) { const s = hit(Math.floor(p[0] + r * Math.cos(a * Math.PI / 4)), Math.floor(p[1] + r * Math.sin(a * Math.PI / 4)), 0); if (s >= 0 && !done.has(board.net[s])) { done.add(board.net[s]); fired.set(board.net[s], performance.now()); fire(s, REACH, 1, (done.size - 1) * 70); } }
 }, {passive: true});
 // now and then one small signal by itself, so the board is known to be alive
 const rest = () => { clearTimeout(idle); if (!still) idle = setTimeout(() => {
  if (live && seen && !document.hidden && V.idle === 'Rare' && !waves.length && list.length) for (let t = 0; t < 40; t++) { const k = list[Math.random() * list.length | 0], s = hit(k % n, k / n | 0, 0); if (s >= 0) { fire(s, 110, .7); break; } } rest(); }, 6000 + Math.random() * 6000); };
 rest();


 // ---- the picture. A stencil is one kind of copper as a shape, S device px per pixel, so its lines run in stairs; tint gives it a colour.
 // Colours: the four tones of the light, from the tips to the corner
 const GROUND = ['#13224c', '#182b5c', '#1c3268', '#24428a'], COPPER = ['#1f3877', '#264890', '#3159b0', '#4675d0'], SHADE = '#0f1c42', SHINE = '#6d9ff5';
 let art = null, asking = null, ground = null, parts = null, litArt = [], later = 0, S = 1, flash = null;
 // every string of art.json becomes a path once
 const paths = v => typeof v === 'string' ? new Path2D(v) : Array.isArray(v) ? (typeof v[0] === 'number' ? [v[0], paths(v[1])] : v.map(paths)) : typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, paths(x)])) : v;
 const loadArt = () => asking ||= fetch('assets/board/art.json', {priority: 'high'}).then(r => r.json()).then(a => { art = paths(a); fresh(); if (paint()) api.moved?.(); }).catch(() => {});
 loadArt();
 // draw(context in tenths of a board cell) as a shape without half tones. At its edges the board begins again. flat: draw(context in px of the picture), once
 function stencil(draw, flat) {
  const s = mk(Math.ceil(n * PX / S), Math.ceil(m * PX / S)), g = s.getContext('2d', {willReadFrequently: true}), k = PX / S; g.lineCap = g.lineJoin = 'round';
  if (flat) { g.scale(1 / S, 1 / S); draw(g); } else
  for (let x = X > 0 ? X - art.w : X; x < n; x += art.w) for (let y = Y > 0 ? Y - art.h : Y; y < m; y += art.h) { g.setTransform(k / 10, 0, 0, k / 10, x * k, y * k); draw(g); }
  const im = g.getImageData(0, 0, s.width, s.height), d = new Uint32Array(im.data.buffer); for (let i = 0; i < d.length; i++) d[i] = d[i] >>> 24 > 110 ? 0xff000000 : 0; g.putImageData(im, 0, 0); return s;
 }
 const tint = (s, fill) => { const c = mk(s.width, s.height), g = c.getContext('2d'); g.drawImage(s, 0, 0); g.globalCompositeOperation = 'source-in'; g.imageSmoothingEnabled = false; typeof fill === 'string' ? (g.fillStyle = fill, g.fillRect(0, 0, c.width, c.height)) : g.drawImage(fill, 0, 0, fill.width * PX * q / S, fill.height * PX * q / S); return c; };
 const lay = (g, s, x = 0, y = 0, size = S) => { g.imageSmoothingEnabled = false; g.drawImage(s, x * size, y * size, s.width * size, s.height * size); };
 const strokes = (g, set, scale = 1) => { for (const [w, p] of set) { g.lineWidth = Math.max(13.5 * S / PX, w * scale); g.stroke(p); } };
 const copperOf = ({seg, disc, pad}) => stencil(g => { strokes(g, seg, .8); strokes(g, disc); g.fill(pad); });
 const shapes = () => ({b: copperOf(art.b), f: copperOf(art.f), via: stencil(g => strokes(g, art.via)), drill: stencil(g => strokes(g, art.drill)), hole: stencil(g => strokes(g, art.hole)), sub: lightOf(GROUND), cu: lightOf(COPPER)});
 // light from the centre of the Spark, `tones` in dither of 6 px cells
 function lightOf(tones) {
  const cell = PX * q, w = Math.ceil(n * PX / cell), h = Math.ceil(m * PX / cell), s = mk(w, h), g = s.getContext('2d'), im = g.createImageData(w, h), T = tones.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { const v = Math.max(0, 1 - Math.hypot((x + .5) * cell - SX, (y + .5) * cell - SY) / (radius * .86)) ** .9 * (T.length - 1) * 1.12, l = Math.min(T.length - 1, (v | 0) + (v % 1 > B[(y & 3) * 4 + (x & 3)])), c = T[l]; im.data[k] = c[0]; im.data[k + 1] = c[1]; im.data[k + 2] = c[2]; im.data[k + 3] = 255; }
  g.putImageData(im, 0, 0); return s;
 }

 // everything together. lit: the colour of this layer's copper while a signal is on it
 function drawArt(lit) {
  const o = mk(n * PX, m * PX), g = o.getContext('2d'), p = parts ||= shapes(), put = (s, fill) => lay(g, tint(s, fill)), cu = lit || p.cu, dark = tint(p.b, SHADE);
  lay(g, p.sub, 0, 0, PX * q); put(p.f, FAR);
  // shadow to the lower left, a bright upper right flank, then the copper itself; both also straight down and sideways, or a line along the light had none
  const d = Math.max(1, Math.round(1.5 * PX * q / V.cell / S)); for (let i = d; i; i--) for (const at of [[-i, i], [-i, 0], [0, i]]) lay(g, dark, ...at);
  if (!lit) { const up = tint(p.b, SHINE); lay(g, up, 1, 0); lay(g, up, 0, -1); }
  put(p.b, cu); put(p.via, cu); put(p.drill, SUB); put(p.hole, NIGHT);
  g.globalCompositeOperation = 'destination-in'; g.fill(star); g.globalCompositeOperation = 'source-over';
  return o;
 }

 const litLines = tier => litArt[tier] ||= drawArt(signal()[3 - tier]);
 const fresh = () => { stale = true; ground = parts = null; litArt = []; clearTimeout(later); };

 // everything once, then only what the signals touch. on: the opening, a grid of its own: 1 the light in front, only the copper in a signal's colour, 2 the board. True if the picture is another one than before
 function paint(on) {
  if (!n || !art) return false; const W = n * PX, H = m * PX; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; stale = true; }
  const block = (src, k) => { const d = PX >> 1, x = k % n * PX - d, y = (k / n | 0) * PX - d, s = PX + 2 * d; c.clearRect(x, y, s, s); c.drawImage(src, x, y, s, s, x, y, s, s); };   // half a cell more: a line's edge spills over its cell, the next line is further
  const full = stale || !!on, had = hot.length;
  if (full) {
   stale = !!on; ground ||= drawArt(); c.globalCompositeOperation = 'copy'; c.drawImage(ground, 0, 0);
   if (on) for (const want of [2, 1]) {
    const {px, cols, n, st} = on, s = mk(cols, n), g = s.getContext('2d'), a = g.createImageData(cols, n); for (let k = 0; k < st.length; k++) if (st[k] >= want) a.data[k * 4 + 3] = 255; g.putImageData(a, 0, 0);
    // cut the board to its cells, then lay the lit board below it, cut to both kinds
    if (want === 2) { c.globalCompositeOperation = 'destination-in'; c.imageSmoothingEnabled = false; c.drawImage(s, 0, 0, cols * px, n * px); }
    else { const l = flash ||= mk(W, H), f = l.getContext('2d'); if (l.width !== W || l.height !== H) { l.width = W; l.height = H; } f.globalCompositeOperation = 'copy'; f.drawImage(litLines(3), 0, 0); f.globalCompositeOperation = 'destination-in'; f.imageSmoothingEnabled = false; f.drawImage(s, 0, 0, cols * px, n * px); c.globalCompositeOperation = 'destination-over'; c.drawImage(l, 0, 0); }
   }
   c.globalCompositeOperation = 'source-over';
   // the lit copies take a moment to draw: ready before the first signal
   if (!on && !still) { clearTimeout(later); later = setTimeout(() => { litLines(2); later = setTimeout(() => litLines(3), 100); }, 600); }
  } else for (const k of hot) block(ground, k);
  hot = [];
  if (lit.length && !on) for (const k of list) { const h = board.heat[boardAt(k % n, k / n | 0)] / 255; if (!h) continue; const tier = h > .675 ? 3 : h > .3 ? 2 : 0; if (tier) { block(litLines(tier), k); hot.push(k); } }   // hairlines take no dither
  return full || had > 0 || hot.length > 0;
 }
 // what the ground shows at cell i, j: value 0..1 for the letters, which continue it (puddle.js), raw at full range
 const kind = k => copper(k) ? k >= 5 ? 2 : 1 : 0;                      // 1 copper, 2 pad
 const value = (i, j) => { const s = boardAt(i, j), k = kind(board.k[s]), v = .25 + .25 * k; return v + (1 - v) * Math.min(1, k ? board.heat[s] / 255 * 1.3 : 0); };
 const raw = (i, j) => { const s = boardAt(i, j), k = kind(board.k[s]); return Math.min(1, RAW[k] + (k ? board.heat[s] / 255 * .6 : 0)); };
 // cols x rows cells of P px, path: the Spark, x, y: its centre, r: its radius
 function size(cols, rows, P, path, x, y, r) {
  n = cols; m = rows; PX = P; star = path; SX = x; SY = y; radius = r; q = V.cell / groundCell(); S = Math.max(1, Math.round(STAIR * P / groundCell())); X = Math.round(x / P) - AT[0]; Y = Math.round(y / P) - AT[1]; drop(); fresh();
  const s = mk(n, m), g = s.getContext('2d', {willReadFrequently: true}); g.scale(1 / P, 1 / P); g.fill(path); g.lineWidth = P; g.stroke(path); const d = g.getImageData(0, 0, n, m).data; list = []; shown = new Uint8Array(n * m); for (let k = 0; k < n * m; k++) if (d[k * 4 + 3]) { list.push(k); shown[k] = 1; }
  if (live) { paint(); api.moved?.(); go(); }                         // at once: the next signal may be seconds away, until then the old picture would hang there stretched
 }
 const step = t => {
  raf = 0; if (!seen || !live) return; if (t - last >= 30) { last = t; heat(performance.now()); if (paint()) api.moved?.(); } if (waves.length) raf = requestAnimationFrame(step); };
 const go = () => { if (live && seen && waves.length) raf ||= requestAnimationFrame(step); };
 new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen) at = null; go(); }).observe(cv);
 // cols: cells across the picture, whatever the size of its canvas (mobile.js aims with it)
 // how much signal is on the cell at i, j, 0..1
 const warm = (i, j) => { const s = boardAt(i, j); return copper(board.k[s]) ? board.heat[s] / 255 : 0; };
 // a few waves at once, to see their colour while it is being chosen
 const show = () => { if (still || waves.length > 6) return; want().then(() => { for (let a = 0, t = 0; a < 6 && t < 200 && list.length; t++) { const k = list[Math.random() * list.length | 0], s = k / n * PX < innerHeight * 2 ? hit(k % n, k / n | 0, 0) : -1; if (s >= 0) { fire(s, REACH, 1, a * 90); a++; } } }); };
 const api = {cv, ready: loadArt(), warmUp: () => { if (art && n) { ground ||= drawArt(); litLines(3); } }, signal, warm, show, get cols() { return n; }, raw, value, size, paint, fire: (i, j) => { const s = hit(i, j, 3); if (s >= 0) fire(s); },
  run(on) { if (on === live) return; live = on; if (on) { paint(); go(); } else { drop(); at = null; } }};
 return api;
})();
