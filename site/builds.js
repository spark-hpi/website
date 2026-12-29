/* Project drawings from CAD. They draw themselves when they come into view, same grammar as the hero: all lines at once.
   The bodies are solid from the first moment and hide what is behind them, nothing is ever see-through. The projects stand assembled, hover or focus takes them apart (without a mouse:
   while they pass the middle of the screen).
   A project also gets its colours while it opens: one picture per part (tools/projects.py) lies between body and lines, moves with them and
   arrives cell by cell through a Bayer dither, part after part, and leaves the same way. At the bench the same movement moves the stools
   further out, the robots in the ring do a burnout (burnout.js). */
(() => {
 const still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('t'), touch = matchMedia('(hover: none)').matches;
 // longest single line of a path "Mx yl dx dy ..." in drawing units
 const longest = d => Math.max(0, ...d.split('M').slice(1).map(s => { const n = (s.split('l')[1] || '').match(/-?\d+/g) || []; let L = 0; for (let i = 0; i + 1 < n.length; i += 2) L += Math.hypot(+n[i], +n[i + 1]); return L; }));
 const big = matchMedia('(min-width:1001px)');                            // data-wide: another shape of the field beside the phone's
 // one step of a part's own way: it starts and ends inside [w0, w1] of the opening, the spring's overshoot stays
 const step = (m, [a, b]) => { const u = Math.max(0, Math.min(1, (m - a) / (b - a))); return u * u * (3 - 2 * u) + Math.max(0, m - 1); };
 // pages lie in folders of their own, the pictures beside this file. data-stage: a large drawing with a control of its own (pages/explode.js)
 const root = document.currentScript.src.replace(/[^/]*$/, '');
 const CELL = 2, LAG = .4;   // px of a dither cell; share of the colour time by which the last part starts after the first
 // the rank of each cell of an 8 x 8 Bayer tile, 0..63: the order in which cells switch on
 const bayer = [...Array(64).keys()].map(i => [0, 1, 2].reduce((r, b) => r * 4 + [0, 2, 3, 1][2 * (i >> 3 + b & 1) + (i >> b & 1)], 0));
 window.builds = [...document.querySelectorAll('[data-draw]')].map((svg, id) => {
  const n = svg.dataset.draw, stage = 'stage' in svg.dataset, {axis: [ax, ay] = [0, 0], parts, src} = DRAWINGS[n]; let [W, H] = (big.matches && svg.dataset.wide || svg.dataset.box || '11 8').split(' ').map(Number), IW = W, IH = H, after = null;
  svg.innerHTML = parts.map(p => `<g${p.k ? ` data-part="${p.k}"` : ''}><path class="o" d="${p.o}"/>${p.i ? `<g class="c" visibility="hidden"><svg class="s" x="${p.i[4] * 10}" y="${p.i[5] * 10}" width="${p.i[6] * 10}" height="${p.i[7] * 10}" viewBox="${p.i.slice(0, 4).join(' ')}" preserveAspectRatio="none"><image/></svg><g class="v" visibility="hidden"><path class="veil" fill-rule="evenodd" d="${p.o}"/><path class="o rim" style="fill:none;transition:none" d="${p.o}"/></g></g>` : ''}<path class="l" d="${p.l + p.c}"/></g>`).join('');
  const project = !!src, open = 1, REST = project ? 0 : 1, HOVER = project ? open : n === 'arena' ? 1 : 2.2;
  // where a part is at x, in mm of the drawing: a project part has its own way, ring and bench share one axis
  const off = (p, x) => { if (!project) return [ax * p.d * x, ay * p.d * x]; const u = step(x, p.w); return [p.v[0] * u, p.v[1] * u]; };
  const box = x => parts.reduce((b, p) => { const [X, Y] = off(p, x); return [Math.min(b[0], p.b[0] + X), Math.min(b[1], p.b[1] + Y), Math.max(b[2], p.b[2] + X), Math.max(b[3], p.b[3] + Y)]; }, [1e9, 1e9, -1e9, -1e9]);
  const frame = x => { const b = box(x), k = Math.max((b[2] - b[0]) / IW, (b[3] - b[1]) / IH) * 1.02; return [k, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
  // the view opens with the build, so the assembled one is not lost in the space it needs when taken apart
  let wide, near; const frames = () => { wide = frame(project ? 1 : 1.12); near = project ? frame(0) : wide; if (project) near[0] = Math.max(near[0] * 1.12, wide[0] * .66); }; frames(); let k = wide[0];
  let view = [0, 0, 1], X = 0;
  // a part that also turns round itself (the TRMNL board): its poses are drawn beforehand, because other lines hide each time
  const pose = (e, p) => { const [a, b, poses] = p.turn, n = Math.round(step(Math.min(1, X), [a, b]) * poses.length); if (n === (e.pose || 0)) return; e.pose = n; const q = n ? poses[n - 1] : {o: p.o, l: p.l + p.c, i: p.i}, s = e.querySelector('.s');
   e.querySelectorAll('.o, .veil').forEach(o => o.setAttribute('d', q.o)); e.querySelector('.l').setAttribute('d', q.l); s.setAttribute('viewBox', q.i.slice(0, 4).join(' ')); ['x', 'y', 'width', 'height'].forEach((k, i) => s.setAttribute(k, q.i[4 + i] * 10)); };
  const g = [...svg.children], put = x => {
   const m = project ? x : 1, [K, cx, cy] = near.map((v, i) => v + (wide[i] - v) * m); k = K; X = x; view = [(cx - k * W / 2) * 10, (cy - k * H / 2) * 10, k * W * 10];
   svg.setAttribute('viewBox', [view[0], view[1], view[2], k * H * 10].join(' ')); fit();
   g.forEach((e, i) => { e.setAttribute('transform', `translate(${off(parts[i], x).map(v => v * 10).join(' ')})`); parts[i].turn && pose(e, parts[i]); }); svg.style.setProperty('--ax', project ? Math.max(0, m) : 1); after && after(x); };
  const lines = g.map((e, i) => [[e.querySelector('.o'), longest(parts[i].o + '')], [e.querySelector('.l'), longest(parts[i].l + parts[i].c)]]);
  // ---- colour: one picture per part between its body and its lines. c: how far, 0..1. The cells that have not arrived yet are painted over it
 // in the colour of the body (a mask would say the same, but Safari then drops to a few frames a second). 63 tiles per drawing, one for each step
 // between nothing and everything; a part only picks its step. The cells are squares of 2 px on the opened drawing, set in the units of the part:
 // the grid rides along with it instead of shimmering through it.
 const tints = g.map((e, i) => ({e: e.querySelector('.c'), w: parts[i].w?.[0]})).filter(t => t.e), w0 = Math.min(...tints.map(t => t.w)), span = Math.max(...tints.map(t => t.w)) - w0 || 1;
 let c = 0, want = 0, r3 = 0, t3 = 0, near2 = false, tiles = [];
 // a part that starts its way later also gets its colour later. The inner half of the outline lies under the picture, so it gives way as softly
 const shade = () => tints.forEach(t => { const u = Math.max(0, Math.min(1, (c - (t.w - w0) / span * LAG) / (1 - LAG))), n = Math.round(u * u * (3 - 2 * u) * 64); if (n === t.n) return; t.n = n;
  const veil = t.e.querySelector('.veil'), part = n > 0 && n < 64; t.e.setAttribute('visibility', n ? 'visible' : 'hidden'); veil.parentNode.setAttribute('visibility', part ? 'inherit' : 'hidden');
  if (part) { veil.setAttribute('fill', `url(#tint${id}-${n})`); veil.nextSibling.setAttribute('opacity', 1 - n / 64); } });
 const veils = () => { let off = ''; const defs = Array.from({length: 63}, (_, i) => { const n = 63 - i, j = bayer.indexOf(n); off += `M${j & 7} ${j >> 3}h1v1h-1z`;
   return `<pattern id="tint${id}-${n}" width="8" height="8" patternUnits="userSpaceOnUse"><path d="${off}" style="fill:var(--ground,var(--bg))" shape-rendering="crispEdges"/></pattern>`; });
  svg.insertAdjacentHTML('beforeend', `<defs>${defs.join('')}</defs>`); tiles = [...svg.lastChild.children]; grid(); };
 let cell = 0; const grid = (size = cell) => tiles.forEach(t => t.setAttribute('patternTransform', `scale(${size})`));
 const fade = t => { c = Math.max(0, Math.min(1, c + (want ? 1 : -1) * Math.min(50, t - (t3 || t - 16)) / 1000 / V.tint)); t3 = t; shade(); r3 = c === want ? (t3 = 0) : requestAnimationFrame(fade); };
 const real = on => { if (!project) return; want = on; if (still) { c = want; return shade(); } if (c !== want) r3 ||= requestAnimationFrame(fade); };
 // the pictures come only when the drawing is near
  const look = () => { if (!project || !near2) return; const im = new Image(); im.src = root + src.replace('.webp', '-flat.webp');
   im.decode().then(() => svg.querySelectorAll('.s image').forEach(e => { e.setAttribute('width', im.naturalWidth); e.setAttribute('height', im.naturalHeight); e.setAttribute('href', im.src); })).catch(() => {}); };
  svg.insertAdjacentHTML('afterbegin', `<path class="ax" d="M${[-1, 1].map(e => [(wide[1] + e * ax * k * 5) * 10, (wide[2] + e * ay * k * (ax ? 5 : 3.95)) * 10].join(' ')).join('L')}"/>`);
  if (project) { shade(); new IntersectionObserver((es, ob) => { if (!es.some(e => e.isIntersecting)) return; ob.disconnect(); near2 = true; veils(); look(); }, {rootMargin: '800px 0px'}).observe(svg); }
  // line widths in screen px, set in drawing units so that dash lengths mean the same in every browser
  // the width is read only when the layout changes: reading it while the drawing moves would lay the page out again in every frame
  let cw = 0, ch = 0; const wd = () => cw ||= svg.clientWidth, ht = () => ch ||= svg.clientHeight; function fit() { const w = wd(); svg.style.setProperty('--u', k * W * 10 / w + 'px'); const s = CELL * wide[0] * W * 10 / w; if (s !== cell && isFinite(s)) grid(cell = s); } const measure = () => { cw = ch = 0; fit(); }; new ResizeObserver(measure).observe(svg.parentNode); fit();
  let x = REST, v = 0, goal = x, raf = 0, last = 0; put(x);
  const tick = t => { const dt = Math.min(34, t - (last || t - 16)) / 4000 * V.open / 100; last = t; for (let i = 0; i < 4; i++) { v += (-150 * (x - goal) - 22 * v) * dt; x += v * dt; } if (Math.abs(x - goal) < 5e-4 && Math.abs(v) < 5e-3) { x = goal; v = 0; raf = last = 0; } else raf = requestAnimationFrame(tick); put(x); };
  const to = y => { goal = y; real(project && (stage ? y > .25 : y === HOVER) ? 1 : 0); if (still) return put(x = y); if (x !== y || v) raf ||= requestAnimationFrame(tick); };
  const a = svg.closest('a, article'); if (!stage) { a.addEventListener('pointerenter', e => e.pointerType === 'mouse' && to(HOVER)); a.addEventListener('pointerleave', () => to(REST)); a.addEventListener('focusin', e => e.target.matches(':focus-visible') && to(HOVER)); a.addEventListener('focusout', () => to(REST)); }
  // drawing: t in seconds
  const end = () => V.pDraw, at = t => {
   const axis = pen(t, V.pDraw * .6, V.pDraw * .4), done = t >= end();
   lines.forEach((ls, i) => { const o = V.pStagger * .7 * i / Math.max(1, lines.length - 1), w = pen(t, V.pDraw * o, V.pDraw * (1 - V.pStagger * .7));
    ls.forEach(([p, len], j) => { const L = len + 2; p.style.strokeDasharray = done ? '' : `${L} ${L}`; p.style.strokeDashoffset = done ? '' : L * (1 - w); }); });
   svg.firstChild.style.strokeOpacity = `calc(${.5 * axis} * var(--ax, 1))`; };
  if (project && touch && !still && !stage && !window.scrollOpens) new IntersectionObserver(es => to(es[es.length - 1].isIntersecting ? HOVER : REST), {rootMargin: '-38% 0px -38% 0px'}).observe(svg);
  let r2 = 0, t0 = 0; const run = n => { t0 ||= n; const t = (n - t0) / 1000; at(t); r2 = t < end() ? requestAnimationFrame(run) : 0; };
  const play = () => { cancelAnimationFrame(r2); t0 = 0; r2 = requestAnimationFrame(run); };
  if (!still) { at(0); new IntersectionObserver((es, ob) => es.some(e => e.isIntersecting) && (ob.disconnect(), r2 || play()), {threshold: .35}).observe(svg); }
  // for a stage: the size of the field and the part of it that the drawing may fill (the rest is for labels), and where a part lies on screen
  const field = (w, h, iw = w, ih = h) => { W = w; H = h; IW = iw; IH = ih; cw = ch = 0; frames(); put(x); };
  const place = (i, X, Y, at = x) => { const m = project ? at : 1, [K, cx, cy] = near.map((v, j) => v + (wide[j] - v) * m), [dx, dy] = off(parts[i], at), w = wd(), s = w / (K * W); return [(X + dx - cx) * s + w / 2, (Y + dy - cy) * s + ht() / 2]; };
  if (svg.dataset.wide) big.addEventListener('change', () => field(...(big.matches ? svg.dataset.wide : svg.dataset.box || '11 8').split(' ').map(Number)));
  return {svg, parts, groups: g, field, place, still, get x() { return x; }, set onput(f) { after = f; }, play, end, to, look, at: t => { cancelAnimationFrame(r2); at(t); }};
 });
})();
