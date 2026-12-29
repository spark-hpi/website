/* Tune: a window for trying other values of the drawings and movements on Home. Never on the live site (tools/release.py leaves it out).
   On the desk (review/) it opens from its own button. On the test site it comes from the bar of testsite/layer.js, and what somebody set can be saved
   as a comment. Values and their limits are in params.js; the ones changed stand in the address. Hidden with ?t= or ?clean. */
(() => {
 const q = new URLSearchParams(location.search); if (q.has('t') || q.has('clean') || window.TUNE) return;
 const onTest = !!window.testLayer;
 // name, where it is on the page, how to see it, values. A value that is in no group comes last, under "More"
 const GROUPS = [
  ['Colours', '.hero', '', ['blue', 'bg', 'sMid']],
  ['Opening of the page', '.hero', 'Plays again after each change.', ['ink', 'inkAt', 'glide', 'shape', 'angle', 'lead']],
  ['Pixels', '.hero', 'The pixels that letters and pictures dissolve into.', ['cell', 'pattern', 'steps', 'band', 'rough']],
  ['Big Spark', '.hero', '', ['size', 'x', 'y']],
  ['Signals on the traces', '.hero', 'Move the cursor over the big Spark.', ['sig', 'sigA', 'sigB', 'wave', 'idle']],
  ['Cursor', '.hero', 'Move the cursor over the big letters.', ['puddle', 'lag', 'spread']],
  ['Maker Night photos', '.mn', '', ['mnTime', 'mnStagger', 'mnCell']],
  ['Robots in the ring', '.ways', 'Hold the cursor on the ring.', ['boom', 'smoke', 'smokePx']],
  ['Map of the tours', '.ways', 'Move the cursor over the map.', ['mDraw', 'search', 'mCell']],
  ['Project drawings', '.done', 'Move the cursor over a project.', ['pDraw', 'pStagger', 'ease', 'open', 'tint']],
  ['Photo strip', '.weekly', '', ['sRun', 'sGo', 'sWide', 'gTall']],
 ];
 const NAMES = {blue: 'Light blue', bg: 'Dark blue', sMid: 'Blue behind the photos', ink: 'Duration', inkAt: 'Wait before it starts', shape: 'Edge', angle: 'Direction', lead: 'Light blue runs ahead', cell: 'Size', steps: 'Shades in the edge', band: 'Softness of the edge', rough: 'Rough edge',
  size: 'Size', x: 'Left or right', y: 'Up or down', sig: 'Colour', sigA: 'Own colour, front', sigB: 'Own colour, tail', wave: 'Speed', idle: 'Without the cursor', puddle: 'Size of the cloud', lag: 'Lags behind', spread: 'Letters fill in', mnTime: 'Duration', mnStagger: 'One after another', mnCell: 'Pixel size',
  boom: 'Time until they explode', smoke: 'Amount of smoke', smokePx: 'Pixel size of the smoke', mDraw: 'Drawing the map', search: 'Finding the routes', mCell: 'Pixel size', pDraw: 'Drawing the lines', pStagger: 'Part after part', ease: 'Soft start and end', open: 'Speed of taking apart', tint: 'Colours come in',
  sRun: 'Moves by itself', sGo: 'Light moves with scrolling', sWide: 'Light behind the photos', gTall: 'Height of the dissolving edges'};
 const known = new Set(GROUPS.flatMap(g => g[3])), rest = PARAMS.map(p => p[0]).filter(k => !known.has(k)); if (rest.length) GROUPS.push(['More', '.hero', '', rest]);
 const P = Object.fromEntries(PARAMS.map(p => [p[0], p])), esc = s => String(s).replace(/[&<"]/g, c => `&#${c.charCodeAt()};`);
 const row = k => { if (!P[k]) return ''; const [, l, a, b, s, d] = P[k], n = NAMES[k] || l, id = 'tune-' + k;
  const field = Array.isArray(a) ? `<select id="${id}" data-k="${k}">${a.map(o => `<option>${esc(o)}</option>`).join('')}</select>` : typeof d === 'string' ? `<input id="${id}" type="color" data-k="${k}">` : `<input id="${id}" type="range" data-k="${k}" min="${a}" max="${b}" step="${s}">`;
  return `<div class="v"><label for="${id}">${esc(n)}</label><output for="${id}"></output><button class="un" data-un="${k}" aria-label="Reset ${esc(n)}" title="Reset"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3v4h4M3.3 7A5 5 0 1 1 4 11"/></svg></button>${field}</div>`; };
 const el = document.createElement('aside'); el.id = 'tune'; el.setAttribute('aria-label', 'Tune');
 el.innerHTML = `<div class="head"><strong>Tune</strong><span class="n" role="status"></span><button data-a="fold" aria-expanded="true">Close</button></div>
<div class="body">${GROUPS.map(([n, , hint, ks], i) => `<details name="tune" data-g="${i}"><summary><span>${n}</span><i hidden>changed</i></summary><div class="in"><div class="tip"><span>${hint}</span><button data-a="go">Show on page</button></div>${n.startsWith('Opening') ? `<div class="v"><label for="scrub">Moment</label><output id="now"></output><input type="range" id="scrub" min="0" max="1" step=".001"></div>` : ''}${ks.map(row).join('')}</div></details>`).join('')}</div>
<div class="foot"><button data-a="play">Play again</button><button data-a="orig" aria-pressed="false">Show original</button><button data-a="reset">Reset all</button><button class="main" data-a="keep">${onTest ? 'Save as comment' : 'Copy values'}</button></div>`;
 const css = document.createElement('style'); css.textContent = `#tune{position:fixed;z-index:2147483640;right:12px;bottom:12px;width:340px;max-height:min(600px,calc(100vh - 90px));display:flex;flex-direction:column;background:#161616;border:1px solid #444;border-radius:12px;box-shadow:0 8px 30px #0008;color:#fff;font:15px/1.35 -apple-system,system-ui,sans-serif;letter-spacing:0;text-align:left}
#tune[hidden],#tune [hidden]{display:none}#tune *{box-sizing:border-box;font:inherit;letter-spacing:0}#tune strong{font-weight:600}#tune .head{display:flex;gap:8px;align-items:center;padding:6px 6px 6px 14px}#tune .n{color:#bbb;font-size:13px;flex:1}
#tune .body{overflow:auto;overscroll-behavior:contain;border-block:1px solid #333;flex:1}#tune button{color:#fff;background:#333;border:0;border-radius:8px;min-height:36px;padding:6px 12px;cursor:pointer;white-space:nowrap}#tune button:hover{background:#4a4a4a}#tune button.main{background:#ffd60a;color:#000;font-weight:600}#tune button[aria-pressed=true]{background:#fff;color:#000}#tune button:disabled{opacity:.4;cursor:default}
#tune :focus-visible{outline:2px solid #ffd60a;outline-offset:2px}#tune details+details{border-top:1px solid #2a2a2a}#tune summary{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;cursor:pointer;list-style:none}#tune summary::-webkit-details-marker{display:none}#tune summary::after{content:"";margin-left:auto;width:8px;height:8px;border:solid #999;border-width:0 2px 2px 0;transform:rotate(45deg) translate(-2px,-2px)}#tune details[open]>summary::after{transform:rotate(-135deg) translate(-2px,-2px)}#tune summary:hover{background:#222}#tune summary i{font-style:normal;font-size:12px;color:#ffd60a}
#tune .in{padding:0 14px 14px;display:grid;gap:12px}#tune .tip{display:flex;gap:10px;align-items:center;justify-content:space-between;color:#bbb;font-size:13px}#tune .tip button{min-height:30px;padding:3px 10px}#tune .v{display:grid;grid-template-columns:1fr auto 30px;column-gap:6px;align-items:center;min-height:30px}#tune .v>input[type=range],#tune .v>select{grid-column:1/-1}#tune output{color:#bbb;font-variant-numeric:tabular-nums}#tune .v.is output{color:#ffd60a}
#tune input[type=range]{width:100%;height:28px;margin:0;accent-color:#ffd60a}#tune select{color:#fff;background:#262626;border:1px solid #555;border-radius:8px;padding:7px 8px;width:100%;font-size:16px}#tune input[type=color]{grid-column:1/-1;width:100%;height:34px;padding:2px;border:1px solid #555;border-radius:8px;background:#262626}#tune .un{visibility:hidden;width:30px;min-height:28px;padding:0;background:none;display:grid;place-items:center}#tune .un svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}#tune .v.is .un{visibility:visible}
#tune .foot{display:flex;flex-wrap:wrap;gap:6px;padding:8px}#tune .foot button{flex:1 1 40%}#tune.fold{width:auto}#tune.fold .body,#tune.fold .foot,#tune.fold strong,#tune.fold .n{display:none}#tune.fold .head{padding:0}
@media(max-width:700px){#tune{left:8px;right:8px;width:auto;bottom:64px;max-height:50vh}#tune.fold{left:auto}#tune .foot button{flex:1 1 20%;padding:6px 8px}}`;
 if (!onTest) css.textContent += '@media(max-width:1000px){#tune{display:none!important}}[data-open]{text-decoration:underline dotted 3px #ff7a59;text-underline-offset:.16em}';   // still open, see CLAUDE.md
 document.head.append(css); document.body.append(el); document.querySelectorAll('[data-open]').forEach(e => e.title = 'Open: ' + e.dataset.open);

 const $ = s => el.querySelector(s), scrub = $('#scrub'), changed = () => Object.fromEntries(Object.keys(V).filter(k => V[k] !== START[k]).map(k => [k, V[k]]));
 let aside = null, wait;                                               // aside: the own values while the original is shown
 const mine = () => aside || changed();
 const show = () => {
  el.querySelectorAll('[data-k]').forEach(i => { const k = i.dataset.k, v = i.closest('.v'); i.value = V[k]; i.disabled = !!aside; v.querySelector('output').textContent = i.type === 'range' ? `${V[k]}${P[k][6] ? ' ' + P[k][6] : ''}` : ''; v.classList.toggle('is', !aside && V[k] !== START[k]); });
  const c = mine(), n = Object.keys(c).length; el.querySelectorAll('details').forEach(d => d.querySelector('summary i').hidden = !GROUPS[d.dataset.g][3].some(k => k in c));
  $('.n').textContent = aside ? 'This is the original' : n ? `${n} changed` : ''; const o = $('[data-a=orig]'); o.setAttribute('aria-pressed', String(!!aside)); o.textContent = aside ? 'Show mine' : 'Show original'; for (const a of ['orig', 'reset', 'keep']) $(`[data-a=${a}]`).disabled = !n;
  try { history.replaceState(null, '', location.pathname + location.search + (n ? '#' + encodeURIComponent(JSON.stringify(c)) : /^#[a-z][\w-]*$/.test(location.hash) ? location.hash : '')); } catch {}
 };
 const near = e => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; };
 const replay = () => { film.play(); if (near(photo.el)) photo.play(); builds.forEach(b => near(b.svg) && b.play()); };
 const paint = () => { film.resize(); photo.paint(); ground.paint(); flow.show(); };
 const LOOK = new Set(['sig', 'sigA', 'sigB', 'wave', 'idle', 'size', 'x', 'y', 'blue', 'bg', 'puddle', 'lag', 'spread', 'tint', 'open', 'sGo', 'sMid', 'sWide', 'gTall', 'boom', 'smoke', 'smokePx', 'sRun']);   // seen at once, nothing has to play again
 const set = (values, again) => { Object.assign(V, START, values); show(); paint(); if (again) replay(); };
 const plays = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].some(k => !LOOK.has(k));
 const one = k => { show(); clearTimeout(wait); if (k.startsWith('mn')) return photo.play(); paint(); if (!LOOK.has(k)) wait = setTimeout(replay, 250); };
 const open = y => { if (onTest) el.hidden = !y; else el.classList.toggle('fold', !y); const b = $('[data-a=fold]'); b.textContent = y ? 'Close' : 'Tune'; b.setAttribute('aria-expanded', String(y)); window.testLayer?.changed(); };
 const shown = () => !el.hidden && !el.classList.contains('fold');

 el.addEventListener('input', e => { const i = e.target; if (i === scrub) return film.at(i.value * heroEnd()); const k = i.dataset.k; V[k] = i.type === 'range' ? +i.value : i.value; if (k === 'sigA' || k === 'sigB') V.sig = 'Own'; one(k); });
 el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a, k = b.dataset.un;
  if (k) { V[k] = START[k]; one(k); }
  if (a === 'fold') open(!shown());
  if (a === 'play') replay();
  if (a === 'go') document.querySelector(GROUPS[b.closest('details').dataset.g][1])?.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start'});
  if (a === 'orig') { const c = mine(); if (aside) { aside = null; set(c, plays(c, {})); } else { aside = c; set({}, plays(c, {})); } }
  if (a === 'reset') { const c = mine(); aside = null; set({}, plays(c, {})); }
  if (a === 'keep') { if (aside) { const c = aside; aside = null; set(c); } if (onTest) { if (innerWidth <= 700) open(false); return testLayer.comment(); }
   const t = JSON.stringify(changed()), done = () => { b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy values', 1200); }; navigator.clipboard ? navigator.clipboard.writeText(t).then(done, () => prompt('Values', t)) : prompt('Values', t); } });
 for (const t of ['keydown', 'pointerdown', 'pointerup']) el.addEventListener(t, e => e.stopPropagation());   // the page has shortcuts
 addEventListener('hashchange', () => Object.keys(mine()).length && show());   // a menu link must not drop the values
 film.on(t => { scrub.value = t / heroEnd(); $('#now').textContent = t.toFixed(1) + ' s'; });
 window.TUNE = {values: () => ({...mine()}), use: v => { const old = mine(); aside = null; v = sane(v); set(v, plays(old, v)); }, show: () => open(true), toggle: () => open(!shown()), shown};
 open(false);                                                          // starts closed, it would cover the third column
 show();
})();
