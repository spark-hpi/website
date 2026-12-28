/* "Partner with us": a light blue plate with the label and, at its right end, a square that runs into the deeper blues through the dither,
   with a pixel arrow on it. Touched by cursor, keyboard or finger, a dithered front starts at that point and uncovers a small circuit on the
   same pixel cells: a trace above and one below the words run from the left edge into pads at the arrow square. Then a signal runs along each,
   side by side, both reach their pads in the same instant and short them: an arc jumps from pad to pad and the square flashes; after a calm
   interval again. Leaving, a second front wipes the circuit from
   where the cursor went. The button is moved onto whole screen pixels and its canvas has exactly one pixel per screen pixel, otherwise the
   cells blur. Frames run only while a front, a signal or the light in the square is under way. */
document.querySelectorAll('.btn.fill').forEach(b => {
 const cv = document.createElement('canvas'), x = cv.getContext('2d'), grid = document.createElement('canvas'), g = grid.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches; cv.setAttribute('aria-hidden', 'true'); b.append(cv);
 const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), PALE = rgb('#c4d8ff'), DEEP = ['#1a2f63', '#25458c', '#4f7fe0'].map(rgb), EDGE = rgb('#ffffff');
 const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16), cl = v => v < 0 ? 0 : v > 1 ? 1 : v;
 const quick = b.closest('.page') ? 1.25 : 1;                               // on the subpages a quarter faster than in the hero of Home (Vadim, comment 235)
 const SPEED = 110 * quick, RISE = .12 / quick, SIGNAL = 70 * quick, HEAD = 5, TAIL = 11;           // front and signal in cells/s, a cell's way in s, signal in cells
 const LEAD = .15 / quick, ARC = .24, GLOW = .7, PERIOD = 2600;                      // start of the signals, the arc and the light in s, one round in ms
 let R = 1, P = 6, n = 0, m = 0, box = 0, rest, fill, way, board, traces = [], clock = -1, glow = 0, beat = 0, im, on = false, into = [0, 0, 0], out = [0, 0, 0], raf = 0, last = 0, timer = 0;
 function paint() {
  const D = im.data, e = n - box, lit = []; glow = 0;
  // the signals: dark on the plate. late: seconds since both arrived. The light strikes, breaks off for a blink and strikes again, as a short does.
  const late = clock >= 0 ? clock - arrival() : -1; if (late >= 0) glow = late < .05 ? 1 : late < .09 ? .15 : cl(1 - (late - .09) / (GLOW - .09));
  if (clock >= 0) traces.forEach((t, k) => { const h = Math.floor((clock - LEAD) * SIGNAL);
   // the head is two cells thick, towards the edge of the button, the tail one and broken
   for (let q = 0; q < TAIL; q++) { const c = h >= q && t[h - q]; if (!c || (q >= HEAD && !(q % 2))) continue; const [i, j] = c, col = i >= e ? EDGE : DEEP[q < HEAD ? 0 : 1]; lit[j * n + i] = col; if (q < HEAD) lit[(k ? j + 1 : j - 1) * n + i] = col; } });
  // the arc: a jagged dark line in white from pad to pad, another one every 40 ms
  if (late >= 0 && late < ARC && !(late >= .05 && late < .09)) { const top = traces[0].at(-1)[1], end = traces[1].at(-1)[1], id = Math.floor(late / .04); let c = e - 2;
   for (let j = top; j <= end; j++) { const v = Math.sin((j + 1) * 12.9898 + id * 78.233) * 43758.5453, u = v - Math.floor(v); if (j > top && j < end) c = Math.max(e - 4, Math.min(e - 2, c + (u < .4 ? -1 : u > .6 ? 1 : 0))); else c = e - 2; for (const i of [c - 1, c + 1]) lit[j * n + i] ||= EDGE; lit[j * n + c] = DEEP[0]; } }
  for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < n; i++, k++) {
   const d = B[(j & 3) * 4 + (i & 3)], f = fill[k]; let c = rest[k];
   if (f > d) c = f < .75 ? EDGE : i >= e && glow > d && board[k] === DEEP[1] ? EDGE : lit[k] || board[k];
   D.set(c, k * 4); D[k * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0); x.imageSmoothingEnabled = false; x.drawImage(grid, 0, 0, n * P, m * P); arrow();
 }
 // the arrow on half cells, like the small type of the opening, exactly in the middle of its square
 function arrow() {
  const q = P / 2, W = 9, H = 9, cx = (n - box / 2) * P, x0 = Math.round(cx - W * q / 2), y0 = Math.round((m * P - H * q) / 2);
  x.fillStyle = glow > .4 ? V.bg : '#ffffff'; const dot = (i, j) => x.fillRect(x0 + i * q, y0 + j * q, q, q);
  for (let i = 0; i < W - 1; i++) { dot(i, 4); }
  for (let k = 0; k < 5; k++) for (const j of [k, 8 - k]) { dot(k + 3, j); dot(k + 4, j); }
 }
 function ground() {
  const blue = rgb(V.blue);
  for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < n; i++, k++) {
   const t = (j + .5) / m;
   rest[k] = i < n - box ? blue : DITHER.on((t - .5) / .55, i, j) ? DEEP[1] : DITHER.on(t / .5, i, j) ? DEEP[2] : blue;
  }
 }
 // the circuit: a trace above and one below the words, level or at 45 degrees, each ending in a ring on the edge of the arrow square.
 // A trace runs from left to right, one cell per column, so a signal simply walks along it.
 function route() {
  const e = n - box, a = Math.round(e * .4), c = Math.round(e * .22), end = e - 5;
  traces = [[[0, 1], [a, 1], [a + 1, 2], [end, 2], [end + 1, 3], [e - 3, 3]], [[0, m - 2], [c, m - 2], [c + 1, m - 3], [end, m - 3], [end + 1, m - 4], [e - 3, m - 4]]]
   .map(pts => { const cells = [pts[0]]; for (const [u, v] of pts.slice(1)) { let [i, j] = cells.at(-1); while (i < u) cells.push([++i, j += Math.sign(v - j)]); } return cells; });
  const put = (i, j, c) => { if (i >= 0 && j >= 0 && i < n && j < m) board[j * n + i] = c; };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) put(i, j, i < e ? PALE : DEEP[1]);
  for (const t of traces) { for (const [i, j] of t) put(i, j, DEEP[2]); const [i, j] = t.at(-1);
   for (let y = -1; y < 2; y++) for (let x = 0; x < 3; x++) if (x !== 1 || y) put(i + x, j + y, DEEP[2]); else put(i + x, j, i + x < e ? PALE : DEEP[1]); }
 }
 const arrival = () => LEAD + traces[0].length / SIGNAL;                      // both traces have one cell per column and end in the same one
 function round() { clock = 0; raf ||= requestAnimationFrame(frame); }
 function fit() {
  R = devicePixelRatio || 1; P = Math.max(1, Math.round(V.cell * R)); for (const k of ['translate', 'width', 'height']) b.style[k] = ''; const r = b.getBoundingClientRect();
  n = Math.ceil(r.width * R / P - .01); m = Math.round(r.height * R / P); const w = n * P, high = m * P, y = r.top + scrollY, left = r.left + scrollX; box = m;
  Object.assign(b.style, {width: w / R + 'px', height: high / R + 'px', translate: `${Math.round(left * R) / R - left}px ${Math.round(y * R) / R - y}px`}); cv.width = w; cv.height = high; cv.style.width = w / R + 'px'; cv.style.height = high / R + 'px'; grid.width = n; grid.height = m;
  im = g.createImageData(n, m); rest = Array(n * m); board = Array(n * m); fill = new Float32Array(n * m); way = new Float32Array(n * m); clock = -1; ground(); route();
  for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < n; i++, k++) way[k] = 3 * (((Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1 + 1) % 1);
  if (on) fill.fill(1); paint();
 }
 function frame(now) {
  const dt = Math.min(.05, (now - (last || now - 16)) / 1000); last = now; const front = on ? into : out; front[2] += SPEED * dt; let left = false, moving = false;
  for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < n; i++, k++) {
   if (fill[k] !== +on) { if (Math.hypot(i + .5 - front[0], j + .5 - front[1]) + way[k] < front[2]) fill[k] = cl(fill[k] + (on ? dt : -dt) / RISE); moving = true; } if (fill[k]) left = true;
  }
  if (clock >= 0) { clock += dt; if (!on && !left) clock = -1; else if (clock > arrival() + GLOW) { if (on) beat = setTimeout(round, PERIOD - clock * 1000); clock = -1; } }
  paint(); raf = clock >= 0 || (moving && (on || left)) ? requestAnimationFrame(frame) : last = 0;
 }
 // where the event happened, in cells; without one (keyboard) the left end
 const spot = e => { if (!e || e.clientX === undefined) return [0, m / 2, 0]; const r = b.getBoundingClientRect(); return [Math.max(0, Math.min(n, (e.clientX - r.left) * R / P)), Math.max(0, Math.min(m, (e.clientY - r.top) * R / P)), 0]; };     // on the button even if the cursor jumped far
 function to(yes, e) {
  clearTimeout(timer); if (on === yes) return; clearTimeout(beat); on = yes; const s = spot(e);
  if (yes) { into = s; if (!still) clock = 0; } else out = s;
  if (still) { fill.fill(+yes); paint(); } else raf ||= requestAnimationFrame(frame);
 }
 b.addEventListener('pointerenter', e => e.pointerType !== 'touch' && to(true, e)); b.addEventListener('pointerleave', e => e.pointerType !== 'touch' && !b.matches(':focus-visible') && to(false, e));
 b.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; to(true, e); timer = setTimeout(() => to(false, e), 1400); });
 b.addEventListener('focus', () => b.matches(':focus-visible') && to(true)); b.addEventListener('blur', () => to(false));
 fit(); addEventListener('resize', fit); document.fonts.ready.then(fit);
});
