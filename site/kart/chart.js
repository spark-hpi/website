// The little map: the road is drawn once, only the dots move, twelve times a second.
import { X, Y, N } from './track.js';
export function makeChart(cv, teams) {
  const road = document.createElement('canvas'), x = cv.getContext('2d'), r = road.getContext('2d'); let size = 0, k = 1, t = 0;
  const at = (a, b) => [Math.round(4 + (a + 145) * k), Math.round(size - 4 - (b + 150) * k)];
  function fit(px, big) { px = Math.max(40, Math.round(px)); cv.style.width = cv.style.height = px * big + 'px'; if (px === size) return; size = cv.width = cv.height = road.width = road.height = px; k = (size - 8) / 270; for (const [o, c] of [[1, '#0c1327'], [0, '#c4d8ff']]) { r.fillStyle = c; for (let i = 0; i < N; i += 2) { const [a, b] = at(X[i], Y[i]); r.fillRect(a + o, b + o, 1, 1); } } t = 1; }
  function draw(R, dt) { if ((t += dt) < 1 / 12) return; t = 0; x.clearRect(0, 0, size, size); x.drawImage(road, 0, 0); const dot = (q, s, c) => { const [a, b] = at(q.x, q.y); x.fillStyle = c; x.fillRect(a - s, b - s, 2 * s + 1, 2 * s + 1); }; for (const q of R.karts) if (!q.me) dot(q, 1, teams[q.hue]); if (R.me) { dot(R.me, 3, '#0c1327'); dot(R.me, 2, '#fff'); dot(R.me, 1, teams[R.me.hue]); } }
  return { fit, draw };
}
