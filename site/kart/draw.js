/* The picture. The graphics chip draws a small picture (about 300 rows) that is shown enlarged in whole steps; the processor only says what
   stands where. Three passes: land and sky, a light line along every crest, then everything that stands as flat pictures in their own size.
   Flat tones only, no dither in the world. */
import { SIGNS, N, LEN, ZIPPERS, ROAD, EDGE, mesh, kerbAt, highAt, groundAt, parts, point, wrap } from './track.js';
import { SIZES, DIRS, PIC, FACE } from './zumo.js';
import { DRIFT } from './race.js';
const part = (h, i) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16), vec = h => `vec3(${[0, 1, 2].map(i => (part(h, i) / 255).toFixed(4))})`, cl = (v, a, b) => v < a ? a : v > b ? b : v;
const mix = (a, b, t) => '#' + [0, 1, 2].map(i => Math.round(part(a, i) * (1 - t) + part(b, i) * t).toString(16).padStart(2, '0')).join('');
export const TEAMS = ['#ff3b4e', '#ff8f1f', '#ffe135', '#8cff3a', '#22f2b0', '#3bc8ff', '#7d93ff', '#ff4fd8'];    // the eight team colours of the Maker Night
const PAL = ['#0c1327', '#16244d', '#25458c', '#4f7fe0', '#85b3ff', '#c4d8ff', '#ffffff'], ZUMO = ['#070b18', '#1b2747', '#354a80', '#6285cc', '#b0caf8', '#ffffff'], GOLD = '#ffb31f', GOLD2 = '#7a4a12';
const LAND = ['#0c1327', '#111b38', '#25458c', '#4f7fe0', '#85b3ff', '#c4d8ff', '#ffffff', GOLD, GOLD2, '#1b3570', '#101a36', '#1a3068', '#3a68c2', '#315baf', '#294f9b', '#224486', '#1c3972', '#172f60'];
// colours a puff can have: teams 0 to 7, then white, light blue, gold
const DOTS = [...TEAMS, PAL[6], PAL[4], GOLD], WHITE = 8, BLUE = 9, GOLDEN = 10;
const NEAR = .5, FAR = 420, REACH = 230, SUN = 2.5;                             // metres; SUN: where the Spark stands
const LOGO = 'M434.5 0C434.5 0 437.017 242.366 547.386 306.06C657.756 369.754 869 250.75 869 250.75C869 250.75 660.273 374.112 660.273 501.5C660.273 628.888 869 752.25 869 752.25C869 752.25 657.756 633.246 547.386 696.94C437.017 760.634 434.5 1003 434.5 1003C434.5 1003 431.983 760.634 321.614 696.94C211.244 633.246 0 752.25 0 752.25C0 752.25 208.727 628.888 208.727 501.5C208.727 374.112 0 250.75 0 250.75C0 250.75 211.244 369.754 321.614 306.06C431.983 242.366 434.5 0 434.5 0Z';

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 size; uniform vec4 cam; uniform vec2 turn; uniform vec3 eye; uniform float clock;   // cam: middle column, horizon row, focal length, height
float zOf(float d) { return ((${(FAR + NEAR).toFixed(1)}) * d - ${(2 * FAR * NEAR).toFixed(1)}) / (${(FAR - NEAR).toFixed(1)} * d); }
float far(float z) { return ${(2 * FAR * NEAR).toFixed(1)} / (${(FAR + NEAR).toFixed(1)} - (z * 2. - 1.) * ${(FAR - NEAR).toFixed(1)}); }
`;
const LANDV = HEAD + `in vec3 at; in vec4 paint; out vec4 p; out float d;
void main() { vec2 v = at.xy - eye.xy; d = dot(v, turn); float side = v.x * turn.y - v.y * turn.x; p = paint;
 gl_Position = vec4((2. * cam.x / size.x - 1.) * d + 2. * cam.z * side / size.x, (1. - 2. * cam.y / size.y) * d - 2. * cam.z * (eye.z - at.z) / size.y, (${(FAR + NEAR).toFixed(1)} * d - ${(2 * FAR * NEAR).toFixed(1)}) / ${(FAR - NEAR).toFixed(1)}, d); }`;
const LANDF = HEAD + `in vec4 p; in float d; out vec4 o; uniform vec4 zip[${ZIPPERS.length}]; uniform sampler2D road;   // road: marks of the tracks; its last row says where kerbs are
const vec3 L[${LAND.length}] = vec3[](${LAND.map(vec)});
int tone(float l, float s, float w, float t) {
 float m = abs(l);
 if (m > ${EDGE + .9}) return clamp(12 + int(floor(p.z / 2.4)) + (p.w > 0. ? 0 : 1), 12, 17);
 if (m > ${EDGE}) return m > ${EDGE + .5} ? 4 : 11;
 if (m > ${ROAD}) return 9;
 if (s < 2.4 && t < 2.) return mod(floor(s / 1.2) + floor((l + 20.) / 1.2), 2.) > .5 ? 6 : 0;
 if (texelFetch(road, ivec2(int(s * 3.), 63), 0).r > .5) { if (m > ${ROAD - .9}) return t > 1.6 ? 4 : mod(floor(s / 1.6), 2.) > .5 ? 6 : 3; } else if (m > ${ROAD} - max(.35, w * 1.3)) return 4;
 for (int i = 0; i < ${ZIPPERS.length}; i++) { float u = s - zip[i].x, b = abs(l - zip[i].y); if (abs(u) < 2.6 && b < 1.7) return abs(u) > 2.42 || b > 1.52 ? 0 : mod((u + b) * 3.2 + 40. - floor(clock * 14.), 8.) < 4. ? 7 : 8; }
 if (m < max(.16, w * .6) && mod(s, 8.) < 3.4 && t < 4.) return 2;
 if (t < 1. && texelFetch(road, ivec2(int(s * 3.), int((l + ${EDGE}) * 3.)), 0).r > .5) return 9;
 return t < 5. && mod(floor(s / 9.), 2.) > .5 ? 1 : 10;
}
void main() { if (d > ${REACH}.) discard; int n = tone(p.x, p.y, fwidth(p.x), fwidth(p.y)); o = vec4(mix(L[n], ${vec('#1c2f63')}, d < 85. ? 0. : d < 145. ? .3 : .55), n > 10 ? 1. : 0.); }`;
const FULLV = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 1., 1.); }`;
const SKYF = HEAD + `out vec4 o; uniform sampler2D logo; uniform vec3 sun; uniform float heading;    // sun: middle and half size of the Spark
void main() {
 vec2 q = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y); float t = (cam.y - q.y) / size.y;
 vec3 c = t > .2 ? ${vec('#0c1327')} : t > .12 ? ${vec('#0f1933')} : t > .055 ? ${vec('#142143')} : ${vec('#1a2b56')};
 vec2 s = (q - sun.xy) / sun.z * .5 + .5; if (s.x > 0. && s.y > 0. && s.x < 1. && s.y < 1. && texture(logo, s).r > .5) c = ${vec(PAL[3])};
 float u = heading - (q.x - cam.x) / cam.z, h = size.y * (.035 + .018 * sin(u * 5. + 1.) + .012 * sin(u * 11.) + .006 * sin(u * 23. + 2.)), y = floor(cam.y - h);
 if (floor(q.y) == y) c = ${vec('#2c4a92')}; else if (q.y > y) c = ${vec('#16264f')}; o = vec4(c, 0.); }`;
const LINEF = HEAD + `out vec4 o; uniform sampler2D seen, depth;
void main() { ivec2 q = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(seen, q, 0); float z = texelFetch(depth, q, 0).r; gl_FragDepth = z; o = vec4(c.rgb, 1.);
 // a hill that hides something behind it gets a light crest
 if (c.a > .5 && q.y + 1 < int(size.y)) { float d = far(z), b = far(texelFetch(depth, q + ivec2(0, 1), 0).r); if (d < 200. && b - d > (d < 38. ? 1.5 : 5. + d * .04)) o.rgb = ${vec('#6f9df2')}; } }`;
// every thing that stands: a rectangle in whole pixels, its distance, which kind, up to three values
const THINGV = HEAD + `in vec4 box; in vec4 what; in vec4 more; out vec2 q; flat out vec4 b, k, e;
void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); q = c * box.zw; b = box; k = what; e = more; vec2 s = (box.xy + q) / size; gl_Position = vec4(s.x * 2. - 1., 1. - s.y * 2., 0., 1.); }`;
const THINGF = HEAD + `in vec2 q; flat in vec4 b, k, e; out vec4 o; uniform sampler2D atlas, pal, logo; uniform float lamps;
const vec3 P[7] = vec3[](${PAL.map(vec)}), D[${DOTS.length}] = vec3[](${DOTS.map(vec)});
const vec3 INK = ${vec(ZUMO[0])}, GOLD = ${vec(GOLD)}, GOLD2 = ${vec(GOLD2)};
bool star(float u, float v) { return abs(u) < 1. && abs(v) < 1. && texture(logo, vec2(u, -v) * .5 + .5).r > .5; }
float around(float u) { return .5 + .5 * sqrt(max(0., 1. - (u + .35) * (u + .35))); }
vec3 T(float v) { return P[clamp(int(floor(v + .5)), 0, 6)]; }
// u -1 to 1 across, v 0 at the foot to 1 at the top; a = 0 where there is nothing
vec4 face(int n, float u, float v) {
 float a = abs(u); if (a > 1. || v < 0. || v > 1.) return vec4(0);
 if (n == 1) { if (v < .3) return abs(a - .6) < .08 ? vec4(P[0], 1) : vec4(0); float t = (v - .65) / .35; if (a > .9 || abs(t) > .8) return vec4(P[6], 1); float w = -u * e.x - (.35 - abs(t) * .7); return vec4(w > -.35 && w < .2 ? P[6] : P[0], 1); }
 if (n == 2) { float r = .1 * sqrt(1. - u * u); if (v < .1 - r || v > .9 + r) return vec4(0); if (v > .9 - r) return vec4(a < .07 || abs(v - .9) < .009 ? P[3] : P[5], 1); if (v > .84 - r) return vec4(P[3], 1); return vec4(u > .3 && u < .72 ? P[5] : u < -.55 ? P[3] : u > .72 ? P[1] : P[2], 1); }
 if (n == 3) return star(u / max(.18, abs(e.x)), v * 2. - 1.) ? vec4(P[4], 1) : vec4(0);
 if (n == 4) return v > .9 ? (a < .4 ? vec4(P[5], 1) : vec4(0)) : vec4(v > .62 ? T(6.6 * around(u) - 1.) : v > .55 ? INK : around(u) > .65 ? GOLD : GOLD2, 1);
 if (n == 5) return v > .62 ? vec4(v > .84 && a < .18 ? P[0] : T(5.4 * around(u)), 1) : a > .3 ? vec4(0) : vec4(mod(floor(v * 10. + u * 1.5), 2.) > .5 ? P[2] : P[5], 1);
 float t = v * 2. - 1., c = cos(e.y), s = sin(e.y); return star(u * c - t * s, u * s + t * c) ? vec4(length(vec2(u, t)) < .45 ? P[6] : D[int(e.x)], 1) : vec4(0);
}
void main() {
 int n = int(k.w); float d = k.z; vec2 g = floor(q) + .5;
 if (n == 0) { float v = texelFetch(atlas, ivec2(k.xy + floor(q)), 0).r; int i = int(v * 255. / 16. + .5); if (i == 0) discard; o = texelFetch(pal, ivec2(i, int(e.x)), 0); }
 else if (n < 7) { float du = 2. / b.z, dv = 1. / b.w, u = g.x * du - 1., v = 1. - g.y * dv; o = face(n, u, v); if (o.a < .5) discard;
  if (n > 1 && n < 6 && (face(n, u - du, v).a < .5 || face(n, u + du, v).a < .5 || face(n, u, v - dv).a < .5 || face(n, u, v + dv).a < .5)) o.rgb = n == 3 || n == 4 ? P[6] : INK; }
 else if (n == 7) { vec2 r = g / b.zw * 2. - 1.; if (dot(r, r) > 1.) discard; o = vec4(INK, 1); }
 else if (n == 8) { vec2 r = g / b.zw * 2. - 1.; float l = dot(r, r); if (l > 1.) discard; o = vec4(l > .55 ? P[3] : P[5], 1); }
 else if (n == 9) o = vec4(D[int(e.x)], 1);
 else { // the bridge over the start line, seen in perspective, with the four start lamps: k.xy and e.xy are the column and 1 / distance of its feet, e.z its ground, e.w which side we see
  const float W = 8.6, TALL = 6.6; float x = b.x + g.x, y = b.y + g.y, t = (x - k.x) / (e.x - k.x), iz = mix(k.y, e.y, t), m = t * e.y / iz * 2. * W, one = cam.z * iz, h = (cam.y + (cam.w - e.z) * one - y) / one; bool post = m < .7 || m > 2. * W - .7; d = 1. / iz;
  if (h < 0. || h > TALL || (h < 4.5 && !post)) discard; vec3 c;
  if (post) c = fract(h * 1.2 + (m > W ? .5 : 0.)) < .5 ? P[5] : P[3]; else if (h > TALL - .22 || h < 4.72) c = P[5]; else if (abs(m - W) > 4.2) c = mod(floor(m / .62) + floor(h / .62), 2.) > .5 ? P[6] : P[0];
  else { c = P[1]; for (int i = 0; i < 4; i++) { float r = length(vec2(m - W - (float(i) - 1.5) * 1.5 * e.w, h - 5.55)); if (r < .56) c = r > .47 ? P[0] : lamps > 3.5 ? D[3] : float(i) < lamps ? GOLD : P[2]; } }
  o = vec4(c, 1); }
 gl_FragDepth = zOf(max(.6, d - (n == 0 ? 2.6 : n == 7 ? 2.5 : .9))) * .5 + .5;    // may sink into the ground a little before it is hidden
}`;

export async function makeView(canvas) {
  const img = new Image(); img.src = new URL('./assets/zumo.png', import.meta.url); await img.decode();
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true, stencil: false, powerPreference: 'low-power', desynchronized: false }); if (!gl) throw new Error('no WebGL 2');
  canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => location.reload());
  const program = (vs, fs, names = []) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    names.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const LANDP = program(LANDV, LANDF, ['at', 'paint']), SKYP = program(FULLV, SKYF), LINEP = program(FULLV, LINEF), THINGP = program(THINGV, THINGF, ['box', 'what', 'more']);
  // pictures: 0 Zumos, 1 colours of the teams, 2 logo, 3 marks on the road, 4 and 5 the first pass
  const texture = (unit, filter = gl.NEAREST) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t; };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  texture(0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img);
  { const t = new Uint8Array(16 * 8 * 4), set = (i, h, c) => t.set([part(c, 0), part(c, 1), part(c, 2), 255], (h * 16 + i) * 4); TEAMS.forEach((c, h) => { ZUMO.forEach((z, i) => set(i + 1, h, z)); set(7, h, ZUMO[5]); set(8, h, ZUMO[4]); [mix(c, '#070b18', .82), mix(c, '#0c1327', .7), mix(c, '#0c1327', .48), mix(c, '#0c1327', .2), c, mix(c, '#ffffff', .55)].forEach((z, i) => set(i + 9, h, z)); }); texture(1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 16, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, t); }
  { const M = 512, c = Object.assign(document.createElement('canvas'), { width: M, height: M }), x = c.getContext('2d'), k = M / 1003; x.fillStyle = '#000'; x.fillRect(0, 0, M, M); x.setTransform(k, 0, 0, k, (M - 869 * k) / 2, 0); x.fillStyle = '#fff'; x.fill(new Path2D(LOGO)); texture(2, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); }
  const RW = Math.ceil(LEN * 3) + 3, marks = new Uint8Array(RW * 64); for (let i = 0; i < RW; i++) marks[63 * RW + i] = kerbAt(Math.min(N - 1, i / 3 | 0)) ? 255 : 0; texture(3); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, RW, 64, 0, gl.RED, gl.UNSIGNED_BYTE, marks);
  const seen = texture(4), depth = texture(5), first = gl.createFramebuffer();
  const land = mesh(), landA = gl.createVertexArray(), none = gl.createVertexArray(); gl.bindVertexArray(landA); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, land.v, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, land.ix, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, land.stride, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, land.stride, 12); const corners = land.ix.length; land.v = land.ix = null;
  const MAX = 420, F = 12, inst = new Float32Array(MAX * F), sorted = new Float32Array(MAX * F), order = new Uint16Array(MAX), thingA = gl.createVertexArray(), thingB = gl.createBuffer(); gl.bindVertexArray(thingA); gl.bindBuffer(gl.ARRAY_BUFFER, thingB); gl.bufferData(gl.ARRAY_BUFFER, sorted.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, i * 16); gl.vertexAttribDivisor(i, 1); }
  gl.useProgram(LANDP.p); gl.uniform1i(LANDP.u.road, 3); gl.uniform4fv(LANDP.u.zip, ZIPPERS.flatMap(z => [z.s, z.lat, 0, 0])); gl.useProgram(SKYP.p); gl.uniform1i(SKYP.u.logo, 2); gl.useProgram(LINEP.p); gl.uniform1i(LINEP.u.seen, 4); gl.uniform1i(LINEP.u.depth, 5); gl.useProgram(THINGP.p); gl.uniform1i(THINGP.u.atlas, 0); gl.uniform1i(THINGP.u.pal, 1); gl.uniform1i(THINGP.u.logo, 2);

  const SIGN = 1, CAP = 2, STAR = 3, CELL = 4, SCREW = 5, SHOT = 6, SHADE = 7, PUFF = 8, DOT = 9, BRIDGE = 10;
  const ground = [...parts().map(o => ({ x: o.x, y: o.y, kind: CAP, wide: 2.7 * o.size, tall: 4.4 * o.size, p: 0 })), ...SIGNS.map(o => ({ x: o.x, y: o.y, kind: SIGN, wide: 3.4, tall: 2.4, p: o.turn }))]; for (const o of ground) o.g = groundAt(o.x, o.y);
  const feet = [point(0, -8.6), point(0, 8.6)], gate = highAt(0);
  let W = 0, H = 0, mid = 0, big = 1, coarse = 1, clock = 0, n = 0, ca = 1, sa = 0; const still = matchMedia('(prefers-reduced-motion: reduce)');   // then: no shaking, no orbit
  const cam = { x: 0, y: 0, z: 0, a: Math.PI / 2, f: 200, dist: 7, high: 3, tilt: 0, hy: 70, shake: 0, wide: 0, live: false, fresh: true, orbit: 0 }, puffs = [];

  // whole screen pixels per game pixel, so that about 300 rows are left
  function fit() {
    const R = devicePixelRatio || 1, r = canvas.parentElement.getBoundingClientRect(), pw = Math.max(1, Math.round(r.width * R)), ph = Math.max(1, Math.round(r.height * R));
    big = Math.max(1, Math.round(Math.min(ph / 300, pw / 280) * coarse)); while (pw * ph / big / big > 190000 / coarse) big++; const w = Math.max(80, Math.ceil(pw / big)), h = Math.max(80, Math.ceil(ph / big));
    canvas.style.width = w * big / R + 'px'; canvas.style.height = h * big / R + 'px'; view.W = w; view.H = h; view.big = big / R; if (w === W && h === H) return; W = w; H = h; mid = 0; canvas.width = W; canvas.height = H;
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, seen); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, depth); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, W, H, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, first); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, seen, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  }
  // one thing for the list; x, y, w, h in pixels, d metres away
  function put(x, y, w, h, d, kind, a = 0, b = 0, p = 0, q = 0, r = 0, s = 0) { if (n >= MAX || x > W || y > H || x + w < 0 || y + h < 0) return; const i = n++ * F; inst[i] = x; inst[i + 1] = y; inst[i + 2] = w; inst[i + 3] = h; inst[i + 4] = a; inst[i + 5] = b; inst[i + 6] = d; inst[i + 7] = kind; inst[i + 8] = p; inst[i + 9] = q; inst[i + 10] = r; inst[i + 11] = s; }
  const away = (x, y) => (x - cam.x) * ca + (y - cam.y) * sa, column = (x, y, d) => mid + ((x - cam.x) * sa - (y - cam.y) * ca) * cam.f / d, row = (z, d) => cam.hy + (cam.z - z) * cam.f / d;
  function stand(x, y, z, wide, tall, kind, p, q) { const d = away(x, y); if (d < 1.5 || d > 170) return; const s = cam.f / d, sx = column(x, y, d), hw = wide * s / 2, x0 = Math.round(sx - hw), y1 = Math.round(row(z, d)); put(x0, Math.min(y1 - 1, Math.round(y1 - tall * s)), Math.max(1, Math.round(sx + hw) - x0), Math.max(1, Math.round(tall * s)), d, kind, 0, 0, p, q); }
  function shade(x, y, g, r) { const d = away(x, y); if (d < 3.4 || d > 90) return; const rx = r * cam.f / d, ry = rx * (cam.z - g) / d; put(Math.round(column(x, y, d) - rx), Math.round(row(g, d) - ry), Math.round(2 * rx), Math.max(1, Math.round(2 * ry)), d + .01, SHADE); }
  function zumo(k, face) {
    const d = away(k.x, k.y); if (d < 1.5 || d > 170) return; const mm = d / (cam.f * .0195); let s = 0; while (s < SIZES.length - 1 && SIZES[s] * SIZES[s + 1] < mm * mm) s++;
    const va = Math.atan2(k.y - cam.y, k.x - cam.x), dir = ((Math.round((.25 + (k.h - va) / (Math.PI * 2)) * DIRS) % DIRS) + DIRS) % DIRS, q = dir - (DIRS / 4 - 2), p = face && s < 6 && q >= 0 && q < 5 ? FACE[face][s][q] : PIC[s][dir][Math.floor(k.roll * 2.2) & 1];
    put(Math.round(column(k.x, k.y, d)) - p[4], Math.round(row(k.g + k.z, d)) - p[5] - (k.off && Math.abs(k.v) > 4 ? Math.floor(k.roll * 1.7) & 1 : 0), p[2], p[3], d, 0, p[0], p[1], k.hue);
  }
  function bridge() { let ld = away(...feet[0]), rd = away(...feet[1]); if (ld < 12 || rd < 12 || ld > 220) return; let lx = column(...feet[0], ld), rx = column(...feet[1], rd), side = 1; if (lx > rx) { [ld, rd, lx, rx] = [rd, ld, rx, lx]; side = -1; }
    const s = cam.f / Math.min(ld, rd), y0 = Math.floor(Math.min(row(gate + 6.6, ld), row(gate + 6.6, rd))), y1 = Math.ceil(Math.max(row(gate, ld), row(gate, rd))); put(Math.ceil(lx), y0, Math.floor(rx) - Math.ceil(lx), y1 - y0, Math.max(ld, rd), BRIDGE, lx, 1 / ld, rx, 1 / rd, gate, side); }

  const rn = v => (Math.random() - .5) * v;
  function puff(x, y, g, z, vx, vy, vz, r, life, c = -1, grow = .7) { if (puffs.length < 160) puffs.push({ x, y, g, z, vx, vy, vz, r, life, c, grow, t: 0 }); }
  // track marks stay on the road: one texel is a third of a metre
  function scratch(s, lat) { const x = (s < 0 ? s + LEN : s) * 3 | 0, y = (lat + EDGE) * 3 | 0; if (y < 0 || y > 57 || marks[y * RW + x]) return; marks[y * RW + x] = 255; gl.activeTexture(gl.TEXTURE3); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, 1, 1, gl.RED, gl.UNSIGNED_BYTE, ON); }
  const ON = new Uint8Array([255]);
  function effects(R, dt) {
    for (const k of R.karts) {
      const c = Math.cos(k.h), s = Math.sin(k.h);
      if (k.drift && k.z <= 0) for (const r of [-.75, .75]) { const x = k.x - c * .7 + s * r, y = k.y - s * .7 - c * r; scratch(k.s - .7, k.lat + r); if (Math.random() < dt * 9) puff(x, y, k.g, .15, rn(1), rn(1), .5, .16, .35); if (k.charge > DRIFT[0] && Math.random() < dt * 40) puff(x, y, k.g, .1, rn(7) - c * 3, rn(7) - s * 3, 2 + Math.random() * 3, .18, .3, k.charge > DRIFT[1] ? GOLDEN : BLUE); }
      if (k.spin > 0 && Math.random() < dt * 12) puff(k.x + rn(2.4), k.y + rn(2.4), k.g, .1, 0, 0, 1.2, .22, .5);
      if (k.boost > 0 && Math.random() < dt * 24) { const r = rn(1.2); puff(k.x - c * .9 + s * r, k.y - s * .9 - c * r, k.g, .3, rn(3), rn(3), 1, .16, .3, k.hue); }
    }
    let w = 0; for (const p of puffs) { p.t += dt; if (p.t > p.life) continue; p.x += p.vx * dt; p.y += p.vy * dt; p.z = Math.max(.05, p.z + p.vz * dt); if (p.c >= 0) p.vz -= 9 * dt; else p.r += p.grow * dt; puffs[w++] = p; } puffs.length = w;
  }
  function burst(x, y, hue, g) { for (let i = 0; i < 26; i++) puff(x, y, g, .6, rn(16), rn(16), 2 + Math.random() * 6, .17, .4 + Math.random() * .4, i & 1 ? hue : WHITE); for (let i = 0; i < 6; i++) puff(x + rn(1), y + rn(1), g, .5, rn(4), rn(4), 1.5, .4, .7); }

  function follow(dt, k, calm) {
    const tall = H > W * 1.1, want = k.v > 2 && k.spin <= 0 ? k.m + (k.drift ? k.slip * .22 : k.slip * .15) : cam.live ? cam.a - cam.orbit : k.h; if (!cam.live) { cam.a = want; cam.live = cam.fresh = true; cam.orbit = 0; }
    const base = cam.a - cam.orbit, a = base + wrap(want - base) * (1 - Math.exp(-dt * 6.5)); cam.orbit = calm && !still.matches ? Math.sin(clock * .23) * .7 : cam.orbit * Math.exp(-dt * 4); cam.a = a + cam.orbit;
    cam.wide += ((k.boost > 0 ? 1 : 0) - cam.wide) * (1 - Math.exp(-dt * (k.boost > 0 ? 9 : 3)));
    const slope = (highAt(k.s + 16) - highAt(k.s - 6)) / 22; cam.tilt += (slope - cam.tilt) * (cam.fresh ? 1 : 1 - Math.exp(-dt * 4));
    cam.f = Math.min(W * (tall ? .92 : .68), H * 1.12) * (1 - .17 * cam.wide); cam.dist = (calm ? 9.5 : 8.8) - .5 * cam.wide; cam.high = calm ? 4.4 : tall ? 5.6 : 4.8; cam.hy = Math.round(H * (tall ? .34 : .31) + cam.tilt * cam.f * .75);
    cam.shake = Math.max(0, cam.shake - dt * 3); const sh = still.matches ? 0 : cam.shake * cam.shake * .35; ca = Math.cos(cam.a); sa = Math.sin(cam.a); cam.x = k.x - ca * cam.dist + rn(sh); cam.y = k.y - sa * cam.dist + rn(sh);
    cam.z += (Math.max(k.g + cam.high - cam.tilt * cam.dist * .75, groundAt(cam.x, cam.y) + 2.2) - cam.z) * (cam.fresh ? 1 : 1 - Math.exp(-dt * 9)); cam.fresh = false;
  }
  const common = ({ p, u }) => { gl.useProgram(p); if (u.size) gl.uniform2f(u.size, W, H); if (u.cam) gl.uniform4f(u.cam, mid, cam.hy, cam.f, cam.z); if (u.turn) gl.uniform2f(u.turn, ca, sa); if (u.eye) gl.uniform3f(u.eye, cam.x, cam.y, cam.z); if (u.clock) gl.uniform1f(u.clock, clock % 1000); return u; };
  function frame(R, dt, { focus, calm = false, lamps = 4, shift = 0 }) {
    mid += (W * (.5 + shift) - mid) * (mid ? 1 - Math.exp(-dt * 5) : 1); clock += dt; for (const k of R.karts) k.g = highAt(k.s); if (dt > 0) effects(R, dt); follow(dt, focus, calm);
    // what stands where
    n = 0; bridge(); for (const o of ground) stand(o.x, o.y, o.g, o.wide, o.tall, o.kind, o.p, 0);
    for (const o of R.items) { if (o.gone > R.t) continue; const g = o.g ??= highAt(o.s), bob = Math.sin(clock * 4 + o.s); shade(o.x, o.y, g, o.kind === 'screw' ? 1 : .75); if (o.kind === 'spark') stand(o.x, o.y, g + .35 + bob * .12, 2.1, 2.1, STAR, Math.cos(clock * 3 + o.s), 0); else if (o.kind === 'cell') stand(o.x, o.y, g + .3 + bob * .1, 1.2, 2.2, CELL, 0, 0); else stand(o.x, o.y, g, 1.7, 1.8, SCREW, 0, 0); }
    for (const o of R.shots) { const g = highAt(o.s); shade(o.x, o.y, g, .9); stand(o.x, o.y, g + .2, 1.9, 1.9, SHOT, o.by.hue, clock * 16); }
    for (const k of R.karts) { shade(k.x, k.y, k.g, 1); zumo(k, k !== R.me ? '' : k.done ? 'happy' : k.spin > 0 ? 'dizzy' : k.boost > 0 ? 'angry' : ''); }
    for (const p of puffs) { const d = away(p.x, p.y); if (d < 1.6 || d > 90) continue; const x = column(p.x, p.y, d), y = row(p.g + p.z, d), q = p.t / p.life; if (p.c >= 0) { const s = cl(Math.round(p.r * cam.f / d), 1, 4); put(Math.round(x - s / 2), Math.round(y - s / 2), s, s, d, DOT, 0, 0, q < .35 ? WHITE : p.c); } else { const r = p.r * (1 - q * q) * cam.f / d; if (r > .5) put(Math.round(x - r), Math.round(y - r), Math.round(2 * r), Math.round(2 * r), d, PUFF); } }
    for (let i = 0; i < n; i++) order[i] = i; const list = order.subarray(0, n).sort((a, b) => inst[b * F + 6] - inst[a * F + 6]); for (let i = 0; i < n; i++) { const o = list[i] * F; for (let j = 0; j < F; j++) sorted[i * F + j] = inst[o + j]; }
    // draw
    gl.viewport(0, 0, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, first); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); common(LANDP); gl.bindVertexArray(landA); gl.drawElements(gl.TRIANGLES, corners, gl.UNSIGNED_INT, 0);
    { const u = common(SKYP), r = Math.min(W * .3, H * .32); gl.uniform3f(u.sun, mid + wrap(cam.a - SUN) * cam.f * .95, cam.hy - r * .5, r); gl.uniform1f(u.heading, cam.a); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.depthFunc(gl.ALWAYS); common(LINEP); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.uniform1f(common(THINGP).lamps, lamps); gl.bindVertexArray(thingA); gl.bindBuffer(gl.ARRAY_BUFFER, thingB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sorted, 0, n * F); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
  const view = { fit, frame, cam, burst, relax() { if (coarse < 1.6) { coarse += .3; fit(); } }, W: 0, H: 0, big: 1, reset() { cam.live = false; cam.wide = cam.shake = 0; puffs.length = 0; }, finish: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)), info: () => (gl.getExtension('WEBGL_debug_renderer_info') && gl.getParameter(37446)) + ', ' + n + ' things, ' + corners / 3 + ' triangles' };
  fit(); return view;
}
