/* Comment layer of the test site, added by server.py to every page of version A (ours) and version B (b/, Nicola's).
   Comment (or the key C) stops the page, a click or tap marks a place, a drag with the mouse marks an area. A mark can be dragged elsewhere.
   Every comment has its own address (?comment=12). Comment text is only ever set as text.
   Slider: version B lies over version A in a frame, cut off left of the line. Both answer the cursor and scroll together, comments work on both. */
(() => {
 const inside = parent !== window;
 if (inside && window.name !== 'spark-b') return;                      // the game in its window: the page around it has the layer
 const base = new URL(document.currentScript.src).pathname.replace(/\/__c\/layer\.js$/, '');   // '' or '/test'
 const $ = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
 let host = null;

 // --- requestAnimationFrame can stand still and goes on where it stopped (from review/overlay.js)
 const realRaf = window.requestAnimationFrame.bind(window), realCancel = window.cancelAnimationFrame.bind(window), running = new Map(), parked = new Map();
 let still = false, stopped = 0, lost = 0, n = 0, halted = [];
 const run = (id, f) => running.set(id, realRaf(t => { running.delete(id); still ? parked.set(id, f) : f(t - lost); }));
 window.requestAnimationFrame = f => { const id = ++n; still ? parked.set(id, f) : run(id, f); return id; };
 window.cancelAnimationFrame = id => { parked.delete(id); if (running.has(id)) { realCancel(running.get(id)); running.delete(id); } };
 const freezeHere = on => { if (on === still) return; still = on;
  if (on) { stopped = performance.now(); halted = [...document.getAnimations().filter(a => a.playState === 'running' && a.effect?.target !== host), ...[...document.querySelectorAll('video')].filter(v => !v.paused)]; halted.forEach(a => a.pause()); }
  else { lost += performance.now() - stopped; halted.forEach(a => a.play()); halted = []; const q = [...parked]; parked.clear(); q.forEach(([id, f]) => run(id, f)); } };
 if (inside) { window.testFreeze = freezeHere; return; }               // version B under the slider: the page around it does the rest

 // --- the two versions: which page of B belongs to which page of A. The first line with a page counts.
 const GUIDE = '/projects/home-server/guide/', HOW = '/workshops/how-to-home-server/';
 const PAIRS = [['/', '/'], ['/about/', '/team/'], ['/projects/', '/events/'], ['/projects/maker-night-2026/', '/events/maker-night-2026/'], ['/projects/spox/', '/events/spox-workshop/'], ['/projects/spox/guide/', '/events/spox-workshop/'],
  ['/projects/trmnl/', '/events/trmnl-hackathon/'], ['/projects/trmnl/guide/', '/workshops/trmnl-hackathon/'], ['/projects/home-server/', HOW], ...['debian/', 'proxmox/', 'raspberry-pi-os/'].map(p => [GUIDE + p, HOW + p]), ['/impressum/', '/impressum/'],
  ['/', '/info/'], ['/', '/events/hardware-tours-2027/'], ['/projects/', '/workshops/'], ['/projects/', '/blog/'], ['/projects/maker-night-2026/', '/events/maker-night-2027/'], ['/projects/home-server/', '/events/home-server-workshop/']];
 const twinB = a => PAIRS.find(p => p[0] === a)?.[1] || (a.startsWith(GUIDE) ? HOW : ''), twinA = b => PAIRS.find(p => p[1] === b)?.[0] || (/^\/(events|workshops)\//.test(b) ? '/projects/' : '');
 const pageOf = w => w.location.pathname.slice(base.length).replace(/index\.html$/, ''), here = () => pageOf(window), isB = p => p.startsWith('/b/'), onB = isB(here());

 // --- names of elements
 const only = (s, d) => { try { return d.querySelectorAll(s).length === 1; } catch { return false; } };
 const path = e => { const out = [], d = e.ownerDocument; while (e && e !== d.documentElement) { if (e.id && only('#' + CSS.escape(e.id), d)) { out.unshift('#' + CSS.escape(e.id)); break; } const t = e.localName; if (t === 'body') { out.unshift(t); break; } out.unshift(`${t}:nth-of-type(${1 + [...e.parentNode.children].filter(x => x.localName === t).indexOf(e)})`); e = e.parentElement; } return out.join(' > ') || 'body'; };
 const file = e => e.localName === 'img' && !/^data:/.test(e.getAttribute('src') || 'data:') ? e.getAttribute('src').split('/').pop() : '';
 const whole = e => { if (!e?.ownerSVGElement) return e; let s = e.ownerSVGElement; while (s.ownerSVGElement) s = s.ownerSVGElement; return s; };
 const rect = e => e.getBoundingClientRect();
 const seen = e => { const r = rect(e); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
 const query = (s, d) => { try { return d.querySelector(s); } catch { return null; } };

 // --- what is on the screen: this page, and with the slider version B in its frame. The frame fills the window, so both share their coordinates.
 let mate = null, cut = .5;                                            // {frame, win, doc, page} once B is there; where the line stands, as a share of the width
 const views = () => [{win: window, doc: document, page: here()}, ...(mate?.win ? [mate] : [])], viewOf = c => views().find(v => v.page === c.page);
 const line = () => cut * document.documentElement.clientWidth, viewAt = x => mate?.win && x > line() ? mate : views()[0], shows = (v, x) => !mate?.win || (v === mate ? x >= line() : x <= line());

 /* Where a comment is on the page as it is now: its element, or the nearest one around it that can be seen at this width. */
 function find(c) {
  const d = viewOf(c)?.doc; if (!d) return null;
  let e = c.img ? [...d.images].find(i => file(i) === c.img && seen(i)) : null, exact = true;
  e ||= query(c.selector, d); let s = c.selector;
  while ((!e || !seen(e)) && s.includes(' > ')) { exact = false; s = s.slice(0, s.lastIndexOf(' > ')); e = query(s, d); }
  return e && seen(e) && !(e === d.body && !exact) ? {e, exact} : null;
 }
 function at(c) {                                                      // [x, y, element, exact] in the window
  const f = find(c), w = viewOf(c)?.win || window;
  if (!f) return [c.px / c.w * innerWidth - w.scrollX, c.py - w.scrollY, null, false];
  const r = rect(f.e); return [r.x + c.x * r.width, r.y + c.y * r.height, f.e, f.exact];
 }

 // --- the layer
 host = document.createElement('test-layer'); const root = host.attachShadow({mode: 'open'});
 root.innerHTML = `<style>
 :host{all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;font:15px/1.4 -apple-system,system-ui,sans-serif;color:#fff;--y:#ffd60a;-webkit-user-select:none;user-select:none}
 *{box-sizing:border-box;font:inherit;color:inherit;margin:0;padding:0;letter-spacing:0;text-transform:none}
 button{border:0;background:#333;min-height:36px;padding:6px 12px;border-radius:8px;cursor:pointer;white-space:nowrap}button:hover{background:#4a4a4a}button.main{background:var(--y);color:#000;font-weight:600}button.quiet{background:none;color:#bbb}button.bad{background:#c62828}
 :focus-visible{outline:2px solid var(--y);outline-offset:2px}
 [hidden]{display:none!important}
 .shield{position:absolute;inset:0;pointer-events:auto;cursor:crosshair;touch-action:pan-x pan-y}
 .bar,.card{pointer-events:auto;background:#161616;border:1px solid #444;border-radius:12px;box-shadow:0 8px 30px #0008}
 .bar{position:absolute;left:8px;bottom:calc(8px + env(safe-area-inset-bottom));display:flex;gap:6px;align-items:center;padding:5px;max-width:calc(100vw - 16px);flex-wrap:wrap}.bar>span{padding:0 4px;color:#ddd}
 .seg{display:flex;background:#333;border-radius:8px}.seg button{background:none;min-width:36px}.seg button:hover{background:#4a4a4a}.seg button[aria-pressed=true]{background:#fff;color:#000;font-weight:600}
 .hot{position:absolute;border:2px solid var(--y);background:#ffd60a14}
 .dot,.pin{position:absolute;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:var(--y);border:2px solid #000}
 .pin{pointer-events:auto;min-height:0;padding:0;color:#000;font-weight:700;font-size:13px;touch-action:none}.pin:hover{background:#ffe566}.pin.done{background:#7fd18b}.pin.sel{background:#fff;box-shadow:0 0 0 6px #ffd60a80}.pin.carried{cursor:grabbing;box-shadow:0 6px 18px #000a;transform:scale(1.15)}
 .card{position:absolute;width:min(360px,calc(100vw - 16px));padding:12px;display:grid;gap:10px;max-height:min(520px,calc(100% - 80px));overflow:auto}
 textarea,input{-webkit-user-select:text;user-select:text;width:100%;background:#262626;border:1px solid #555;border-radius:8px;padding:8px;font-size:16px}textarea{min-height:76px;resize:vertical}
 .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.row .push{margin-left:auto}small{color:#aaa;font-size:12px}.say{white-space:pre-wrap;overflow-wrap:anywhere;-webkit-user-select:text;user-select:text}
 .card img{display:block;max-width:100%;max-height:200px;border-radius:6px;background:#fff}.card.drop{border-color:var(--y)}
 .list{left:8px;bottom:64px;gap:2px}.list>button.to{background:none;text-align:left;white-space:normal;display:grid;grid-template-columns:30px 1fr;gap:8px;padding:8px 6px}.list>button.to:hover{background:#2a2a2a}.list em{display:block;font-style:normal;font-size:12px;color:#aaa}.list .done{color:#9a9a9a}.list>.row{padding:6px}
 .split{position:absolute;top:0;bottom:0;width:44px;margin-left:-22px;pointer-events:auto;cursor:ew-resize;touch-action:none}.split::before{content:"";position:absolute;left:21px;top:0;bottom:0;width:2px;background:#fff;box-shadow:0 0 0 1px #0006}
 .split i{position:absolute;left:0;top:50%;width:44px;height:44px;margin-top:-22px;border-radius:50%;background:#fff;box-shadow:0 2px 10px #0008;display:grid;place-items:center}.split svg{width:24px;height:24px;fill:none;stroke:#111;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
 .split b{position:absolute;top:84px;background:#fff;color:#000;font-weight:600;border-radius:6px;padding:3px 9px;white-space:nowrap}.split b:first-of-type{right:30px}.split b:last-of-type{left:30px}
 @media(max-width:700px){.wide{display:none}.list{bottom:64px}.bar button{padding:6px 10px}}
 </style><div class="shield" hidden></div><div class="split" role="slider" tabindex="0" aria-label="Line between version A and version B" aria-valuemin="0" aria-valuemax="100" hidden><b>A</b><b>B</b><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg></i></div><div class="hot" hidden></div><div class="pins"></div><div class="dot" hidden></div><div class="cards"></div><div class="bar"></div>`;
 const R = s => root.querySelector(s), shield = R('.shield'), hot = R('.hot'), pins = R('.pins'), dot = R('.dot'), cards = R('.cards'), bar = R('.bar'), split = R('.split');
 let all = [], until = '', closed = false, hasB = false, on = '', draft = null, open = 0, list = false, quiet = false, old = false, asking = false, carry = null, problem = '';   // on: '', 'new' or 'move'; old: the list shows completed ones too
 const link = c => location.origin + base + c.page + '?comment=' + c.id;
 const kept = s => ({get: k => { try { return s()[k] || ''; } catch { return ''; } }, set: (k, v) => { try { v === '' ? delete s()[k] : s()[k] = v; } catch {} }}), store = kept(() => localStorage), visit = kept(() => sessionStorage);
 const post = async (what, body) => { const res = await fetch(`${base}/__c/${what}`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}), got = await res.json().catch(() => ({})); if (!res.ok) throw Error(got.error || 'Not saved. Please try again.'); return got; };
 const change = async (c, what) => { problem = ''; try { await post('edit', {id: c.id, ...what}); } catch (e) { problem = e.message; } await load(problem); draw(); };
 const freeze = v => { freezeHere(v); try { mate?.win?.testFreeze?.(v); } catch {} };
 const nameOf = p => (hasB ? `Version ${isB(p) ? 'B' : 'A'}, ` : '') + ((p = p.replace(/^\/b\//, '/')) === '/' ? 'Home' : p);

 function paintBar() {
  const B = [], busy = !!on;
  if (!closed) B.push($('button', {className: busy ? '' : 'main', onclick: () => mode(busy ? '' : 'new')}, busy ? 'Stop' : 'Comment'));
  if (busy) B.push($('span', {}, on === 'move' ? `Click or tap the new place of comment ${open}` : 'Click or tap the place'));
  else {
   B.push($('button', {onclick: () => { list = !list; open = 0; draw(); }, ariaExpanded: String(list)}, 'All', $('span', {className: 'wide'}, ' comments'), ` (${all.filter(c => !c.done).length})`));
   if (hasB) B.push($('div', {className: 'seg', role: 'group', ariaLabel: 'Version'}, ...[['A', 'Version A', !onB && !mate, () => show('A')], ['B', 'Version B', onB, () => show('B')], ['Slider', 'Both versions with a line to drag', !!mate, () => show('both')]].map(([t, title, y, f]) => $('button', {title, ariaPressed: String(y), onclick: f}, t))));
   if (window.PARAMS && here() === '/') B.push($('button', {ariaExpanded: String(!!window.TUNE?.shown()), onclick: async () => { (await tuner())?.toggle(); paintBar(); }}, 'Tune'));
  }
  if (problem) B.push($('span', {role: 'status'}, problem));
  bar.replaceChildren(...B);
 }

 function one(c) {                                                     // the card of a comment
  const like = all.filter(k => k.done === c.done), i = like.indexOf(c), f = find(c), copy = $('button', {onclick: async () => { try { await navigator.clipboard.writeText(link(c)); copy.textContent = 'Copied'; } catch { const t = $('input', {value: link(c), readOnly: true, ariaLabel: 'Link to this comment'}); copy.replaceWith(t); t.select(); } }}, 'Copy link');
  const src = `${base}/__c/picture/${c.id}?v=${c.picture}`;
  return $('div', {className: 'card one'}, $('small', {}, `Comment ${c.id}${c.name ? ' by ' + c.name : ''}, made ${Math.round(c.w)} px wide${c.done ? ', completed' : ''}`), $('div', {className: 'say'}, c.text),
   ...(c.picture ? [$('a', {href: src, target: '_blank', rel: 'noopener', title: 'Open the picture'}, $('img', {src, alt: `Picture of comment ${c.id}`}))] : []),
   ...(c.tune && window.PARAMS ? [tried(c)] : []),
   ...(f?.exact ? [] : [$('small', {}, 'The part it was made on is not shown at this width. The mark is close to it.')]),
   ...(closed ? [] : [asking ? $('div', {className: 'row'}, $('span', {}, 'Delete it for everyone?'), $('button', {className: 'bad', onclick: async () => { problem = ''; try { await post('delete', {id: c.id}); } catch (e) { problem = e.message; } asking = false; await load(problem); close(); }}, 'Delete'), $('button', {onclick: () => { asking = false; draw(); }}, 'Keep'))
    : $('div', {className: 'row'}, $('button', {className: 'main', onclick: () => change(c, {done: !c.done})}, c.done ? 'Reopen' : 'Complete'), $('button', {onclick: () => edit(c)}, 'Edit'), $('button', {title: 'Or drag the mark', onclick: () => mode('move')}, 'Move'), $('button', {onclick: () => { asking = true; draw(); }}, 'Delete'))]),
   $('div', {className: 'row'}, copy, ...(like.length > 1 ? [$('button', {onclick: () => go(like[(i + like.length - 1) % like.length]), ariaLabel: 'Previous comment'}, 'Previous'), $('button', {onclick: () => go(like[(i + 1) % like.length]), ariaLabel: 'Next comment'}, 'Next')] : []), $('button', {className: 'quiet push', onclick: close}, 'Close')));
 }
 const same = v => window.TUNE && JSON.stringify(Object.entries(TUNE.values()).sort()) === JSON.stringify(Object.entries(sane(v)).sort());
 const tried = c => { const y = same(c.tune), k = Object.keys(c.tune).length; return $('div', {className: 'row'}, $('small', {}, `Comes with ${k} Tune value${k > 1 ? 's' : ''}`), $('button', {onclick: async () => { (await tuner())?.use(y ? {} : c.tune); draw(); }}, y ? 'Back to the original' : 'Show them')); };

 function draw() {
  paintBar(); if (draft) return; const top = R('.card.list')?.scrollTop; cards.replaceChildren(); hot.hidden = dot.hidden = true;
  const c = open && all.find(c => c.id === open);
  if (c && !on) cards.append(one(c));
  else if (list) {
   const row = c => $('button', {className: 'to' + (c.done ? ' done' : ''), onclick: () => go(c)}, $('b', {}, String(c.id)), $('span', {}, c.text.length > 90 ? c.text.slice(0, 90) + '…' : c.text, $('em', {}, [nameOf(c.page), c.name, c.picture && 'with a picture', c.tune && 'with Tune values'].filter(Boolean).join(', '))));
   const now = all.filter(c => !c.done), past = all.filter(c => c.done);
   cards.append($('div', {className: 'card list'}, ...(now.length ? now.map(row) : [$('div', {}, past.length ? 'Every comment is completed.' : 'No comments yet.')]), ...(old ? past.map(row) : []),
    $('div', {className: 'row'}, ...(past.length ? [$('button', {ariaExpanded: String(old), onclick: () => { old = !old; draw(); }}, old ? 'Hide completed' : `Show completed (${past.length})`)] : []), ...(all.length ? [$('button', {onclick: () => { quiet = !quiet; draw(); }}, quiet ? 'Show marks' : 'Hide marks')] : [])),
    $('small', {}, until && (closed ? 'This test is over.' : `Everyone with the password can edit these. All are deleted on ${until}.`))));
   if (top) R('.card.list').scrollTop = top;
  }
  place(); follow();
 }
 function close() { open = 0; list = asking = false; const u = new URL(location.href); if (u.searchParams.has('comment')) { u.searchParams.delete('comment'); history.replaceState(null, '', u); } draw(); }

 /* marks follow their places: the page scrolls, photos run, drawings open */
 let following = false;
 function place() {
  if (carry) return;
  const L = (quiet || on ? all.filter(c => c.id === open) : all.filter(c => !c.done || c.id === open || old && list)).filter(viewOf);
  while (pins.children.length > L.length) pins.lastChild.remove(); while (pins.children.length < L.length) pins.append(pin());
  let shown = false;
  L.forEach((c, i) => { const p = pins.children[i], [x, y, e] = at(c), sel = c.id === open, v = viewOf(c); p.className = 'pin' + (sel ? ' sel' : '') + (c.done ? ' done' : ''); p.textContent = c.id; p.ariaLabel = `Comment ${c.id}${c.done ? ', completed' : ''}`; p.c = c; p.hidden = !shows(v, x);
   p.style.left = x + 'px'; p.style.top = y + 'px';
   if (sel && e && !p.hidden) { const r = rect(e), area = c.bw != null; box(area ? {x, y, width: c.bw * r.width, height: c.bh * r.height} : r); shown = true; } });
  if (!draft && !on) hot.hidden = !shown;
  const k = R('.card.one'); if (k) { const c = all.find(c => c.id === open); if (c) beside(...at(c)); }
 }
 function follow() { if (following || !(pins.children.length || R('.card.one'))) return; following = true; const step = () => { place(); if (pins.children.length) realRaf(() => setTimeout(step, 60)); else following = false; }; realRaf(step); }
 const box = r => { hot.hidden = false; Object.assign(hot.style, {left: r.x + 'px', top: r.y + 'px', width: r.width + 'px', height: r.height + 'px'}); };

 /* a mark: a click opens its comment, dragging it moves the comment. Meanwhile the page stands still. */
 function pin() {
  const p = $('button', {className: 'pin'}); let from = null, dragged = false;
  p.onclick = () => { if (dragged) return dragged = false; const c = p.c; if (open === c.id) close(); else { open = c.id; list = asking = false; draw(); beside(...at(c)); } };
  p.onmousedown = e => e.preventDefault();
  p.onpointerdown = e => { dragged = false; if (e.button || closed || on || draft) return; const r = rect(p); from = {x: e.clientX, y: e.clientY, dx: r.x + r.width / 2 - e.clientX, dy: r.y + r.height / 2 - e.clientY}; try { p.setPointerCapture(e.pointerId); } catch {} };
  p.onpointermove = e => { if (!from) return; if (!carry) { if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6) return; const f = find(p.c), r = f && p.c.bw != null ? rect(f.e) : null; carry = {c: p.c, size: r && {width: p.c.bw * r.width, height: p.c.bh * r.height}}; dragged = true; p.classList.add('carried'); cards.replaceChildren(); freeze(true); }
   carry.x = Math.max(0, Math.min(innerWidth - 1, e.clientX + from.dx)); carry.y = Math.max(0, Math.min(innerHeight - 1, e.clientY + from.dy)); p.style.left = carry.x + 'px'; p.style.top = carry.y + 'px'; box(carry.size ? {x: carry.x, y: carry.y, ...carry.size} : rect(under(carry.x, carry.y))); };
  const end = save => { from = null; if (!carry) return; const k = carry; carry = null; p.classList.remove('carried'); if (save) moved(k.c, spotAt(k.x, k.y, k.size && {x: k.x, y: k.y, ...k.size})); freeze(false); draw(); };
  p.onpointerup = () => end(true); p.onpointercancel = () => end(false); p.onlostpointercapture = () => end(false);
  return p;
 }
 function moved(c, spot) { for (const k of ['img', 'bw', 'bh']) delete c[k]; Object.assign(c, spot); return change(c, {place: spot}); }

 /* The card stands beside the mark, never on it; on a narrow screen at the other end of the screen. */
 function beside(x, y) {
  const k = cards.firstChild; if (!k || k.classList.contains('list')) return; const w = k.offsetWidth, h = k.offsetHeight, W = host.clientWidth || innerWidth, H = host.clientHeight || innerHeight, low = bar.offsetHeight + 16, clamp = (v, max) => Math.max(8, Math.min(max, v));
  let l, t;
  if (W < 700) { l = (W - w) / 2; t = y > H / 2 ? 8 : Math.max(8, H - h - low); }
  else { l = x + 30 + w < W ? x + 30 : clamp(x - 30 - w, W - w - 8); t = clamp(y - 30, H - h - low); }
  k.style.left = l + 'px'; k.style.top = t + 'px';
 }

 /* open one comment: go to its page, scroll to it, mark it */
 function go(c) {
  if (!viewOf(c)) { visit.set('testSlider', ''); return location.assign(link(c)); }
  history.replaceState(null, '', location.pathname + '?comment=' + c.id + (location.hash.startsWith('#%7B') ? location.hash : ''));
  mode(''); open = c.id; list = asking = quiet = false;
  let user = false; const touched = () => user = true; ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(t => addEventListener(t, touched, {once: true, passive: true}));
  const scroll = () => { if (user || open !== c.id || draft || on) return; const v = viewOf(c); if (!v) return;
   const d = query(c.selector, v.doc)?.closest('dialog'); if (d && !d.open) { d.showModal(); home(); }
   const [, y] = at(c); if (Math.abs(y - innerHeight / 2) > 40) v.win.scrollTo({top: v.win.scrollY + y - innerHeight / 2, behavior: 'instant'});
   const [x] = at(c); if (!shows(v, x)) slide((x + (v === mate ? -60 : 60)) / innerWidth);      // the line makes room for it
   place(); beside(...at(c)); };
  draw(); scroll(); [250, 900, 2000].forEach(t => setTimeout(scroll, t));   // the page settles: pictures, drawings, heights
 }

 // --- writing a comment
 function mode(v) { if (v === on || v && closed) return; if (!v && draft?.text.value.trim() && draft.unsaved()) return draft.text.focus(); if (draft) cards.replaceChildren(); draft = null; on = v; shield.hidden = !v; hot.hidden = dot.hidden = true; if (v) list = asking = false; if (v === 'new') open = 0; freeze(!!v); draw(); }
 const under = (x, y) => { const d = viewAt(x).doc; return whole(d.elementsFromPoint(x, y).find(k => k !== host && k !== mate?.frame && !k.closest('#tune'))) || d.body; };
 const around = a => { let e = under(a.x + a.width / 2, a.y + a.height / 2); const b = e.ownerDocument.body; while (e.parentElement && e !== b) { const r = rect(e); if (r.x <= a.x + 2 && r.y <= a.y + 2 && r.right >= a.x + a.width - 2 && r.bottom >= a.y + a.height - 2) break; e = e.parentElement; } return e; };
 function spotAt(x, y, area) {                                         // what is saved of a place
  const e = area ? around(area) : under(x, y), w = e.ownerDocument.defaultView, r = rect(e), frac = (v, size) => Math.max(0, Math.min(1, size ? v / size : .5));
  const spot = {page: pageOf(w), selector: path(e), w: innerWidth, h: innerHeight, x: frac(x - r.x, r.width), y: frac(y - r.y, r.height), px: Math.max(0, x + w.scrollX), py: Math.max(0, y + w.scrollY)};
  if (file(e)) spot.img = file(e); if (area) Object.assign(spot, {bw: area.width / (r.width || 1), bh: area.height / (r.height || 1)});
  return spot;
 }

 /* A picture leaves this computer small and as pixels only, without the camera's notes (place, time, device). */
 async function shrink(f) {
  let b; try { b = await createImageBitmap(f); } catch { throw Error('This browser cannot read that file. A JPEG or PNG works.'); }
  const cv = document.createElement('canvas'), x = cv.getContext('2d', {willReadFrequently: true}); cv.width = cv.height = 8; x.fillStyle = '#c86432'; x.fillRect(0, 0, 8, 8); const p = x.getImageData(0, 0, 8, 8).data;
  for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - 200) + Math.abs(p[i + 1] - 100) + Math.abs(p[i + 2] - 50) > 9) throw Error('This browser scrambles pictures to protect you, so it cannot add one. Another browser can.');
  for (const [side, q] of [[1800, .86], [1500, .8], [1200, .72], [900, .6]]) {
   const k = Math.min(1, side / Math.max(b.width, b.height)); cv.width = Math.max(1, Math.round(b.width * k)); cv.height = Math.max(1, Math.round(b.height * k)); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, cv.width, cv.height);
   const url = cv.toDataURL('image/jpeg', q); if (url.length < 1_900_000) return url;
  }
  throw Error('That picture is too large.');
 }

 /* The form, for a new comment and for changing one. save(text, name, picture) gets picture only if it changed: base64, or null when it was taken away. */
 function form({text: was = '', picture = '', fresh, tune, note, save, back}) {
  const text = $('textarea', {placeholder: 'Your comment', ariaLabel: 'Your comment', maxLength: 1000, value: was}), name = $('input', {placeholder: 'Name (optional)', ariaLabel: 'Name, optional', maxLength: 40, value: store.get('testName')}), says = $('small', {role: 'status'}, note);
  const pick = $('input', {type: 'file', accept: 'image/*', hidden: true, onchange: () => { take(pick.files[0]); pick.value = ''; }}), shot = $('div', {className: 'row'}); let pic, busy = false;
  const paint = () => { const src = pic ?? (pic === null ? '' : picture); shot.replaceChildren(...(src ? [$('img', {src, alt: 'Your picture'})] : []), $('button', {type: 'button', onclick: () => pick.click()}, src ? 'Another picture' : 'Add picture'), ...(src ? [$('button', {className: 'quiet', onclick: () => { pic = picture ? null : undefined; paint(); }}, 'Remove picture')] : [])); if (draft) beside(...draft.near()); };
  const take = async f => { if (!f || busy) return; busy = true; says.textContent = 'Reading the picture'; try { pic = await shrink(f); says.textContent = note; } catch (e) { says.textContent = e.message; } busy = false; paint(); shot.querySelector('img')?.decode().then(() => draft && beside(...draft.near()), () => {}); };
  const send = async () => { if (busy || !text.value.trim()) return text.focus(); busy = true; says.textContent = 'Saving'; try { if (fresh) store.set('testName', name.value); await save(text.value, name.value, pic === undefined ? undefined : pic && pic.split(',')[1]); } catch (e) { says.textContent = e.message; busy = false; } };
  const card = $('div', {className: 'card write'}, text, ...(fresh ? [name] : []), shot, pick, ...(tune ? [$('small', {}, `Saved with it: ${Object.keys(tune).length} of your Tune values`)] : []), says, $('div', {className: 'row'}, $('button', {className: 'main', onclick: send}, 'Save'), $('small', {className: 'wide'}, 'You can also paste a picture'), $('button', {className: 'quiet push', onclick: back}, 'Cancel')));
  text.onpaste = e => { const f = [...e.clipboardData?.files || []].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); take(f); } };
  card.ondragover = e => { e.preventDefault(); card.classList.add('drop'); }; card.ondragleave = () => card.classList.remove('drop'); card.ondrop = e => { e.preventDefault(); card.classList.remove('drop'); take(e.dataTransfer.files[0]); };
  paint(); return {card, text, send, back, unsaved: () => text.value !== was || pic !== undefined};
 }
 function write(x, y, area) {
  if (draft?.text.value.trim()) return draft.text.focus();
  const spot = spotAt(x, y, area), tuned = !isB(spot.page) && window.TUNE ? TUNE.values() : {}, tune = Object.keys(tuned).length ? tuned : undefined;
  draft = form({fresh: true, tune, note: `Saved: your text, the place, and a name and picture if you give them. Everyone with the password can read and change it. Deleted on ${until}.`,
   back: () => { draft = null; hot.hidden = dot.hidden = true; cards.replaceChildren(); },
   save: async (text, name, picture) => { const got = await post('add', {text, name, place: spot, picture, tune}); draft = null; await load(); mode(''); open = got.id; history.replaceState(null, '', location.pathname + '?comment=' + got.id + (tune ? location.hash : '')); draw(); const c = all.find(c => c.id === got.id); if (c) beside(...at(c)); }});
  draft.near = () => [x, y]; cards.replaceChildren(draft.card); box(area || rect(area ? around(area) : under(x, y))); dot.hidden = false; dot.style.left = x + 'px'; dot.style.top = y + 'px'; beside(x, y); draft.text.focus({preventScroll: true});
 }
 function edit(c) {
  draft = form({text: c.text, picture: c.picture ? `${base}/__c/picture/${c.id}?v=${c.picture}` : '', note: '', back: () => { draft = null; draw(); },
   save: async (text, name, picture) => { await post('edit', {id: c.id, text, ...(picture === undefined ? {} : {picture})}); draft = null; await load(); draw(); }});
  draft.near = () => at(all.find(k => k.id === c.id) || c); draft.edits = c.id; cards.replaceChildren(draft.card); beside(...draft.near()); draft.text.focus({preventScroll: true});
 }

 // the page underneath gets nothing while commenting; wheel and finger still scroll it
 let drag = null;
 shield.addEventListener('pointerdown', e => { if (e.button === 0) drag = {x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse'}; });
 const spread = e => ({x: Math.min(drag.x, e.clientX), y: Math.min(drag.y, e.clientY), width: Math.abs(e.clientX - drag.x), height: Math.abs(e.clientY - drag.y)});
 shield.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || draft) return; if (drag) { const a = spread(e); if (a.width > 6 || a.height > 6) box(a); } else box(rect(under(e.clientX, e.clientY))); });
 shield.addEventListener('pointerup', e => { if (!drag) return; const a = spread(e), d = drag; drag = null; const area = d.mouse && a.width > 6 && a.height > 6; if (!area && (a.width >= 12 || a.height >= 12)) return;
  const spot = area ? [a.x, a.y, a] : [d.x, d.y, null]; if (on !== 'move') return write(...spot); const c = all.find(c => c.id === open), to = spotAt(...spot); mode(''); if (c) moved(c, to); });
 shield.addEventListener('pointercancel', () => drag = null);                                    // the finger is scrolling
 shield.addEventListener('wheel', () => { if (!draft) hot.hidden = true; }, {passive: true});
 // keys and clicks in the layer stay in the layer, the page has shortcuts and closes its menu on clicks
 for (const t of ['keydown', 'keyup', 'click', 'pointerdown', 'pointerup']) host.addEventListener(t, e => e.stopPropagation());
 const keys = e => {
  const t = e.target;
  if (t === host && /^(TEXTAREA|INPUT)$/.test(e.composedPath()[0].tagName)) { e.stopImmediatePropagation(); if (!draft) return;
   if (e.key === 'Escape') draft.back(); else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); draft.send(); } return; }
  if (/^(input|textarea|select)$/.test(t.localName) || t.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key.toLowerCase() === 'c') { e.preventDefault(); e.stopImmediatePropagation(); mode(on ? '' : 'new'); }
  else if (e.key === 'Escape' && (on || open || list || draft)) { e.preventDefault(); e.stopImmediatePropagation(); if (draft) draft.back(); else if (on) mode(''); else close(); }
 };
 window.addEventListener('keydown', keys, true);
 const scrolled = () => { if (draft && !draft.edits) { if (!draft.text.value.trim()) { draft = null; cards.replaceChildren(); } dot.hidden = hot.hidden = true; } if (pins.children.length) place(); };
 addEventListener('scroll', scrolled, {passive: true, capture: true});
 addEventListener('resize', () => { slide(cut); place(); });

 // --- A, B and the slider
 const tall = w => Math.max(1, w.document.documentElement.scrollHeight - w.innerHeight), echo = new Map();
 /* Two pages of different height: both stand at the same share of their way, so top meets top and end meets end. */
 function together(from, to) { if (Math.abs(from.scrollY - (echo.get(from) ?? -9)) < 2) return void echo.delete(from); const y = Math.round(from.scrollY / tall(from) * tall(to)); if (Math.abs(to.scrollY - y) > 1) { echo.set(to, y); to.scrollTo({top: y, behavior: 'instant'}); } }
 const withB = () => { if (mate?.win) together(window, mate.win); };
 function slide(v) { cut = Math.max(0, Math.min(1, v)); if (!mate) return; const x = line(); mate.frame.style.clipPath = `inset(0 0 0 ${x}px)`; split.style.left = x + 'px'; split.ariaValueNow = String(Math.round(cut * 100)); split.ariaValueText = `${Math.round(cut * 100)} % version A`; visit.set('testSlider', String(cut)); }
 function both(page) {
  const frame = $('iframe', {name: 'spark-b', title: 'Version B', src: base + page}); frame.style.cssText = 'all:initial;position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483600;background:#fff'; mate = {frame};
  document.documentElement.style.scrollbarWidth = 'none'; document.documentElement.append(frame); split.hidden = false; slide(cut); addEventListener('scroll', withB, {passive: true});
  frame.addEventListener('load', () => { if (mate?.frame !== frame) return; let win, doc, page; try { win = frame.contentWindow; doc = win.document; page = pageOf(win); } catch { return; }
   const first = !mate.win, a = isB(page) ? twinA(page.slice(2)) : page;
   if (!first && a && a !== here()) { visit.set('testB', page); return location.assign(base + a); }      // a link in B: A goes along
   Object.assign(mate, {win, doc, page}); echo.clear(); win.addEventListener('scroll', () => { together(win, window); scrolled(); }, {passive: true}); win.addEventListener('keydown', keys, true);
   doc.addEventListener('click', e => { const k = e.target.closest?.('a[href]'); if (k && /^http/.test(k.protocol) && k.origin !== location.origin) k.target = '_blank'; }, true);
   if (on || carry) win.testFreeze?.(true); if (first && scrollY > 1) withB(); draw(); });
  draw();
 }
 function show(v) {
  const now = mate?.win?.scrollY, share = mate && v === 'B' && mate.win ? now / tall(mate.win) : scrollY / tall(window);
  if (v !== 'both') visit.set('testSlider', '');
  if (v === 'A' && !onB) { if (mate) { mate.frame.remove(); mate = null; split.hidden = true; document.documentElement.style.scrollbarWidth = ''; removeEventListener('scroll', withB); if (open && !all.some(c => c.id === open && viewOf(c))) open = 0; draw(); } return; }
  if (v === 'B' && onB || v === 'both' && mate) return;
  visit.set('testShare', String(share));
  if (v === 'A') return location.assign(base + (twinA(here().slice(2)) || '/'));
  if (v === 'B') return location.assign(base + (mate?.page || '/b' + (twinB(here()) || '/')));
  if (onB) { visit.set('testSlider', String(cut)); visit.set('testB', here()); return location.assign(base + (twinA(here().slice(2)) || '/')); }
  visit.set('testShare', ''); if (open) close(); both('/b' + (twinB(here()) || '/'));
 }
 let grip = null; split.addEventListener('mousedown', e => { e.preventDefault(); split.focus({preventScroll: true}); });      // WebKit would select the page's text
 split.addEventListener('pointerdown', e => { if (e.button) return; grip = line() - e.clientX; try { split.setPointerCapture(e.pointerId); } catch {} });
 split.addEventListener('pointermove', e => { if (grip != null) slide((e.clientX + grip) / document.documentElement.clientWidth); });
 for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) split.addEventListener(t, () => grip = null);
 split.addEventListener('keydown', e => { const d = {ArrowLeft: -.02, ArrowRight: .02, ArrowDown: -.02, ArrowUp: .02, Home: -1, End: 1}[e.key]; if (d) { e.preventDefault(); slide(cut + d); } });

 // --- the Tune window comes with the pages (tune.js), so it always fits their values
 let tuning; const tuner = () => tuning ||= new Promise(f => { const s = $('script', {src: base + '/tune.js', onload: () => f(window.TUNE), onerror: () => { tuning = null; problem = 'Tune cannot be loaded'; paintBar(); f(null); }}); document.body.append(s); });
 window.testLayer = {changed: () => paintBar(), comment: () => { mode('new'); if (!draft) write(innerWidth / 2, innerHeight * .3, null); }};

 // --- the menu is a modal dialog: the layer moves into whatever lies on top
 const home = () => { const d = [...document.querySelectorAll('dialog')].filter(d => d.open && d.matches(':modal')).pop() || document.documentElement; if (host.parentNode !== d) d.append(host); };
 const load = async (keep = '') => { try { const r = await fetch(base + '/__c/list'); if (!r.ok) throw Error(); const j = await r.json(); all = j.comments; until = j.delete_on; closed = j.closed; hasB = j.b; problem = keep; } catch { problem = 'Comments cannot be loaded'; } };
 async function start() {
  home(); new MutationObserver(home).observe(document.documentElement, {subtree: true, attributes: true, attributeFilter: ['open']});
  await load(); draw(); const ready = f => document.readyState === 'complete' ? f() : addEventListener('load', f, {once: true});
  if (location.hash.startsWith('#%7B') && window.PARAMS && here() === '/') ready(async () => { (await tuner())?.show(); paintBar(); });
  const want = +new URLSearchParams(location.search).get('comment'), share = +visit.get('testShare'), slider = visit.get('testSlider'), b = visit.get('testB'); visit.set('testShare', ''); visit.set('testB', '');
  if (want) { const c = all.find(c => c.id === want); if (!c) { problem = `Comment ${want} is not there any more`; return paintBar(); }
   if (c.page !== here()) return location.replace(base + c.page + '?comment=' + c.id);
   ready(() => go(c)); }
  else {
   if (slider && hasB && !onB) { cut = +slider || .5; ready(() => both(b || '/b' + (twinB(here()) || '/'))); }
   if (share) ready(() => scrollTo({top: share * tall(window), behavior: 'instant'}));
  }
  setInterval(async () => { if (document.hidden || draft || on || carry || asking) return; const was = JSON.stringify(all); await load(); if (!draft && !on && !carry && !asking && JSON.stringify(all) !== was) draw(); }, 20000);
 }
 document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();
