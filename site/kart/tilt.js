/* Steering by tilting the phone like a wheel. Only the direction of gravity is used: how far the right edge of the picture is higher than
   the left one. So it works upright and flat on the lap, in portrait and landscape, and needs no calibration. */
const RAD = Math.PI / 180, DEAD = 1.5, FULL = 22;                              // degrees: nothing happens below, full lock from here
export const tilt = {
  s: 0, raw: 0, seen: false, on: false,
  get able() { return 'DeviceOrientationEvent' in window && isSecureContext; },
  // iPhones ask the person once, and only from a tap
  async start() {
    if (!tilt.able) return false; const D = DeviceOrientationEvent; if (D.requestPermission) try { if (await D.requestPermission() !== 'granted') return false; } catch { return false; }
    if (!tilt.on) { tilt.on = true; tilt.seen = false; tilt.s = tilt.raw = 0; addEventListener('deviceorientation', read); }
    if (!tilt.seen) await new Promise(ok => { const t = setInterval(() => (tilt.seen || ++n > 14) && (clearInterval(t), ok()), 50); let n = 0; });    // a computer has the event but no sensor
    if (!tilt.seen) tilt.stop(); return tilt.seen;
  },
  stop() { tilt.on = false; tilt.s = tilt.raw = 0; removeEventListener('deviceorientation', read); },
  // once per picture: a short glide takes out the trembling of the hands. Left is positive
  read(dt) { return tilt.s += (tilt.raw - tilt.s) * (1 - Math.exp(-dt * 22)); },
};
function read(e) {
  if (e.beta === null || e.gamma === null) return; tilt.seen = true;
  // up, seen from the phone, then its share along the right edge of the picture as it is turned now
  const b = e.beta * RAD, g = e.gamma * RAD, a = (screen.orientation?.angle ?? window.orientation ?? 0) * RAD, up = -Math.cos(b) * Math.sin(g) * Math.cos(a) - Math.sin(b) * Math.sin(a), deg = Math.asin(Math.max(-1, Math.min(1, up))) / RAD, m = Math.min(1, Math.max(0, Math.abs(deg) - DEAD) / (FULL - DEAD));
  tilt.raw = Math.sign(deg) * m ** 1.2;
}
