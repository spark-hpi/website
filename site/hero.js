/* First screen. A Spark far larger than the screen has its centre near the upper right corner: its curves cut across and the light area is the
   ground, a real circuit board (flow.js). The letters come from left to right, the Spark grows out of its corner at the upper right towards them, both in
   one dither: same pixels, same light in front, start and end in the same moment (Vadim, 28.12.). draw(t) is the whole opening on one canvas, so it can be scrubbed. ?t=1.2 freezes at 1.2 s.
   Afterwards the canvas is empty: .field is the ground, over it the letters are the SVGs. */
(() => {
 const hero = document.querySelector('.hero'), cv = hero.querySelector('.ink'), type = [...hero.querySelectorAll('.word, .sub svg')], root = document.documentElement, q = new URLSearchParams(location.search);
 const d = document.querySelector('.mark path').getAttribute('d'), solid = type.map(s => s.querySelector('path')), glyphs = solid.map(p => new Path2D(p.getAttribute('d'))), c = cv.getContext('2d');
 const field = document.createElement('div'); field.className = 'field'; field.setAttribute('aria-hidden', 'true'); field.append(flow.cv); cv.before(field);
 // the lines of type taken apart: pieces of outline that touch are one letter (tested as pixels, 1400 across the line)
 const letterPaths = () => type.map((svg, n) => { const v = svg.viewBox.baseVal, k = 1400 / v.width, cv = Object.assign(document.createElement('canvas'), {width: 1404, height: Math.ceil(v.height * k) + 4}), x = cv.getContext('2d', {willReadFrequently: true}), q = solid[n].cloneNode(), all = []; solid[n].after(q);
  const touch = (a, b) => { const l = Math.max(a.l, b.l) - 2 / k, r = Math.min(a.r, b.r) + 2 / k; if (l >= r) return false; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'copy'; x.fillStyle = '#000'; x.setTransform(k, 0, 0, k, 2 - v.x * k, 2 - v.y * k); x.lineWidth = 1.5 / k; x.fill(a.p); x.globalCompositeOperation = 'source-over'; x.stroke(a.p); x.globalCompositeOperation = 'destination-in'; x.fill(b.p);
   return x.getImageData(Math.floor((l - v.x) * k), 0, Math.ceil((r - l) * k) + 4, cv.height).data.some((c, i) => i % 4 === 3 && c > 60); };
  for (const d of solid[n].getAttribute('d').split(/(?=M)/)) { q.setAttribute('d', d); const b = q.getBBox(); let o = {d, p: new Path2D(d), l: b.x, r: b.x + b.width}; for (const e of all.filter(e => touch(e, o))) { all.splice(all.indexOf(e), 1); o = {d: e.d + o.d, l: Math.min(e.l, o.l), r: Math.max(e.r, o.r)}; o.p = new Path2D(o.d); } all.push(o); }
  q.remove(); return all.map(o => o.p); });
 // the ground's pixel: half on phones, where 6 px leave only a few traces across
 window.heroCell = () => innerWidth < 700 ? V.cell / 3 : innerWidth <= 1000 ? V.cell / 2 : V.cell;
 // the grid of signals, letters and puddle: finer than the letters' own pixels
 window.groundCell = () => Math.min(heroCell(), V.cell / 2);
 let LETTERS = null;
 let R = 1, W = 0, H = 0, cx = 0, cy = 0, k = 1, P = 6, star, cells = [0, 0], at0 = [], rows = [], front; const mk = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});
 const size = () => {
  root.style.setProperty('--blue', V.blue); root.style.setProperty('--bg', V.bg); R = Math.min(3, devicePixelRatio || 1); P = Math.max(1, Math.round(groundCell() * R));
  const h = hero.getBoundingClientRect(); W = h.width;
  // the lowest spike runs on past the first screen, down to its very tip: beside the Maker Night logo on wide pages, on narrow ones it runs in behind the photos
  const high = h.height + (parseFloat(getComputedStyle(hero).getPropertyValue('--lift')) || 0);
  const wide = matchMedia('(min-width:1001px), (orientation:landscape) and (max-height:500px)').matches, y = wide ? V.y : 30, s = wide ? V.size : (high + 30 - y * W / 100) / (501.5 / 869) / W * 100; cx = (wide ? V.x : 94) * W / 100; cy = y * W / 100; k = s / 100 * W / 869; if (!wide) { k = Math.min(k, (cx - 12) / 434.5); cy = high + 30 - 501.5 * k; }     // upright the left spike ends on the page, the Spark hangs from its lowest one
  H = Math.max(h.height, cy + 501.5 * k); field.style.height = H + 'px';
  cv.width = Math.round(W * R); cv.height = Math.ceil(H * R); cv.style.width = cv.width / R + 'px'; cv.style.height = cv.height / R + 'px';     // exactly one canvas pixel per screen pixel, a stretched canvas is a blurred one
  const path = f => { let i = 0; return d.replace(/-?\d*\.?\d+/g, v => ((i++ % 2 ? cy + (v - 501.5) * k : cx + (v - 434.5) * k) * f).toFixed(2) + ' '); }; const text = path(R); star = Object.assign(new Path2D(text), {text});
  cells = [Math.ceil(cv.width / P), Math.ceil(cv.height / P)];  flow.size(...cells, P, star, cx * R, cy * R, 501.5 * k * R); flow.cv.style.width = cells[0] * P / R + 'px'; flow.cv.style.height = cells[1] * P / R + 'px';
  at0 = type.map(s => { const b = s.getBoundingClientRect(), v = s.viewBox.baseVal; return [b.left - h.left, b.top - h.top, b.width / v.width, v.x, v.y, b.height]; });
  rows = at0.map(grid); front = null;
 };
 // Each line of type has its own grid of whole cells: a cell belongs to a letter or it does not, so the edge has no cut-off crumbs.
 // THE MAKER CLUB is small, it gets half the pixel size. Where the edge has passed, the true letter shows.
 const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
 function grid([l, t, k, vx, vy, high], i) {
  const px = Math.max(1, Math.round(heroCell() * (i ? .5 : 1) * R)), y0 = Math.floor((t * R / px - 1) / 4) * 4, cols = Math.ceil(cv.width / px), n = Math.ceil((t + high) * R / px) + 1 - y0, Q = 4, big = mk(cols * Q, n * Q), g = big.getContext('2d', {willReadFrequently: true});
  g.setTransform(k * R * Q / px, 0, 0, k * R * Q / px, (l - vx * k) * R * Q / px, ((t - vy * k) * R / px - y0) * Q); g.fill(glyphs[i]);
  const d = g.getImageData(0, 0, cols * Q, n * Q).data, inside = new Uint8Array(cols * n); for (let y = 0; y < n * Q; y++) for (let x = 0; x < cols * Q; x++) if (d[(y * cols * Q + x) * 4 + 3] > 127) inside[(y / Q | 0) * cols + (x / Q | 0)]++;
  for (let j = 0; j < inside.length; j++) inside[j] = inside[j] >= Q * Q / 2;
  return {px, y0, cols, n, inside, way: null, pix: mk(cols, n), mask: mk(cols, n), type: mk(cv.width, n * px)};
 }
 // where every cell lies on the way of the two edges: one map for SPARK and, in half pixels, THE MAKER CLUB, and one for the board, which ends at its furthest tip.
 // The pattern repeats every 4 cells, so all grids start on a multiple of 4
 function sweep() {
  const px = rows[0].px, cols = Math.ceil(cv.width / px), n = Math.ceil(cv.height / px), way = DITHER.way(cols, n), own = `${cols} ${n} ${V.angle} ${V.shape} ${V.rough}`; if (front?.own === own) return front;
  rows.forEach(r => { const f = r.px / px; r.way = new Float32Array(r.cols * r.n); for (let j = 0, k = 0; j < r.n; j++) { const y = Math.max(0, Math.min(n - 1, Math.floor((j + r.y0) * f))) * cols; for (let i = 0; i < r.cols; i++, k++) r.way[k] = way[y + Math.min(cols - 1, Math.floor(i * f))]; } });
  const board = DITHER.way(cols, n, [cx * R / cv.width, Math.max(0, cy * R / cv.height)], {shape: 'From the Spark', angle: 0}).slice(), s = mk(cols, n), g = s.getContext('2d', {willReadFrequently: true}); g.scale(1 / px, 1 / px); g.fill(star);
  const inside = g.getImageData(0, 0, cols, n).data, seen = Math.min(n, Math.ceil(innerHeight * R / px)); let far = .01; for (let k = 0; k < cols * seen; k++) if (inside[k * 4 + 3] > 127 && board[k] > far) far = board[k]; for (let k = 0; k < board.length; k++) board[k] = Math.min(1, board[k] / far);
  return front = {own, px, cols, n, board};
 }
 function letters(c, set, w, colour) {
  const blue = rgb(colour), first = rgb(flow.signal()[0]); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false;
  set.forEach((r, i) => {
   const {px, y0, cols, n, inside, pix, mask, type} = r, st = DITHER.cells(w, cols, n, [.5, .5], 0, {settled: true, way: r.way}), a = pix.getContext('2d'), b = mask.getContext('2d'), A = a.createImageData(cols, n), B = b.createImageData(cols, n);
   st.forEach((s, k) => { if (s === 3) B.data[k * 4 + 3] = 255; else if (s && inside[k]) { A.data.set(s === 1 ? first : blue, k * 4); A.data[k * 4 + 3] = 255; } }); a.putImageData(A, 0, 0); b.putImageData(B, 0, 0);
   const [l, t, k, vx, vy] = at0[i], g = type.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.imageSmoothingEnabled = false; g.drawImage(mask, 0, 0, cols * px, n * px);
   g.globalCompositeOperation = 'source-in'; g.setTransform(k * R, 0, 0, k * R, (l - vx * k) * R, (t - vy * k) * R - y0 * px); g.fillStyle = colour; g.fill(glyphs[i]);
   c.drawImage(type, 0, y0 * px); c.drawImage(pix, 0, y0 * px, cols * px, n * px); });
  c.restore();
 }
 function draw(t) {
  const w = DITHER.glide((t - V.inkAt) / V.ink), done = w >= 1;
  solid.forEach(p => p.style.fillOpacity = +done); field.hidden = !done; c.clearRect(0, 0, cv.width, cv.height); flow.run(done);
  if (done) return;
  if (w <= 0) return; const {px, cols, n, board} = sweep();
  flow.paint({px, cols, n, st: DITHER.cells(w, cols, n, [.5, .5], 0, {way: board})}); c.imageSmoothingEnabled = false; c.drawImage(flow.cv, 0, 0, cells[0] * P, cells[1] * P); letters(c, rows, w, V.blue);
 }
 window.heroEnd = () => V.inkAt + V.ink;
 let raf = 0, t0 = 0, now = 0; const listeners = [];
 const at = t => { now = t; draw(t); listeners.forEach(f => f(t)); };
 const tick = n => { t0 ||= n; const t = (n - t0) / 1000; at(Math.min(t, heroEnd())); raf = t < heroEnd() ? requestAnimationFrame(tick) : 0; };
 window.film = {at: t => { cancelAnimationFrame(raf); raf = 0; at(t); }, play: () => { cancelAnimationFrame(raf); t0 = 0; raf = requestAnimationFrame(tick); }, resize: () => { size(); at(now); }, on: f => listeners.push(f), done: () => now >= heroEnd(),
  // for puddle.js, in screen pixels: every letter on its own, the Spark last
  parts: () => [...at0.flatMap(([l, t, z, vx, vy], i) => (LETTERS ||= letterPaths())[i].map(p => { const o = new Path2D(); o.addPath(p, new DOMMatrix([z * R, 0, 0, z * R, (l - vx * z) * R, (t - vy * z) * R])); return {path: o}; })), {path: star}]};
 const frozen = q.has('t') ? +q.get('t') : matchMedia('(prefers-reduced-motion: reduce)').matches ? 99 : null;
 size(); addEventListener('resize', film.resize); 
 // the board has to be there when the edge runs over it, but nobody waits long for it
 if (frozen !== null) film.at(frozen); else { film.at(0); Promise.race([flow.ready, new Promise(ok => setTimeout(ok, 900))]).then(() => { sweep(); flow.warmUp(); setTimeout(film.play, 30); }); }
})();
