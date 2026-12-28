/* Maker Night collage: every picture loads in steps the first time it is seen, one after another: cells shrink from six to one, then the photo
   is there and stands still (Vadim: no pixels under the cursor). One canvas over each picture, empty again at the end. */
(() => {
 if (!window.V || !window.DITHER || !window.steps) return;                                // without them the photos simply stand there
 const shot = document.querySelector('.shot'), LEVELS = [6, 3, 2, 1, 0], still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('t');
 const T = [...shot.querySelectorAll('span')].map(el => ({el, im: el.querySelector('img'), cv: el.querySelector('canvas'), x: el.querySelector('canvas').getContext('2d'), key: ''}));
 const cl = v => v < 0 ? 0 : v > 1 ? 1 : v, loaded = t => t.im.complete && t.im.naturalWidth;
 let r = still ? 1 : 0, raf = 0;                                          // how far the whole reveal is, 0..1

 function measure(t) {
  const f = t.el.getBoundingClientRect(), w = Math.ceil(f.width), h = Math.ceil(f.height), R = Math.min(2, devicePixelRatio || 1), s = V.mnCell, key = [w, h, s, R].join(); if (key === t.key) return w && h;
  Object.assign(t, {key, w, h, R, s, small: {}}); if (!w || !h) return;
  t.cv.width = Math.ceil(w * R); t.cv.height = Math.ceil(h * R); t.cv.style.width = t.cv.width / R + 'px'; t.cv.style.height = t.cv.height / R + 'px'; return true;
 }
 const small = (t, k) => t.small[k] ||= steps.larger(t.small[1], k);
 const blit = (t, k) => { const c = small(t, k), S = t.s * k * t.R; t.x.imageSmoothingEnabled = false; t.x.drawImage(c, 0, 0, c.width * S, c.height * S); };
 const hide = t => { t.x.fillStyle = V.bg; t.x.fillRect(0, 0, t.cv.width, t.cv.height); };

 function reveal(t, i) {
  const d = V.mnStagger * .3, u = cl((r - i * d) / (1 - 4 * Math.min(d, .2))) * 5, k = Math.floor(u); show(t, k >= 4); if (k >= 5) return; if (!k) hide(t); else blit(t, LEVELS[k - 1]);
  const S = t.s * (LEVELS[k - 1] || 6), cut = Math.floor((u - k) * (Math.ceil(t.h / S) + 1)) * S; if (!cut) return;      // the next level comes down from the top
  t.x.save(); t.x.beginPath(); t.x.rect(0, 0, t.cv.width, cut * t.R); t.x.clip(); if (LEVELS[k]) blit(t, LEVELS[k]); else t.x.clearRect(0, 0, t.cv.width, t.cv.height); t.x.restore();
 }
 // the photo itself stays invisible until its last step uncovers it, otherwise it shines through at the edges as thin slits (Vadim, 28.12.)
 const show = (t, on) => { const v = on ? '' : 'hidden'; if (t.im.style.visibility !== v) t.im.style.visibility = v; };
 const paint = () => T.forEach((t, i) => { if (!measure(t)) return; show(t, r >= 1); t.x.clearRect(0, 0, t.cv.width, t.cv.height); if (r < 1) loaded(t) && t.small[1] ? reveal(t, t.turn ?? i) : hide(t); });
 // on phones the tiles stand in another order than in the page: from top to bottom
 const line = () => { if (innerWidth <= 1000) [...T].sort((a, b) => a.el.offsetTop - b.el.offsetTop || a.el.offsetLeft - b.el.offsetLeft).forEach((t, i) => t.turn = i); };
 const play = () => { line(); cancelAnimationFrame(raf); if (still) { r = 1; return paint(); } let t0 = 0; r = 0; paint(); const run = n => { t0 ||= n; r = Math.min(1, (n - t0) / 1000 / V.mnTime); paint(); if (r < 1) raf = requestAnimationFrame(run); }; raf = requestAnimationFrame(run); };
 paint(); new ResizeObserver(paint).observe(shot); T.forEach(t => loaded(t) || t.im.addEventListener('load', paint, {once: true}));
 const make = async t => { if (!loaded(t) || !measure(t) || t.small[1]) return; const {key} = t, c = await steps.base(t.im, t.w, t.h, t.s); if (key === t.key) { t.small[1] = c; [2, 3, 6].forEach(k => small(t, k)); } };
 // the small copies are made ahead, one picture per task, so no frame of the reveal has to
 const warm = async () => { for (const t of T) { await new Promise(f => setTimeout(f)); await make(t).catch(() => {}); } };
 // on phones the collage begins on the first screen: there it waits until the opening is over, and so do the copies, each costs a frame or two
 const opened = () => innerWidth > 1000 || !window.film || film.done() ? Promise.resolve() : new Promise(f => film.on(() => film.done() && f()));
 if (!still) Promise.all(T.map(t => soon(t.im.decode()))).then(opened).then(warm).then(() => new IntersectionObserver((es, ob) => es.some(e => e.isIntersecting) && (ob.disconnect(), warm().then(play)), {threshold: innerWidth <= 1000 ? .02 : .3}).observe(shot));
 window.photo = {play, paint, el: shot};
})();
