/* Hardware tours: Europe as a flat outline, a real Dijkstra search spreads from Potsdam over a grid of screen pixels and leaves what it found as a
   river system: the more places a stretch leads to, the wider it is. Sea is expensive and never drawn,
   islands stay outlines (Vadim, 28.12.). The search runs once; hover or focus then only sends a wave over the finished map (#161).
   A hover's wave starts at the land nearest to where the cursor came in (#183), by its own distance field over
   the same ground; focus and touch (no coordinates) start it in Potsdam.
   The map is computed once, when it comes near the screen. */
(() => {
 const svg = document.querySelector('.map'), M = MAP, still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('t');
 const [x0, y0, x1, y1] = M.box, k = Math.max((x1 - x0) / 11, (y1 - y0) / 8.6) * 1.03, W = k * 11, H = k * 8.6; svg.setAttribute('viewBox', [(x0 + x1 - W) / 2, (y0 + y1 - H) / 2, W, H].join(' '));
 svg.innerHTML = `<path class="o" pathLength="1" d="${M.top}"/><g></g><g></g><g><path class="px new"/><path class="px new"/></g><g class="city"><path class="dot"/><rect/><text>Potsdam</text></g>`;
 const [top, trace, wave, lit, city] = svg.children, [dot, tag, name] = city.children, B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16), N = 48;
 const rnd = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
 // the mainland and Scandinavia: every piece of the outline larger than 500 000 km2 (.22 units per km, ten per unit, .84 as high, see tools/map_model.py)
 const size = d => { const p = d.match(/-?\d+/g).map(Number); let a = 0; for (let i = 0; i < p.length; i += 2) { const x = p[(i + 2) % p.length], y = p[(i + 3) % p.length]; a += p[i] * y - x * p[i + 1]; } return Math.abs(a) / 2; };
 const MAIN = M.top.split(/(?=M)/).filter(d => size(d) > 5e5 * 2.2 ** 2 * .84).join('');
 let key = '', now = -1, near = false, label = () => {}, field, born = [], rip = 0;
 const glow = d => d.forEach((v, i) => lit.children[i].setAttribute('d', v));
 const raster = () => {
  const w = svg.clientWidth, R = devicePixelRatio || 1, k = [w, R, V.mCell].join(); if (!near || !w || k === key) return; key = k; born = []; glow(['', '']);     // waves of the old grid are dropped
  const u = W / w, b = svg.getBoundingClientRect(), C = Math.max(1, Math.round(V.mCell * R)) / R * u, VX = (x0 + x1 - W) / 2, VY = (y0 + y1 - H) / 2, X0 = VX - ((b.left * R) % 1) / R * u, Y0 = VY - (((b.top + scrollY) * R) % 1) / R * u, n = Math.ceil(W / C), m = Math.ceil(H / C);
  svg.style.setProperty('--u', u + 'px');
  // which cells are land: the large pieces filled into a canvas with one pixel per cell
  const c = document.createElement('canvas').getContext('2d', {willReadFrequently: true}); c.canvas.width = n; c.canvas.height = m; c.setTransform(1 / C, 0, 0, 1 / C, -X0 / C, -Y0 / C); c.fill(new Path2D(MAIN)); const A = c.getImageData(0, 0, n, m).data, land = q => A[q * 4 + 3] > 127;
  // Dijkstra over the cells, eight neighbours, uneven ground so the ways wander like water
  const at = p => Math.floor((p[0] - X0) / C) + Math.floor((p[1] - Y0) / C) * n, src = at(M.a), D = new Float64Array(n * m).fill(1e9), from = new Int32Array(n * m).fill(-1), heap = [[0, src]]; D[src] = 0;
  const push = e => { let c = heap.push(e) - 1; while (c) { const p = c - 1 >> 1; if (heap[p][0] <= e[0]) break; heap[c] = heap[p]; c = p; } heap[c] = e; };
  const pop = () => { const t = heap[0], e = heap.pop(); if (heap.length) { let c = 0; for (;;) { let a = 2 * c + 1; if (a >= heap.length) break; if (a + 1 < heap.length && heap[a + 1][0] < heap[a][0]) a++; if (heap[a][0] >= e[0]) break; heap[c] = heap[a]; c = a; } heap[c] = e; } return t; };
  while (heap.length) {
   const [d, q] = pop(), i = q % n, j = q / n | 0; if (d > D[q]) continue;
   for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const I = i + a, J = j + b, v = J * n + I; if ((!a && !b) || I < 0 || J < 0 || I >= n || J >= m) continue; const e = d + (a && b ? 1.414 : 1) * (land(v) ? .25 + rnd(I, J) ** 2 * 3 : 9); if (e < D[v]) { D[v] = e; from[v] = q; push([e, v]); } }
  }
  const ds = []; for (let q = 0; q < n * m; q++) if (land(q)) ds.push(D[q]); ds.sort((a, b) => a - b); const far = ds[ds.length * .98 | 0], when = q => Math.min(.999, D[q] / far);
  const f = v => v.toFixed(1), sq = (i, j, s = 1) => `M${f(X0 + i * C)} ${f(Y0 + j * C)}h${f(s * C)}v${f(s * C)}h${f(-s * C)}z`, on = Array.from({length: N}, () => ''), front = [...on];
  const flow = new Float32Array(n * m), gap = 8, done = new Set(), crest = [], bed = [];   // cells of the front and of the rivers, for the waves
  for (let y = 0; y < m; y += gap) for (let x = 0; x < n; x += gap) { let q = (y + (rnd(y + 9, x) * gap | 0)) * n + x + (rnd(x, y) * gap | 0); if (q < n * m && land(q)) for (; q >= 0; q = from[q]) flow[q]++; }   // one place per patch, followed home
  for (let q = 0; q < n * m; q++) {
   if (!land(q)) continue; const i = q % n, j = q / n | 0, t = when(q), l = t * N | 0, th = B[(j & 3) * 4 + (i & 3)];
   if (th < .2) { const d = sq(i, j); front[l] += d; crest.push([q, d]); }   // the front crosses all the land, the rivers stay
   if (!flow[q]) continue; const s = flow[q] > 40 ? 3 : flow[q] > 7 ? 2 : 1;
   for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) { const I = i + a - (s > 2), v = I + (j + b - (s > 2)) * n; if (!done.has(v) && land(v)) { done.add(v); const d = sq(I, v / n | 0); on[l] += d; bed.push([v, d]); } }
  }
  trace.innerHTML = on.map(d => `<path class="px" d="${d || 'M0 0'}"/>`).join(''); wave.innerHTML = front.map(d => `<path class="px new" d="${d || 'M0 0'}"/>`).join('');
  // the waves' own search: same cells and ground, a ring of bucket queues (no step is shorter than a bucket, .25) and a border that is never entered
  const P = n + 2, pad = q => q + 2 * (q / n | 0) + P + 1, ground = new Float64Array(P * (m + 2)), dry = new Uint8Array(P * (m + 2)), blank = new Float64Array(P * (m + 2)), G = new Float64Array(P * (m + 2)), lands = [];
  for (let q = 0; q < n * m; q++) { const v = pad(q), l = land(q); blank[v] = 1e6; ground[v] = l ? .25 + rnd(q % n, q / n | 0) ** 2 * 3 : 9; if (l) { dry[v] = 1; lands.push(q); } }
  for (const c of [...crest, ...bed]) c[0] = pad(c[0]);
  const O = [-P - 1, -P, -P + 1, -1, 1, P - 1, P, P + 1], L = O.map((o, a) => [0, 2, 5, 7].includes(a) ? 1.414 : 1), Q = Array.from({length: 64}, () => []), goal = lands.length * .98 | 0;
  field = e => {                                                           // e: pointer event, or none for Potsdam
   let s = src; const b = e && (e.clientX || e.clientY) && svg.getBoundingClientRect();
   if (b) { const x = ((e.clientX - b.left) * W / b.width + VX - X0) / C - .5, y = Math.max(0, Math.min(m, ((e.clientY - b.top) * W / b.width + VY - Y0) / C - .5)); let best = 1e12; for (const q of lands) { const d = (q % n - x) ** 2 + (((q / n | 0) - y) * .5) ** 2;   // sideways counts more: from the text below, the wave starts above the cursor
     if (d < best) { best = d; s = q; } } }
   let far = 0; s = pad(s); G.set(blank); G[s] = 0; for (const a of Q) a.length = 0; Q[0].push(s);
   for (let k = 0, got = 0; got < goal; k++) for (let a = Q[k & 63], q; got < goal && (q = a.pop()) !== undefined;) {
    const d = G[q]; if ((d * 4 | 0) !== k) continue; if (dry[q] && ++got === goal) far = d;
    for (let o = 0; o < 8; o++) { const v = q + O[o], t = d + L[o] * ground[v]; if (t < G[v]) { if ((t * 4 | 0) < (G[v] * 4 | 0)) Q[t * 4 & 63].push(v); G[v] = t; } }
   }
   return [crest, bed].map(cells => { const step = Array(N).fill(''); for (const [q, d] of cells) step[Math.min(.999, G[q] / far) * N | 0] += d; return step; });
  };
  // Potsdam: a square at the root, its name directly at its upper right corner
  const i = src % n, j = src / n | 0, r = Math.round(4 * u / C), cx = X0 + (i + .5) * C, cy = Y0 + (j + .5) * C; dot.setAttribute('d', sq(i - r, j - r, 2 * r + 1));
  label = () => { const tx = cx + (r + 1) * C, ty = cy - (r + 1) * C, tw = (name.getComputedTextLength() || 62 * u) + 16 * u;
   for (const [a, v] of [['x', tx], ['y', ty - 23 * u], ['width', tw], ['height', 23 * u]]) tag.setAttribute(a, v); name.setAttribute('x', tx + 8 * u); name.setAttribute('y', ty - 6.5 * u); }; label();
 };
 const search = s => {                                                   // 0..1, one step of the search front
  now = s; for (let i = 0; i < N; i++) { const a = i / N, p = trace.children[i], w = wave.children[i]; if (!p) return; p.style.display = a < s ? '' : 'none'; p.classList.toggle('new', s < 1.12 && s - a < .12); w.style.display = a < s && s - a < .09 ? '' : 'none'; }
 };
 const fit = () => { raster(); search(now); }; new ResizeObserver(fit).observe(svg.parentNode); document.fonts.ready.then(() => label());
 if (!near) new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); near = true; fit(); } }, {rootMargin: '900px 0px'}).observe(svg);
 const lead = () => V.mDraw * 1.2, end = () => lead() + V.search * 1.6, at = t => {
  raster(); const l = pen(t, 0, V.mDraw), f = pen(t, V.mDraw * .7, V.mDraw * .6); top.style.strokeDasharray = l < 1 ? '1 1' : ''; top.style.strokeDashoffset = l < 1 ? 1 - l : ''; top.style.fillOpacity = f;
  city.style.opacity = f; search((t - lead()) / (V.search * 1.35));
 };
 let raf = 0; const run = () => { cancelAnimationFrame(raf); let t0 = 0; const f = n => { t0 ||= n; const t = (n - t0) / 1000; at(Math.min(t, end())); if (t < end()) raf = requestAnimationFrame(f); else { raf = 0; field?.(); } }; raf = requestAnimationFrame(f); };   // one idle field() warms the engine, so the first hover is quick
 // one wave per hover over what is there (#162): rivers light up where it passes, its front crosses the land
 const clear = () => { cancelAnimationFrame(rip); rip = 0; born = []; glow(['', '']); };
 const ripple = n => {
  born = born.filter(b => (b.s = Math.max(0, n - b.t) / 1000 / V.search) < 1.2);
  const d = ['', '']; for (const b of born) for (let i = 0; i < N; i++) { const h = b.s - i / N; if (h >= 0 && h < .1) { if (h < .05) d[0] += b.step[0][i]; d[1] += b.step[1][i]; } }
  glow(d); rip = born.length ? requestAnimationFrame(ripple) : 0;
 };
 const play = () => { clear(); run(); }, again = e => { if (still || raf || now < 1.12 || born.length > 6) return; const t = performance.now(); born.push({t, step: field(e)}); cancelAnimationFrame(rip); ripple(t); };   // drawn in this frame
 at(still ? 99 : 0); if (!still) new IntersectionObserver((es, ob) => es.some(e => e.isIntersecting) && (ob.disconnect(), play()), {threshold: .35}).observe(svg);
 const card = svg.closest('a, article'); card.addEventListener('pointerenter', e => e.pointerType === 'mouse' && again(e)); card.addEventListener('focusin', e => e.target.matches(':focus-visible') && again());
 builds.push({svg, play, end, at: t => { clear(); cancelAnimationFrame(raf); raf = 0; at(t); }});
})();
