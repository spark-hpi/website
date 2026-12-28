/* Maker Night collage: every picture loads in steps the first time it is seen, one after another: cells shrink from six to one, then the photo
   is there and stands still (Vadim: no pixels under the cursor). One canvas over each picture, empty again at the end. */
(() => {
 const shot = document.querySelector('.shot'), LEVELS = [6, 3, 2, 1, 0], still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('t');
 const T = [...shot.querySelectorAll('span')].map(el => ({el, im: el.querySelector('img'), cv: el.querySelector('canvas'), x: el.querySelector('canvas').getContext('2d'), key: ''}));
 const cl = v => v < 0 ? 0 : v > 1 ? 1 : v, loaded = t => t.im.complete && t.im.naturalWidth;
 let r = still ? 1 : 0, raf = 0;                                          // how far the whole reveal is, 0..1

 function measure(t) {
  const f = t.el.getBoundingClientRect(), w = Math.ceil(f.width), h = Math.ceil(f.height), R = Math.min(2, devicePixelRatio || 1), s = V.mnCell, key = [w, h, s, R].join(); if (key === t.key) return w && h;
  Object.assign(t, {key, w, h, R, s, small: {}}); if (!w || !h) return;
  t.cv.width = Math.ceil(w * R); t.cv.height = Math.ceil(h * R); t.cv.style.width = t.cv.width / R + 'px'; t.cv.style.height = t.cv.height / R + 'px'; return true;
 }
 // the part of a picture that object-fit: cover shows in a w x h box
 const cover = (im, w, h) => { const f = Math.max(w / im.naturalWidth, h / im.naturalHeight); return [(im.naturalWidth - w / f) / 2, (im.naturalHeight - h / f) / 2, w / f, h / f]; };
 // copy with one pixel per cell of k times the cell size
 const small = (t, k) => t.small[k] ||= (() => { const S = t.s * k, c = Math.ceil(t.w / S), n = Math.ceil(t.h / S), [x, y, w, h] = cover(t.im, t.w, t.h); return DITHER.sprite(t.im, c, n, [x, y, Math.min(w * c * S / t.w, t.im.naturalWidth - x), Math.min(h * n * S / t.h, t.im.naturalHeight - y)]); })();
 const blit = (t, k) => { const c = small(t, k), S = t.s * k * t.R; t.x.imageSmoothingEnabled = false; t.x.drawImage(c, 0, 0, c.width * S, c.height * S); };
 const hide = t => { t.x.fillStyle = V.bg; t.x.fillRect(0, 0, t.cv.width, t.cv.height); };

 function reveal(t, i) {
  const d = V.mnStagger * .3, u = cl((r - i * d) / (1 - 4 * Math.min(d, .2))) * 5, k = Math.floor(u); if (k >= 5) return; if (!k) hide(t); else blit(t, LEVELS[k - 1]);
  const S = t.s * (LEVELS[k - 1] || 6), cut = Math.floor((u - k) * (Math.ceil(t.h / S) + 1)) * S; if (!cut) return;      // the next level comes down from the top
  t.x.save(); t.x.beginPath(); t.x.rect(0, 0, t.cv.width, cut * t.R); t.x.clip(); if (LEVELS[k]) blit(t, LEVELS[k]); else t.x.clearRect(0, 0, t.cv.width, t.cv.height); t.x.restore();
 }
 const paint = () => T.forEach((t, i) => { if (!measure(t)) return; t.x.clearRect(0, 0, t.cv.width, t.cv.height); if (r < 1) loaded(t) ? reveal(t, i) : hide(t); });
 const play = () => { cancelAnimationFrame(raf); if (still) { r = 1; return paint(); } let t0 = 0; r = 0; paint(); const run = n => { t0 ||= n; r = Math.min(1, (n - t0) / 1000 / V.mnTime); paint(); if (r < 1) raf = requestAnimationFrame(run); }; raf = requestAnimationFrame(run); };
 paint(); new ResizeObserver(paint).observe(shot); T.forEach(t => loaded(t) || t.im.addEventListener('load', paint, {once: true}));
 // the small copies are made ahead, one picture per task, so no frame of the reveal has to
 const warm = async () => { for (const t of T) { await new Promise(f => setTimeout(f)); if (loaded(t) && measure(t)) [1, 2, 3, 6].forEach(k => small(t, k)); } };
 if (!still) Promise.all(T.map(t => t.im.decode().catch(() => {}))).then(warm).then(() => new IntersectionObserver((es, ob) => es.some(e => e.isIntersecting) && (ob.disconnect(), play()), {threshold: innerWidth <= 1000 ? .02 : .3}).observe(shot));
 window.photo = {play, paint, el: shot};
})();
