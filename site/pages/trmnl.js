/* The TRMNL pages behave like the panel itself: 800 x 480 pixels, four greys, everything in between dithered (Bayer 4x4), and a picture changes the way
   this panel changes it. One Ink = one panel: every pixel has a brightness that the "voltage" pulls towards black or white, 50 times a second.
   Sources of the refresh: filmed 7.5" panels GDEY075T7 (Good Display, youtu.be/zdt-K6tJ60w full update, youtu.be/csncyUxtOh0 fast, four greys, partial), measured
   frame by frame, and the waveform tables for the same panel in bitbank2/bb_epaper (epd75_*), the driver of the TRMNL firmware. What they show:
     a pixel needs about 0.12 s from white to black or back (time constant about 45 ms)
     full     the old dark areas flip, the negative of the new picture, white, black, white, black, then the picture. About 2.7 s
     fast     the negative for 0.75 s, then the picture
     The screens to choose from leave no ghost at all (ink.clean): it read as a fault. The other panels keep theirs.
   A ghost is only of the picture before: with eight screens to choose from, older ones piled up into a grey mush, which the real panel clears with its flashes.
     partial  first the pixels that get lighter, then the ones that get darker, no flash. What was black before stays a little grey (ghost): 0.85 to 0.9 instead of 1
   and the firmware forces a full refresh on every eighth update, which wipes the ghosts. The same rule counts here.
   At most two flashes fall into one second; with prefers-reduced-motion nothing flashes at all. */
(() => {
 const root = document.currentScript.src.replace(/pages\/[^/]*$/, ''), still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('t'), all = (s, e = document) => [...e.querySelectorAll(s)];
 const sees = window.ground?.sees;                                        // can the pixels of a canvas be read (ground.js)
 const PAPER = [222, 220, 210], BLACK = [30, 30, 33], GREY = [0, .36, .7, 1], B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16 - .5);
 const PAL = new Uint32Array(256).map((_, i) => { const m = [0, 1, 2].map(k => Math.round(BLACK[k] + (PAPER[k] - BLACK[k]) * i / 255)); return (255 << 24 | m[2] << 16 | m[1] << 8 | m[0]) >>> 0; });
 const canvas = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h}), sleep = ms => new Promise(f => setTimeout(f, ms));

 CanvasRenderingContext2D.prototype.roundRect ||= function (x, y, w, h, r) { this.moveTo(x + r, y); for (const [a, b, c, d] of [[x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y], [x, y, x + w, y]]) this.arcTo(a, b, c, d, r); this.closePath(); };      // Safari 15, Firefox 111

 // ---- the panel. A phase says for each pair old grey, new grey where the pixel is pulled (null: it rests)
 const neg = n => 1 - GREY[n], own = n => GREY[n], HZ = 50;
 const PHASES = {
  full: [[.42, (o, n) => o < 2 ? neg(n) : null], [.55, (o, n) => neg(n)], [.25, () => 1], [.3, () => 0], [.25, () => 1], [.3, () => 0], [.6, (o, n) => own(n)]],
  fast: [[.75, (o, n) => neg(n)], [.5, (o, n) => own(n)]],
  partial: [[.45, (o, n) => n > o ? own(n) : null], [.45, (o, n) => n < o ? own(n) : null]],
  live: [[.4, (o, n) => own(n)]]};
 class Ink {
  constructor(cv, w, h) { this.cv = cv; this.size(w, h); this.count = 0; this.run = 0; }
  size(w, h) { Object.assign(this, {w, h}); this.cv.width = w; this.cv.height = h; this.x = this.cv.getContext('2d'); this.im = this.x.createImageData(w, h); this.px = new Uint32Array(this.im.data.buffer); const n = w * h; this.s = new Float32Array(n).fill(1); this.cap = new Float32Array(n).fill(1); this.old = new Uint8Array(n).fill(3); this.now = new Uint8Array(n).fill(3); this.plan = null; this.show(); }
  show() { const {s, px} = this; for (let i = 0; i < s.length; i++) px[i] = PAL[s[i] * 255 + .5 | 0]; this.x.putImageData(this.im, 0, 0); }
  // the next picture (greys 0..3). mode 'auto': the firmware's rule, 'now': it stands there at once, for opening a page (Vadim, 28.12.: refreshing then distracts)
  set(next, mode = 'auto') {
   if (next instanceof Sheet) { next.plain(this.x); this.done?.(); return mode; }
   if (mode === 'auto') mode = this.count % 8 ? 'partial' : 'full'; if (mode !== 'live') this.count = mode === 'full' ? 1 : this.count + 1;
   if (still || mode === 'now') { this.count = 1; this.now.set(next); this.old.set(next); for (let i = 0; i < next.length; i++) this.s[i] = GREY[next[i]]; this.show(); this.plan = null; this.done?.(); return mode; }
   const was = this.mode; if (mode !== 'live' || was !== 'live' || !this.plan) this.old.set(this.now); this.now.set(next); this.mode = mode; if (mode !== 'live' || was !== 'live') this.cap.fill(1);
   this.plan = PHASES[mode].map(([d, f]) => [Math.round(d * HZ), Float32Array.from({length: 16}, (_, k) => f(k >> 2, k & 3) ?? -1)]); this.frame = 0; if (!this.raf) { this.last = 0; this.raf = requestAnimationFrame(t => this.tick(t)); } return mode; }
  tick(t) {
   this.last ||= t - 20; let n = Math.min(6, Math.floor((t - this.last) * HZ / 1000)); if (n) { this.last += n * 1000 / HZ; if (t - this.last > 60) this.last = t; }
   const {s, cap, old, now} = this, drawn = n > 0;
   // steps that fall into one phase are taken in one pass over the pixels: a slow frame would otherwise go through them up to six times and get slower still
   while (n > 0 && this.plan) { let f = this.frame, p = 0; while (p < this.plan.length && f >= this.plan[p][0]) f -= this.plan[p++][0]; if (p === this.plan.length) { this.old.set(this.now); this.plan = null; this.done?.(); break; }
    const k = Math.min(n, this.plan[p][0] - f), pull = 1 - .64 ** k, tab = this.plan[p][1]; n -= k; const ghost = this.mode !== 'full' && !this.clean, live = this.mode === 'live'; for (let i = 0; i < s.length; i++) { let g = tab[old[i] << 2 | now[i]]; if (g < 0) continue; if (ghost) { if (cap[i] === 1 && (live ? s[i] < .4 : old[i] < 2)) cap[i] = live || this.mode === 'fast' ? .965 : .93; if (g > cap[i]) g = cap[i]; } s[i] += (g - s[i]) * pull; } this.frame += k; }
   if (drawn) this.show(); this.raf = this.plan ? requestAnimationFrame(t => this.tick(t)) : 0; }
 }
 // ---- a picture for the panel: tones are dithered to the four greys, whatever lies in the ink layer (text, lines) is a clean pixel
 class Sheet {
  constructor(w, h) { this.w = w; this.h = h; this.tone = canvas(w, h).getContext('2d', {willReadFrequently: true}); this.ink = canvas(w, h).getContext('2d', {willReadFrequently: true}); }
  clear() { for (const c of [this.tone, this.ink]) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, this.w, this.h); } this.tone.fillStyle = '#fff'; this.tone.fillRect(0, 0, this.w, this.h); return this; }
  // a browser that scrambles the pixels of a canvas gets the picture smooth instead of dithered, in the same paper and ink, and it changes at once
  plain(x) { const fill = (how, c) => { x.globalCompositeOperation = how; x.fillStyle = c; x.fillRect(0, 0, this.w, this.h); }, d = PAPER.map((v, k) => v - BLACK[k]); x.globalCompositeOperation = 'copy'; x.drawImage(this.tone.canvas, 0, 0); x.globalCompositeOperation = 'source-over'; x.drawImage(this.ink.canvas, 0, 0); fill('saturation', '#808080'); fill('multiply', `rgb(${d})`); fill('lighter', `rgb(${BLACK})`); x.globalCompositeOperation = 'source-over'; }
  levels(cut = 110) { if (!sees) return this; const {w, h} = this, a = this.tone.getImageData(0, 0, w, h).data, b = this.ink.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
   for (let i = 0, k = 0; i < out.length; i++, k += 4) { if (b[k + 3] > cut) out[i] = Math.round(b[k] / 85); else { const l = (a[k] * .3 + a[k + 1] * .59 + a[k + 2] * .11) / 85, d = B4[(i / w & 3) * 4 + (i % w & 3)]; out[i] = Math.max(0, Math.min(3, Math.round(l + (l < .02 || l > 2.98 ? 0 : d * .98)))); } } return out; }
 }
 const picture = src => { const im = new Image(); im.src = src; return im.decode().then(() => im); }, cover = (c, im, w, h) => { const f = Math.max(w / im.naturalWidth, h / im.naturalHeight), W = im.naturalWidth * f, H = im.naturalHeight * f; c.imageSmoothingQuality = 'high'; c.drawImage(im, (w - W) / 2, (h - H) / 2, W, H); };
 const fonts = soon(Promise.all(['bold 21px TRMNL21', '21px TRMNL21', 'bold 16px TRMNL16', '16px TRMNL16'].map(f => document.fonts.load(f))));

 // ---- screens for the panel, 800 x 480
 const say = (c, t, x, y, font, k = 1, align = 'left', col = '#000') => { c.font = font.replace(/(\d+)px/, (_, n) => n * k + 'px'); c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillStyle = col; c.fillText(t, Math.round(x), Math.round(y)); return c.measureText(t).width; };
 const T21 = 'bold 21px TRMNL21', N21 = '21px TRMNL21', T16 = 'bold 16px TRMNL16', N16 = '16px TRMNL16', spark = new Path2D(document.querySelector('.mark path').getAttribute('d'));
 const star = (c, x, y, h, col = '#000') => { c.save(); c.translate(x, y); c.scale(h / 1003, h / 1003); c.fillStyle = col; c.fill(spark); c.restore(); };
 // the title bar of the framework: grey, dithered, rounded, the title left, where it comes from on the right
 const bar = (s, title, instance) => { s.tone.fillStyle = '#c4c4c4'; s.tone.beginPath(); s.tone.roundRect(10, 432, 780, 38, 9); s.tone.fill(); const c = s.ink; c.lineJoin = 'round'; for (const [t, x, a, f] of [[title, 54, 'left', T21], [instance, 776, 'right', N21]]) { c.font = f; c.textAlign = a; c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeText(t, x, 458); say(c, t, x, 458, f, 1, a); } c.beginPath(); c.arc(32, 451, 14, 0, 7); c.fillStyle = '#fff'; c.fill(); star(c, 21.5, 439, 24); };
 const streets = fetch.bind(null, root + 'assets/trmnl/streets.json'); let cities = null, city = -1;
 const PLANT = {palm: ['M50 70L40 130Q38 140 44 144L56 144Q62 140 60 130L50 70M20 50Q10 20 24 10Q30 16 32 40M50 40Q40 10 50 4Q60 10 60 40M80 50Q90 20 76 10Q70 16 68 40M30 56Q16 30 20 16M70 56Q84 30 80 16', []], rosemary: ['M50 90L44 144Q42 150 48 152L52 152Q58 150 56 144L50 90', [[44, 80, 6, 6], [56, 80, 6, 6], [40, 70, 6, 6], [60, 70, 6, 6], [38, 56, 6, 6], [62, 56, 6, 6], [40, 40, 6, 6], [60, 40, 6, 6], [44, 24, 6, 6], [56, 24, 6, 6], [50, 12, 7, 7]]],
  succulent: ['M50 60L45 85Q44 90 47 92L53 92Q56 90 55 85L50 60M42 80H58V88H42Z', [[35, 55, 10, 8, -30], [65, 55, 10, 8, 30], [50, 30, 8, 12], [40, 35, 7, 8, -20], [60, 35, 7, 8, 20]]], cloud: ['M15 50Q15 30 35 30Q38 15 50 15Q62 15 65 30Q85 30 85 50M25 80Q23 70 28 55M50 95Q48 80 50 55M75 80Q77 70 72 55', [[25, 85, 6, 10], [50, 102, 6, 10], [75, 85, 6, 10]]],
  hanging: ['M20 20Q18 40 20 60M50 20Q48 45 50 70M80 20Q82 40 80 60', [[20, 15, 8, 5], [50, 12, 10, 6], [80, 15, 8, 5], [15, 70, 6, 6], [25, 80, 5, 5], [50, 85, 8, 8], [75, 70, 6, 6], [85, 80, 5, 5]]]};
 const plant = (c, kind, x, y, k) => { c.save(); c.translate(x, y); c.scale(k, k); c.lineWidth = 2.4; c.strokeStyle = c.fillStyle = '#000'; c.lineJoin = c.lineCap = 'round'; c.stroke(new Path2D(PLANT[kind][0])); for (const [a, b, r, q, t = 0] of PLANT[kind][1]) { c.beginPath(); c.ellipse(a, b, r, q, t * Math.PI / 180, 0, 7); c.fill(); } c.restore(); };
 const MENU = [['Montag', [['Angebot 1', 'Zero Waste-Dreierlei von der Karotte mit Dinkelpasta, Pesto und Leinsamen', '2,15'], ['Angebot 3', 'Bulgur-Gemüse-Pfanne mit Hirtenkäse und Rucola', '3,60'], ['Angebot 4', 'Hähnchen Cordon Bleu mit Rahmsauce und Erbsen, dazu Kroketten'], ['Dessert 1', 'Schokopudding mit Dessertsauce', '1,00']]],
  ['Dienstag', [['Angebot 1', 'Kartoffelsuppe mit Wurzelgemüse und frischer Petersilie, dazu Vollkornbrot', '2,15'], ['Angebot 3', 'No Chicken Frikassee mit Champignons, Spargel und Bärlauch, dazu Langkornreis', '3,60'], ['Angebot 4', 'Pulled Pork mit pikantem Mais, Cole Slaw und Ciabatta'], ['Dessert 1', 'Haferdessert mit Erdbeerpüree', '1,00']]]];
 const SCREENS = {
  // the plugin shows another city on every refresh, so does the button
  async streets(s) { cities ||= await (await streets()).json(); const q = cities[city = (city + 1) % cities.length], c = s.ink; c.save(); c.beginPath(); c.rect(0, 0, 800, 426); c.clip(); c.lineWidth = 1.3; c.lineJoin = c.lineCap = 'round'; c.strokeStyle = '#000'; for (const p of q.paths) { c.beginPath(); p.split(' ').forEach((v, i) => c[i ? 'lineTo' : 'moveTo'](...v.split(',').map(Number))); c.stroke(); } c.restore();
   c.fillStyle = '#000'; c.fillRect(0, 427, 800, 3); const w = say(c, q.name, 22, 467, T21, 2); say(c, q.country.toUpperCase(), 22 + w + 16, 467, T16); say(c, q.pop + ' people', 778, 467, N21, 1, 'right'); return `Street map of ${q.name}, ${q.country}, ${q.pop} people`; },
  async days(s) { const c = s.ink; say(c, 'It has been', 400, 92, T21, 1, 'center'); say(c, '42', 400, 326, T21, 13, 'center'); say(c, 'days since Student-Telegram last blew up', 400, 392, T21, 1, 'center'); bar(s, 'Days Since', 'Days Since Last X'); return 'It has been 42 days since Student-Telegram last blew up'; },
  async bus(s) { const c = s.ink, X = [26, 108, 570, 670], rows = [['A', 'Trumpington Park-and-Ride', '05:30'], ['A', 'Trumpington Park-and-Ride', '06:30'], ['A', 'Trumpington Park-and-Ride', '07:00'], ['A', 'Trumpington Park-and-Ride', '07:30'], ['U2', 'Addenbrookes', '07:47']]; ['Bus', 'Direction', 'Due', 'Status'].forEach((t, i) => say(c, t, X[i], 48, T21)); c.fillRect(20, 62, 760, 3);
   rows.forEach((r, i) => { const y = 112 + i * 68; [...r, 'On time'].forEach((t, j) => say(c, t, X[j], y, j === 0 || j === 2 ? T21 : N21)); if (i < 4) { s.tone.fillStyle = '#aaa'; s.tone.fillRect(20, y + 23, 760, 2); } }); bar(s, 'The Busway Railway Station (Stop 1)', '23:49'); return 'Departures at The Busway Railway Station, five buses, all on time'; },
  async plants(s) { const c = s.ink; for (const [k, n, d, x, y, z] of [['cloud', 'Cloud Plant', 12, 46, 4, 1.3], ['hanging', 'Trailing Ivy', 14, 232, 4, 1.4], ['palm', 'Palm Tree', 10, 430, 10, 1.05], ['hanging', 'Jade Plant', 8, 610, 4, 1.4], ['succulent', 'Desert Rose', 18, 120, 222, 1.35], ['rosemary', 'Rosemary', 7, 352, 218, .98], ['succulent', 'String Succulent', 21, 552, 222, 1.35]]) { plant(c, k, x, y, z); const m = x + 50 * z, b = y < 100 ? 186 : 388; say(c, n, m, b, T21, 1, 'center'); say(c, `Water in ${d}d`, m, b + 22, N16, 1, 'center'); } bar(s, 'Paper Plants', 'Room Scene'); return 'Seven drawn plants and the days until each needs water'; },
  // the WiFi Switcher shows the buses on a strong signal and this on a weak one
  async pomodoro(s) { const c = s.ink, t = s.tone; say(c, 'TIME TO FOCUS', 400, 58, T21, 1, 'center'); c.lineWidth = 2; c.strokeStyle = '#000'; c.strokeRect(166, 76, 468, 48); c.fillStyle = '#000'; c.beginPath(); c.roundRect(172, 82, 152, 36, 6); c.fill();
   ['Pomodoro', 'Short Break', 'Long Break'].forEach((w, i) => say(c, w, 248 + i * 152, 108, i ? N21 : T21, 1, 'center', i ? '#000' : '#fff')); t.strokeStyle = '#c8c8c8'; t.lineWidth = 11; t.beginPath(); t.arc(400, 242, 96, 0, 7); t.stroke(); c.fillStyle = '#000'; c.beginPath(); c.arc(400, 146, 10, 0, 7); c.fill();
   say(c, '25:00', 400, 259, T16, 3, 'center'); c.fillStyle = '#000'; c.beginPath(); c.roundRect(326, 360, 148, 48, 8); c.fill(); say(c, 'START', 400, 392, T21, 1, 'center', '#fff'); bar(s, 'Pomodoro', 'Focus timer'); return 'Time to focus: a Pomodoro timer at 25 minutes'; },
  // the plugin's sample answer, the first two days of the week
  async mensa(s) { const c = s.ink; say(c, 'Mensa Griebnitzsee', 16, 34, T21); say(c, 'KW 27', 784, 34, T16, 1, 'right'); c.fillRect(16, 46, 768, 3);
   MENU.forEach(([day, meals], d) => { const x = 16 + d * 392; let y = 62; c.fillStyle = '#000'; c.beginPath(); c.roundRect(x, y, 376, 28, 4); c.fill(); say(c, day, x + 10, y + 20, T16, 1, 'left', '#fff'); y += 38;
    for (const [kind, text, price] of meals) { c.font = T16; const w = c.measureText(kind.toUpperCase()).width + 10; c.lineWidth = 1; c.strokeStyle = '#000'; c.strokeRect(x + .5, y + .5, Math.round(w), 19); say(c, kind.toUpperCase(), x + 5, y + 16, T16);
     if (price) say(c, `Preis: ${price}€`, x + 376, y + 16, N16, 1, 'right'); y += 36; const words = text.split(' '); let line = ''; c.font = N16; for (const word of words) { if (line && c.measureText(line + ' ' + word).width > 376) { say(c, line, x, y, N16); line = word; y += 18; } else line += (line ? ' ' : '') + word; } say(c, line, x, y, N16); y += 14; } });
   return 'This week in the canteen at Griebnitzsee, Monday and Tuesday'; },
  // the plugin's layout with made-up courses: its sample data would show which courses a member takes
  async moodle(s) { const c = s.ink, rule = (x, y, w) => { c.fillStyle = '#000'; c.fillRect(x, y, w, 2); };
   const hero = (y, what, days, name, more) => { say(c, what, 36, y, T21); const w = say(c, days, 36, y + 92, T21, 4); say(c, 'Days', 36 + w + 10, y + 92, N21); const n = say(c, name, 36, y + 126, T21); say(c, more, 36 + n + 10, y + 126, N16); };
   hero(46, 'Next exam', '9', 'Optics', '10.07.'); c.fillStyle = '#000'; c.fillRect(36, 210, 250, 1); hero(246, 'Next assignment', '2', 'Logic', 'sheet 2: truth tables');
   const column = (x, title, rows) => { say(c, title, x, 46, T21); rule(x, 56, 220); rows.forEach(([days, name, more], i) => { const y = 66 + i * 90; s.tone.fillStyle = '#aaa'; s.tone.fillRect(x, y + 4, 6, 76); const w = say(c, days, x + 18, y + 38, T21, 2); say(c, 'days', x + 18 + w + 8, y + 38, N16); say(c, name, x + 18, y + 60, T16); if (more) say(c, more, x + 18, y + 78, N16); }); };
   column(312, 'Exams', [['21', 'Botany', '22.07.'], ['30', 'Latin', '31.07.'], ['38', 'Geology', '08.08.'], ['45', 'Algebra', '15.08.']]);
   column(556, 'Assignments', [['3', 'Latin', 'Translation, text 4'], ['5', 'Geology', 'Field report'], ['6', 'Algebra', 'Homework, week 12']]); bar(s, 'Moodle', '01.07 22:00'); return 'Moodle Board: nine days to the next exam, two to the next assignment'; },
  // our campus, drawn once by tools/hpi_map.py in the four greys of the panel
  async campus(s) { s.tone.imageSmoothingEnabled = false; s.tone.drawImage(await picture(root + 'assets/trmnl/hpi.png'), 0, 0); return 'Map of the HPI campus in Potsdam-Babelsberg with Griebnitzsee station and the lake'; }
 };
 // ---- the exploded view as a panel: builds.js and explode.js keep moving their drawing, here it is only shown in pixels
 for (const st of all('.eink .stage')) {
  const view = st.querySelector('.view'), svg = view.querySelector('[data-draw]'), B = builds.find(b => b.svg === svg), cv = canvas(2, 2); cv.className = 'epd'; cv.setAttribute('aria-hidden', 'true'); view.prepend(cv);
  const ink = new Ink(cv, 2, 2), to = B.to, paths = new Map(), P2 = d => paths.get(d) || (paths.set(d, new Path2D(d)), paths.get(d)); let sheet, atlas = null, inner = null, px = 2, seen = false, began = false, was = {}, later = null;
  B.to = y => { if (began) to(y); else later = y; };                      // it opens only when the first picture stands
  picture(root + DRAWINGS[svg.dataset.draw].src.replace('.webp', '-flat.webp')).then(im => { atlas = im; }, () => {});
  picture(root + 'assets/trmnl/hpi-small.png').then(im => { inner = im; }, () => {});
  const chosen = () => all('.parts li[data-part]', st).find(li => li.classList.contains('on'))?.dataset.part || '';
  const draw = () => {
   const x = B.x, on = chosen(), {tone, ink: pen} = sheet.clear(), tint = Math.max(0, Math.min(1, (x - .12) / .7)), w = sheet.w, h = sheet.h;
   for (let j = 7; j < h; j += 14) for (let i = (w >> 1) % 14; i < w; i += 14) { pen.fillStyle = '#aaa'; pen.fillRect(i, j, 1, 1); }
   B.parts.forEach((p, i) => {
    const [X, Y] = B.place(i, 0, 0), S = (B.place(i, 1, 0)[0] - X) / px, n = B.groups[i].pose || 0, q = n ? p.turn[2][n - 1] : {o: p.o, l: p.l + p.c, i: p.i}, me = on === p.k, o = P2(q.o), l = P2(q.l);
    for (const c of [tone, pen]) c.setTransform(S / 10, 0, 0, S / 10, X / px, Y / px);
    tone.fillStyle = '#fff'; tone.fill(o, 'evenodd'); pen.globalCompositeOperation = 'destination-out'; pen.fill(o, 'evenodd'); pen.globalCompositeOperation = 'source-over';
    if (atlas && tint && (!on || me)) { tone.globalAlpha = tint; tone.drawImage(atlas, ...q.i.slice(0, 4), ...q.i.slice(4).map(v => v * 10)); tone.globalAlpha = 1;
     // the panel in the drawing shows the map of our campus: corners of the visible area in mm of the drawing (projects_model.py, screen_quad)
     if (p.k === 'epd' && inner) { const [a, b, c] = [[-89.66, -48.67], [91.99, -69.49], [-89.66, 70.52]]; tone.save(); tone.globalAlpha = tint; tone.imageSmoothingEnabled = false; tone.transform((b[0] - a[0]) / 32, (b[1] - a[1]) / 32, (c[0] - a[0]) / 19.2, (c[1] - a[1]) / 19.2, a[0] * 10, a[1] * 10); tone.drawImage(inner, 0, 0, 320, 192); tone.restore(); tone.imageSmoothingEnabled = true; } }
    pen.lineJoin = pen.lineCap = 'round'; pen.strokeStyle = !on || me ? '#000' : '#555'; pen.lineWidth = .95 * 10 / S; pen.stroke(l); pen.lineWidth = (me ? 2.6 : 1.5) * 10 / S; pen.stroke(o);
   }); return sheet.levels(120); };
  const fit = () => { const w = view.clientWidth, h = view.clientHeight; px = w > 1000 ? 2 : 1; const W = Math.max(1, Math.ceil(w / px)), H = Math.max(1, Math.ceil(h / px)); if (sheet && W === sheet.w && H === sheet.h) return; sheet = new Sheet(W, H); ink.size(W, H); cv.style.width = W * px + 'px'; cv.style.height = H * px + 'px'; if (began) ink.set(draw(), 'live'); };
  fit(); new ResizeObserver(fit).observe(view);
  let drawn = 0; const look = t => { if (!seen) return; requestAnimationFrame(look); if (!began || !sheet || t - drawn < 30) return; const x = Math.round(B.x * 500), on = chosen(), im = !!atlas + !!inner; if (x === was.x && on === was.on && im === was.im) return;
   drawn = t; if (x !== was.x || im !== was.im) { ink.set(draw(), 'live'); } else ink.set(draw()); was = {x, on, im}; };
  new IntersectionObserver(([e]) => { const s = e.isIntersecting; if (s && !seen) { seen = true; requestAnimationFrame(look); } seen = s; }).observe(view);
  new IntersectionObserver((es, ob) => { if (!es.some(e => e.isIntersecting)) return; ob.disconnect(); ink.done = () => { ink.done = null; began = true; was = {x: Math.round(B.x * 500), on: chosen(), im: !!atlas + !!inner}; if (later !== null) to(later); }; ink.set(draw(), 'now'); }, {threshold: .35}).observe(view);
 }

 const GREYS = new Set(['campus']);
 for (const p of all('[data-panel]')) {
  const cv = p.querySelector('canvas'), ink = new Ink(cv, 800, 480), sheet = new Sheet(800, 480), pick = all('[data-screen]', p); ink.clean = true; let turn = 0;
  const show = async (b, mode) => { const me = ++turn; pick.forEach(e => e.setAttribute('aria-pressed', e === b)); await fonts; sheet.clear(); let text; try { text = await SCREENS[b.dataset.screen](sheet); } catch { text = b.querySelector('strong').textContent; say(sheet.clear().ink, text, 400, 250, T21, 2, 'center'); }      // its data did not come: at least the name
   if (me !== turn) return; const next = sheet.levels();
   // four greys need the long waveform, black and white gets by with the fast one
   mode ||= GREYS.has(b.dataset.screen) ? 'full' : 'fast'; ink.set(next, mode); cv.setAttribute('aria-label', text); };
  pick.forEach(b => b.addEventListener('click', () => { show(b);
   // on a small screen the panel may be out of sight above the names: a tap brings it back
   if (innerWidth <= 1000) { const r = cv.getBoundingClientRect(), bar = 66; if (r.top < bar) scrollBy({top: r.top - bar - 14, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'}); } }));
  new IntersectionObserver((es, ob) => { if (!es.some(e => e.isIntersecting)) return; ob.disconnect(); show(pick[0], 'now'); }, {threshold: 0}).observe(cv);
 }

 // ---- photos of the event: ink builds them up on paper in four greys, row after row, then the ink gives way to the photo itself, 0.65 s in all. It starts when a
 // good part of the photo is in view, so that one sees it (Vadim, 28.12.: "i dont see the dithering"); a smaller part starts too once the page stands still, so
 // no empty paper stays. Time comes from the frames only, never from performance.now(): the two need not agree (comment mode of the review), and the ink stayed
 if (!still && sees) { const soon = new IntersectionObserver(es => es.forEach(({isIntersecting, target}) => { if (isIntersecting) { soon.unobserve(target); target.querySelector('img').loading = 'eager'; } }), {rootMargin: '130% 0px'});   // the files come a screen ahead
  const waiting = new Map(), clamp = v => Math.max(0, Math.min(1, v)); let idle = 0;
  const rest = () => { clearTimeout(idle); idle = setTimeout(() => waiting.forEach((start, el) => { const r = el.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) start(); }), 600); };
  addEventListener('scroll', rest, {passive: true});
  const paint = (cv, im, el) => { const w = Math.ceil(el.clientWidth / 2), h = Math.ceil(el.clientHeight / 2), s = new Sheet(w, h).clear(); cover(s.tone, im, w, h); const level = s.levels();
   cv.width = w; cv.height = h; const x = cv.getContext('2d'), data = x.createImageData(w, h), px = new Uint32Array(data.data.buffer); px.fill(PAL[255]); x.putImageData(data, 0, 0); cv.className = ''; cv.style.width = w * 2 + 'px'; cv.style.height = h * 2 + 'px';
   // photos that start together follow each other from left to right
   const wait = el.offsetLeft / el.parentElement.clientWidth * 120; let t0;
   const go = t => { t0 ??= t + wait; const u = t - t0;
    for (let j = 0, i = 0; j < h; j++) { const ink = clamp((u - j / h * 280) / 140), gone = clamp((u - 430 - j / h * 80) / 140); for (let k = 0; k < w; k++, i++) px[i] = B4[(j & 3) * 4 + (k & 3)] + .5 < gone ? 0 : PAL[(1 - (1 - GREY[level[i]]) * ink) * 255 + .5 | 0]; }
    x.putImageData(data, 0, 0); u < 650 ? requestAnimationFrame(go) : cv.remove(); };
   requestAnimationFrame(go); setTimeout(() => cv.remove(), 2500); };
  for (const el of all('.eph')) {
   const im = el.querySelector('img'), cv = canvas(2, 2); cv.setAttribute('aria-hidden', 'true'); cv.className = 'cover'; el.append(cv); soon.observe(el);
   const start = async () => { waiting.delete(el); seen.disconnect();
    // a photo still on its way would be drawn as an empty sheet, so it is waited for
    await new Promise(f => { im.loading = 'eager'; if (im.complete) return f(); im.addEventListener('load', f, {once: true}); im.addEventListener('error', f, {once: true}); }); await im.decode().catch(() => {}); if (!im.naturalWidth) return cv.remove(); paint(cv, im, el); };
   const seen = new IntersectionObserver(([e]) => { if (!waiting.has(el)) return; if (!e.isIntersecting) return; if (e.intersectionRect.height >= Math.min(e.boundingClientRect.height * .4, innerHeight * .3)) start(); else rest(); }, {threshold: [0, .1, .2, .3, .4, .5, .6]});
   waiting.set(el, start); seen.observe(el);
  } }
 window.eink = {Ink, Sheet, SCREENS};
})();
