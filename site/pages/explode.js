/* The labelled view of a project (.stage). The drawing is builds.js; here come one label per part with a line to it, and the choice of a part.
   It opens by itself once it is drawn, closes together as one scrolls on and opens again on the way back; the labels wait until it stands open.
   The names and texts are the list .parts in the page (li data-part), so they are there without this script too. A part worth explaining is a button with a text;
   li data-quiet (a frame, a cover) only gets its name in small quiet type: nothing to press. Without a list the drawing stands for itself.
   Labels stand in two rows, above and below; each part takes the row its line reaches without crossing other parts. On a phone the buttons are numbers and the
   list is open, quiet parts have neither. */
(() => {
 for (const st of document.querySelectorAll('.stage')) {
  const view = st.querySelector('.view'), svg = view.querySelector('[data-draw]'), B = builds.find(b => b.svg === svg), items = [...st.querySelectorAll('.parts li[data-part]')], NS = 'http://www.w3.org/2000/svg';
  const at = items.map(li => B.parts.findIndex(p => p.k === li.dataset.part)), G = i => B.groups[at[i]], quiet = items.map(li => 'quiet' in li.dataset), numbered = items.filter((li, i) => !quiet[i]), small = matchMedia('(max-width: 800px), (max-height: 500px) and (orientation: landscape)');
  const leads = document.createElementNS(NS, 'svg'), tags = document.createElement('div'); leads.setAttribute('class', 'leads'); leads.setAttribute('aria-hidden', 'true'); tags.className = 'tags'; view.append(leads, tags);
  const T = items.map((li, i) => { const name = li.querySelector('h3').textContent;
   if (quiet[i]) { const t = document.createElement('span'); t.className = 'quiet'; t.setAttribute('aria-hidden', 'true'); t.textContent = name; tags.append(t); return t; }
   const b = document.createElement('button'), no = numbered.indexOf(li) + 1; b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', name); b.innerHTML = `<span class="no">${no}</span><span class="name"></span>`; b.lastChild.textContent = name; tags.append(b); G(i).classList.add('pickable');
   const h = li.querySelector('h3'), q = document.createElement('button'); q.type = 'button'; q.setAttribute('aria-expanded', 'false'); q.innerHTML = `<span class="no" aria-hidden="true">${no}</span>`; q.append(name); h.replaceChildren(q); q.addEventListener('click', () => pick(i)); return b; });
  const L = items.map((li, i) => { const g = document.createElementNS(NS, 'g'); g.innerHTML = '<path/><rect width="7" height="7"/>'; if (quiet[i]) g.setAttribute('class', 'quiet'); leads.append(g); return g; });
  let on = -1, hov = -1, spots = [];
  const show = () => { const s = on >= 0 ? on : hov; svg.classList.toggle('some', s >= 0); items.forEach((li, i) => { if (quiet[i]) return; G(i).classList.toggle('on', i === s); L[i].setAttribute('class', i === s ? 'on' : ''); T[i].classList.toggle('near', i === hov); T[i].setAttribute('aria-pressed', i === on); li.classList.toggle('on', i === on); li.querySelector('button').setAttribute('aria-expanded', i === on); }); };
  const pick = i => { on = on === i ? -1 : i; hov = -1; if (on >= 0 && B.x < .8) B.to(1); show(); };
  // where a label may touch its part: a point that is really seen, close to the middle, then out along the line to the edge
  const inside = (i, X, Y) => { const p = svg.createSVGPoint(); p.x = X * 10; p.y = Y * 10; return B.groups[i].querySelector('.o').isPointInFill(p); };
  const end = B.parts.map((p, i) => { const [x, y] = B.place(i, 0, 0, 1), [x1] = B.place(i, 1, 0, 1); return [x, y, x1 - x]; }), seen = (n, X, Y) => { const S = end[n][2]; for (let j = B.parts.length - 1; j > n; j--) { if (inside(j, X + (end[n][0] - end[j][0]) / S, Y + (end[n][1] - end[j][1]) / S)) return false; } return true; };
  const home = at.map(n => { const b = B.parts[n].b, mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2, c = []; for (let j = 1; j < 16; j++) for (let i = 1; i < 16; i++) { const X = b[0] + (b[2] - b[0]) * i / 16, Y = b[1] + (b[3] - b[1]) * j / 16; c.push([Math.hypot((X - mx), (Y - my)), X, Y]); } c.sort((p, q) => p[0] - q[0]); const own = items[at.indexOf(n)].dataset.at; if (own) { const [u, v] = own.split(' ').map(Number); return [b[0] + (b[2] - b[0]) * u, b[1] + (b[3] - b[1]) * v]; } return (c.find(p => inside(n, p[1], p[2]) && seen(n, p[1], p[2])) || [0, mx, my]).slice(1); });
  const cross = (n, X, Y, dir) => { let hits = 0, edge = Y; const S = end[n][2]; for (let k = 0, y = Y; k < 90; k++, y += dir * 90 / S * .1) { if (inside(n, X, y)) edge = y; for (let j = 0; j < B.parts.length; j++) if (j !== n && inside(j, X + (end[n][0] - end[j][0]) / S, y + (end[n][1] - end[j][1]) / S)) hits++; } return [hits, edge]; };
  const ways = at.map((n, i) => { const u = cross(n, ...home[i], -1), d = cross(n, ...home[i], 1); return {u, d, side: items[i].dataset.side || ''}; });
  const lay = () => {
   const w = view.clientWidth, h = view.clientHeight; if (!w || !h) return; const phone = small.matches, W = 11, H = 11 * h / w, pad = phone || !items.length ? 14 : items.length > 6 ? 96 : 74; B.field(W, H, W * (1 - (phone ? .06 : .1)), H * (1 - 2 * pad / h)); leads.setAttribute('viewBox', `0 0 ${w} ${h}`);
   const pos = at.map((n, i) => B.place(n, ...home[i], 1));
   if (phone) { spots = pos.map(([x, y], i) => quiet[i] ? [-99 - 99 * i, -99] : [x, y]); for (let r = 0; r < 60; r++) for (let i = 0; i < spots.length; i++) for (let j = 0; j < i; j++) { if (quiet[i] || quiet[j]) continue; const dx = spots[i][0] - spots[j][0] || .1, dy = spots[i][1] - spots[j][1] || .1, d = Math.hypot(dx, dy); if (d < 44) { const m = (44 - d) / 2 / d; spots[i][0] += dx * m; spots[i][1] += dy * m; spots[j][0] -= dx * m; spots[j][1] -= dy * m; } } spots.forEach((s, i) => { if (quiet[i]) return; s[0] = Math.max(18, Math.min(w - 18, s[0])); s[1] = Math.max(18, Math.min(h - 18, s[1])); T[i].style.transform = `translate(${Math.round(s[0] - 16)}px, ${Math.round(s[1] - 16)}px)`; }); return; }
   const gut = parseFloat(getComputedStyle(st).getPropertyValue('--pad')) || 28, measure = () => T.map(t => t.offsetWidth), rows = {u: [], d: []}; view.classList.remove('tight'); let wide = measure(), gap = 14;
   // a narrow window with many parts: two rows cannot hold the labels and they lay on each other (spark-sim at 801 to 860 px), so they are set smaller
   if (wide.reduce((s, v) => s + v + gap, 0) > 2 * (w - 2 * gut) * .92) { view.classList.add('tight'); wide = measure(); gap = 6; }
   ways.forEach((q, i) => { const y = pos[i][1], cost = k => q[k][0] * 40 + (k === 'u' ? y : h - y); rows[q.side || (cost('u') <= cost('d') ? 'u' : 'd')].push(i); });
   // a full row hands its cheapest label to the other one
   for (const [a, b] of [['u', 'd'], ['d', 'u']]) while (rows[a].reduce((s, i) => s + wide[i] + gap, 0) > w - 2 * gut) rows[b].push(rows[a].splice(rows[a].map((i, k) => [items[i].dataset.side ? 1e9 : ways[i][b][0], k]).sort((p, q) => p[0] - q[0])[0][1], 1)[0]);
   for (const k of ['u', 'd']) {
    const r = rows[k].sort((a, b) => pos[a][0] - pos[b][0]), x = r.map(i => pos[i][0] - wide[i] / 2);
    for (let n = 0; n < 80; n++) { for (let j = 1; j < r.length; j++) { const o = x[j - 1] + wide[r[j - 1]] + gap - x[j]; if (o > 0) { x[j - 1] -= o / 2; x[j] += o / 2; } } if (r.length) { x[0] = Math.max(gut, x[0]); const e = r.length - 1; x[e] = Math.min(w - gut - wide[r[e]], x[e]); } }
    r.forEach((i, j) => { const top = k === 'u' ? 18 : h - 18 - 44, y = k === 'u' ? 62 : h - 62; T[i].style.transform = `translate(${Math.round(x[j])}px, ${top}px)`; spots[i] = {k, x: Math.max(x[j] + 10, Math.min(x[j] + wide[i] - 10, pos[i][0])), y, i, lane: 0}; });
    // lines that run side by side turn at different heights, so none lies on or crosses another
    const s = r.map(i => spots[i]), X = r.map(i => pos[i][0]);
    for (let j = s.length - 2; j >= 0; j--) if (s[j].x < X[j] - 1 && s[j + 1].x < X[j + 1] - 1 && s[j + 1].x < X[j] + 8) s[j].lane = s[j + 1].lane + 1;
    for (let j = 1; j < s.length; j++) if (s[j].x > X[j] + 1 && s[j - 1].x > X[j - 1] + 1 && s[j - 1].x > X[j] - 8) s[j].lane = s[j - 1].lane + 1;
   }
   draw();
  };
  const draw = () => { if (small.matches) return; spots.forEach(s => { if (!s || s.k === undefined) return; const n = at[s.i], [hx, hy] = home[s.i], e = ways[s.i][s.k][1], mid = hy + (e - hy) * .55, [x, y] = B.place(n, hx, mid), X = Math.round(x) + .5, Y = Math.round(y), a = Math.round(s.x) + .5, turn = Math.round(s.y + (s.k === 'u' ? 1 : -1) * (12 + 9 * s.lane)) + .5; L[s.i].firstChild.setAttribute('d', `M${a} ${s.y}V${turn}H${X}V${Y}`); L[s.i].lastChild.setAttribute('x', X - 3.5); L[s.i].lastChild.setAttribute('y', Y - 3.5); }); };
  let ready = false; view.classList.add('shut');
  const put = x => { const t = ready ? Math.max(0, Math.min(1, (x - .9) / .08)) : 0; view.style.setProperty('--t', t); view.classList.toggle('shut', !t); if (t) draw(); }; B.onput = put;
  T.forEach((b, i) => { if (quiet[i]) return; b.addEventListener('click', () => pick(i)); b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hov = i; show(); } }); b.addEventListener('pointerleave', () => { hov = -1; show(); }); });
  const over = e => { const i = at.indexOf(B.groups.findIndex(g => g.contains(e.target))); return quiet[i] ? -1 : i; };
  svg.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const i = B.x > .7 ? over(e) : -1; if (i !== hov) { hov = i; show(); } }); svg.addEventListener('pointerleave', () => { if (hov >= 0) { hov = -1; show(); } });
  svg.addEventListener('click', e => { const i = over(e); if (i >= 0) return pick(i); if (on >= 0) pick(on); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && on >= 0 && !document.querySelector('dialog[open]')) pick(on); });   // Safari does not focus a clicked button, so this listens on the page
  lay(); new ResizeObserver(lay).observe(view); document.fonts.ready.then(lay); show();
  // it stands assembled while it is drawn, then it opens by itself; from there on the page's place says how far it is open: scrolled on by 60 % of its
  // height it has closed, and scrolling back opens it again. With reduced motion it simply stands open
  if (B.still) { ready = true; B.to(1); put(B.x); }
  else { let raf = 0; const follow = () => { raf = 0; if (!ready) return; const from = Math.max(0, view.getBoundingClientRect().top + scrollY - 64), p = Math.max(0, Math.min(1, (scrollY - from) / (view.clientHeight * .6))); B.to(1 - p); };
   addEventListener('scroll', () => raf ||= requestAnimationFrame(follow), {passive: true});
   new IntersectionObserver((es, ob) => { if (!es.some(e => e.isIntersecting)) return; ob.disconnect(); setTimeout(() => { ready = true; put(B.x); follow(); }, B.end() * 1000 + 250); }, {threshold: .1}).observe(view); }
 }
})();
