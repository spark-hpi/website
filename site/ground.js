/* Dithered ground (Bayer 4x4, whole cells): one light for the whole page, nothing runs by itself, scrolling moves it to the right.
   Behind the photo strip it is middle blue from the upper left. Into and out of the light blue section the colours dissolve into each other, further on the side of the light. */
window.ground = (() => {
 const still = matchMedia('(prefers-reduced-motion: reduce)').matches, all = [];
 let raf = 0;
 const ink = c => new Uint32Array(new Uint8Array([...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), 255]).buffer)[0];
 const clamp = v => Math.max(0, Math.min(1, v)), at = (v, i, j) => DITHER.on(v, i, j);
 const way = v => still ? .5 : clamp(v);
 // how much a column lies past the light: 0 left of it, 1 far to the right. No shapes that open from a middle.
 const past = (i, cx, cols) => { const u = clamp((i - cx) / (.55 * cols)); return u * u * (3 - 2 * u); };
 const cell = W => { const r = devicePixelRatio || 1; return Math.max(1, Math.round((W < 700 ? V.cell * 2 / 3 : V.cell) * r)) / r; };
 // a canvas with one pixel per cell; draw() is skipped while its picture would stay the same
 function grid(cv) {
  const x = cv.getContext('2d'); let im, out, last;
  return {cols: 0, rows: 0, fit(cols, rows, px) { cols = Math.max(1, cols || 1); rows = Math.max(1, rows || 1); this.cols = cv.width = cols; this.rows = cv.height = rows; cv.style.width = cols * px + 'px'; cv.style.height = rows * px + 'px'; im = x.createImageData(cols, rows); out = new Uint32Array(im.data.buffer); last = null; },
   draw(key, colour) { if (!im || (key += '') === last) return; last = key; for (let j = 0, k = 0; j < this.rows; j++) for (let i = 0; i < this.cols; i++, k++) out[k] = colour(i, j); x.putImageData(im, 0, 0); }};
 }
 // a place: size() on layout changes, draw(rect of el) while el is on screen
 const add = p => { all.push(p); new ResizeObserver(() => { p.size(); p.draw(p.el.getBoundingClientRect()); }).observe(p.watch || p.el); };
 const frame = () => { raf = 0; for (const p of all) { const b = p.el.getBoundingClientRect(); if (b.height && b.top < innerHeight && b.bottom > 0) p.draw(b); } };
 const soon = () => { raf ||= requestAnimationFrame(frame); };
 addEventListener('scroll', soon, {passive: true}); addEventListener('resize', soon);

 /* photo strip */
 const film = document.querySelector('.film');
 if (film) {
 const strip = film.querySelector('.strip'), g = grid(film.querySelector('canvas'));
 let pad = 0; strip.addEventListener('scroll', soon, {passive: true});
 add({el: film, size() { const W = film.clientWidth, px = cell(W); pad = parseFloat(getComputedStyle(film).paddingTop) / px; g.fit(Math.ceil(W / px), Math.floor(film.clientHeight / px), px); },
  draw(b) {
   const side = .5 - .5 * Math.cos(2 * Math.PI * strip.scrollLeft / (strip.loop || Infinity)), cx = g.cols * (-.04 + V.sGo / 100 * (way((innerHeight - b.top) / (innerHeight + b.height)) - .5 + side)), cy = -1.1 * pad, R = Math.hypot(g.cols, g.rows - cy) * V.sWide / 100, A = ink(V.bg), B = ink(V.sMid);
   g.draw([Math.round(cx * 4), V.sWide, A, B, V.pattern], (i, j) => { const u = Math.hypot(i - cx, j - cy) / R; return at(u < .55 ? .94 - 1.35 * u : Math.max(0, .1975 - .439 * (u - .55)), i, j) ? B : A; });
  }});
 }

 /* borders of the light blue section: dark, middle blue, light blue. 'in' lies across its upper edge, 'out' under its buttons and over the next padding. */
 const ways = document.querySelector('.ways'), next = ways && (ways.nextElementSibling || document.querySelector('footer'));
 if (ways) for (const dir of ['in', 'out']) {
  const level = dir === 'out' && !!ways.querySelector('form');                                 // under a form the border lies straight and still: people stay there to write (Vadim, comment 244)
  const cv = document.createElement('canvas'), h = grid(cv); cv.className = 'seam'; cv.setAttribute('aria-hidden', 'true'); ways.append(cv);
  add({el: cv, watch: ways, size() {
    const s = getComputedStyle(ways), px = cell(ways.clientWidth), k = V.gTall / 100;
    // into the section: starts well below the photos and ends before the heading
    const above = dir === 'in' ? parseFloat(s.marginTop) * .42 * k : Math.max(0, parseFloat(s.paddingBottom) - 16), below = dir === 'in' ? parseFloat(s.paddingTop) * .6 * k : parseFloat(getComputedStyle(next).paddingTop) * .8 * k;
    h.fit(Math.ceil(ways.clientWidth / px), Math.ceil((above + below) / px), px);
    cv.style.top = (dir === 'in' ? -above : ways.clientHeight - above) + 'px';
   },
   draw(b) {
    const cx = h.cols * (.25 + V.sGo / 40 * (way((innerHeight - b.top) / (innerHeight + b.height)) - .5)), c = [ink(V.bg), ink(V.sMid), ink(V.blue)];
    h.draw([Math.round(cx), c, V.pattern], (i, j) => {
     const t = h.rows > 1 ? j / (h.rows - 1) : 1, v = 2 * clamp(((dir === 'in' ? t : 1 - t) - .5 * (level ? .6 : past(i, cx, h.cols))) / .5), n = v < 1 ? 0 : 1;
     return c[at(v - n, i, j) ? n + 1 : n];
    });
   }});
 }
 // do the pixels of a canvas come back about right? Some browsers scramble them against tracking; a difference nobody sees does no harm here (exactly right: DITHER.reads)
 const sees = (() => { const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d', {willReadFrequently: true}); x.fillStyle = '#285078'; x.fillRect(0, 0, 8, 8); return x.getImageData(0, 0, 8, 8).data.every((v, i) => Math.abs(v - [40, 80, 120, 255][i % 4]) < 5); })();
 return {add, sees, grid, ink, past, way, at, paint() { for (const p of all) { p.size(); p.draw(p.el.getBoundingClientRect()); } }};
})();
