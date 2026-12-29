// Puts the parts together: keys and thumbs in, race, picture, sound and the few words on top.
import { newRace, step, LAPS, FIELD, rescue } from './race.js';
import { makeView, TEAMS } from './draw.js';
import { makeSound } from './sound.js';
import { makeChart } from './chart.js';
import { tilt } from './tilt.js';
const $ = q => document.querySelector(q), game = $('.game'), D = 1 / 120;
const boxed = parent !== window, tell = m => parent.postMessage({ kart: m }, location.origin);     // boxed: in the window on a page (window.js)
const view = await makeView($('.game>canvas')).catch(e => { game.dataset.state = 'none'; throw e; }), snd = makeSound(), chart = makeChart($('.chart'), TEAMS);
const store = { get: k => { try { return localStorage.getItem('spux-' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('spux-' + k, v); } catch { /* private window */ } } };
const clock = s => { const c = Math.floor(s * 100 + .5); return `${c / 6000 | 0}:${String((c / 100 | 0) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
const nth = n => n + (['st', 'nd', 'rd'][n - 1] || 'th');
let R, state = '', hue = Math.min(7, Math.max(0, store.get('hue') ?? 5)), was = 'race', count = 0, lamps = 0, left = 0, last = 0, raf = 0, call = '', callT = 0, endT = 0, early = 9, frames = 0, slow = 0, away = false, awake = null;
const input = { gas: 0, brake: 0, steer: 0, drift: false, use: false }, held = new Set();
let shown = 0; const thumb = { id: null, x0: 0, s: 0, drift: false };
const finger = () => game.classList.contains('finger');
const text = (el, t) => { if (el.textContent !== t) el.textContent = t; };
function shout(t, time = 1.2, small = false) { call = t; callT = time; $('.call').classList.toggle('small', small); text($('.call'), t); }
function to(s) { state = s; game.dataset.state = s; stayAwake(s === 'race' || s === 'count'); wake(); }
// a phone steered by tilting is not touched for a while: keep its screen on
async function stayAwake(v) { if (!finger() || !navigator.wakeLock) return; try { if (v) awake ??= await navigator.wakeLock.request('screen'); else { await awake?.release(); awake = null; } } catch { awake = null; } }

function menu() { R = newRace({ hue, demo: true, laps: 1e9 }); R.go = true; for (let i = 0; i < 700; i++) step(R, 1 / 60, input); R.events.length = 0; view.reset(); snd.music(false); shout('', 0); to('menu'); }
async function start() {
  snd.wake(); if (finger() && byTilt && !tilt.on && !(await tilt.start())) steerBy(false, true);
  R = newRace({ hue }); view.reset(); held.clear(); thumb.drift = false; thumb.s = 0; Object.assign(input, { gas: 0, brake: 0, steer: 0, drift: false, use: false });
  count = 0; lamps = 0; left = 0; early = 9; endT = 0; shout('', 0); to('count'); document.activeElement?.blur?.();
}
const live = () => state === 'race' || state === 'count';
function rest() { if (!live()) return; was = state; held.clear(); thumb.id = null; thumb.drift = false; snd.engine(null); to('pause'); snd.sleep(); }
function on() { if (state !== 'pause') return; snd.wake(); last = 0; document.activeElement?.blur?.(); to(was); }

// keys by place on the keyboard, so WASD fits every layout
const MAP = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'drift' };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const k = MAP[e.code], button = document.activeElement?.closest?.('button,a');
  if (live()) { if (k) { e.preventDefault(); if (k === 'gas' && !held.has('gas')) early = 0; held.add(k); } }
  if (e.repeat) return; if (live() || state === 'pause') snd.wake();
  if (['KeyE', 'Enter', 'ShiftLeft', 'ShiftRight', 'KeyX'].includes(e.code) && state === 'race') { e.preventDefault(); input.use = true; }
  else if (e.code === 'KeyM') sound(!snd.on);
  else if (e.code === 'KeyP' || e.code === 'Escape') { state === 'pause' ? on() : rest(); if (state === 'pause') snd.sleep(); }
  else if (e.code === 'KeyR' && state !== 'menu') start();
  else if (state === 'menu' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); pick((hue + (e.code === 'ArrowLeft' ? 7 : 1)) % 8); }
  else if ((e.code === 'Enter' || e.code === 'Space') && !button) { if (state === 'menu') { e.preventDefault(); start(); } else if (state === 'pause') { e.preventDefault(); on(); } else if (state === 'end' && endT > .8) { e.preventDefault(); start(); } }
});
addEventListener('keyup', e => { const k = MAP[e.code]; if (k) held.delete(k); });
addEventListener('blur', rest); document.addEventListener('visibilitychange', () => { document.hidden ? rest() : wake(); });
// the page around the window: scrolled away or back, full or not
addEventListener('message', e => { if (e.source !== parent || !boxed) return; if ('away' in e.data) { away = e.data.away; away ? rest() : wake(); } if ('full' in e.data) full(e.data.full); });
function full(v) { game.classList.toggle('full', v); text($('.size'), v ? finger() ? 'Close' : 'Exit full screen' : 'Full screen'); }
$('.size').onclick = e => { if (boxed) tell('size'); else document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); e.currentTarget.blur(); };
game.classList.toggle('boxed', boxed);
if (!boxed) { document.addEventListener('fullscreenchange', () => full(!!document.fullscreenElement)); $('.size').hidden = !document.documentElement.requestFullscreen; }

// thumbs: left half steers from where the thumb lands, the Zumo drives by itself
const pad = $('.steer'), dot = pad.firstElementChild;
addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') game.classList.add('finger'); else if (!live()) game.classList.remove('finger'); }, true);
if (matchMedia('(hover: none) and (pointer: coarse)').matches) game.classList.add('finger');
const steer = s => { thumb.s = Math.max(-1, Math.min(1, s)); dot.style.setProperty('--s', thumb.s); };
pad.addEventListener('pointerdown', e => { if (thumb.id !== null) return; thumb.id = e.pointerId; thumb.x0 = e.clientX; pad.setPointerCapture(e.pointerId); snd.wake(); });
pad.addEventListener('pointermove', e => { if (e.pointerId !== thumb.id) return; const d = e.clientX - thumb.x0; if (Math.abs(d) > 46) thumb.x0 = e.clientX - Math.sign(d) * 46; steer(d / 46); });
for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, e => { if (e.pointerId === thumb.id) { thumb.id = null; steer(0); } });
// tilting or thumb
let byTilt = tilt.able && store.get('steer') !== 'thumb';
function steerBy(v, lost = false) { byTilt = v; if (!lost) store.set('steer', v ? 'tilt' : 'thumb'); game.classList.toggle('tilting', v); if (!v) { tilt.stop(); steer(0); } document.querySelectorAll('.by button').forEach((b, i) => b.setAttribute('aria-checked', (i === 0) === v)); text($('.thumbs'), v ? 'Hold your phone like a steering wheel. The Zumo drives by itself.' : lost ? 'No motion sensor, so steer with your left thumb. The Zumo drives by itself.' : 'Steer with your left thumb. The Zumo drives by itself.'); }
document.querySelectorAll('.by button').forEach((b, i) => b.onclick = async () => { snd.wake(); steerBy(i === 0); if (i === 0 && !(await tilt.start())) steerBy(false, true); }); $('.by').hidden = !tilt.able; steerBy(byTilt);
const press = (q, f) => { const b = $(q); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); f(true); }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { b.classList.remove('on'); f(false); }); };
press('.t-drift', v => thumb.drift = v); press('.t-item', v => { if (v) input.use = true; });
document.addEventListener('touchmove', e => { if (live()) e.preventDefault(); }, { passive: false }); game.addEventListener('contextmenu', e => { if (live()) e.preventDefault(); });

// buttons
function sound(v) { snd.set(v); store.set('sound', v ? '1' : '0'); const b = $('.sound'); text(b, v ? 'Sound on' : 'Sound off'); b.setAttribute('aria-pressed', v); }
$('.sound').onclick = e => { snd.wake(); sound(!snd.on); if (state === 'pause') snd.sleep(); if (e.detail) e.currentTarget.blur(); }; $('.pause').onclick = rest;
$('.start .go').onclick = start; $('.rest .on').onclick = on; $('.lights').onclick = menu; document.querySelectorAll('.again').forEach(b => b.onclick = start);
const box = $('.pick'), NAMES = ['Red', 'Orange', 'Yellow', 'Lime', 'Teal', 'Cyan', 'Blue', 'Pink'];
TEAMS.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.role = 'radio'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', NAMES[i]); b.style.setProperty('--c', c); b.onclick = () => pick(i); box.append(b); });
function pick(i) { hue = i; store.set('hue', i); [...box.children].forEach((b, j) => b.setAttribute('aria-checked', j === i)); if (R?.demo) { const k = R.karts[FIELD - 1], o = R.karts.find(q => q.hue === i); if (o) o.hue = k.hue; k.hue = i; } }

function news() {
  const me = R.me; for (const e of R.events) {
    const mine = e.k === me, near = me && !mine && Math.abs(e.k.prog - me.prog) < 16;
    if (e.type === 'burst') view.burst(e.x, e.y, e.k.hue, e.k.g); if (R.demo) continue;
    if (mine) {
      if (e.type === 'lap') { const q = R.laps - me.lap; shout(`${q === 1 ? 'Last lap' : `Lap ${me.lap + 1}`}\n${clock(me.laps.at(-1))}`, 1.8, true); snd.play(q === 1 ? 'last' : 'lap'); if (q === 1) snd.music(true, 1.14); }
      else if (e.type === 'finish') { shout(nth(me.place), 2.2); snd.play('finish'); snd.music(false); endT = .001; }
      else if (e.type === 'charge') snd.play('charge' + e.n); else snd.play(e.type);
      if (e.type === 'hit') { view.cam.shake = 1; if (finger()) navigator.vibrate?.(60); } if (e.type === 'wall') view.cam.shake = Math.min(1, e.hard / 14); if (e.type === 'bump') view.cam.shake = Math.max(view.cam.shake, .45);
    } else if (near && ['hit', 'fire'].includes(e.type)) snd.play(e.type); else if (e.type === 'bump' && e.b === me) { snd.play('bump'); view.cam.shake = Math.max(view.cam.shake, .45); }
  } R.events.length = 0;
}
function hud() {
  const k = R.me; if (!k) return; text($('.place b'), String(k.place)); text($('.place span'), 'of ' + FIELD); text($('.lap'), `Lap ${Math.min(R.laps, Math.max(1, k.lap + 1))} of ${R.laps}`); 
  const it = $('.item'); if ((it.dataset.item || '') !== k.item) { k.item ? it.dataset.item = k.item : delete it.dataset.item; $('.t-item').classList.toggle('has', !!k.item); }
  if (k.wrong > 1 && callT <= 0) shout('Wrong way', .3, true);
}
function result() {
  const k = R.me, best = Math.min(...k.laps), rec = +store.get('lap') || 0, fresh = !rec || best < rec - .004; if (fresh) store.set('lap', best);
  text($('.end h2'), k.place === 1 ? 'You won' : `You came ${nth(k.place)}`); text($('.sum'), `${clock(k.done)} for ${R.laps} laps. Best lap ${clock(best)}${fresh ? rec ? ', your new record.' : '.' : `, your record is ${clock(rec)}.`}`);
  $('.order').replaceChildren(...R.order.map((q, i) => { const li = document.createElement('li'); li.style.setProperty('--c', TEAMS[q.hue]); if (q === k) li.className = 'me'; li.setAttribute('aria-label', `${nth(i + 1)}: ${NAMES[q.hue]}`); return li; })); to('end');
}
function tick(now) {
  raf = 0; if (last && now - last < 10) return wake();                                     // fast screens: every second picture is enough
  if (last && state === 'race') { slow += Math.min(100, now - last) - 21; if (slow < 0) slow = 0; else if (slow > 900) { slow = 0; view.relax(); } }   // too slow for a second or two: larger pixels
  const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60; last = now;
  if (state !== 'pause') {
    const auto = finger();
    input.gas = held.has('gas') || (auto && !held.has('brake')) ? 1 : 0; input.brake = held.has('brake') ? 1 : 0; input.steer = Math.max(-1, Math.min(1, (held.has('left') ? 1 : 0) - (held.has('right') ? 1 : 0) - thumb.s + (tilt.on ? tilt.read(dt) : 0))); if (tilt.on && Math.abs(tilt.s + shown) > .02) dot.style.setProperty('--s', shown = -tilt.s); input.drift = held.has('drift') || thumb.drift;
    if (state === 'count') { count += dt; early += dt; const n = Math.min(4, Math.floor((count - .5) / .75) + 1); if (n > lamps && n > 0) { lamps = n; if (n < 4) { shout(String(4 - n), .7); snd.play('count'); } else { R.go = true; R.t = 0; shout('Go', .8); snd.play('go'); snd.music(true); if (input.gas && (early < .45 || auto)) { R.me.boost = auto ? .25 : .7; R.me.boostV = 20; } to('race'); } } }
    left += dt; let n = 0; while (left >= D && n++ < 8) { step(R, D, input); input.use = false; left -= D; } if (n >= 8) left = 0;
    if (state === 'count') R.t = 0;
    news(); if (callT > 0 && (callT -= dt) <= 0) text($('.call'), '');
    if (live()) { hud(); const k = R.me; snd.engine(k.done ? 0 : k.v, input.gas, k.drift && k.z <= 0); } else if (state === 'end') snd.engine(null);
    if (endT && state !== 'menu') { endT += dt; if (endT > 2.4 && state === 'race') { result(); endT = .001; } }
    const menuing = state === 'menu' || state === 'end';
    view.frame(R, dt, { focus: R.me || R.karts[FIELD - 1], calm: menuing || (R.me && !!R.me.done), lamps: state === 'menu' ? 4 : lamps, shift: menuing && view.W > view.H ? .17 : 0 }); if (!menuing) chart.draw(R, dt); frames++;
    wake();
  }
}
function wake() { if (!raf && !document.hidden && !away) raf = requestAnimationFrame(tick); }
new ResizeObserver(() => { view.fit(); chart.fit(Math.min(view.W * .17, view.H * .22) + 8, view.big); if (state === 'pause') view.frame(R, 0, { focus: R.me, lamps }); }).observe(game);
sound(store.get('sound') !== '0'); pick(+hue); menu();
window.KART = { get R() { return R; }, get state() { return state; }, get frames() { return frames; }, get sound() { return snd.state; }, view, rescue, tilt, input }; if (boxed) tell('ready');
