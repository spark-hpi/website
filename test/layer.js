/* Comment layer of the test site, added by server.py. Comment (or the key C) stops the page, a click or tap marks a place, a drag
   with the mouse marks an area. Every comment has its own address (?comment=12). Comment text is only ever set as text. */
(() => {
 if (parent !== window) return;                                        // the game in its window: the page around it has the layer
 const base = new URL(document.currentScript.src).pathname.replace(/\/__c\/layer\.js$/, '');   // '' or '/test'
 const $ = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };

 // --- requestAnimationFrame can stand still and goes on where it stopped (from review/overlay.js)
 const realRaf = window.requestAnimationFrame.bind(window), realCancel = window.cancelAnimationFrame.bind(window), running = new Map(), parked = new Map();
 let still = false, stopped = 0, lost = 0, n = 0, halted = [];
 const run = (id, f) => running.set(id, realRaf(t => { running.delete(id); still ? parked.set(id, f) : f(t - lost); }));
 window.requestAnimationFrame = f => { const id = ++n; still ? parked.set(id, f) : run(id, f); return id; };
 window.cancelAnimationFrame = id => { parked.delete(id); if (running.has(id)) { realCancel(running.get(id)); running.delete(id); } };
 const freeze = on => { if (on === still) return; still = on;
  if (on) { stopped = performance.now(); halted = [...document.getAnimations().filter(a => a.playState === 'running' && a.effect?.target !== host), ...[...document.querySelectorAll('video')].filter(v => !v.paused)]; halted.forEach(a => a.pause()); }
  else { lost += performance.now() - stopped; halted.forEach(a => a.play()); halted = []; const q = [...parked]; parked.clear(); q.forEach(([id, f]) => run(id, f)); } };

 // --- names of elements
 const only = s => { try { return document.querySelectorAll(s).length === 1; } catch { return false; } };
 const path = e => { const out = []; while (e && e !== document.documentElement) { if (e.id && only('#' + CSS.escape(e.id))) { out.unshift('#' + CSS.escape(e.id)); break; } const t = e.localName; if (t === 'body') { out.unshift(t); break; } out.unshift(`${t}:nth-of-type(${1 + [...e.parentNode.children].filter(x => x.localName === t).indexOf(e)})`); e = e.parentElement; } return out.join(' > ') || 'body'; };
 const file = e => e.localName === 'img' && !/^data:/.test(e.getAttribute('src') || 'data:') ? e.getAttribute('src').split('/').pop() : '';
 const whole = e => { if (!e?.ownerSVGElement) return e; let s = e.ownerSVGElement; while (s.ownerSVGElement) s = s.ownerSVGElement; return s; };
 const rect = e => e.getBoundingClientRect();
 const seen = e => { const r = rect(e); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
 const query = s => { try { return document.querySelector(s); } catch { return null; } };

 /* Where a comment is on the page as it is now: its element, or the nearest one around it that can be seen at this width. */
 function find(c) {
  let e = c.img ? [...document.images].find(i => file(i) === c.img && seen(i)) : null, exact = true;
  e ||= query(c.selector); let s = c.selector;
  while ((!e || !seen(e)) && s.includes(' > ')) { exact = false; s = s.slice(0, s.lastIndexOf(' > ')); e = query(s); }
  return e && seen(e) && !(e === document.body && !exact) ? {e, exact} : null;
 }
 function at(c) {                                                      // [x, y, element, exact] in the window
  const f = find(c);
  if (!f) return [c.px / c.w * innerWidth - scrollX, c.py - scrollY, null, false];
  const r = rect(f.e); return [r.x + c.x * r.width, r.y + c.y * r.height, f.e, f.exact];
 }

 // --- the layer
 const host = document.createElement('test-layer'), root = host.attachShadow({mode: 'open'});
 root.innerHTML = `<style>
 :host{all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;font:15px/1.4 -apple-system,system-ui,sans-serif;color:#fff;--y:#ffd60a}
 *{box-sizing:border-box;font:inherit;color:inherit;margin:0;padding:0;letter-spacing:0;text-transform:none}
 button{border:0;background:#333;min-height:36px;padding:6px 12px;border-radius:8px;cursor:pointer;white-space:nowrap}button:hover{background:#4a4a4a}button.main{background:var(--y);color:#000;font-weight:600}button.quiet{background:none;color:#bbb}
 :focus-visible{outline:2px solid var(--y);outline-offset:2px}
 [hidden]{display:none!important}
 .shield{position:absolute;inset:0;pointer-events:auto;cursor:crosshair;touch-action:pan-x pan-y}
 .bar,.card{pointer-events:auto;background:#161616;border:1px solid #444;border-radius:12px;box-shadow:0 8px 30px #0008}
 .bar{position:absolute;left:8px;bottom:calc(8px + env(safe-area-inset-bottom));display:flex;gap:6px;align-items:center;padding:5px;max-width:calc(100vw - 16px);flex-wrap:wrap}.bar span{padding:0 4px;color:#ddd}
 .hot{position:absolute;border:2px solid var(--y);background:#ffd60a14}
 .dot,.pin{position:absolute;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:var(--y);border:2px solid #000}
 .pin{pointer-events:auto;min-height:0;padding:0;color:#000;font-weight:700;font-size:13px}.pin:hover{background:#ffe566}.pin.sel{background:#fff;box-shadow:0 0 0 6px #ffd60a80}
 .card{position:absolute;width:min(360px,calc(100vw - 16px));padding:12px;display:grid;gap:10px;max-height:min(440px,calc(100% - 80px));overflow:auto}
 textarea,input{width:100%;background:#262626;border:1px solid #555;border-radius:8px;padding:8px;font-size:16px}textarea{min-height:76px;resize:vertical}
 .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.row .push{margin-left:auto}small{color:#aaa;font-size:12px}.say{white-space:pre-wrap;overflow-wrap:anywhere}
 .list{left:8px;bottom:64px;gap:2px}.list>button{background:none;text-align:left;white-space:normal;display:grid;grid-template-columns:30px 1fr;gap:8px;padding:8px 6px}.list>button:hover{background:#2a2a2a}.list em{display:block;font-style:normal;font-size:12px;color:#aaa}
 </style><div class="shield" hidden></div><div class="hot" hidden></div><div class="pins"></div><div class="dot" hidden></div><div class="cards"></div><div class="bar"></div>`;
 const R = s => root.querySelector(s), shield = R('.shield'), hot = R('.hot'), pins = R('.pins'), dot = R('.dot'), cards = R('.cards'), bar = R('.bar');
 let all = [], until = '', closed = false, on = false, draft = null, open = 0, list = false, quiet = false, problem = '';
 const here = () => location.pathname.slice(base.length).replace(/index\.html$/, '');
 const link = c => location.origin + base + c.page + '?comment=' + c.id;
 const store = {get: k => { try { return localStorage[k] || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage[k] = v; } catch {} }};

 function paintBar() {
  const B = [];
  if (!closed) B.push($('button', {className: on ? '' : 'main', onclick: () => mode(!on)}, on ? 'Stop' : 'Comment'));
  if (on) B.push($('span', {}, 'Click or tap the place'));
  else { B.push($('button', {onclick: () => { list = !list; open = 0; draw(); }}, `All comments (${all.length})`)); if (all.length) B.push($('button', {className: 'quiet', onclick: () => { quiet = !quiet; open = 0; draw(); }}, quiet ? 'Show marks' : 'Hide marks')); }
  if (problem) B.push($('span', {}, problem));
  bar.replaceChildren(...B);
 }

 function draw() {
  paintBar(); if (draft) return; cards.replaceChildren(); hot.hidden = dot.hidden = true;
  const c = open && all.find(c => c.id === open);
  if (c) {
   const i = all.indexOf(c), f = find(c), copy = $('button', {className: 'main', onclick: async () => { try { await navigator.clipboard.writeText(link(c)); copy.textContent = 'Copied'; } catch { const t = $('input', {value: link(c), readOnly: true, ariaLabel: 'Link to this comment'}); copy.replaceWith(t); t.select(); } }}, 'Copy link');
   cards.append($('div', {className: 'card one'}, $('small', {}, `Comment ${c.id}${c.name ? ' by ' + c.name : ''}, made ${Math.round(c.w)} px wide`), $('div', {className: 'say'}, c.text),
    ...(f?.exact ? [] : [$('small', {}, 'The part it was made on is not shown at this width. The mark is close to it.')]),
    $('div', {className: 'row'}, copy, $('button', {onclick: () => go(all[(i + all.length - 1) % all.length]), ariaLabel: 'Previous comment'}, 'Previous'), $('button', {onclick: () => go(all[(i + 1) % all.length]), ariaLabel: 'Next comment'}, 'Next'), $('button', {className: 'quiet push', onclick: close}, 'Close'))));
  } else if (list) {
   cards.append($('div', {className: 'card list'}, ...(all.length ? all.map(c => $('button', {onclick: () => go(c)}, $('b', {}, String(c.id)), $('span', {}, c.text.length > 90 ? c.text.slice(0, 90) + '…' : c.text, $('em', {}, (c.page === '/' ? 'Home' : c.page) + (c.name ? ', ' + c.name : ''))))) : [$('div', {}, 'No comments yet.')]),
    $('small', {}, until && (closed ? 'This test is over.' : `All comments are deleted on ${until}.`))));
  }
  place(); follow();
 }
 function close() { open = 0; list = false; const u = new URL(location.href); if (u.searchParams.has('comment')) { u.searchParams.delete('comment'); history.replaceState(null, '', u); } draw(); }

 /* marks follow their places: the page scrolls, photos run, drawings open */
 let following = false;
 function place() {
  const L = quiet || on ? all.filter(c => c.id === open) : all.filter(c => c.page === here());
  while (pins.children.length > L.length) pins.lastChild.remove(); while (pins.children.length < L.length) pins.append($('button', {className: 'pin'}));
  let shown = false;
  L.forEach((c, i) => { const p = pins.children[i], [x, y, e] = at(c); p.className = 'pin' + (c.id === open ? ' sel' : ''); p.textContent = c.id; p.ariaLabel = `Comment ${c.id}`; p.onclick = () => { if (open === c.id) close(); else { open = c.id; list = false; draw(); beside(x, y); } };
   p.style.left = x + 'px'; p.style.top = y + 'px';
   if (c.id === open && e) { const r = rect(e), area = c.bw != null; box(area ? {x: x, y: y, width: c.bw * r.width, height: c.bh * r.height} : r); shown = true; } });
  if (!draft && !on) hot.hidden = !shown;
  const one = R('.card.one'); if (one) { const c = all.find(c => c.id === open); if (c) beside(...at(c)); }
 }
 function follow() { if (following || !(pins.children.length || R('.card.one'))) return; following = true; const step = () => { place(); if (pins.children.length) realRaf(() => setTimeout(step, 60)); else following = false; }; realRaf(step); }
 const box = r => { hot.hidden = false; Object.assign(hot.style, {left: r.x + 'px', top: r.y + 'px', width: r.width + 'px', height: r.height + 'px'}); };

 /* The card stands beside the mark, never on it; on a narrow screen at the other end of the screen. */
 function beside(x, y) {
  const k = cards.firstChild; if (!k || k.classList.contains('list')) return; const w = k.offsetWidth, h = k.offsetHeight, W = host.clientWidth || innerWidth, H = host.clientHeight || innerHeight, clamp = (v, max) => Math.max(8, Math.min(max, v));
  let l, t;
  if (W < 700) { l = (W - w) / 2; t = y > H / 2 ? 8 : Math.max(8, H - h - 64); }
  else { l = x + 30 + w < W ? x + 30 : clamp(x - 30 - w, W - w - 8); t = clamp(y - 30, H - h - 64); }
  k.style.left = l + 'px'; k.style.top = t + 'px';
 }

 /* open one comment: go to its page, scroll to it, mark it */
 function go(c) {
  if (c.page !== here()) return location.assign(base + c.page + '?comment=' + c.id);
  history.replaceState(null, '', '?comment=' + c.id);
  mode(false); open = c.id; list = false; quiet = false;
  let user = false; const touched = () => user = true; ['wheel', 'touchstart', 'keydown'].forEach(t => addEventListener(t, touched, {once: true, passive: true}));
  const scroll = () => { if (user || open !== c.id) return; let f = find(c);
   const d = query(c.selector)?.closest('dialog'); if (d && !d.open) { d.showModal(); home(); f = find(c); }
   const [, y] = at(c); if (Math.abs(y - innerHeight / 2) > 40) scrollTo({top: scrollY + y - innerHeight / 2, behavior: 'instant'}); draw(); beside(...at(c)); };
  draw(); scroll(); [250, 900, 2000].forEach(t => setTimeout(scroll, t));   // the page settles: pictures, drawings, heights
 }

 // --- writing a comment
 function mode(v) { if (v === on || v && closed) return; if (!v && draft?.text.value.trim()) return draft.text.focus(); draft = null; on = v; shield.hidden = !v; hot.hidden = dot.hidden = true; if (v) { open = 0; list = false; } freeze(v); draw(); }
 const under = (x, y) => whole(document.elementsFromPoint(x, y).find(k => k !== host)) || document.body;
 const around = a => { let e = under(a.x + a.width / 2, a.y + a.height / 2); while (e.parentElement && e !== document.body) { const r = rect(e); if (r.x <= a.x + 2 && r.y <= a.y + 2 && r.right >= a.x + a.width - 2 && r.bottom >= a.y + a.height - 2) break; e = e.parentElement; } return e; };
 function write(x, y, area) {
  if (draft?.text.value.trim()) return draft.text.focus();
  const e = area ? around(area) : under(x, y), r = rect(e), frac = (v, size) => Math.max(0, Math.min(1, size ? v / size : .5));
  const spot = {page: here(), selector: path(e), w: innerWidth, h: innerHeight, x: frac(x - r.x, r.width), y: frac(y - r.y, r.height), px: Math.max(0, x + scrollX), py: Math.max(0, y + scrollY)};
  if (file(e)) spot.img = file(e); if (area) Object.assign(spot, {bw: area.width / (r.width || 1), bh: area.height / (r.height || 1)});
  const text = $('textarea', {placeholder: 'Your comment', ariaLabel: 'Your comment', maxLength: 1000}), name = $('input', {placeholder: 'Name (optional)', ariaLabel: 'Name, optional', maxLength: 40, value: store.get('testName')}), says = $('small', {}, `Saved: your text, the place, and your name if you give one. Everyone with the password can read it. Deleted on ${until}.`);
  let busy = false;
  const send = async () => {
   if (busy || !text.value.trim()) return text.focus(); busy = true; says.textContent = 'Saving';
   try {
    const res = await fetch(base + '/__c/add', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({text: text.value, name: name.value, place: spot})}), got = await res.json().catch(() => ({}));
    if (!res.ok) throw Error(got.error || 'Not saved. Please try again.');
    store.set('testName', name.value); draft = null; await load(); on = false; shield.hidden = true; freeze(false); open = got.id; history.replaceState(null, '', '?comment=' + got.id); draw(); const c = all.find(c => c.id === got.id); if (c) beside(...at(c));
   } catch (err) { says.textContent = err.message; busy = false; }
  };
  text.onkeydown = v => { if (v.key === 'Enter' && !v.shiftKey && !v.isComposing && matchMedia('(pointer: fine)').matches) { v.preventDefault(); send(); } };
  draft = {text}; cards.replaceChildren($('div', {className: 'card write'}, text, name, says, $('div', {className: 'row'}, $('button', {className: 'main', onclick: send}, 'Save'), $('button', {className: 'quiet push', onclick: () => { text.value = ''; draft = null; hot.hidden = dot.hidden = true; cards.replaceChildren(); }}, 'Cancel'))));
  box(area || r); dot.hidden = false; dot.style.left = x + 'px'; dot.style.top = y + 'px'; beside(x, y); text.focus({preventScroll: true});
 }

 // the page underneath gets nothing while commenting; wheel and finger still scroll it
 let drag = null;
 shield.addEventListener('pointerdown', e => { if (e.button === 0) drag = {x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse'}; });
 const spread = e => ({x: Math.min(drag.x, e.clientX), y: Math.min(drag.y, e.clientY), width: Math.abs(e.clientX - drag.x), height: Math.abs(e.clientY - drag.y)});
 shield.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || draft) return; if (drag) { const a = spread(e); if (a.width > 6 || a.height > 6) box(a); } else box(rect(under(e.clientX, e.clientY))); });
 shield.addEventListener('pointerup', e => { if (!drag) return; const a = spread(e), d = drag; drag = null; if (d.mouse && a.width > 6 && a.height > 6) write(a.x, a.y, a); else if (a.width < 12 && a.height < 12) write(d.x, d.y, null); });
 shield.addEventListener('pointercancel', () => drag = null);                                    // the finger is scrolling
 shield.addEventListener('wheel', () => { if (!draft) hot.hidden = true; }, {passive: true});
 // keys and clicks in the layer stay in the layer, the page has shortcuts and closes its menu on clicks
 for (const t of ['keydown', 'keyup', 'click', 'pointerdown', 'pointerup']) host.addEventListener(t, e => e.stopPropagation());
 window.addEventListener('keydown', e => {
  if (e.composedPath()[0] !== e.target && e.target === host && /^(TEXTAREA|INPUT)$/.test(e.composedPath()[0].tagName)) { e.stopImmediatePropagation(); if (e.key === 'Escape') { draft && (draft.text.value = ''); draft = null; cards.replaceChildren(); hot.hidden = dot.hidden = true; } return; }
  const t = e.target; if (/^(input|textarea|select)$/.test(t.localName) || t.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key.toLowerCase() === 'c') { e.preventDefault(); e.stopImmediatePropagation(); mode(!on); }
  else if (e.key === 'Escape' && (on || open || list)) { e.preventDefault(); e.stopImmediatePropagation(); on ? mode(false) : close(); }
 }, true);
 addEventListener('scroll', () => { if (draft) { draft = draft.text.value.trim() ? draft : null; if (!draft) { cards.replaceChildren(); dot.hidden = hot.hidden = true; } else dot.hidden = hot.hidden = true; } if (pins.children.length) place(); }, {passive: true, capture: true});
 addEventListener('resize', () => { place(); });

 // --- the menu is a modal dialog: the layer moves into whatever lies on top
 const home = () => { const d = [...document.querySelectorAll('dialog')].filter(d => d.open && d.matches(':modal')).pop() || document.documentElement; if (host.parentNode !== d) d.append(host); };
 const load = async () => { try { const r = await fetch(base + '/__c/list'); if (!r.ok) throw Error(); const j = await r.json(); all = j.comments; until = j.delete_on; closed = j.closed; problem = ''; } catch { problem = 'Comments cannot be loaded'; } };
 async function start() {
  home(); new MutationObserver(home).observe(document.documentElement, {subtree: true, attributes: true, attributeFilter: ['open']});
  await load(); draw();
  const want = +new URLSearchParams(location.search).get('comment');
  if (want) { const c = all.find(c => c.id === want); if (!c) { problem = `Comment ${want} is not there any more`; return paintBar(); }
   if (c.page !== here()) return location.replace(base + c.page + '?comment=' + c.id);
   document.readyState === 'complete' ? go(c) : addEventListener('load', () => go(c), {once: true}); }
  setInterval(async () => { if (document.hidden || draft || on) return; const was = JSON.stringify(all); await load(); if (JSON.stringify(all) !== was) draw(); }, 20000);
 }
 document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();
