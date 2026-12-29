/* The tube monitor of spark-sim (#216). At rest a drawing (builds.js) with the two robots as dim line-coloured pixels on the glass; on hover,
   focus or, without a mouse, in the middle of the screen the tube switches on and they push each other in the ring, 10 pictures a second.
   The glass lies in an isometric view that only shears it up and down, so the picture is built of whole device pixels: a logical pixel is n x n
   of them and each logical column sits a whole number of pixels higher than the one before. Sprites: the approved ones of kart/, cut by
   tools/crt_model.py, never scaled; colours as in the game (kart/draw.js). */
(() => {
 const svg = document.querySelector('[data-draw=crt]'); if (!svg) return;
 const {screen: [tl, tr, bl], glass, bots} = DRAWINGS.crt, a = svg.closest('a'), cv = a.appendChild(document.createElement('canvas')), g = cv.getContext('2d'), art = document.createElement('canvas'), ag = art.getContext('2d');
 const still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('t'), slope = (tr[1] - tl[1]) / (tr[0] - tl[0]);
 cv.className = 'crt'; cv.setAttribute('aria-hidden', 'true');
 const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (x, y, t) => x.map((v, i) => Math.round(v + (rgb(y)[i] - v) * t));
 const TONE = ['#070b18', '#1b2747', '#354a80', '#6285cc', '#b0caf8', '#ffffff', '#ffffff', '#b0caf8'].map(rgb);       // indexes 1..8 of a sprite, 9..14 = the team
 const TEAM = ['#ff8f1f', '#ff4fd8'].map(c => [...TONE, ...[['#070b18', .82], ['#0c1327', .7], ['#0c1327', .48], ['#0c1327', .2], [c, 0], ['#ffffff', .55]].map(([d, t]) => mix(rgb(c), d, t))]);
 const REST = ['#070b18', '#14203f', '#22345f', '#4a68ad', '#85b3ff', '#c4d8ff', '#c4d8ff', '#85b3ff', '#0f1830', '#152242', '#1c2d57', '#294078', '#36539a', '#5f83cc'].map(rgb);   // the same picture in the blues of the drawing, while the tube is off
 let n = 1, s = 1, W = 0, H = 0, LW = 0, LH = 0, path, top, size, px, line = [133, 179, 255];
 const wide = i => bots[i][0][0][2][0].length + bots[i][1][0][2][0].length;                              // both robots side by side
 // ---- where the glass is: canvas on the device pixel grid over it
 const fit = () => { const m = svg.getScreenCTM(), d = devicePixelRatio, box = a.getBoundingClientRect(); if (!m || !box.width) return;
  s = m.a * d; W = (tr[0] - tl[0]) * s; H = (bl[1] - tl[1]) * s; n = Math.max(1, Math.round(W / 96)); LW = Math.ceil(W / n); LH = Math.ceil(H / n); top = Math.ceil(-slope * W);
  cv.width = LW * n; cv.height = LH * n + top; art.width = LW; art.height = LH * n;
  const snap = (v, o) => Math.round((v + o) * d) / d - o, x = snap(m.e + tl[0] * m.a, scrollX), y = snap(m.f + tr[1] * m.d, scrollY);
  Object.assign(cv.style, {left: x - box.left + 'px', top: y - box.top + 'px', width: cv.width / d + 'px', height: cv.height / d + 'px'});
  path = new Path2D(); path.addPath(new Path2D(glass), new DOMMatrix([s, 0, 0, s, -tl[0] * s, -tr[1] * s]));
  size = [4, 5, 6].find(i => wide(i) <= LW * 1.3) || 6;
  line = (getComputedStyle(a).getPropertyValue('--blue').trim().match(/^#\w{6}$/) || ['#85b3ff']).map(rgb)[0]; draw(); };
 // ---- one picture in logical pixels
 const set = (x, y, c, al = 255) => { if (x >= 0 && x < LW && y >= 0 && y < LH) for (let j = 0; j < n; j++) { const i = ((y * n + j) * LW + x) * 4, k = !on && !p || j < n - 1 || n < 2 ? 1 : .86;   // the last row of each pixel darker: scan lines
   px[i] = c[0] * k; px[i + 1] = c[1] * k; px[i + 2] = c[2] * k; px[i + 3] = al; } };
 const scene = (t, lit) => { const img = ag.createImageData(LW, LH * n); px = img.data;
  // one round in 3.4 s: they stand apart, drive at each other, clash, push to and fro, back off
  const cx = LW / 2, cy = Math.round(LH * .58), rx = LW * .68, ry = rx * .46, T = 3.4, calm = still || !lit, u = calm ? .3 : t % T / T, ease = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
  const apart = calm ? 0 : u < .22 ? 1 - (u / .22) ** 2 : ease((u - .84) / .16), push = calm ? 0 : ease((u - .24) / .12) - 2 * ease((u - .42) / .16) + ease((u - .68) / .16), hit = !calm && u > .22 && u < .84;
  const gap = Math.round(apart * LW * .16), o = Math.round(push * LW * .08 + (hit ? Math.sin(t * 31) * .5 : 0)), f = calm ? 0 : Math.round(t * 10);
  const oval = (x, y, r) => ((x + .5 - cx) / (rx - r)) ** 2 + ((y + .5 - cy) / (ry - r * .5)) ** 2;
  for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) { const in0 = oval(x, y, 0) <= 1, rim = in0 && oval(x, y, 2) > 1;
   if (lit) set(x, y, rim ? [196, 216, 255] : in0 ? [27, 45, 92] : oval(x, y - 3, 0) <= 1 ? [53, 74, 128] : [13, 22, 48]); else if (rim) set(x, y, line, 110); }
  bots[size].forEach((bot, b) => { const [, py, rows] = bot[f & 1], w = rows[0].length, x0 = Math.round(cx + o + (b ? gap - 1 : 1 - w - gap)), y0 = cy - py + 4 - (hit && push * (b ? -1 : 1) < -.3 ? f & 1 : 0);
   rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== 'a') set(x0 + x, y0 + y, (lit ? TEAM[b] : REST)[ch.charCodeAt(0) - 98]); })); });
  if (lit && hit) for (let i = 0; i < 7; i++) { const r = Math.sin((f + 1) * 91.7 + i * 47.3) * 1e4, q = r - Math.floor(r); set(Math.round(cx + o + (q - .5) * 14), Math.round(cy - 4 - (q * 13 % 1) * 16), i & 1 ? [255, 255, 255] : [255, 176, 103]); }
  ag.putImageData(img, 0, 0); };
 // ---- on the glass: p = how far the tube is switched on. First a short bright line grows, then it opens into the picture
 let p = 0, on = false, seen = true, raf = 0, last = 0, from = 0, shown = -1;
 const draw = () => { if (!path) return; const lit = p > 0; scene(Math.max(0, last - (from ?? last)) / 1000, lit);
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.save(); g.clip(path); g.imageSmoothingEnabled = false;
  const grow = Math.min(1, p / .4), open = Math.max(0, (p - .4) / .6), mid = LH >> 1, half = Math.round(open * open * (3 - 2 * open) * (mid + 1));
  for (let c = 0; c < LW; c++) { const x = c * n, y = Math.round(-slope * (W - x)); if (!lit || p === 1) { g.drawImage(art, c, 0, 1, LH * n, x, y, n, LH * n); continue; }
   if (Math.abs(c + .5 - LW / 2) > grow * LW / 2) continue; const y0 = Math.max(0, mid - half), h = Math.min(LH, mid + half + 1) - y0;
   g.drawImage(art, c, y0 * n, 1, h * n, x, y + y0 * n, n, h * n); g.fillStyle = half ? '#c4d8ff' : '#fff'; g.fillRect(x, y + y0 * n, n, n); half && g.fillRect(x, y + (y0 + h - 1) * n, n, n); }
  g.globalCompositeOperation = 'destination-out'; g.lineWidth = 1.3 * devicePixelRatio; g.stroke(path); g.restore(); };       // leave the line round the glass whole
 // the round starts with the first frame, on the clock of the frames: performance.now() can run ahead of it (after the comment mode of the review), and before zero the robots drove through each other (Vadim, comment 266)
 const tick = t => { from ??= t; const dt = Math.min(50, t - (last || t)), goal = on ? 1 : 0;
  if (p !== goal) { p = on ? Math.min(1, p + dt / 360) : Math.max(0, p - dt / 240); last = t; draw(); shown = -1; }
  else { const k = Math.floor((t - from) / 100); last = t; if (k !== shown) { shown = k; draw(); } }
  raf = seen && (on || p > 0) ? requestAnimationFrame(tick) : (last = 0); };
 const to = v => { if (v === on) return; on = v; v && cv.classList.add('in'); if (still) { p = +v; return draw(); } if (v && !p) from = null; raf ||= requestAnimationFrame(tick); };
 a.addEventListener('pointerenter', e => e.pointerType === 'mouse' && to(true)); a.addEventListener('pointerleave', () => to(false));
 a.addEventListener('focusin', e => e.target.matches(':focus-visible') && to(true)); a.addEventListener('focusout', () => to(false));
 if (matchMedia('(hover: none)').matches && !still) new IntersectionObserver(es => to(es.at(-1).isIntersecting), {rootMargin: '-38% 0px -38% 0px'}).observe(svg);
 new IntersectionObserver(es => { seen = es.at(-1).isIntersecting; if (!seen) { cancelAnimationFrame(raf); raf = last = p = 0; on = false; draw(); } }).observe(svg);
 // the resting pixels come when the lines are drawn
 new IntersectionObserver((es, ob) => es.some(e => e.isIntersecting) && (ob.disconnect(), fit(), setTimeout(() => cv.classList.add('in'), still ? 0 : V.pDraw * 1000)), {threshold: .35}).observe(svg);
 new ResizeObserver(() => path && fit()).observe(a);
})();
