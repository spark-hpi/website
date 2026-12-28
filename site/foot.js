/* Footer title in pixels with the dithered fill of the Maker Night title: white at the baseline, blue grey towards the top (Bayer 4x4).
   The SVG stays underneath as the name of the page and as fallback. */
(() => {
 const svg = document.querySelector('.line2'), path = svg.querySelector('path'), glyphs = new Path2D(path.getAttribute('d')), {x, y, width: vw, height: vh} = svg.viewBox.baseVal, cv = document.createElement('canvas');
 const CELL = 3, paper = !!svg.closest('.eink');                        // dark letters on the light e-ink page (trmnl.css inverts them) look thinner: fuller strokes, a darker top (Vadim, comment 238)
 cv.setAttribute('aria-hidden', 'true'); svg.after(cv);
 const g = ground.grid(cv), foot = svg.closest('footer'); let cov = null, top = 0, base = 0;
 // ground.js draws it: the light runs through the letters as you scroll to the end of the page, where it looks as it always did
 ground.add({el: cv, watch: svg, size() {
   const width = svg.clientWidth, cell = width < 420 ? 1 : width < 900 ? 2 : CELL, W = Math.floor(width / cell), k = W / vw, H = Math.round(vh * k), S = 3; if (!W) return;
   const big = document.createElement('canvas'); big.width = W * S; big.height = H * S; const c = big.getContext('2d', {willReadFrequently: true}); c.scale(k * S, k * S); c.translate(-x, -y); c.fill(glyphs); const d = c.getImageData(0, 0, W * S, H * S).data;
   cov = new Uint8Array(W * H); top = -670 * k - y * k; base = -y * k; g.fit(W, H, cell); path.style.opacity = 0;
   for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let a = 0; for (let q = 0; q < S; q++) for (let p = 0; p < S; p++) a += d[((j * S + q) * W * S + i * S + p) * 4 + 3]; cov[j * W + i] = a >= (paper ? 60 : 127) * S * S; }
  },
  draw() {
   const f = foot.getBoundingClientRect(), t = ground.way((innerHeight - f.top) / f.height),   // 1 at the very end of the page
   cx = g.cols * (-.6 + 1.6 * t), low = ground.ink('#ffffff'), high = ground.ink(paper ? '#c6c6c6' : '#8596c4');
   g.draw([Math.round(cx), V.pattern], (i, j) => !cov[j * g.cols + i] ? 0 : ground.at(.95 * Math.max(0, Math.min(1, (base - j) / (base - top))) - .12 + .9 * ground.past(i, cx, g.cols), i, j) ? high : low);
  }});
})();
