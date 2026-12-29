/* Phones and tablets, every page: what a finger needs that a mouse does not. Styles: mobile.css. Loaded right after params.js, before everything that listens
   to the window. The drawings only know a mouse (pointerenter, pointerleave), so touch is passed on to them as one. */
(() => {
 const root = document.documentElement, $ = (s, e = document) => e.querySelector(s), all = (s, e = document) => [...e.querySelectorAll(s)], small = matchMedia('(max-width: 1000px)'), finger = matchMedia('(hover: none)').matches, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
 const mouse = (e, type) => e.dispatchEvent(new PointerEvent(type, {pointerType: 'mouse'}));

 // The browser bars slide away while scrolling and report a new window size each time. Only the height changes, nothing has to be drawn anew
 if (finger) { let w = innerWidth; addEventListener('resize', e => { if (innerWidth === w) e.stopImmediatePropagation(); else w = innerWidth; }, true); }

 // ---- the bar: away while scrolling down, back while scrolling up, away after a jump to a place on the page, so it never covers its heading
 { let y0 = Math.max(0, scrollY), raf = 0, jump = 0; const jumped = () => { jump = performance.now() + 400; }; addEventListener('click', e => e.target.closest?.('a[href*="#"]') && jumped()); if (location.hash) addEventListener('load', jumped);
 const set = () => { raf = 0; const y = Math.max(0, Math.min(root.scrollHeight - innerHeight, scrollY)), d = y - y0; root.classList.toggle('bar-solid', y > 8); if (y < 80) root.classList.remove('bar-off'); if (Math.abs(d) < 8) return; y0 = y; if (y >= 80) root.classList.toggle('bar-off', d > 0 || performance.now() < jump); };
  addEventListener('scroll', () => raf ||= requestAnimationFrame(set), {passive: true}); set(); }

 // the button in the bar and the big one at the top mean the same: Home, and Partners where both lead to the form
 { const big = $('.hero .btn.fill, .top .btn.fill[href="#write"]'), bar = $('.site .btn');
  if (big && bar) { bar.classList.add('twin'); if (big.hash === '#write') { const far = bar.getAttribute('href'), to = () => bar.setAttribute('href', small.matches ? '#write' : far); to(); small.addEventListener('change', to); }
   new IntersectionObserver(([e]) => root.classList.toggle('past', !e.isIntersecting && e.boundingClientRect.top < 200)).observe(big); } }

 // ---- effects. Nobody hovers here: what the finger does all the time is scroll, so the drawings follow that, stop with it and run backwards with it.
 // Rules: Design-Axioms.html 14 (hint at gestures), 19 (answer at the touch), 21 (motion follows the finger and can be interrupted), Vadim 28.12.
 addEventListener('touchstart', () => {}, {passive: true});                                     // iOS only shows :active, the pressed state, with this
 if (finger && !still) {
  window.scrollOpens = true;                                                                  // builds.js leaves opening the projects to this file
  document.addEventListener('DOMContentLoaded', () => {
   const list = (window.builds || []).filter(b => b.parts && !('stage' in b.svg.dataset) && b.svg.dataset.draw !== 'arena').map(b => ({b, svg: b.svg, bench: b.svg.dataset.draw === 'table', p: 0})), ring = $('article [data-draw=arena], a [data-draw=arena]'), card = ring?.closest('article, a'), hero = $('.hero');
   // how far a drawing is open: closed while it comes up from below, fully open once its middle has reached the middle of the screen
   const open = r => Math.max(0, Math.min(1, (.86 - (r.top + r.height / 2) / innerHeight) / .34)); let raf = 0, y0 = scrollY, rest = 0, way = 0, warm = false;
   const cool = () => { if (warm) { warm = false; mouse(card, 'pointerleave'); } };
   const set = () => { raf = 0; const d = Math.abs(scrollY - y0); y0 = scrollY;
    for (const q of list) { const r = q.svg.getBoundingClientRect(), p = r.top > innerHeight ? 0 : open(r); if (r.bottom < 0 || p === q.p) continue; q.p = p; q.b.to(q.bench ? 1 + 1.2 * p : p); }
    // the robots push while one scrolls past them and let go when the finger rests; a tap opens the page of the Maker Night
    if (ring && d) { const r = ring.getBoundingClientRect(), c = (r.top + r.height / 2) / innerHeight; if (c > .2 && c < .75) { if (!warm) { warm = true; mouse(card, 'pointerenter'); } clearTimeout(rest); rest = setTimeout(cool, 260); } else cool(); }
    // a signal runs through the big Spark for every stretch one scrolls, along a trace that is long enough to be seen
    if (hero && window.flow && scrollY < hero.clientHeight * .7 && (way += d) > 130) { way = 0; const r = flow.cv.getBoundingClientRect(); if (r.width) { const k = flow.cols / r.width; for (let i = 0; i < 12; i++) { const x = innerWidth * (.3 + .65 * Math.random()), y = r.height * (.1 + .75 * Math.random()); if (flow.fire(Math.round((x - r.left) * k), Math.round(y * k), 120)) break; } } } };
   addEventListener('scroll', () => raf ||= requestAnimationFrame(set), {passive: true}); set();
   for (const m of all('.ways .map')) m.addEventListener('pointerup', e => e.pointerType !== 'mouse' && mouse(m.closest('article'), 'pointerenter'));
  });
 }

 // ---- pages below Home; their scripts come after this one
 document.addEventListener('DOMContentLoaded', () => {
  // Safari loads late photos very late: here they come a good screen ahead, so the reveal never waits for the network
  if (small.matches) { const soon = new IntersectionObserver(es => es.forEach(({isIntersecting, target}) => { if (isIntersecting) { soon.unobserve(target); target.loading = 'eager'; } }), {rootMargin: '130% 0px'}); all('img[loading=lazy]').forEach(im => im.closest('.strip') || soon.observe(im)); }

  // exploded view: swiping the cards chooses the part in the drawing, tapping a number brings its card
  for (const st of all('.stage')) {
   const row = $('.parts', st); if (!row) continue; const cards = all('li[data-part]:not([data-quiet])', row), tags = all('.tags button', st); let settle = 0;
   if (tags.length !== cards.length) continue;
   const flat = () => row.scrollWidth > row.clientWidth + 4, left = c => c.offsetLeft - cards[0].offsetLeft, end = () => row.scrollLeft > row.scrollWidth - row.clientWidth - 4;
   const near = () => end() ? cards.length - 1 : cards.reduce((b, c, i) => Math.abs(left(c) - row.scrollLeft) < Math.abs(left(cards[b]) - row.scrollLeft) ? i : b, 0);
   let own = false; row.addEventListener('scroll', () => { clearTimeout(settle); settle = setTimeout(() => { if (!flat()) return; if (own) { own = false; return; } const i = near(); if (tags[i].getAttribute('aria-pressed') !== 'true') tags[i].click(); }, 90); }, {passive: true});
   new MutationObserver(() => { if (!flat()) return; const i = cards.findIndex(c => c.classList.contains('on')); if (i < 0 || i === near()) return; const x = Math.min(left(cards[i]), row.scrollWidth - row.clientWidth); if (Math.abs(x - row.scrollLeft) < 4) return; own = true; row.scrollTo({left: x, behavior: still ? 'instant' : 'smooth'}); }).observe(row, {subtree: true, attributes: true, attributeFilter: ['class']});
  }
  // tables fall apart into rows on a phone: every cell knows its column, and stays a table for a screen reader
  for (const t of all('.prose table')) { const heads = all('thead th', t).map(h => h.textContent.trim()); t.setAttribute('role', 'table'); all('tr', t).forEach(r => { r.setAttribute('role', 'row'); all('td', r).forEach((c, i) => { c.setAttribute('role', 'cell'); if (i && heads[i] && c.textContent.trim()) c.dataset.label = heads[i]; }); }); all('th', t).forEach(h => h.setAttribute('role', 'columnheader')); }
  // the guide's own bar names the chapter one is in
  for (const box of all('.toc details')) { const s = $('summary', box), say = () => { const a = $('a[aria-current]', box); s.dataset.now = a ? a.textContent.trim() : ''; }; say(); new MutationObserver(say).observe(box, {subtree: true, attributes: true, attributeFilter: ['aria-current']}); document.addEventListener('pointerdown', e => { if (small.matches && box.open && !box.contains(e.target)) box.open = false; }); }
 });
})();
