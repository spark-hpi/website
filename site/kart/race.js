/* The race itself, no picture and no sound. Rules and numbers come from TuxKart 0.4.0 (Driver.h, KartDriver.cxx, PlayerDriver.cxx,
   AutoDriver.cxx, GPL): top speed, acceleration, braking, turning with the root of the speed, zippers, lap counting, rivals that wait
   and catch up. Changed: everything runs PACE times faster, corners can be drifted, a crash slows down instead of stopping dead. */
import { LEN, N, ROAD, EDGE, ZIPPERS, SPARKS, SCREWS, CELLS, dirAt, curveAt, point, locate, wrap, rand } from './track.js';
const KMH = 1 / 3.6, PACE = 1.4;
export const TOP = 60 * KMH * PACE;                                   // MAX_NATURAL_VELOCITY
const ACC = TOP * .3, BRAKE = TOP, COAST = TOP * .4, BACK = -14 * KMH * PACE, TURN = 22.5;
const ZIP_V = TOP * 1.5, ZIP_T = 1.5, GRAV = 4 * 9.80665, RAD = Math.PI / 180;
export const LAPS = 3, FIELD = 6;
export const DRIFT = [.6, 1.4];                                      // seconds until the first and second charge
const cl = (v, a, b) => v < a ? a : v > b ? b : v, near = (v, to, by) => v < to ? Math.min(to, v + by) : Math.max(to, v - by);

export function newRace({ hue = 5, laps = LAPS, demo = false } = {}) {
  const hues = [...Array(FIELD).keys()].filter(h => h !== hue), r = rand(demo ? 77 : 1 + (Date.now() % 2e9)), karts = [];
  for (let i = 0; i < FIELD; i++) {
    const me = i === FIELD - 1, s = LEN - 5 - i * 3.6, lat = i & 1 ? 2.2 : -2.2, [x, y] = point(s, lat), a = dirAt(s);
    karts.push({ id: i, me: me && !demo, hue: me ? hue : hues[i], x, y, z: 0, vz: 0, m: a, slip: 0, h: a, v: 0, steer: 0, kx: 0, ky: 0, hint: -1, s, lat, lap: -1, prog: s - LEN, place: i + 1,
      drift: 0, charge: 0, boost: 0, boostV: 0, spin: 0, safe: 0, item: '', hold: 0, off: false, wrong: 0, stuck: 0, done: 0, laps: [], lapAt: 0, bump: 0, roll: 0,
      skill: .97 - i * .02, lane: (r() - .5) * 5, wob: r() * 9, shoot: 4 + r() * 5, held: false });
  }
  return { karts, me: demo ? null : karts[FIELD - 1], t: 0, go: false, laps, shots: [], events: [], rnd: r, demo, over: false,
    items: [...SPARKS.map(o => ({ ...o, kind: 'spark' })), ...CELLS.map(o => ({ ...o, kind: 'cell' })), ...SCREWS.map(o => ({ ...o, kind: 'screw' }))].map(o => ({ ...o, gone: 0 })) };
}
const say = (R, type, k, more) => { R.events.push({ type, k, ...more }); };
const boost = (R, k, t, v, why) => { k.boost = Math.max(k.boost, t); k.boostV = Math.max(k.boost > 0 ? k.boostV : 0, v); say(R, 'boost', k, { why }); };
const hit = (R, k, t = .7) => { if (k.safe > 0) return; k.spin = t; k.safe = t + 2; k.drift = 0; k.charge = 0; k.boost = 0; k.v *= .6; say(R, 'hit', k); };

// what a rival wants to do: aim at a point ahead, take the inside of the bend, go round others
function think(R, k, dt) {
  const look = 7 + k.v * .5, ahead = curveAt(k.s + look * 1.2);
  let lat = cl(k.lane * .6 + Math.sin(R.t * .35 + k.wob) * 1.1 - ahead * 95, -4, 4);
  for (const o of R.karts) if (o !== k) { const g = o.prog - k.prog; if (g > 0 && g < 6 && o.v < k.v + 1 && Math.abs(o.lat - k.lat) < 2.1) lat = cl(o.lat + (o.lat > 0 ? -2.6 : 2.6), -4.6, 4.6); }
  for (const o of R.items) if (o.kind === 'screw' && !o.gone) { const g = ((o.s - k.s) % LEN + LEN) % LEN; if (g < 16 && Math.abs(o.lat - lat) < 1.6) lat = o.lat + (o.lat > 0 ? -1.9 : 1.9); }
  const [tx, ty] = point(k.s + look, lat), e = wrap(Math.atan2(ty - k.y, tx - k.x) - k.m), steer = cl(e * 2.6, -1, 1);
  // TuxKart's handicap: slower when ahead of the player, faster when behind
  const p = R.me && !R.me.done ? R.me.prog - k.prog : 0, top = TOP * (k.skill + cl(p / 120, -.3, .15));
  k.shoot -= dt; let use = false;
  if (k.item && k.shoot < 0) { const tgt = k.item === 'cell' ? Math.abs(curveAt(k.s + 15)) < .012 : R.karts.some(o => o.prog - k.prog > 6 && o.prog - k.prog < 45); if (tgt) { use = true; k.shoot = 7 + R.rnd() * 6; } }
  return { gas: k.v < top ? 1 : 0, brake: 0, steer, drift: false, use };
}

export function step(R, dt, input) {
  R.t += dt; if (!R.go) { for (const k of R.karts) k.steer = 0; return; }
  for (const k of R.karts) {
    const me = k === R.me && !k.done, c = me ? input : think(R, k, dt), was = k.s;
    k.safe -= dt; k.bump = Math.max(0, k.bump - dt * 4);
    // drive
    const air = k.z > 0 || k.vz > 0;
    if (k.spin > 0) { k.spin -= dt; k.v = near(k.v, 3, COAST * dt); k.steer = 0; if (k.spin <= 0) k.spin = 0; }
    else {
      k.steer += (c.steer - k.steer) * Math.min(1, dt * (me ? 11 : 7));
      const lim = k.off && k.boost <= 0 ? TOP * .7 : TOP;
      if (k.boost > 0) { k.boost -= dt; k.v = near(k.v, k.boostV, 42 * dt); }
      else if (c.brake) k.v = Math.max(BACK, k.v - (k.v > 0 ? BRAKE : ACC) * dt);
      else if (c.gas && k.v < lim) k.v = Math.min(lim, k.v + ACC * (k.v < TOP * .55 ? 2.1 : 1.15) * dt);
      else if (k.v > (c.gas ? lim : 0)) k.v = Math.max(c.gas ? lim : 0, k.v - COAST * (k.off ? 1.4 : c.gas ? .8 : 1) * dt);
      else if (k.v < 0) k.v = Math.min(0, k.v + BRAKE * dt);
      if (me && !k.drift) k.v -= Math.max(0, k.v - TOP * .8) * Math.abs(k.steer) * .45 * dt;   // full lock scrubs speed, a drift does not
      // hop, drift, charge
      if (c.drift && !k.held && !air && k.v > 2) { k.vz = 3.1; say(R, 'hop', k); }
      if (c.drift && !k.drift && !air && Math.abs(c.steer) > .25 && k.v > TOP * .45) { k.drift = Math.sign(c.steer); k.charge = 0; }
      if (k.drift) {
        if (!c.drift || k.v < TOP * .35) { const n = c.drift ? 0 : k.charge > DRIFT[1] ? 2 : k.charge > DRIFT[0] ? 1 : 0; if (n) boost(R, k, n === 2 ? 1.25 : .65, TOP * (n === 2 ? 1.42 : 1.3), 'drift'); k.drift = 0; k.charge = 0; }
        else if (!air) { const b = k.charge; k.charge += dt * (.75 + .45 * k.steer * k.drift); for (const d of DRIFT) if (b < d && k.charge >= d) say(R, 'charge', k, { n: d === DRIFT[1] ? 2 : 1 }); }
      }
      k.held = !!c.drift;
      const root = Math.sqrt(Math.abs(k.v) / PACE) * Math.sign(k.v || 1);
      const w = k.drift ? k.drift * (46 + 40 * k.steer * k.drift) * RAD * Math.min(1, k.v / (TOP * .7)) : Math.min(TURN * Math.abs(root), 74) * Math.sign(root) * RAD * k.steer;
      if (!air || k.drift) k.m = wrap(k.m + w * dt);
      const want = k.drift ? k.drift * (30 + 9 * k.steer * k.drift) * RAD : k.steer * (me ? 9 : 14) * RAD * Math.min(1, k.v / 9);
      k.slip += (want - k.slip) * Math.min(1, dt * 8);
    }
    k.h = k.m + k.slip + (k.spin > 0 ? Math.sin(k.spin * 18) * .5 : 0);
    k.x += (Math.cos(k.m) * k.v + k.kx) * dt; k.y += (Math.sin(k.m) * k.v + k.ky) * dt; const f = Math.exp(-dt * 5); k.kx *= f; k.ky *= f;
    k.roll += k.v * dt;
    if (air) { k.vz -= GRAV * dt; k.z += k.vz * dt; if (k.z <= 0) { k.z = 0; k.vz = 0; } }
    // where on the road
    let p = locate(k.x, k.y, k.hint); if (Math.abs(p.lat) > 40) p = locate(k.x, k.y); k.hint = p.i;
    const lim = EDGE - 1.1;
    if (Math.abs(p.lat) > lim) {
      const sd = Math.sign(p.lat), t = dirAt(p.s), out = Math.sin(wrap(k.m - t)) * -sd * k.v, [a, b] = point(p.s, sd * lim); k.x = a; k.y = b; p.lat = sd * lim;
      if (out > 0) { const fwd = Math.cos(k.m - t) >= 0 ? t : t + Math.PI; k.m = wrap(fwd + sd * .06 * (fwd === t ? 1 : -1)); k.v = Math.max(k.v - out * .8, Math.min(k.v, 5)); k.kx += Math.sin(t) * -sd * Math.min(6, out * .5); k.ky += Math.cos(t) * sd * Math.min(6, out * .5); if (out > 4) { k.bump = 1; say(R, 'wall', k, { hard: out }); if (k.drift && out > 8) { k.drift = 0; k.charge = 0; } } }
    }
    k.lat = p.lat; k.s = p.s; k.off = Math.abs(p.lat) > ROAD + .5;
    // laps, counted like TuxKart: over the line forwards or backwards
    if (was > LEN * .75 && k.s < LEN * .25) { k.lap++; if (k.lap > 0 && k.lap > k.laps.length) { k.laps.push(R.t - k.lapAt); k.lapAt = R.t; if (!k.done) { if (k.lap >= R.laps) { k.done = R.t; say(R, 'finish', k); } else say(R, 'lap', k); } } else if (k.lap === 0 && !k.lapAt) k.lapAt = R.t; }
    else if (was < LEN * .25 && k.s > LEN * .75) k.lap--;
    k.prog = k.lap * LEN + k.s;
    const back = Math.cos(k.m - dirAt(k.s)) * Math.sign(k.v || 1) < -.3 && Math.abs(k.v) > 2; k.wrong = back ? k.wrong + dt : 0;
    k.stuck = Math.abs(k.v) < 1.2 && (c.gas || !me) && k.spin <= 0 ? k.stuck + dt : 0;
    if (k.stuck > 2.2) rescue(k);
    // zippers and parts on the road
    if (k.z < .4) for (const z of ZIPPERS) if (Math.abs(k.s - z.s) < 2.4 && Math.abs(k.lat - z.lat) < 2.2 && k.boost < ZIP_T - .3) boost(R, k, ZIP_T, me || k.done ? ZIP_V : TOP * 1.25, 'zipper');
    for (const o of R.items) {
      if (o.gone > R.t || (o.x - k.x) ** 2 + (o.y - k.y) ** 2 > (o.kind === 'screw' ? 1.6 : 3.2)) continue;
      if (o.kind === 'screw') { if (k.z > .1 || k.safe > 0 || k.boost > 0) continue; o.gone = R.t + 5; hit(R, k, .5); }
      else if (o.kind === 'cell') { o.gone = R.t + 3; boost(R, k, .55, TOP * 1.3, 'cell'); }
      else { o.gone = R.t + 2.5; if (!k.item) { k.item = R.rnd() < (k.place > 4 ? .5 : .3) ? 'cell' : 'spark'; k.shoot = Math.max(k.shoot, 2.5); } say(R, 'pick', k); }
    }
    if (c.use && k.item && k.spin <= 0) {
      if (k.item === 'cell') boost(R, k, 1.5, TOP * 1.45, 'item');
      else { R.shots.push({ s: k.s + 2.5, lat: k.lat, by: k, t: 5, x: k.x, y: k.y }); say(R, 'fire', k); }
      k.item = '';
    }
  }
  // Zumos push each other
  for (let i = 0; i < R.karts.length; i++) for (let j = 0; j < i; j++) {
    const a = R.karts[i], b = R.karts[j]; let dx = a.x - b.x, dy = a.y - b.y; const d = Math.hypot(dx, dy); if (d > 1.8 || d < 1e-4 || Math.abs(a.z - b.z) > 1) continue;
    dx /= d; dy /= d; const o = (1.8 - d) / 2; a.x += dx * o; a.y += dy * o; b.x -= dx * o; b.y -= dy * o;
    const rel = (Math.cos(a.m) * a.v - Math.cos(b.m) * b.v) * dx + (Math.sin(a.m) * a.v - Math.sin(b.m) * b.v) * dy;
    if (rel < 0) { const p = Math.min(7, -rel * .7 + 1), wa = b.boost > 0 ? 1.5 : 1, wb = a.boost > 0 ? 1.5 : 1; a.kx += dx * p * wa; a.ky += dy * p * wa; b.kx -= dx * p * wb; b.ky -= dy * p * wb; if (-rel > 1.2 && a.bump < .3 && b.bump < .3) say(R, 'bump', a, { b }); a.bump = b.bump = 1; }
  }
  // a fired Spark follows the road and swings over to the next Zumo ahead
  for (const q of R.shots) {
    q.t -= dt; q.s = (q.s + TOP * 1.9 * dt) % LEN; let g0 = 60, tgt = null;
    for (const k of R.karts) if (k !== q.by) { const g = ((k.s - q.s) % LEN + LEN) % LEN; if (g < g0) { g0 = g; tgt = k; } }
    q.lat = near(q.lat, tgt && g0 < 34 ? tgt.lat : cl(q.lat, -4, 4), 11 * dt); [q.x, q.y] = point(q.s, q.lat);
    for (const k of R.karts) if (k !== q.by && k.z < .9 && (k.x - q.x) ** 2 + (k.y - q.y) ** 2 < 2.9) { q.t = 0; if (k.safe <= 0) hit(R, k); say(R, 'burst', k, { x: q.x, y: q.y }); break; }
  }
  R.shots = R.shots.filter(q => q.t > 0);
  const order = [...R.karts].sort((a, b) => a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.prog - a.prog); order.forEach((k, i) => k.place = i + 1); R.order = order;
}
// TinyTux used to carry you back; here you are simply set down in the middle, facing the right way
export function rescue(k) { const [x, y] = point(k.s, 0); Object.assign(k, { x, y, m: dirAt(k.s), h: dirAt(k.s), v: 0, slip: 0, stuck: 0, spin: 0, drift: 0, charge: 0, kx: 0, ky: 0, safe: 1.5, hint: -1 }); }
