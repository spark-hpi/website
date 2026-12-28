/* A puddle of dithered pixels under the cursor, in the blues of the page. Below the first screen lies the board of the big Spark (flow.js), the
   puddle uncovers a piece of it. On the Spark itself there is no puddle, there the traces answer to the cursor. It is a little lazy: it follows on a soft spring
   and drags a tail, and comes to a complete stop with the hand. Letters do not wait for it, they answer to the cursor itself: at the touch a
   bright front shoots from that point through the letter and opens it up: the
   ground goes on through it, cell by cell, with every signal on it.
   Touched again, another front runs through it. Towards the lower edge of the hero it
   dissolves over 60 px and fades when the cursor leaves (Vadim, 28.12., after trying a ring, drips and more). Stays away from buttons. */
(() => {
 const hero = document.querySelector('.hero'), still = matchMedia('(prefers-reduced-motion: reduce)').matches, mk = () => document.createElement('canvas');
 const [skin, cv] = [0, 1].map(() => { const c = mk(); c.className = 'puddle'; c.setAttribute('aria-hidden', 'true'); return c; }), sk = skin.getContext('2d'), c = cv.getContext('2d'); hero.querySelector('.ink').before(skin, cv);
 const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), GROUND = ['#1a2f63', '#25458c', '#4f7fe0'].map(rgb), SUB = ['#85b3ff', '#4f7fe0', '#25458c', '#0c1327'].map(rgb);   // SUB: a letter, its own blue is the brightest it gets, traces and signals are cut darker
 let gold = [[], [], []];                                              // the colour of the waves as numbers: head, tail, in the letters (flow.js)
 const front = hex => hex.map(rgb), CUT = front(['#0c1327', '#25458c']);
 // where a letter crosses the big Spark it is the negative of the board around it: pale with dark traces (Vadim, #187). Signals are cut into every letter in the page's dark
 const NEG = ['#c4d8ff', '#25458c', '#162a5c', '#0c1327'].map(rgb);
 const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16), rnd = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }, sm = t => t * t * (3 - 2 * t), cl = v => v < 0 ? 0 : v > 1 ? 1 : v;
 // distance as on a circuit board: the points of the same distance form an octagon, only straight and 45 degree sides
 const oct = (x, y) => { x = Math.abs(x); y = Math.abs(y); return Math.max(x, y, (x + y) * .7071); };
 // notches in the edge: every patch of cells has its own depth, the patches are cut straight and at 45 degrees
 const notch = (x, y) => (rnd(Math.floor(x / 9), Math.floor(y / 9)) + rnd(Math.floor((x + y) / 13) + 50, Math.floor((x - y) / 13))) / 2;
 let R = 1, P = 6, n = 0, m = 0, edge, id, lit, objs = [], star, notStar, key = '', old = null; const buf = mk(), ill = new Map();          // ill: object -> {x, y, s 0..1}
 function size() {
  const h = hero.getBoundingClientRect(); R = Math.min(3, devicePixelRatio || 1); P = Math.max(1, Math.round(groundCell() * R)); const w = Math.round(h.width * R), t = Math.ceil(h.height * R), k = [w, t, P, V.size, V.x, V.y].join(); if (k === key) return; const first = !key; key = k;
  for (const e of [skin, cv]) { e.width = w; e.height = t; e.style.width = w / R + 'px'; e.style.height = t / R + 'px'; } old = null; n = Math.ceil(w / P); m = Math.ceil(t / P); edge = new Float32Array(n * m); id = new Int8Array(n * m).fill(-1); lit = new Uint8Array(n * m);
  for (let y = 0, i = 0; y < m; y++) for (let x = 0; x < n; x++, i++) edge[i] = notch(x, y) - .5;
  // every letter in screen pixels and which cell belongs to it; lit: cells inside the big Spark
  objs = film.parts(); star = objs.pop().path; notStar = new Path2D(star); notStar.rect(0, 0, w, t); const s = mk(); s.width = n; s.height = m; const g = s.getContext('2d', {willReadFrequently: true});
  [...objs, {path: star}].forEach((o, k) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, m); g.setTransform(1 / P, 0, 0, 1 / P, 0, 0); g.fill(o.path); const d = g.getImageData(0, 0, n, m).data; let x0 = n, y0 = m, x1 = 0, y1 = 0;
   for (let y = 0, i = 0; y < m; y++) for (let x = 0; x < n; x++, i++) if (d[i * 4 + 3] > 8) { if (k === objs.length) lit[i] = d[i * 4 + 3] > 127; else if (d[i * 4 + 3] > 100) id[i] = k; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } o.box = [x0, y0, x1 - x0 + 1, y1 - y0 + 1]; });
  if (!first) ill.forEach((q, k) => { q.x = objs[k].box[0]; q.y = objs[k].box[1]; q.s = 1; q.full = true; }); if (!first) glaze();
 }
 // cells x0, y0, w, h through fn(cell index, column, row, threshold) -> colour or nothing, enlarged onto a canvas
 function cells(to, [x0, y0, w, h], fn) {
  buf.width = w; buf.height = h; const g = buf.getContext('2d'), im = g.createImageData(w, h); for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { const x = x0 + i, y = y0 + j, p = fn(y * n + x, x, y, B[(y & 3) * 4 + (x & 3)]); if (p) { im.data[k] = p[0]; im.data[k + 1] = p[1]; im.data[k + 2] = p[2]; im.data[k + 3] = 255; } }
  g.putImageData(im, 0, 0); to.imageSmoothingEnabled = false; to.drawImage(buf, x0 * P, y0 * P, w * P, h * P);
 }
 const pick = (pal, v, b) => { const z = Math.min(pal.length - .001, v * pal.length), l = z | 0; return pal[z - l > b ? l : l - 1]; };
 const inside = (to, path, fn) => {
  for (const on of [0, 1]) { to.save(); on ? to.clip(star) : to.clip(notStar, 'evenodd'); to.clip(path); fn(on ? NEG : SUB, CUT); to.restore(); }
 };
 // A front starts under the cursor in the very frame of the touch, races off and rolls out softly. way: how far a cell lies from the touch, a bit
 // nearer in the direction of the hand. past: how many cells ago the front came by, below 0 not yet; its edge is dithered
 const TRAIL = 20, way = (q, x, y) => oct(x - q.x, y - q.y) - .3 * ((x - q.x) * q.dx + (y - q.y) * q.dy), roll = s => 1 - (1 - s) ** 2.8, past = (q, x, y, b) => 5 + (q.far + TRAIL + 6) * roll(q.s) - way(q, x, y) + edge[y * n + x] * 5 - b * 5;
 // colour of a cell of a touched letter: the front is light everywhere, also on the dark letters, and breaks up into the ground behind it. glow: extra light under the puddle
 const tone = (q, pal, lead, i, x, y, b, glow = 0) => { const u = q.s >= 1 ? 1e3 : past(q, x, y, b); if (u < 0 && !q.full) return null; if (u >= 0 && u < 3.5) return lead[0]; if (u >= 0 && u < 3.5 + TRAIL * (1 - b) ** 1.6) return lead[1]; return pick(pal, flow.value(x, y) + glow, b) || pal[0]; };
 // all touched letters as they are now: the finished ones in one go, those with a front running through them one by one
 let was = null; const calm = {s: 1};
 function glaze() {
  gold = flow.signal().map(rgb);
  if (was) sk.clearRect(...was); was = null; if (!ill.size) return; const path = new Path2D(); let x0 = n, y0 = m, x1 = 0, y1 = 0, X0 = n, Y0 = m, X1 = 0, Y1 = 0, some = false;
  ill.forEach((q, k) => { const [x, y, w, h] = objs[k].box; X0 = Math.min(X0, x); Y0 = Math.min(Y0, y); X1 = Math.max(X1, x + w); Y1 = Math.max(Y1, y + h); if (q.s >= 1) { q.full = some = true; path.addPath(objs[k].path); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); } });
  was = [X0 * P, Y0 * P, (X1 - X0) * P, (Y1 - Y0) * P]; if (some) inside(sk, path, (pal, lead) => cells(sk, [x0, y0, x1 - x0, y1 - y0], (i, x, y, b) => near1(i, x, y) ? tone(calm, pal, lead, i, x, y, b) : null));
  ill.forEach((q, k) => { if (q.s >= 1) return; const o = objs[k]; inside(sk, o.path, (pal, lead) => cells(sk, o.box, (i, x, y, b) => tone(q, pal, lead, i, x, y, b))); });
 }
 const near1 = (i, x, y) => id[i] >= 0 || (x && id[i - 1] >= 0) || (x < n - 1 && id[i + 1] >= 0) || (y && id[i - n] >= 0) || (y < m - 1 && id[i + n] >= 0) || (x && y && id[i - n - 1] >= 0) || (x < n - 1 && y && id[i - n + 1] >= 0) || (x && y < m - 1 && id[i + n - 1] >= 0) || (x < n - 1 && y < m - 1 && id[i + n + 1] >= 0);   // a letter or right beside one
 // --- movement: head and tail in cells, both on springs; size 0..1 grows on arrival and goes when the cursor leaves the hero
 let calmly = false, at = null, goal = 0, grown = 0, on = -1, before = null, H = null, T = null, raf = 0, last = 0;
 function draw() {
  if (old) { c.clearRect(...old); old = null; } if (!H || grown <= 0 || !film.done()) return;
  const w0 = n * P / R, r = Math.min(V.puddle * .7, w0 * .2) * R / P * sm(grown) * (1 + .5 * cl(Math.hypot(H[2], H[3]) / 260)), pad = r * 1.45 + 1, x0 = Math.max(0, Math.floor(Math.min(H[0], T[0]) - pad)), y0 = Math.max(0, Math.floor(Math.min(H[1], T[1]) - pad)), w = Math.min(n, Math.ceil(Math.max(H[0], T[0]) + pad)) - x0, h = Math.min(m, Math.ceil(Math.max(H[1], T[1]) + pad)) - y0; if (w <= 0 || h <= 0) return;
  const dx = T[0] - H[0], dy = T[1] - H[1], L = dx * dx + dy * dy || 1, thin = .5 * cl(Math.sqrt(dx * dx + dy * dy) / (r * .8 || 1)), low = 60 * R / P;
  // the tail is thinner the further it hangs behind: at rest head and tail are one, without a last jump in shape
  const near = (i, x, y) => { const u = cl(((x + .5 - H[0]) * dx + (y + .5 - H[1]) * dy) / L), d = oct(x + .5 - H[0] - u * dx, y + .5 - H[1] - u * dy) / (r * (1 - thin * u)); return cl((1 - d + edge[i] * .8) / .8) * cl((m - 1 - y) / low); };
  const box = [x0, y0, w, h], px = [x0 * P, y0 * P, w * P, h * P], hit = new Set(); c.save(); c.beginPath(); c.rect(...px); c.clip();
  cells(c, box, (i, x, y, b) => { const q = near(i, x, y); if (q <= b) return; if (id[i] >= 0) hit.add(id[i]); if (lit[i]) return null; const h = flow.warm(x, y); return h > .675 ? gold[0] : h > .3 ? gold[1] : pick(GROUND, .2 + .8 * flow.raw(x, y), b); });
  c.globalCompositeOperation = 'destination-out'; objs.forEach((o, k) => hit.has(k) && c.fill(o.path)); c.globalCompositeOperation = 'source-over';
  hit.forEach(k => ill.has(k) && inside(c, objs[k].path, (pal, lead) => cells(c, box, (i, x, y, b) => { const q = near(i, x, y); return q > b ? tone(ill.get(k), pal, lead, i, x, y, b, .3 * q) : null; })));
  c.restore(); old = px;
 }
 // the cursor has moved: every letter on its way since the last event is touched, however fast it was
 function touch(e) {
  if (!film.done() || !id || calmly) { before = null; on = -1; return; } const h = hero.getBoundingClientRect(), to = [(e.clientX - h.left) * R / P, (e.clientY - h.top) * R / P], a = before || to, d = [to[0] - a[0], to[1] - a[1]], l = Math.hypot(...d), steps = Math.min(400, Math.max(1, Math.ceil(l))); before = to;
  for (let s = 1; s <= steps; s++) { const x = Math.floor(a[0] + d[0] * s / steps), y = Math.floor(a[1] + d[1] * s / steps), k = x >= 0 && y >= 0 && x < n && y < m ? id[y * n + x] : -1; if (k !== on) { on = k; if (k >= 0) infect(k, x, y, l > .5 ? [d[0] / l, d[1] / l] : [0, 0]); } }
 }
 function infect(k, x, y, [dx, dy]) {
  const old = ill.get(k); if (old && (still || old.s < (old.full ? .45 : 1))) return; const o = objs[k].box, q = {x, y, dx, dy, s: still ? 1 : 0, full: !!old, fresh: true};      // one front at a time, a touched letter may start the next early
  q.far = Math.max(1, ...[0, .5, 1].flatMap(a => [0, .5, 1].map(b => way(q, o[0] + a * o[2], o[1] + b * o[3])))); ill.set(k, q); soon();
 }
 const follow = (p, to, k, d, dt) => { for (const i of [0, 1]) { p[i + 2] += ((to[i] - p[i]) * k - p[i + 2] * d) * dt; p[i] += p[i + 2] * dt; } return Math.hypot(to[0] - p[0], to[1] - p[1]) > .05 || Math.hypot(p[2], p[3]) > .4; };
 function step(now) {
  const dt = Math.min(.034, (now - (last || now - 16)) / 1000); last = now; let more = false; if (!film.done() || !id) return raf = last = 0;
  if (at) { const h = hero.getBoundingClientRect(), to = [(at[0] - h.left) * R / P, (at[1] - h.top) * R / P]; goal = +(at[2] !== 0 && !calmly && at[1] < h.bottom && at[1] > h.top); if (!H || grown <= 0) { H = [...to, 0, 0]; T = [...to, 0, 0]; }
   if (still || !V.lag) { H = [...to, 0, 0]; T = [...to, 0, 0]; } else { const f = 26 - 18 * V.lag / 100, g = f * .62; for (let i = 0; i < 4; i++) { more = follow(H, to, f * f, 1.7 * f, dt / 4); more = follow(T, H, g * g, 1.9 * g, dt / 4) || more; } if (!more) { H = [...to, 0, 0]; T = [...to, 0, 0]; } } }
  if (grown !== goal) { grown = still ? goal : goal ? Math.min(1, grown + dt / .3) : Math.max(0, grown - dt / .25); more ||= grown !== goal; }
  draw(); let grew = false; ill.forEach(q => { if (q.s < 1 || q.fresh) { q.fresh = false; q.s = Math.min(1, q.s + dt / V.spread); grew = more = true; } }); if (grew) glaze();
  raf = more ? requestAnimationFrame(step) : last = 0;
 }
 const soon = () => raf ||= requestAnimationFrame(step), move = e => { calmly = !!e.target.closest?.('.btn, .site a, .menu'); at = [e.clientX, e.clientY, 1]; touch(e); soon(); }, off = () => { before = null; on = -1; if (at) { at[2] = 0; soon(); } };
 addEventListener('pointermove', e => e.pointerType !== 'touch' && move(e), {passive: true}); addEventListener('scroll', soon, {passive: true}); document.documentElement.addEventListener('pointerleave', off);
 hero.addEventListener('pointerdown', e => e.pointerType !== 'touch' && move(e), {passive: true});                          // letters are a toy for the cursor, a finger only wants to scroll here
 // without a cursor the signals open the letters: where one runs through a word, the front starts in that letter at that very cell, as if the cursor had touched it there (Vadim, comment 240)
 const small = matchMedia('(max-width: 1000px), (hover: none)');
 const crossed = () => { if (!small.matches || still || !id || objs.length === ill.size) return; objs.forEach((o, k) => { if (ill.has(k)) return; const [x0, y0, w, h] = o.box; for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const i = y * n + x; if (id[i] === k && lit[i] && flow.warm(x, y) > .3) return infect(k, x, y, [0, 0]); } }); };
 flow.moved = () => { if (!film.done()) return; crossed(); if (![...ill.values()].some(q => q.s < 1)) glaze(); if (!raf && grown > 0) draw(); };                // the ground moved on, letters and puddle go with it
 let ready = false; const idly = f => window.requestIdleCallback ? requestIdleCallback(f, {timeout: 1000}) : setTimeout(f, 200), stand = () => idly(() => { if (film.done()) { size(); soon(); } });
 film.on(() => { const d = film.done(); if (d) stand(); else if (ready) { ill.clear(); on = -1; sk.clearRect(0, 0, skin.width, skin.height); c.clearRect(0, 0, cv.width, cv.height); old = null; } ready = d; }); if (film.done()) { stand(); ready = true; }
})();
