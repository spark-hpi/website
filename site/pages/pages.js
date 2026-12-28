/* Every page below Home: photos that dither in, the form, copy buttons, the marked chapter in a table of contents, hints on open places. */
(() => {
 const still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('t'), all = (s, e = document) => [...e.querySelectorAll(s)];
 document.documentElement.classList.add('js');

 /* Photos (.pic): like a picture loading, the cells shrink from six to one, then the photo stands untouched. One canvas per picture, removed at the end. */
 const cover = (im, w, h) => { const f = Math.max(w / im.naturalWidth, h / im.naturalHeight); return [(im.naturalWidth - w / f) / 2, (im.naturalHeight - h / f) / 2, w / f, h / f]; };
 if (!still) for (const el of all('.pic')) {
  const im = el.querySelector('img'); if (!im) continue; const cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.setAttribute('aria-hidden', 'true'); el.append(cv);
  let w = 0, h = 0; const S = 4, L = [6, 3, 2, 1], paint = u => {
   const b = el.getBoundingClientRect(); if (Math.ceil(b.width / S) !== w || Math.ceil(b.height / S) !== h) { w = cv.width = Math.ceil(b.width / S); h = cv.height = Math.ceil(b.height / S); cv.style.width = w * S + 'px'; cv.style.height = h * S + 'px'; }
   x.clearRect(0, 0, w, h); x.imageSmoothingEnabled = false; if (!im.complete || !im.naturalWidth || u <= 0) { x.fillStyle = V.bg; x.fillRect(0, 0, w, h); return; }
   const n = u * 5, k = Math.floor(n), cut = Math.floor((n - k) * (h + 1)), step = (i, y0, y1) => { if (y1 <= y0) return; if (i < 0) { x.fillStyle = V.bg; x.fillRect(0, y0, w, y1 - y0); } else if (i < 4) { const q = L[i], c = el['s' + q] ||= DITHER.sprite(im, Math.ceil(w / q), Math.ceil(h / q), cover(im, b.width, b.height)); x.save(); x.beginPath(); x.rect(0, y0, w, y1 - y0); x.clip(); x.drawImage(c, 0, 0, c.width * q, c.height * q); x.restore(); } };
   step(k, 0, cut); step(k - 1, cut, h); };
  paint(0); const ready = () => new Promise(f => { im.loading = 'eager'; if (im.complete && im.naturalWidth) return f(); im.addEventListener('load', f, {once: true}); im.addEventListener('error', f, {once: true}); }).then(() => im.decode()).catch(() => {}), play = () => ready().then(() => { let t0 = 0; const run = t => { t0 ||= t; const u = Math.min(1, (t - t0) / 800); if (u < 1) { paint(u); requestAnimationFrame(run); } else cv.remove(); }; requestAnimationFrame(run); });
  new IntersectionObserver((es, ob) => es.some(e => e.isIntersecting) && (ob.disconnect(), play()), {threshold: innerWidth <= 1000 ? 0 : .2}).observe(el);
 }

 /* Behind an object on a stage lies the dither light of the photo strip on Home: middle blue from the right edge of the page. It moves with scrolling and has run out before the other edges. */
 for (const v of all('.view:not(.plain)')) {
  const cv = document.createElement('canvas'), g = ground.grid(cv); cv.className = 'light'; cv.setAttribute('aria-hidden', 'true'); v.prepend(cv);
  ground.add({el: v, size() { const W = v.clientWidth; if (!W || !v.clientHeight) return; const r = devicePixelRatio || 1, px = Math.max(1, Math.round((innerWidth < 700 ? V.cell * 2 / 3 : V.cell) * r)) / r; g.fit(Math.ceil(W / px), Math.floor(v.clientHeight / px), px); },
   draw(b) { const t = ground.way((innerHeight - b.top) / (innerHeight + b.height)), cx = g.cols * 1.04, cy = g.rows * (.62 - .3 * (t - .5)), R = Math.min(g.cols * .62, g.rows * .5), A = ground.ink(V.bg), B = ground.ink(V.sMid);
    g.draw([Math.round(cy * 4), A, B, V.pattern], (i, j) => { const u = Math.hypot(i - cx, j - cy) / R; return ground.at(Math.max(0, .8 - .86 * u), i, j) ? B : A; }); }});
 }

 /* Form: the address may bring the topic (/partners/?topic=mn). The message opens ready to send in the visitor's own mail app (Vadim, 28.12.), nothing goes over our server. */
 for (const f of all('form.write')) {
  const t = new URLSearchParams(location.search).get('topic'), r = t && all('[name=topic]', f).find(e => e.value === t); if (r) r.checked = true;
  for (const a of all('[data-topic]')) a.addEventListener('click', e => { e.preventDefault(); const p = all('[name=topic]', f).find(x => x.value === a.dataset.topic); p.checked = true; f.closest('section').scrollIntoView({behavior: still ? 'auto' : 'smooth'}); p.focus({preventScroll: true}); });
  f.addEventListener('submit', e => { e.preventDefault(); const topic = f.querySelector('[name=topic]:checked').closest('label').textContent.trim();
   location.href = `mailto:klub-spark-sprecher@hpi.de?subject=${encodeURIComponent(topic)}&body=${encodeURIComponent(f.message.value.trim().replace(/\n/g, '\r\n'))}`; f.querySelector('[role=status]').textContent = 'Your mail app opens with this message, send it from there.'; });
 }

 // on the page with the form the button in the bar leads to it, not to the page it is on
 if (document.getElementById('write')) for (const b of all('.site .btn')) b.setAttribute('href', '#write');

 for (const b of all('[data-copy]')) b.addEventListener('click', async () => { const was = b.dataset.was ||= b.textContent, v = b.dataset.copy, text = v === 'code' ? b.closest('.code').querySelector('code').textContent : v === 'link' ? location.href.split(/[?#]/)[0] : document.querySelector(v).textContent.trim().replace(/\s+/g, ' ');
  try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Copying is blocked'; } setTimeout(() => b.textContent = was, 1600); });

 for (const toc of all('.toc')) {
  const links = all('a', toc), heads = links.map(a => document.getElementById(decodeURIComponent(a.hash.slice(1)))), box = toc.querySelector('details'); let raf = 0; if (box && innerWidth > 1000) box.open = true;
  const mark = () => { raf = 0; let i = heads.findLastIndex(h => h && h.getBoundingClientRect().top < innerHeight * .3); if (i < 0) i = 0; links.forEach((a, j) => j === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); const a = links[i]; if (innerWidth > 1000 && a) { const t = a.offsetTop; if (t < toc.scrollTop + 40 || t > toc.scrollTop + toc.clientHeight - 80) toc.scrollTop = t - toc.clientHeight / 2; } };
  addEventListener('scroll', () => raf ||= requestAnimationFrame(mark), {passive: true}); mark();
  if (box) toc.addEventListener('click', e => { if (e.target.closest('a') && innerWidth <= 1000) box.open = false; });
 }
 for (const e of all('[data-open]')) e.title = 'Open: ' + e.dataset.open;
})();
