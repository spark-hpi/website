/* Maker Night 2027: the two robots in the ring do a burnout while the card is hovered or focused. They drive into each other, stand there
   with spinning tracks and push; rubber on the floor, smoke of whole square pixels behind every track. The longer, the stronger, after
   V.boom seconds they blow into their CAD parts (tools/burnout_model.py), which fly off the screen. The ring stays empty with burn marks,
   new robots stand in it only after it was out of sight.
   Motion has one source (Vadim, 28.12., #193): where the robot is (pos) and how far its belts have run (pos + slip). Wheels and links are
   drawn from that one belt distance. slip only grows while they stand head to head and the hand is on the card: driving in, backing off
   and being shoved, the links on the floor stand still.
   In a list of projects (a link instead of an article) they only drive together and push a little: no smoke, no rubber, no bang (Vadim, comment 265).
   The smoke comes from a seeded dice and B.burn steps in 1/60 s, so a second t looks the same every time (B.burn, tools/film.py). */
(() => {
 const B = (window.builds || []).find(b => b.svg.dataset.draw === 'arena'); if (!B) return;
 const svg = B.svg, gentle = !svg.closest('article'), card = svg.closest('article, a'), all = [...svg.querySelectorAll('g')], ring = all.slice(0, 1), robots = all.slice(1),
  still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('t');
 // mm of the ring (scenes_model.py): Z0 floor under the tracks, S robot scale, FACE = +1 for robot a (looks along +Y), -1 for b
 const C = .866, Z0 = 134, S = 2.3, FACE = [1, -1], MEET = 92, FLASH = .05, OUT = 2.4, clamp = v => Math.max(0, Math.min(1, v)), soft = v => { v = clamp(v); return v * v * v * (v * (v * 6 - 15) + 10); };
 const scr = (X, Y, Z) => [C * (Y - X) * 10, ((X + Y) / 2 - Z) * 10];                      // world mm -> drawing units
 const local = (i, x, y, z) => [-FACE[i] * y * S, FACE[i] * ((x - 11) * S - 122), z * S + Z0];  // robot (CAD mm, x forward) -> world, where it is drawn
 // the track, CAD mm (zumo.glb) = Pololu 22T track set, pololu.com/file/0J1359/pololu-track-set-dimensions.pdf: sprockets of 35 mm, 48 mm apart,
 // 39 mm over the track, 22 teeth. Wheel angle = belt distance / WHEEL_R. Openings of the sprocket: six, as on the real part
 const AXLES = [-17.7, 30.5], AXLE_Z = 19.5, WHEEL_R = 17.5, TRACK_R = 19.5, RUN = AXLES[1] - AXLES[0], LOOP = 2 * (RUN + Math.PI * WHEEL_R), LINKS = 22, PITCH = LOOP / LINKS, SPOKES = 6;
 // speeds in ring mm/s (= CAD mm/s x S). The real Zumo does 650 mm/s (pololu.com/product/5012); at 60 frames per second a belt that runs more than
 // half a pitch per frame seems to run backwards (281 mm/s here), so the motors stay well below: full burnout is .3 pitch per frame, shoving included .37
 const DRIVE = 220, BACK = 220, SPIN0 = 170, SPIN1 = .3 * PITCH * S * 60;
 const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
 const cv = document.createElement('canvas'), ctx = cv.getContext('2d'); cv.className = 'smoke'; cv.setAttribute('aria-hidden', 'true'); if (!gentle) svg.after(cv);
 const ns = (tag, cls) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); e.setAttribute('class', cls); return e; };
 const marks = ns('path', 'rubber'), wheels = robots.map(g => [g.appendChild(ns('path', 'o wheel')), g.appendChild(ns('path', 'l wheel'))]), belts = robots.map(g => g.appendChild(ns('path', 'belt'))); svg.insertBefore(marks, robots[0]);
 let st, seed, base, ringAt, shards = null, fdt = 1 / 60;
 const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
 const reset = () => { seed = 7; st = {t: 0, h: 0, e: 0, s: 0, v: 0, w: 0, c: 0, k: 0, slip: 0, m: 0, boom: -1, spent: false, gone: false, out: false, hold: false, due: [0, 0, 0, 0], puffs: [], bits: []}; };
 // where robot i is along its own way forward, and how far its belts have run: both robots share the shove c, one forward, one back
 const pos = i => st.s + FACE[i] * st.c, belt = i => pos(i) + st.slip;
 // ---- smoke
 const puff = (x, y, z, vx, vy, vz, r0, r1, life, rise = 45) => st.puffs.push({x, y, z, vx, vy, vz, r0, r1, life, rise, age: 0, fast: 1});
 const emit = dt => { const rate = V.smoke / 100 * (st.e * 11 + 46 * st.h ** 1.6) * clamp(st.w / SPIN0);                  // smoke only from a track that slips
  for (let k = 0; k < 4; k++) { const i = k >> 1, f = FACE[i], side = k & 1 ? 1 : -1;
   for (st.due[k] += rate * dt; st.due[k] >= 1; st.due[k]--) { const v = (90 + 560 * st.h) * (.12 + rnd());                       // from hardly moving to far: one plume from the track on
    // out from under the rear end of the track, thrown back along the floor, then it rises
    puff(side * 97 + (rnd() - .5) * 28, f * (-305 + pos(i)) + (rnd() - .5) * 24, Z0 + 6, side * v * .22 * rnd() + (rnd() - .5) * 60, -f * v, 20 + 80 * rnd(), 19 + 9 * rnd(), 28 + 50 * st.h ** 1.4 + 22 * rnd(), .55 + .5 * rnd() + .8 * st.h, 20 + 90 * st.h);
    // the root: thick and short lived right at the track, so the plume never comes loose from its robot
    puff(side * 97 + (rnd() - .5) * 30, f * (-305 + pos(i)) + (rnd() - .5) * 30, Z0 + 6, (rnd() - .5) * 70, -f * v * .3 * rnd(), 30 + 60 * rnd(), 20, 34 + 20 * st.h, .25 + .25 * rnd(), 0); } } };
 const explode = () => { st.boom = 0; st.hold = false; st.h = st.e = st.v = st.w = 0;
  st.puffs.forEach(p => { p.fast = 3.6; });
  FACE.forEach((f, i) => { const y = f * (-202 + pos(i));
   for (let n = 0; n < 34; n++) { const a = rnd() * 6.283, v = 300 + 1300 * rnd(); puff((rnd() - .5) * 60, y + (rnd() - .5) * 80, Z0 + 20 + 50 * rnd(), Math.cos(a) * v, Math.sin(a) * v, 60 + 520 * rnd() * rnd(), 34, 50 + 62 * rnd(), .4 + .8 * rnd(), 70); }
   for (let n = 0; n < 9; n++) puff((rnd() - .5) * 70, y + (rnd() - .5) * 70, Z0 + 10, (rnd() - .5) * 90, (rnd() - .5) * 90, 60 + 120 * rnd(), 26, 40 + 26 * rnd(), 1.1 + 1.3 * rnd(), 60 + 50 * rnd());        // what is left smoulders
   for (let n = 0; n < 150; n++) { const a = rnd() * 6.283, v = 500 + 2300 * rnd(); st.bits.push({x: (rnd() - .5) * 90, y: y + (rnd() - .5) * 120, z: Z0 + 50, vx: Math.cos(a) * v * .8, vy: Math.sin(a) * v * .8, vz: 200 + 1100 * rnd(), age: 0, life: .5 + .9 * rnd(), size: 1 + (rnd() < .4) + (rnd() < .12), tone: n % 3}); } }); };
 const step = dt => { const q = st, boom = q.boom >= 0, on = q.hold && !boom && !q.spent, to = (v, goal, up, down) => v + (goal - v) * (1 - Math.exp(-dt / (goal > v ? up : down)));
  q.t += dt;
  if (gentle) q.h = 0; else if (on) q.h = Math.min(1, q.h + dt / V.boom); else q.h = Math.max(0, q.h - (q.h / .8 + .03) * dt);        // short attack, soft release
  q.e = to(q.e, on ? .4 + .6 * q.h : 0, .07, .3);
  if (!boom && !q.gone) { const k = Math.min(1, 1 / (60 * fdt));                                             // a slow screen gets slower belts
   if (q.s < MEET) {                                                                                        // room in front: they roll, no slip
    q.v = to(q.v, on ? DRIVE * k : -Math.min(BACK * k, 3 * q.s), .07, .07); q.s = Math.max(0, q.s + q.v * dt); q.w = 0;
    if (q.s >= MEET) { q.s = MEET; q.w = q.v; q.v = 0; q.k = 0; }                                                    // they hit: the bodies stop, the belts run on
    else if (!on && q.s < .05 && q.v > -3) q.s = q.v = 0; }
   else { q.w = to(q.w, on ? (SPIN0 + (SPIN1 - SPIN0) * q.h) * k : 0, .07, .06); if (!on && q.w < 4) { q.w = 0; q.s = MEET - 1e-3; } }  // head to head; let go: spin down, then back off
   q.slip += q.w * dt;
   // the shove: whoever grips more just now moves the other back. They shake visibly from the moment they touch, a little more towards the end (Vadim, comment 243)
   q.c = q.s < MEET ? 0 : clamp(q.w / SPIN0) * (1.6 + .6 * q.h) * (.6 * Math.sin(q.k * 38) + .4 * Math.sin(q.k * 57)); q.k += dt; }
  q.m = boom || q.gone ? 1 : on ? Math.min(1, q.m + q.w / SPIN0 * dt * 1.5) : Math.max(0, q.m - dt / 3.5);
  if (gentle) q.m = 0; else if (q.gone) ; else if (q.boom < 0) { emit(dt); if (q.h >= 1) explode(); } else if ((q.boom += dt) >= OUT && (q.out || q.boom > 12)) { q.boom = -1; q.spent = q.gone = true; }
  q.puffs = q.puffs.filter(p => (p.age += dt * p.fast) < p.life); q.bits = q.bits.filter(p => (p.age += dt) < p.life); };
 // ---- where the canvas lies over the drawing; cells of the smoke = its pixels
 let G = null;
 const measure = () => { const M = st.boom >= 0 || st.gone ? 240 : 72, w = svg.clientWidth, px = w < 420 ? Math.max(2, V.smokePx - 1) : V.smokePx, r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, head = card.closest('section').querySelector('h2').getBoundingClientRect().bottom;
  const L = Math.floor(Math.max(0, Math.min(M, r.left)) / px), R = Math.floor(Math.max(0, Math.min(M, document.documentElement.clientWidth - r.right)) / px), T = Math.floor(Math.max(0, M > 72 ? Math.min(M, r.top - card.closest('section').getBoundingClientRect().top) : Math.min(M, r.top - head - 6)) / px), D = Math.floor((M > 72 ? 150 : 22) / px);
  const box = card.getBoundingClientRect(), W = L + R + Math.ceil(w / px), H = T + D + Math.floor(svg.clientHeight / px), u = vb.width / w, k = [w, px, L, T, vb.x, vb.y, u].join();
  if (G && G.k === k) return;
  cv.width = W; cv.height = H; Object.assign(cv.style, {left: r.left - box.left - L * px + 'px', top: r.top - box.top - T * px + 'px', width: W * px + 'px', height: H * px + 'px'});
  G = {k, W, H, px, u, L, T, x: vb.x - L * px * u, y: vb.y - T * px * u, c: px * u, img: ctx.createImageData(W, H)};
  // silhouettes of the robots in cells, so that they hide the smoke behind them
  const m = document.createElement('canvas'); m.width = W; m.height = H; const k2 = m.getContext('2d', {willReadFrequently: true});
  G.mask = robots.map(g => { if (!DITHER.reads) { const p = new Path2D(g.querySelector('.o').getAttribute('d')); return Uint8Array.from({length: W * H}, (_, i) => k2.isPointInPath(p, G.x + (i % W + .5) * G.c, G.y + ((i / W | 0) + .5) * G.c, 'evenodd')); }   // scrambled pixels: the shape itself is asked
   k2.setTransform(1, 0, 0, 1, 0, 0); k2.clearRect(0, 0, W, H); k2.setTransform(1 / G.c, 0, 0, 1 / G.c, -G.x / G.c, -G.y / G.c); k2.fill(new Path2D(g.querySelector('.o').getAttribute('d')), 'evenodd');
   const a = k2.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H); for (let i = 0; i < out.length; i++) out[i] = a[i * 4 + 3] > 110; return out; }); };
 // is the point behind robot i? the way to the eye runs along (1,1,1): does it go through the robot's box
 const behind = (i, x, y, z) => { const c = FACE[i] * (-202 + pos(i)); if (y < c) return true;      // a whole cloud beyond the robot's middle stays behind it, also where its rim reaches past the box (Vadim, comment 248)
  const lo = [-113, c - 100, Z0], hi = [113, c + 100, Z0 + 90], p = [x, y, z]; let a = 0, b = 1e9; for (let k = 0; k < 3; k++) { a = Math.max(a, lo[k] - p[k]); b = Math.min(b, hi[k] - p[k]); } return a > 0 && a < b; };
 const ink = () => [['#ffffff', V.sMid, V.bg]].map(l => l.map(h => [1, 3, 5].map(j => parseInt(h.slice(j, j + 2), 16))))[0];
 const smoke = off => { const {W, H, img, c} = G, d = img.data, tone = ink(); d.fill(0);
  const set = (j, t) => { const o = j * 4, col = tone[t]; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255; };
  const at = p => { const k = .42 * (1 - Math.exp(-p.age / .42)), x = p.x + p.vx * k, y = p.y + p.vy * k, z = p.z + p.vz * k + p.rise * p.age * p.age; return [x, y, z]; };
  const list = st.puffs.map(p => { const [x, y, z] = at(p); return {p, x, y, z, d: x + y + z}; }).sort((a, b) => a.d - b.d);
  for (const {p, x, y, z} of list) { const [sx, sy] = scr(x, y, z), a = p.age / p.life, r = (p.r0 + (p.r1 - p.r0) * Math.sqrt(a)) * 10 / c, ci = (sx - G.x) / c, cj = (sy - G.y) / c;
   const edge = clamp(Math.min(ci, W - ci, cj, H - cj) / 7), strength = clamp(p.age / .07) * (1 - a) ** .8 * edge; if (strength < .04) continue;
   const hide = robots.map((g, i) => st.boom < 0 && !st.gone && behind(i, x, y, z));
   for (let j = Math.max(0, Math.floor(cj - r)); j <= Math.min(H - 1, cj + r); j++) for (let i = Math.max(0, Math.floor(ci - r)); i <= Math.min(W - 1, ci + r); i++) {
    const dx = (i + .5 - ci) / r, dy = (j + .5 - cj) / r, q = dx * dx + dy * dy; if (q > 1) continue;
    if (strength * (1.75 - 1.6 * q) < BAYER[(j & 3) * 4 + (i & 3)]) continue;
    const n = j * W + i; if (hide.some((h, k) => { if (!h) return false; const mi = i - off[k][0], mj = j - off[k][1]; return mi >= 0 && mj >= 0 && mi < W && mj < H && G.mask[k][mj * W + mi]; })) continue;
    // lit from the upper left: white tops, blue bellies, a dark seam underneath
    const lit = -(dx * .5 + dy * .86) * Math.sqrt(q) + (BAYER[((j + 2) & 3) * 4 + ((i + 1) & 3)] - .5) * .5;
    set(n, lit > -.22 ? 0 : lit > -.62 ? 1 : 2); } }
  const dot = (ci, cj, n, t) => { for (let j = cj; j < cj + n; j++) for (let i = ci; i < ci + n; i++) if (i >= 0 && j >= 0 && i < W && j < H) set(j * W + i, t); };
  if (st.boom >= 0 && st.boom < .5) { const R = 120 + 1500 * st.boom, s = 1.5 * (1 - st.boom / .5), w = 46 * (1 - st.boom);                              // the shock runs over the floor
   for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const sx = (G.x + (i + .5) * c) / 10, sy = (G.y + (j + .5) * c) / 10 + Z0, q = 1 - Math.abs(Math.hypot(sx / C, 2 * sy) / Math.SQRT2 - R) / w; if (q > 0 && q * s > BAYER[(j & 3) * 4 + (i & 3)]) set(j * W + i, 0); } }
  if (st.boom >= 0 && st.boom < .3) FACE.forEach((f, i) => { const [sx, sy] = scr(0, f * (-202 + pos(i)), Z0 + 45), r = (130 + 250 * soft(st.boom / .12)) * 10 / c, ci = (sx - G.x) / c, cj = (sy - G.y) / c, s = 1.9 * (1 - st.boom / .3);
   for (let j = Math.floor(cj - r); j <= cj + r; j++) for (let i = Math.floor(ci - r); i <= ci + r; i++) { const q = Math.hypot(i + .5 - ci, (j + .5 - cj) * 1.3) / r; if (q < 1 && i >= 0 && j >= 0 && i < W && j < H && s * (1.5 - q) > BAYER[(j & 3) * 4 + (i & 3)]) set(j * W + i, q > .78 ? 1 : 0); } });
  for (const p of st.bits) { const k = .5 * (1 - Math.exp(-p.age / .5)), [sx, sy] = scr(p.x + p.vx * k, p.y + p.vy * k, Math.max(Z0, p.z + p.vz * p.age - 1300 * p.age * p.age));
   if (p.age / p.life < .7 || (p.age * 30 & 1)) dot(Math.floor((sx - G.x) / c), Math.floor((sy - G.y) / c), p.size, p.tone); }
  ctx.putImageData(img, 0, 0); };
 // ---- rubber: whole cells on the floor behind every track, from where the robot came
 let said = '';
 const rubber = () => { const key = st.m ? [G.k, Math.round(st.m * 24), Math.round(st.s / 3), st.boom >= 0 || st.gone].join() : ''; if (key === said) return; said = key; let d = '';
  if (st.m) FACE.forEach((f, i) => [-1, 1].forEach(side => { const from = -355, to = -262 + pos(i), pts = [scr(side * 80, f * from, Z0), scr(side * 113, f * from, Z0), scr(side * 80, f * to, Z0), scr(side * 113, f * to, Z0)];
   const xs = pts.map(p => (p[0] - G.x) / G.c), ys = pts.map(p => (p[1] - G.y) / G.c);
   for (let j = Math.floor(Math.min(...ys)); j <= Math.max(...ys); j++) for (let i = Math.floor(Math.min(...xs)); i <= Math.max(...xs); i++) {
    const sx = G.x + (i + .5) * G.c, sy = G.y + (j + .5) * G.c, m = sx / C / 10, p = 2 * (sy / 10 + Z0), X = (p - m) / 2, Y = f * (p + m) / 2;
    if (side * X < 80 || side * X > 113 || Y < from || Y > to) continue;
    if (st.m * (.35 + .75 * clamp((Y - from) / 90)) > BAYER[(j & 3) * 4 + (i & 3)]) d += `M${Math.round(G.x + i * G.c)} ${Math.round(G.y + j * G.c)}h${Math.ceil(G.c)}v${Math.ceil(G.c)}h${-Math.ceil(G.c)}z`; } }));
  // burnt floor where they blew up
  if (st.boom >= 0 || st.gone) for (let j = 0; j < G.H; j++) for (let i = 0; i < G.W; i++) { const m = (G.x + (i + .5) * G.c) / C / 10, p = 2 * ((G.y + (j + .5) * G.c) / 10 + Z0), X = (p - m) / 2, Y = (p + m) / 2;
   const v = Math.max(...FACE.map((f, i) => { const y = Y - f * (-202 + pos(i)), a = Math.atan2(y, X); return 1.15 - Math.hypot(X, y) / (105 + 26 * Math.sin(a * 5 + f) + 18 * Math.sin(a * 11 + 2 * f)); })); if (v > BAYER[(j & 3) * 4 + (i & 3)] && Math.hypot(X, Y) < 330) d += `M${Math.round(G.x + i * G.c)} ${Math.round(G.y + j * G.c)}h${Math.ceil(G.c)}v${Math.ceil(G.c)}h${-Math.ceil(G.c)}z`; }
  marks.setAttribute('d', d); };
 // ---- links moving round the belts: top run forward, down at the front, back along the floor. l = way along the belt at the sprockets' radius;
 // on the floor a link stands still as long as the robot rolls. r = distance from the middle of the belt's loop
 const on = (l, r) => { l = ((l % LOOP) + LOOP) % LOOP; const arc = Math.PI * WHEEL_R;
  if (l < RUN) return [AXLES[0] + l, AXLE_Z + r]; l -= RUN; if (l < arc) return [AXLES[1] + r * Math.sin(l / WHEEL_R), AXLE_Z + r * Math.cos(l / WHEEL_R)]; l -= arc;
  if (l < RUN) return [AXLES[1] - l, AXLE_Z - r]; const a = (l - RUN) / WHEEL_R; return [AXLES[0] - r * Math.sin(a), AXLE_Z - r * Math.cos(a)]; };
 const teeth = (i, run) => { const y = -49 * FACE[i], line = (a, b) => `M${scr(...local(i, ...a)).map(Math.round)}L${scr(...local(i, ...b)).map(Math.round)}`; let d = '';
  for (let k = 0; k < LINKS; k++) { const l = (((k * PITCH + run) % LOOP) + LOOP) % LOOP, [x, z] = on(l, TRACK_R), [x2, z2] = on(l, 15); d += line([x, y, z], [x2, y, z2]); if (l < RUN) [-1, 1].forEach(s => d += line([x, s * 48, 39.5], [x, s * 36, 39.5])); }
  return d; };
 // ---- the two wheels on the near side: a plain disc over the drawn one, on it rim, hub and the openings that turn with the belt (Vadim, 28.12.)
 const RIM = 15, HUB = 3.4;
 const roll = (i, run) => { const y = -48.5 * FACE[i], at = (cx, r, a) => scr(...local(i, cx + r * Math.sin(a), y, AXLE_Z + r * Math.cos(a))).map(Math.round), ring = (cx, r) => 'M' + Array.from({length: 28}, (_, k) => at(cx, r, k * Math.PI / 14).join(' ')).join('L') + 'z'; let disc = '', d = '';
  for (const cx of AXLES) { disc += ring(cx, RIM); d += ring(cx, RIM) + ring(cx, HUB);
   for (let k = 0; k < SPOKES; k++) { const a = run / WHEEL_R + k * 2 * Math.PI / SPOKES, arc = (r, from, to) => Array.from({length: 5}, (_, n) => at(cx, r, a + from + (to - from) * n / 4).join(' ')); d += 'M' + [...arc(RIM - 2.4, -.36, .36), ...arc(HUB + 2.4, .26, -.26)].join('L') + 'z'; } }
  return [disc, d]; };
 // once moved they stay where they are, nothing jumps back
 const turned = i => { const run = belt(i) / S, moved = st.slip || st.s; const r = moved ? roll(i, run) : ['', '']; wheels[i].forEach((e, k) => e.setAttribute('d', r[k])); belts[i].setAttribute('d', moved ? teeth(i, run) : ''); };
 // ---- the parts in the air: thrown out of the robot in their real direction over the whole screen, on a sheet of their own that lies fixed
 // over the page, so no section cuts them. What flies up is fast enough to leave at the top, and what has left the screen is gone (Vadim, 28.12.: no big parts
 // from nowhere at the end)
 const WAY = {trackL: [-40, 270, 90, -520], trackR: [-40, -235, 70, 560], wheelsL: [120, 190, 210, 700], wheelsR: [90, -190, 180, -760], body: [-90, 20, 190, 210], cover: [-230, 60, 60, -480], board: [-60, 60, 300, -330], oled: [30, -50, 330, 620], blade: [230, 110, 120, 450], eyes: [130, -150, 260, -820]};
 // made a little ahead, so the bang itself does not stutter
 const prepare = () => { if (shards || !window.BURNOUT) return; const sheet = ns('svg', 'sky'), g = sheet.appendChild(ns('g', 'shards')), list = []; g.style.display = 'none'; sheet.setAttribute('aria-hidden', 'true');
   ['a', 'b'].forEach((k, i) => window.BURNOUT[k].forEach(p => { const e = ns('g', ''); e.innerHTML = `<path class="o" d="${p.o}"/><path class="l" d="${p.l}"/>`; list.push({e, i, p, mid: scr(...p.c)}); }));
   list.sort((a, b) => a.p.c[0] + a.p.c[1] + a.p.c[2] - b.p.c[0] - b.p.c[1] - b.p.c[2]).forEach(q => g.appendChild(q.e)); document.body.appendChild(sheet); shards = {g, list, sheet}; };
 const fly = () => { const T = st.boom - FLASH, air = (T >= 0 || st.gone) && window.BURNOUT;
  if (st.gone) { shards && (shards.g.style.display = 'none'); robots.forEach(g => g.style.display = 'none'); return; }
  if (!air) { st.out = !window.BURNOUT; if (shards) { shards.g.style.display = 'none'; shards.list.forEach(q => { q.left = false; q.e.style.display = ''; }); } robots.forEach(g => g.style.display = ''); return; }
  prepare(); shards.g.style.display = ''; robots.forEach(g => g.style.display = 'none');
  const at = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, u = vb.width / at.width; shards.sheet.style.setProperty('--u', u + 'px'); shards.g.setAttribute('transform', `translate(${at.left - vb.x / u} ${at.top - vb.y / u}) scale(${1 / u})`);
  shards.list.forEach((q, n) => { const {e, i, p, mid} = q; if (q.left) return; const f = FACE[i], [fw, sd, up, turn] = WAY[p.n], v = (2300 + 1300 * ((n * 7 % 11) / 10)) * (up > 150 ? 1.75 : 1) / Math.hypot(fw, sd, up), d = v * (T + .06 * (1 - Math.exp(-T / .03)));   // the first frame already tears it apart
   const [x, y] = scr(-f * sd * d, f * (-80 + pos(i)) + f * fw * d, up * d - 1500 * T * T), big = 1 + Math.min(.45, 1.1 * T * ((n * 5 % 7) / 6));
   e.setAttribute('transform', `translate(${x} ${y}) rotate(${turn * f * T} ${mid}) translate(${mid[0] * (1 - big)} ${mid[1] * (1 - big)}) scale(${big})`);
   const r = e.getBoundingClientRect(); if (T > .1 && (r.right < 0 || r.left > innerWidth || r.top > innerHeight || r.bottom < 0)) { q.left = true; e.style.display = 'none'; } });
  st.out = shards.list.every(q => q.left); };
 // ---- one picture
 const rest = () => { ring.forEach((g, i) => g.setAttribute('transform', ringAt[i])); card.style.zIndex = ''; if (st.gone) { measure(); fly(); rubber(); return ctx.clearRect(0, 0, G.W, G.H); } robots.forEach((g, i) => { g.setAttribute('transform', base[i]); g.style.display = ''; turned(i); }); shards && (shards.g.style.display = 'none'); marks.setAttribute('d', ''); said = ''; G && ctx.clearRect(0, 0, G.W, G.H); };
 const draw = () => { if (!(st.puffs.length || st.bits.length || st.boom >= 0 || !st.gone && (st.e > .002 || st.m || st.s || st.w))) return rest();
  if (gentle) return robots.forEach((g, i) => { const [x, y] = scr(0, FACE[i] * (-80 + pos(i)), 0); g.setAttribute('transform', `translate(${x} ${y})`); turned(i); });
  measure(); card.style.zIndex = st.boom >= 0 || st.gone ? 2 : '';
  const jolt = st.boom >= 0 ? 17 * G.u * Math.exp(-st.boom / .13) : 0; ring.forEach((g, i) => g.setAttribute('transform', jolt > G.u * .2 ? `translate(${jolt * .5 * Math.sin(st.boom * 71)} ${jolt * Math.cos(st.boom * 58)}) ${ringAt[i]}` : ringAt[i]));
  // shake and squat come from the slipping tracks: none while they only roll
  const spin = clamp(st.w / SPIN1), a = spin * (.35 + 2.3 * st.h * st.h) * G.u, t = st.t;
  if (st.h > .7) prepare();
  const off = robots.map((g, i) => { const f = FACE[i], [x, y] = scr(0, f * (-80 + pos(i)), 0), n = (Math.sin(t * 131 + i * 2) + Math.sin(t * 83 + i)) / 2, m = (Math.sin(t * 109 + i * 4) + Math.sin(t * 167)) / 2;
   const dy = y + Math.abs(m) * a, sq = .05 * spin * st.h * (.8 + .2 * n), floor = scr(0, f * -122, Z0)[1];                                              // squats as it pushes
   g.setAttribute('transform', `translate(${x} ${dy + floor * sq}) scale(1 ${1 - sq})`); turned(i);
   return [Math.round(x / G.c), Math.round(dy / G.c)]; });                                    // the mask is drawn without the robot's own place in the ring, so all of it counts
  fly(); rubber(); smoke(off); };
 // ---- hover, focus, tap
 let raf = 0, last = 0, seen = false;
 // by the time that has passed, never by the number of frames; small steps so that 60 and 120 Hz drive the same way
 const tick = t => { const dt = Math.max(0, Math.min(50, t - (last || t - 17))) / 1000; if (last) fdt += (dt - fdt) * .1; last = t; const n = Math.ceil(dt * 120); for (let k = 0; k < n; k++) step(dt / n); if (n) draw();
  const q = st; raf = q.boom >= 0 || q.puffs.length || q.bits.length || !q.gone && (q.hold || q.m || q.h || q.e > .002 || q.s || q.w) ? requestAnimationFrame(tick) : (last = 0, fdt = 1 / 60, rest(), 0); };
 const wake = () => { raf ||= requestAnimationFrame(tick); };
 const hold = () => { if (still || !seen || st.gone || robots[0].firstChild.style.strokeDasharray) return; if (st.boom < 0) st.spent = false; st.hold = true; wake(); };      // drawing first
 const release = () => { st.hold = false; };
 card.addEventListener('pointerenter', e => e.pointerType === 'mouse' && hold()); card.addEventListener('pointerleave', e => e.pointerType === 'mouse' && release());
 card.addEventListener('pointermove', e => e.pointerType === 'mouse' && !st.hold && !st.spent && st.boom < 0 && hold());          // the mouse was there before the drawing was done
 // a finger: they push while it lies on the card, letting go follows the link
 card.addEventListener('pointerdown', e => e.pointerType !== 'mouse' && hold()); for (const t of ['pointerup', 'pointercancel']) card.addEventListener(t, e => e.pointerType !== 'mouse' && release());
 // the title shows that the card leads on: the dither runs through its letters under the cursor, at the touch and when it comes into view on a phone
 const go = card.querySelector('.go'), again = () => { if (!go.classList.contains('again')) go.classList.add('again'); };
 if (go) { go.addEventListener('animationend', () => go.classList.remove('again')); go.addEventListener('pointerenter', again); go.addEventListener('pointerdown', again); go.addEventListener('focus', again);
 if (matchMedia('(hover: none)').matches) new IntersectionObserver(es => es.some(e => e.isIntersecting) && setTimeout(again, 350), {rootMargin: '-15% 0px -30%'}).observe(go); }
 card.addEventListener('focusin', e => e.target.matches(':focus-visible') && hold()); card.addEventListener('focusout', release);
 new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; if (!seen && (raf || st.gone)) { cancelAnimationFrame(raf); raf = last = 0; reset(); rest(); } }).observe(svg);
 reset(); base = robots.map(g => g.getAttribute('transform')); ringAt = ring.map(g => g.getAttribute('transform') || '');
 // the whole burnout at second t, the mouse leaves at `out`
 B.burn = (t, out = 1e9) => { cancelAnimationFrame(raf); raf = last = 0; fdt = 1 / 60; reset(); rest(); for (let n = 0; n < Math.round(t * 60); n++) { if (n === 0) st.hold = true; if (n >= out * 60) st.hold = false; step(1 / 60); } draw(); };
})();
