/* Maker Night page. Bayer 4x4 on whole cells, like everything of the event.
   .drive   the Zumos drive in along their trails, once (data of tools/mn_pictures.py: from which frame a pixel shows, sprites on their way)
   .paper   the ground of the photo wall, white to grey
   .dusk    lets it all sink into the night; its edge moves with scrolling like the borders on Home (ground.js: one light), nothing runs by itself
   .shot, .dots   photos and titles dither in from black, once, then they stand still */
(() => {
 const still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('t'), root = document.documentElement;
 const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16), bay = (x, y) => B[(y & 3) * 4 + (x & 3)], cl = v => v < 0 ? 0 : v > 1 ? 1 : v;
 const u32 = h => new Uint32Array(new Uint8Array([...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), 255]).buffer)[0], BLACK = u32('#000000');
 const wide = () => innerWidth >= 1080, cell = () => wide() ? Math.max(innerWidth >= 1440 ? 4 : 3, Math.ceil(innerWidth / 640)) : 2;
 const load = src => { const i = new Image(); i.src = src; return i.decode().then(() => i); }, base = document.currentScript.src.replace(/pages\/[^/]*$/, 'assets/mn/');
 // cubic-bezier(.2,0,0,1), the standard curve of the event for growing edges
 const ease = u => { let t = u; for (let i = 0; i < 6; i++) { const x = 3 * t * (1 - t) ** 2 * .2 + t ** 3, d = .6 * (1 - t) ** 2 - 1.2 * t * (1 - t) + 3 * t * t; if (d > 1e-4) t = cl(t - (x - u) / d); } return 3 * t * t * (1 - t) + t ** 3; };

 const night = document.querySelector('.night'), row = document.querySelector('.eight');
 const paint = (cv, cols, rows, c, f) => { cv.width = cols; cv.height = rows; cv.style.width = cols * c + 'px'; cv.style.height = rows * c + 'px'; const x = cv.getContext('2d'), im = x.createImageData(cols, rows), o = new Uint32Array(im.data.buffer); for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) o[k] = f(i, j); x.putImageData(im, 0, 0); };
 const TONES = ['#ffffff', '#d6d3dc', '#b1aeb8', '#6f6d73', '#262626'].map(u32);
 // dusk: black takes over on the way down, earlier on the side the light has passed (the 'out' border on Home, in the greys of this page)
 const sink = night.querySelector('.dusk'), dusk = ground.grid(sink); let from = 0;
 const fall = b => { const cx = dusk.cols * (.25 + V.sGo / 40 * (ground.way((innerHeight - b.top) / (innerHeight + b.height)) - .5)), h = dusk.rows - 30;   // black before the trails of the row begin
  dusk.draw([Math.round(cx), V.pattern], (i, j) => ground.at(cl(ease(cl((j / h - .3 * (1 - ground.past(i, cx, dusk.cols))) / .7)) * 1.02), i, j + from) ? BLACK : 0); };
 ground.add({el: sink, size() {}, draw: fall});
 // v 0..1 over all tones: white down to 45 % of the picture, the greys of the wall to its foot, then dusk
 const wall = (cols, rows, c) => { const art = wide() ? 280 : rows - 60; paint(night.querySelector('.paper'), cols, rows, c, (i, j) => { const y = j / art, v = y < .42 ? 0 : y < 1 ? (y - .42) / .58 * 2 : 2 + (j - art) / (rows - art) * 2, n = Math.min(3, Math.floor(v)); return TONES[v - n > bay(i, j) ? n + 1 : n]; });
  from = art - 12; dusk.fit(cols, rows - from, c); sink.style.top = from * c + 'px'; fall(sink.getBoundingClientRect()); };

 const stages = [...document.querySelectorAll('.drive')].map(cv => ({cv, kind: cv.dataset.drive, name: '', run: 0, f: still ? 1e9 : 0}));
 async function lay(s) {
  const c = s.kind === 'row' && wide() ? Math.min(cell(), Math.max(2, Math.floor(innerWidth / 392))) : cell(), name = s.kind + (wide() || (s.kind === 'row' && innerWidth >= 784) ? '_D' : '_M'), D = MN_DRIVE[name];
  s.cv.style.width = D.cols * c + 'px'; s.cv.style.height = D.rows * c + 'px'; if (s.kind === 'hero') { night.style.setProperty('--rows', D.rows); root.style.setProperty('--c', c + 'px'); const left = Math.floor((night.clientWidth - D.cols * c) / 2 / c / 4) * c * 4; s.cv.style.left = left + 'px'; wall(Math.ceil(night.clientWidth / c / 4) * 4, D.rows, c); }
  if (name === s.name) return; s.name = name; s.cv.width = D.cols; s.cv.height = D.rows; s.D = null;
  const [top, under, time, zumos] = await Promise.all(['', '_under', '_time', '_zumos'].map(k => load(base + name + k + '.png'))); if (s.name !== name) return;
  if (!ground.sees) { s.cv.getContext('2d').drawImage(top, 0, 0); return; }          // scrambled pixels: no way to tell when a pixel shows, so the finished drawing stands there
  const read = i => { const o = document.createElement('canvas'); o.width = D.cols; o.height = D.rows; const x = o.getContext('2d', {willReadFrequently: true}); x.drawImage(i, 0, 0); return x.getImageData(0, 0, D.cols, D.rows).data; };
  const codes = read(time), n = D.cols * D.rows, x = s.cv.getContext('2d'); Object.assign(s, {x, top: new Uint32Array(read(top).buffer), under: new Uint32Array(read(under).buffer), a: Uint8Array.from({length: n}, (_, i) => codes[i * 4]), b: Uint8Array.from({length: n}, (_, i) => codes[i * 4 + 1]), zumos, im: x.createImageData(D.cols, D.rows), D});
  s.out = new Uint32Array(s.im.data.buffer); frame(s); if (s.want) go(s);
 }
 function frame(s) { const {D, x, top, under, a, b, out} = s, f = Math.min(D.end, s.f); for (let i = 0; i < out.length; i++) out[i] = f >= a[i] ? top[i] : f >= b[i] && b[i] ? under[i] : 0; x.putImageData(s.im, 0, 0);
  if (f >= 1) D.zumos.filter(z => f < z.arrive).map(z => z.frames[f - 1]).sort((p, q) => p[2] - q[2]).forEach(([n, X, Y]) => { const [sx, sy, w, h] = D.atlas[n]; x.drawImage(s.zumos, sx, sy, w, h, X, Y, w, h); }); }
 function go(s) { s.want = true; if (!s.D || s.run || s.f >= s.D.end) return; let t0 = 0; const step = t => { t0 ||= t; s.f = Math.max(1, 1 + Math.floor((t - t0) / 1000 * s.D.fps)); frame(s); s.run = s.f < s.D.end ? requestAnimationFrame(step) : 0; }; s.run = requestAnimationFrame(step); }
 const all = () => stages.forEach(s => lay(s).catch(() => {})); all(); let w0 = innerWidth; addEventListener('resize', () => { if (innerWidth !== w0) { w0 = innerWidth; all(); } });
 if (!still) for (const s of stages) new IntersectionObserver((es, ob) => es.some(e => e.isIntersecting) && (ob.disconnect(), go(s)), {threshold: s.kind === 'row' ? .45 : 0}).observe(s.cv);

 if (!still) document.querySelectorAll('.shot, .dots').forEach(el => {
  const cv = document.createElement('canvas'), x = cv.getContext('2d'), im = el.querySelector('img'), P = el.matches('.dots') ? 2 : 4; cv.setAttribute('aria-hidden', 'true'); el.append(cv); let w, h;
  const draw = u => { const b = el.getBoundingClientRect(); w = Math.ceil(b.width / P); h = Math.ceil(b.height / P); if (!w || !h) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; cv.style.width = w * P + 'px'; cv.style.height = h * P + 'px'; } const d = x.createImageData(w, h), o = new Uint32Array(d.data.buffer), e = u * 1.5; for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) o[k] = (e - i / w) / .5 > bay(i, j) ? 0 : BLACK; x.putImageData(d, 0, 0); };
  draw(0); const play = () => im.decode().catch(() => {}).then(() => { let t0 = 0; const step = t => { t0 ||= t; const u = Math.min(1, (t - t0) / 900); if (u < 1) { draw(ease(u)); requestAnimationFrame(step); } else cv.remove(); }; requestAnimationFrame(step); });
  new IntersectionObserver((es, ob) => es.some(e => e.isIntersecting) && (ob.disconnect(), play()), {threshold: innerWidth <= 1000 ? 0 : .25}).observe(el);
 });
})();
