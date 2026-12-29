/* The photo strip never ends: the photos lie there twice and the position jumps back by one round, which cannot be seen. It runs by itself
   while it is on screen; a mouse on it or the keyboard focus lets it roll out, a finger stops it, and it can still be scrolled by hand in both directions.
   The photos in view at first sight load in steps one after another, like the Maker Night collage: cells shrink from six to one, then the photo is
   there. All others stand there in coarse cells from the start (assets/strip/small.js, a few bytes each), so a fast scroll never meets a hole, and
   sharpen quickly by themselves as soon as they come into view. */
(() => {
 const s = document.querySelector('.strip'); if (!s) return; const one = [...s.children], still = matchMedia('(prefers-reduced-motion: reduce)').matches;
 // not cloneNode: Chromium loads the photo of a clone at once, lazy or not (3.8 MB)
 for (const e of one) { const c = new Image(+e.getAttribute('width'), +e.getAttribute('height')); c.loading = 'lazy'; c.src = e.getAttribute('src'); c.alt = ''; c.setAttribute('aria-hidden', 'true'); s.append(c); }
 // Two rows, a collage (Vadim, 28.12.): blocks of one big photo and a row of small ones, the row above or below in turn, in the order of the strip.
 // A window too low for that, a phone held sideways, keeps the single row
 const pics = [...s.children], n = one.length, high = matchMedia('(min-height: 501px)'), ratio = i => pics[i].getAttribute('width') / pics[i].getAttribute('height'), sum = (i, m) => { let r = 0; for (let k = 1; k <= m; k++) r += ratio(i + k); return r; };
 const lay = () => {
  s.classList.toggle('wall', high.matches); if (!high.matches) { for (const p of pics) p.style.left = p.style.top = p.style.width = p.style.height = ''; return; }
  const G = innerWidth > 1000 ? 6 : 4, H = s.clientHeight, h = Math.round((H - 2 * G) * .36), B = H - G - h, x0 = parseFloat(getComputedStyle(document.querySelector('footer')).paddingLeft), out = []; let x = x0, up = false;
  for (let i = 0; i < n;) {
   // as many small ones as fill the width of the big one best. If nothing fits, it stands alone and uncut
   const W = Math.round(ratio(i) * B), off = m => Math.abs(Math.log((sum(i, m) * h + (m - 1) * G) / W)); let m = 1; for (let k = 2; k <= 3 && i + k < n; k++) if (off(k) < off(m)) m = k;
   if (n - i < 2 || off(m) > .4) { const w = Math.round(ratio(i) * H); out.push([i++, x, 0, w, H]); x += w + G; continue; }
   out.push([i, x, up ? h + G : 0, W, B]); let left = x; const all = sum(i, m);
   for (let k = 1; k <= m; k++) { const w = k === m ? x + W - left : Math.round((W - (m - 1) * G) * ratio(i + k) / all); out.push([i + k, left, up ? 0 : B + G, w, h]); left += w + G; }
   x += W + G; i += m + 1; up = !up;
  }
  for (const [i, l, t, w, h] of out) for (const r of [0, 1]) Object.assign(pics[i + r * n].style, {left: l + r * (x - x0) + 'px', top: t + 'px', width: w + 'px', height: h + 'px'});
 };
 lay(); new ResizeObserver(lay).observe(s); high.addEventListener('change', lay);
 const fit = () => { s.loop = s.children[one.length].offsetLeft - one[0].offsetLeft; }; fit(); new ResizeObserver(fit).observe(one[0]);
 let v = 0, x = 0, set = 0, hold = 0, seen = false, raf = 0, last = 0, rest = 0;
 const wrap = () => { if (s.scrollLeft >= s.loop) s.scrollLeft -= s.loop; else if (s.scrollLeft <= 0 && hold) s.scrollLeft += s.loop; };
 // by hand: wherever it was left is where it goes on, after a moment
 s.addEventListener('scroll', () => { if (Math.abs(s.scrollLeft - set) > 1.5) { wrap(); x = set = s.scrollLeft; s.style.translate = ''; rest = -1; } }, {passive: true});
 const step = t => { const dt = Math.min(50, t - (last || t)) / 1000; last = t; if (rest < 0) rest = t + 900; const go = !hold && t > rest; v += ((go ? V.sRun : 0) - v) * (1 - Math.exp(-dt * 2.6)); if (hold & 4 || t < rest) v = 0;   // rolls out under the mouse, a finger stops it at once
  if (v > .3) { x += v * dt; if (x >= s.loop) x -= s.loop; s.scrollLeft = x; set = s.scrollLeft; s.style.translate = set - x + 'px'; }
  raf = seen ? requestAnimationFrame(step) : last = 0; };
 const on = e => { hold |= e; }, off = e => { hold &= ~e; };
 s.addEventListener('pointerenter', e => e.pointerType === 'mouse' && on(1)); s.addEventListener('pointerleave', () => off(1)); s.addEventListener('focus', () => s.matches(':focus-visible') && on(2)); s.addEventListener('blur', () => off(2));
 s.addEventListener('touchstart', () => on(4), {passive: true}); for (const e of ['touchend', 'touchcancel']) s.addEventListener(e, () => off(4));
 // Firefox does not hold a trackpad gesture to one direction as Safari and Chrome do: a sideways one moved the page up and down too (Vadim, comment 253).
 // How a gesture begins decides, until it has rested for a moment
 if (CSS.supports('-moz-appearance', 'none') && !CSS.supports('-webkit-hyphens', 'none')) { let at = -1e9, side = false; s.addEventListener('wheel', e => {
  if (e.ctrlKey || e.shiftKey || !e.deltaX && !e.deltaY) return; if (e.timeStamp - at > 180) side = Math.abs(e.deltaX) > Math.abs(e.deltaY); at = e.timeStamp;
  if (side) { e.preventDefault(); s.scrollLeft += e.deltaX * (e.deltaMode === 1 ? 20 : 1); } }, {passive: false}); }
 // a mouse without a sideways wheel drags the strip, and it rolls out in the direction it was thrown
 let from = null, push = 0; s.addEventListener('dragstart', e => e.preventDefault());
 s.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; from = [e.clientX, s.scrollLeft]; push = 0; s.setPointerCapture(e.pointerId); s.classList.add('drag'); });
 s.addEventListener('pointermove', e => { if (!from) return; const to = from[1] + from[0] - e.clientX, at = ((to % s.loop) + s.loop) % s.loop; push = push * .7 - e.movementX * .3; s.scrollLeft = at; });
 const roll = () => { if (from || Math.abs(push) < .4) return; s.scrollLeft = (s.scrollLeft + push + s.loop) % s.loop; push *= .94; requestAnimationFrame(roll); };
 for (const k of ['pointerup', 'pointercancel']) s.addEventListener(k, () => { if (!from) return; from = null; s.classList.remove('drag'); if (!still) roll(); });
 if (!still) new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) raf ||= requestAnimationFrame(step); }).observe(s);
 // ---- the reveal. A photo and its twin of the second round share one state, so the jump back cannot be seen
 if (still || new URLSearchParams(location.search).has('t') || !window.V || !window.DITHER || !window.steps) return;
 const all = [...s.querySelectorAll('img')], n1 = n, LEVELS = [6, 3, 2, 1, 0], shown = new Set(), QUICK = .4; let first = true;
 all.forEach(im => im.style.opacity = 0);
 const both = i => [all[i], all[i + n1]], coarse = i => { const tiny = window.SMALL?.[all[i].src.match(/(\w+)\.webp$/)?.[1]]; for (const im of both(i)) { im.style.opacity = ''; if (tiny) Object.assign(im.style, {background: `url(${tiny}) center / cover`, imageRendering: 'pixelated', objectPosition: '-9999px 0'}); } };     // the photo itself is moved out of its box
 const sharp = im => Object.assign(im.style, {opacity: '', background: '', imageRendering: '', objectPosition: ''});
 // only one reveal starts per frame
 let queue = Promise.resolve(); const turn = () => queue = queue.then(() => new Promise(requestAnimationFrame));
 function reveal(im, wait, quick, base) {
  const w = im.clientWidth, h = im.clientHeight, R = Math.min(2, devicePixelRatio || 1), cv = document.createElement('canvas'), x = cv.getContext('2d'), copies = {1: base}, each = quick ? QUICK * 1.25 : V.mnTime * (1 - 4 * Math.min(V.mnStagger * .3, .2)); let t0 = 0;
  cv.className = 'load'; cv.setAttribute('aria-hidden', 'true'); cv.width = Math.ceil(w * R); cv.height = Math.ceil(h * R); Object.assign(cv.style, {left: im.offsetLeft + 'px', top: im.offsetTop + 'px', width: w + 'px', height: h + 'px'}); s.append(cv);
  const blit = L => { const S = V.mnCell * L, c = copies[L] ||= steps.larger(copies[1], L); x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, c.width * S * R, c.height * S * R); };
  const run = n => { t0 ||= n + wait * 1000; const u = (quick ? 1 : 0) + Math.max(0, (n - t0) / 1000 / each * 5), k = Math.floor(u); if (k >= 5) { sharp(im); return cv.remove(); }
   x.clearRect(0, 0, cv.width, cv.height); if (k) { sharp(im); blit(LEVELS[k - 1]); }                                      // from the first level on the cells cover the photo
   const S = V.mnCell * (LEVELS[k - 1] || 6), cut = Math.floor((u - k) * (Math.ceil(h / S) + 1)) * S; if (cut) { x.save(); x.beginPath(); x.rect(0, 0, cv.width, cut * R); x.clip(); if (LEVELS[k]) blit(LEVELS[k]); else x.clearRect(0, 0, cv.width, cv.height); x.restore(); }
   requestAnimationFrame(run); };
  requestAnimationFrame(run);
 }
 // first sight: from left to right, one after another. Later every photo starts the moment it is seen and loaded, none waits for another
 const show = (im, wait, quick) => im.decode().catch(() => {}).then(() => im.naturalWidth && steps.base(im, im.clientWidth, im.clientHeight, V.mnCell)).then(async base => { await turn(); const twin = all[(all.indexOf(im) + n1) % all.length]; if (im.naturalWidth) reveal(im, wait, quick, base); else sharp(im); sharp(twin); }).catch(() => both(all.indexOf(im) % n1).forEach(sharp));
 const eye = new IntersectionObserver(es => {
  const now = es.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.left - b.boundingClientRect.left).map(e => e.target).filter(im => { const i = all.indexOf(im) % n1; both(i).forEach(e => eye.unobserve(e)); return !shown.has(i) && shown.add(i); }); if (!now.length) return;
  if (!first) return now.forEach(im => show(im, 0, true));
  first = false; for (let i = 0; i < n1; i++) if (!shown.has(i)) coarse(i);
  Promise.all(now.map(im => soon(im.decode()))).then(() => now.forEach((im, k) => { if (!im.naturalWidth) coarse(all.indexOf(im) % n1); show(im, k * V.mnTime * V.mnStagger * .3); }));
 }, {threshold: .1});
 all.forEach(im => eye.observe(im));
 // close to the strip the photos two widths to either side are fetched ahead
 const near = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; near.disconnect();
  const ahead = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { ahead.unobserve(e.target); e.target.loading = 'eager'; } }, {root: s, rootMargin: '0px 200% 0px 200%'}); all.forEach(im => ahead.observe(im)); }, {rootMargin: '600px 0px'}); near.observe(s);
})();
