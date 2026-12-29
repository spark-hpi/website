/* The boxes of the menu under a mouse: where the cursor comes in, one ring runs out through the box, like a wave over the traces of the board, and leaves
   the box a tone lighter; where it goes out, a second one takes that back. Same pixels as the ground of the hero, octagons as on a board (Vadim, 28.12.).
   Colours come from the page: --wave the ring, --soft its tail, --full what stays (style.css). Frames run only while a ring does. */
(() => {
 const site = document.querySelector('.site'); if (!matchMedia('(hover:hover)').matches || matchMedia('(prefers-reduced-motion:reduce)').matches || document.querySelector('.eink')) return;
 const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16), rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), PACE = .55, TAIL = 13;
 site.classList.add('waves');
 site.querySelectorAll('nav a:not([aria-current]), .btn').forEach(a => {
  const cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.setAttribute('aria-hidden', 'true'); a.append(cv);
  let P = 3, n = 0, m = 0, rings = [], base = 0, raf = 0, last = 0, im, tone;
  const size = () => {
   const R = Math.min(3, devicePixelRatio || 1), px = Math.max(1, Math.round(3 * R)), w = Math.ceil(a.offsetWidth * R / px), h = Math.ceil(a.offsetHeight * R / px); P = px / R; if (w !== n || h !== m) { n = cv.width = w; m = cv.height = h; cv.style.width = w * P + 'px'; cv.style.height = h * P + 'px'; im = c.createImageData(n, m); }
   const s = getComputedStyle(a); tone = ['--wave', '--soft', '--full'].map(k => rgb(s.getPropertyValue(k).trim()));
  };
  // on: this ring fills the box, otherwise it empties it. The newest ring that has passed a cell decides
  const start = (e, on) => {
   size(); const r = cv.getBoundingClientRect(), x = Math.max(0, Math.min(n, (e.clientX - r.left) / P)), y = Math.max(0, Math.min(m, (e.clientY - r.top) / P)), dx = Math.max(x, n - x), dy = Math.max(y, m - y);
   rings.push({x, y, on, s: 0, far: Math.max(dx, dy, (dx + dy) * .7071) + TAIL}); if (rings.length > 4) base = rings.shift().on; raf ||= requestAnimationFrame(step);
  };
  function step(t) {
   const dt = Math.min(.034, (t - (last || t - 16)) / 1000); last = t; for (const q of rings) q.s = Math.min(1, q.s + dt / PACE); while (rings.length && rings[0].s >= 1) base = rings.shift().on;
   const D = im.data; let k = 0; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++, k += 4) {
    const b = B[(j & 3) * 4 + (i & 3)]; let c = base ? tone[2] : null;
    for (const q of rings) { const x = Math.abs(i + .5 - q.x), y = Math.abs(j + .5 - q.y), u = q.far * (1 - (1 - q.s) ** 2.2) - Math.max(x, y, (x + y) * .7071) - b * 3; if (u < 0) continue;
     c = u < 1.6 && q.on ? tone[0] : 1 - u / TAIL > b ? tone[1] : q.on ? tone[2] : null; }
    if (c) { D[k] = c[0]; D[k + 1] = c[1]; D[k + 2] = c[2]; } D[k + 3] = c ? 255 : 0; }
   c.putImageData(im, 0, 0); raf = rings.length ? requestAnimationFrame(step) : last = 0;
  }
  a.addEventListener('pointerenter', e => e.pointerType === 'mouse' && start(e, 1)); a.addEventListener('pointerleave', e => e.pointerType === 'mouse' && start(e, 0));
 });
})();
