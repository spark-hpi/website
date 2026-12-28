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
 const [top, trace, wave, lit, city] = svg.children, [dot, tag, name] = city.children, B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16), N = 48, LATE = 20;                                                        // LATE: steps after the mainland is done, for Great Britain
 // smooth hills, s cells wide
 const hill = (x, y, s) => { const i = Math.floor(x / s), j = Math.floor(y / s), f = v => v * v * (3 - 2 * v), a = f(x / s - i), b = f(y / s - j); return (rnd(i, j) * (1 - a) + rnd(i + 1, j) * a) * (1 - b) + (rnd(i, j + 1) * (1 - a) + rnd(i + 1, j + 1) * a) * b; };
 const rnd = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
 // the mainland and Scandinavia: every piece of the outline larger than 500 000 km2 (.22 units per km, ten per unit, .84 as high, see tools/map_model.py)
 const size = d => { const p = d.match(/-?\d+/g).map(Number); let a = 0; for (let i = 0; i < p.length; i += 2) { const x = p[(i + 2) % p.length], y = p[(i + 3) % p.length]; a += p[i] * y - x * p[i + 1]; } return Math.abs(a) / 2; };
 const MAIN = M.top.split(/(?=M)/).filter(d => size(d) > 5e5 * 2.2 ** 2 * .84).join('');
 // Great Britain, the next largest: only the traces go there, through the strait of Dover (Vadim, comment 260)
 const ISLE = M.top.split(/(?=M)/).filter(d => size(d) > 1.5e5 * 2.2 ** 2 * .84 && size(d) <= 5e5 * 2.2 ** 2 * .84).join('');
 const STRAIT = [[-960, 290], [-1620, -60], [-1790, -480]];             // Wallonia, north of London and Manchester, as tools/map_model.py projects them: far enough inland to leave room for the dashes
 let key = '', now = -1, near = false, label = () => {}, field, born = [], rip = 0;
 const glow = d => d.forEach((v, i) => lit.children[i].setAttribute('d', v));
 // The map takes about a tenth of a second of pure computing. It is made in slices with the page free in between; at() (tools) finishes it at once
 let job = null;
 const raster = () => { const w = svg.clientWidth, k = [w, devicePixelRatio || 1, V.mCell].join(); if (!near || !w || k === key) return; key = k; born = []; field = null; glow(['', '']); job = build(); };     // waves of the old grid are dropped
 const step = () => { if (job?.next().done === false) return true; job = null; return false; }, finish = () => { while (step()); };
 const pump = () => { if (step()) setTimeout(pump); };
 function* build() {
  const w = svg.clientWidth, R = devicePixelRatio || 1, me = key;
  const u = W / w, b = svg.getBoundingClientRect(), C = Math.max(1, Math.round(V.mCell * R)) / R * u, VX = (x0 + x1 - W) / 2, VY = (y0 + y1 - H) / 2, X0 = VX - ((b.left * R) % 1) / R * u, Y0 = VY - (((b.top + scrollY) * R) % 1) / R * u, n = Math.ceil(W / C), m = Math.ceil(H / C);
  svg.style.setProperty('--u', u + 'px');
  // which cells are land: the large pieces filled into a canvas with one pixel per cell
  const T = [1 / C, 0, 0, 1 / C, -X0 / C, -Y0 / C], A = DITHER.covers(n, m, T, new Path2D(MAIN)), land = q => A[q * 4 + 3] > 127; if (!DITHER.reads) { yield; if (key !== me) return; }
  const A2 = DITHER.covers(n, m, T, new Path2D(ISLE)), isle = q => A2[q * 4 + 3] > 127, soil = q => land(q) || isle(q);
  // Dijkstra over the cells, eight neighbours, uneven ground so the ways wander like water
  const at = p => Math.floor((p[0] - X0) / C) + Math.floor((p[1] - Y0) / C) * n, src = at(M.a), D = new Float64Array(n * m).fill(1e9), from = new Int32Array(n * m).fill(-1), heap = [[0, src]]; D[src] = 0;
  const push = e => { let c = heap.push(e) - 1; while (c) { const p = c - 1 >> 1; if (heap[p][0] <= e[0]) break; heap[c] = heap[p]; c = p; } heap[c] = e; };
  const pop = () => { const t = heap[0], e = heap.pop(); if (heap.length) { let c = 0; for (;;) { let a = 2 * c + 1; if (a >= heap.length) break; if (a + 1 < heap.length && heap[a + 1][0] < heap[a][0]) a++; if (heap[a][0] >= e[0]) break; heap[c] = heap[a]; c = a; } heap[c] = e; } return t; };
  for (let count = 1; heap.length; count++) {
   if (!(count % 2500)) { yield; if (key !== me) return; }
   const [d, q] = pop(), i = q % n, j = q / n | 0; if (d > D[q]) continue;
   for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const I = i + a, J = j + b, v = J * n + I; if ((!a && !b) || I < 0 || J < 0 || I >= n || J >= m) continue; const e = d + (a && b ? 1.414 : 1) * (land(v) ? .25 + rnd(I, J) ** 2 * 3 : 9); if (e < D[v]) { D[v] = e; from[v] = q; push([e, v]); } }
  }
  yield; if (key !== me) return;
  const ds = []; for (let q = 0; q < n * m; q++) if (land(q)) ds.push(D[q]); ds.sort((a, b) => a - b); const far = ds[ds.length * .98 | 0], when = q => Math.min(.999, D[q] / far);
  const f = v => v.toFixed(1), sq = (i, j, s = 1) => `M${f(X0 + i * C)} ${f(Y0 + j * C)}h${f(s * C)}v${f(s * C)}h${f(-s * C)}z`, on = Array.from({length: N + LATE}, () => ''), front = [...on];
  // room: cells with nothing but land around them, CLEAR cells each way. Only there a trace or a via is drawn, so nothing touches the coast (Vadim, comment 257)
  const CLEAR = 2, row = new Uint8Array(n * m), room = new Uint8Array(n * m);
  for (const [from, to, step, len, lines, across] of [[null, row, 1, n, m, n], [row, room, n, m, n, 1]]) for (let l = 0; l < lines; l++) for (let i = 0, run = 0; i < len + CLEAR; i++) { const q = l * across + i * step; run = i < len && (from ? from[q] : soil(q)) ? run + 1 : 0; if (i >= CLEAR && run > 2 * CLEAR) to[q - CLEAR * step] = 1; }
  // The traces are routed like on a circuit board (Vadim, comment 247): a second Dijkstra on a coarser grid, G0 cells wide, that only knows eight
  // directions and never turns sharper than 45 degrees. A bend costs little and the ground is hilly, so the traces wander (comment 252). The wider grid is the clearance between two traces
  const G0 = 3, si = src % n, sj = src / n | 0, a0 = si % G0, b0 = sj % G0, gw = Math.floor((n - 1 - a0) / G0) + 1, gh = Math.floor((m - 1 - b0) / G0) + 1, DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1], cellAt = (x, y) => (b0 + y * G0) * n + a0 + x * G0;
  const root = (sj - b0) / G0 * gw + (si - a0) / G0, best = new Float64Array(gw * gh * 8).fill(1e9), back = new Int32Array(gw * gh * 8).fill(-1);
  const under = (x, y, d) => { for (let s = 0; s <= G0; s++) if (!room[cellAt(x, y) + s * (DX[d] + DY[d] * n)]) return true; return false; };      // a step over sea or along the coast: expensive and not drawn, the trace dives through a via to the other side of the board
  for (let d = 0; d < 8; d++) { best[root * 8 + d] = 0; push([0, root * 8 + d]); }
  for (let count = 1; heap.length; count++) { if (!(count % 2500)) { yield; if (key !== me) return; } const [c, v] = pop(); if (c > best[v]) continue; const d = v & 7, p = v >> 3, x = p % gw, y = p / gw | 0;
   for (const t of [0, 1, 7]) { const e = d + t & 7, I = x + DX[e], J = y + DY[e]; if (I < 0 || J < 0 || I >= gw || J >= gh) continue; const w = (J * gw + I) * 8 + e, z = c + (e & 1 ? 1.414 : 1) * (.12 + 14 * hill(I, J, 5) ** 3 + 1.5 * rnd(I, J) ** 2 + (under(x, y, e) ? 5 : 0)) + (t ? .2 : 0); if (z < best[w]) { best[w] = z; back[w] = v; push([z, w]); } } }
  yield; if (key !== me) return;
  // places all over the land, the furthest first; each is followed home until it meets a trace that is already there. No two traces run side by side:
  // as soon as one lies ahead, the new one bends into it. A place that is too close to a trace is left out
  const near8 = p => { let a = p * 8; for (let d = 1; d < 8; d++) if (best[p * 8 + d] < best[a]) a = p * 8 + d; return a; }, load = new Float32Array(gw * gh), next = new Int32Array(gw * gh).fill(-1), ends = [], used = p => p === root || next[p] >= 0;
  const beside = (p, d) => { const x = p % gw + DX[d], y = (p / gw | 0) + DY[d]; return x < 0 || y < 0 || x >= gw || y >= gh ? -1 : y * gw + x; }, hidden = (p, d) => under(p % gw, p / gw | 0, d), dirTo = (p, b) => { for (let d = 0; d < 8; d++) if (beside(p, d) === b) return d; return -1; };
  const goals = []; for (let y = 0; y < gh; y += 3) for (let x = 0; x < gw; x += 3) { const p = Math.min(gh - 1, y + (rnd(y + 9, x) * 3 | 0)) * gw + Math.min(gw - 1, x + (rnd(x, y) * 3 | 0)); const c = cellAt(p % gw, p / gw | 0); if (room[c] && land(c) && best[near8(p)] < 1e9) goals.push(p); }
  goals.sort((a, b) => best[near8(b)] - best[near8(a)]);
  const by = ([x, y], on) => { let q = -1, l = 1e9; for (let p = 0; p < gw * gh; p++) { const c = cellAt(p % gw, p / gw | 0), d = Math.hypot(X0 + (c % n) * C - x, Y0 + (c / n | 0) * C - y); if (d < l && room[c] && on(c)) { l = d; q = p; } } return q; };
  const CALAIS = by(STRAIT[0], land), KENT = by(STRAIT[1], isle), MIDLANDS = by(STRAIT[2], isle); if (CALAIS >= 0) goals.unshift(CALAIS);
  for (const p of goals) {
   if (used(p) || DX.some((_, d) => { const b = beside(p, d); return b >= 0 && used(b); })) continue; let v = near8(p), a = p; if (back[v] < 0 || hidden(p, dirTo(p, back[v] >> 3))) continue; ends.push(p);
   while (!used(a)) { const u = back[v], b = u >> 3, d = dirTo(a, b); let to = b; if (!used(b)) for (const t of [1, 7]) { const c = beside(a, d + t & 7); if (c >= 0 && c !== p && used(c) && next[c] !== a && !hidden(a, d + t & 7)) { to = c; break; } } next[a] = to; if (to !== b) break; v = u; a = b; }
  }
  for (const p of ends) for (let a = p, guard = 0; a >= 0 && a !== root && guard++ < 4000; a = next[a]) load[a]++;
  yield; if (key !== me) return;
  const done = new Set(), crest = [], bed = [], put = (i, j, sea, gb) => { const v = j * n + i; if (i < 0 || j < 0 || i >= n || j >= m || done.has(v) || !(sea || soil(v))) return; done.add(v); const d = sq(i, j); on[(gb === undefined ? when(v) : when(cellAt(CALAIS % gw, CALAIS / gw | 0)) + gb * BRIDGE) * N | 0] += d; bed.push([v, d, gb]); };   // cells of the front and of the traces, for the waves
  // every trace ends in a via: a ring with a hole, which stays open; so does one that dives, on both shores
  // pieces of fewer than FEW steps between two dives are left out
  const BRIDGE = .4, FEW = 4, steps = [], group = Int32Array.from({length: gw * gh}, (_, p) => p), top1 = p => { while (group[p] !== p) p = group[p] = group[group[p]]; return p; }, count = new Uint16Array(gw * gh), seen = new Uint8Array(gw * gh), dive = new Uint8Array(gw * gh);
  for (let p = 0; p < gw * gh; p++) { const b = next[p]; if (b < 0 || !load[p]) continue; if (hidden(p, dirTo(p, b))) dive[p] = dive[b] = 1; else { steps.push(p); group[top1(p)] = top1(b); } }
  for (const p of steps) count[top1(p)]++; const drawn = new Set(steps.filter(p => count[top1(p)] >= FEW || top1(p) === top1(root))); for (const p of drawn) seen[p] = seen[next[p]] = 1;
  for (const p of new Set([...ends, ...next.keys()].filter((p, i) => seen[p] && p !== root && (i < ends.length || dive[p])))) { const i = a0 + p % gw * G0, j = b0 + (p / gw | 0) * G0; done.add(j * n + i); for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) (a || c) && put(i + a, j + c); }
  for (const p of drawn) { const b = next[p], x = a0 + p % gw * G0, y = b0 + (p / gw | 0) * G0, dx = Math.sign(b % gw - p % gw), dy = Math.sign((b / gw | 0) - (p / gw | 0)), s = load[p] > 14 ? 3 : load[p] > 3 ? 2 : 1;
   for (let t = 0; t <= G0; t++) { const i = x + t * dx, j = y + t * dy; for (let a = 0; a < s; a++) for (let c = 0; c < s; c++) put(i + a - (s > 2), j + c - (s > 2)); if (dx && dy && t < G0) put(i + dx, j); } }
  // The way there is short and lies in the sea, which is slow ground: timed by distance it all lit up in one step and blinked (Vadim, comment 262). So the
  // signal arrives at Calais and then runs on along the line at a pace of its own, gb = 0..1 on that way
  // to Great Britain: from the via at Calais dashed under the strait, up again in Kent and on to a via in the Midlands
  if (CALAIS >= 0 && KENT >= 0 && MIDLANDS >= 0) {
   const xy = p => [a0 + p % gw * G0, b0 + (p / gw | 0) * G0], ring = (p, gb) => { const [i, j] = xy(p); done.add(j * n + i); for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) (a || c) && put(i + a, j + c, false, gb); };
   // from one node to the next, straight first or slanting first
   const way = (p, q, slant) => { let [i, j] = xy(p); const [I, J] = xy(q), o = [[i, j, 0]]; while (i !== I || j !== J) { const x = Math.sign(I - i), y = Math.sign(J - j), eq = Math.abs(I - i) - Math.abs(J - j), both = slant || !eq; const dx = both || eq > 0 ? x : 0, dy = both || eq < 0 ? y : 0; i += dx; j += dy; o.push([i, j, dx && dy ? dx : 0]); } return o; };
   const line = way(CALAIS, KENT, false), T = line.length - 1, inland = way(KENT, MIDLANDS, true), all = T + inland.length - 1; line.forEach(([i, j, x], t) => { if (t < 3 || t > T - 3 || (t - 3) % 4 > 1) return; put(i, j, true, t / all); if (x) put(i - x, j, true, t / all); });
   ring(KENT, T / all); ring(MIDLANDS, 1); inland.forEach(([i, j, x], t) => { put(i, j, false, (T + t) / all); if (x) put(i - x, j, false, (T + t) / all); });
  }
  for (let q = 0; q < n * m; q++) { if (!land(q)) continue; const i = q % n, j = q / n | 0; if (B[(j & 3) * 4 + (i & 3)] < .2) { const d = sq(i, j); front[when(q) * N | 0] += d; crest.push([q, d]); } }   // the front crosses all the land, the traces stay
  yield; if (key !== me) return;
  trace.innerHTML = on.map(d => `<path class="px" d="${d || 'M0 0'}"/>`).join(''); wave.innerHTML = front.map(d => `<path class="px new" d="${d || 'M0 0'}"/>`).join('');
  // the waves' own search: same cells and ground, a ring of bucket queues (no step is shorter than a bucket, .25) and a border that is never entered
  const P = n + 2, pad = q => q + 2 * (q / n | 0) + P + 1, ground = new Float64Array(P * (m + 2)), dry = new Uint8Array(P * (m + 2)), blank = new Float64Array(P * (m + 2)), G = new Float64Array(P * (m + 2)), lands = [];
  for (let q = 0; q < n * m; q++) { const v = pad(q), l = land(q); blank[v] = 1e6; ground[v] = l ? .25 + rnd(q % n, q / n | 0) ** 2 * 3 : 9; if (l) { dry[v] = 1; lands.push(q); } }
  for (const c of [...crest, ...bed]) c[0] = pad(c[0]);
  const O = [-P - 1, -P, -P + 1, -1, 1, P - 1, P, P + 1], L = O.map((o, a) => [0, 2, 5, 7].includes(a) ? 1.414 : 1), Q = Array.from({length: 64}, () => []), goal = lands.length * .98 | 0;
  const calais = CALAIS < 0 ? 0 : pad(cellAt(CALAIS % gw, CALAIS / gw | 0));
  field = e => {                                                           // e: pointer event, or none for Potsdam
   let s = src; const b = e && (e.clientX || e.clientY) && svg.getBoundingClientRect();
   if (b) { const x = ((e.clientX - b.left) * W / b.width + VX - X0) / C - .5, y = Math.max(0, Math.min(m, ((e.clientY - b.top) * W / b.width + VY - Y0) / C - .5)); let best = 1e12; for (const q of lands) { const d = (q % n - x) ** 2 + (((q / n | 0) - y) * .5) ** 2;   // sideways counts more: from the text below, the wave starts above the cursor
     if (d < best) { best = d; s = q; } } }
   let far = 0; s = pad(s); G.set(blank); G[s] = 0; for (const a of Q) a.length = 0; Q[0].push(s);
   for (let k = 0, got = 0; got < goal; k++) for (let a = Q[k & 63], q; got < goal && (q = a.pop()) !== undefined;) {
    const d = G[q]; if ((d * 4 | 0) !== k) continue; if (dry[q] && ++got === goal) far = d;
    for (let o = 0; o < 8; o++) { const v = q + O[o], t = d + L[o] * ground[v]; if (t < G[v]) { if ((t * 4 | 0) < (G[v] * 4 | 0)) Q[t * 4 & 63].push(v); G[v] = t; } }
   }
   return [crest, bed].map(cells => { const step = Array(N + LATE).fill(''); for (const [q, d, gb] of cells) step[(gb === undefined ? Math.min(.999, G[q] / far) : Math.min(1, G[calais] / far) + gb * BRIDGE) * N | 0] += d; return step; });
  };
  // Potsdam: a square at the root, its name directly at its upper right corner
  const i = src % n, j = src / n | 0, r = Math.round(4 * u / C), cx = X0 + (i + .5) * C, cy = Y0 + (j + .5) * C; dot.setAttribute('d', sq(i - r, j - r, 2 * r + 1));
  label = () => { const tx = cx + (r + 1) * C, ty = cy - (r + 1) * C, tw = (name.getComputedTextLength() || 62 * u) + 16 * u;
   for (const [a, v] of [['x', tx], ['y', ty - 23 * u], ['width', tw], ['height', 23 * u]]) tag.setAttribute(a, v); name.setAttribute('x', tx + 8 * u); name.setAttribute('y', ty - 6.5 * u); }; label();
  search(now);
 }
 const search = s => {                                                   // 0..1, one step of the search front
  now = s; for (let i = 0; i < N + LATE; i++) { const a = i / N, p = trace.children[i], w = wave.children[i]; if (!p) return; p.style.display = a < s ? '' : 'none'; p.classList.toggle('new', s < 1.12 && s - a < .12); w.style.display = a < s && s - a < .09 ? '' : 'none'; }
 };
 const fit = () => { raster(); pump(); search(now); }; new ResizeObserver(fit).observe(svg.parentNode); document.fonts.ready.then(() => label());
 if (!near) new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); near = true; fit(); } }, {rootMargin: '900px 0px'}).observe(svg);
 const lead = () => V.mDraw * 1.2, end = () => lead() + V.search * 1.6, at = t => {
  raster(); finish(); const l = pen(t, 0, V.mDraw), f = pen(t, V.mDraw * .7, V.mDraw * .6); top.style.strokeDasharray = l < 1 ? '1 1' : ''; top.style.strokeDashoffset = l < 1 ? 1 - l : ''; top.style.fillOpacity = f;
  city.style.opacity = f; search((t - lead()) / (V.search * 1.35));
 };
 let raf = 0; const run = () => { cancelAnimationFrame(raf); let t0 = 0; const f = n => { raster(); if (job) return raf = requestAnimationFrame(f); t0 ||= n; const t = (n - t0) / 1000; at(Math.min(t, end())); if (t < end()) raf = requestAnimationFrame(f); else { raf = 0; field?.(); } }; raf = requestAnimationFrame(f); };   // one idle field() warms the engine, so the first hover is quick
 // one wave per hover over what is there (#162): rivers light up where it passes, its front crosses the land
 const clear = () => { cancelAnimationFrame(rip); rip = 0; born = []; glow(['', '']); };
 const ripple = n => {
  born = born.filter(b => (b.s = Math.max(0, n - (b.t ??= n)) / 1000 / V.search) < 1.52);
  const d = ['', '']; for (const b of born) for (let i = 0; i < N + LATE; i++) { const h = b.s - i / N; if (h >= 0 && h < .1) { if (h < .05) d[0] += b.step[0][i]; d[1] += b.step[1][i]; } }
  glow(d); rip = born.length ? requestAnimationFrame(ripple) : 0;
 };
 const play = () => { clear(); run(); }, again = e => { if (still || raf || !field || now < 1.12 || born.length > 6) return; born.push({step: field(e)}); cancelAnimationFrame(rip); rip = requestAnimationFrame(ripple); };   // drawn in this frame
 at(still ? 99 : 0); if (!still) new IntersectionObserver((es, ob) => es.some(e => e.isIntersecting) && (ob.disconnect(), play()), {threshold: .35}).observe(svg);
 const card = svg.closest('a, article'); card.addEventListener('pointerenter', e => e.pointerType === 'mouse' && again(e)); card.addEventListener('focusin', e => e.target.matches(':focus-visible') && again());
 builds.push({svg, play, end, at: t => { clear(); cancelAnimationFrame(raf); raf = 0; at(t); }});
})();
