/* Clubs and organisations: when the stools are pushed out, their legs leave faint marks on the floor, in the pixels of the burnout next door
   (Vadim, 28.12.). They run from where a leg stood to where it is now, denser towards its end, and wear off once the stools are back. */
(() => {
 const B = window.builds?.find(b => b.svg.dataset.draw === 'table'); if (!B) return; const svg = B.svg;
 // mm of the bench (tools/scenes_model.py): floor, how far the four legs of a stool stand from its middle, half the width of a mark; [middle x, y, way it moves]
 const LOW = -530, LEG = 145 * .77, HALF = 13, STOOLS = [[-70, -420, -55], [-310, 165, -55], [280, -175, 55], [280, 175, 55]], C = .866, B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
 const legs = STOOLS.flatMap(([x, y, d]) => [[LEG, 0], [0, LEG], [-LEG, 0], [0, -LEG]].map(([a, b]) => [x + a, y + b, d]));
 const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('class', 'rubber drag'); svg.insertBefore(path, svg.querySelector('g'));
 let far = 1, wear = 0, raf = 0, last = 0, said = '';
 const draw = () => {
  const vb = svg.viewBox.baseVal, u = vb.width / svg.clientWidth, c = 2 * u, key = far > 1.01 && wear > 0 ? [Math.round(far * 60), Math.ceil(wear * 24), vb.x, vb.y, u].join() : ''; if (key === said) return; said = key; let out = '';
  if (key) for (const [x, y, d] of legs) {
   const a = x + d, b = x + d * far, lo = Math.min(a, b), hi = Math.max(a, b), pts = [[lo, y - HALF], [hi, y - HALF], [lo, y + HALF], [hi, y + HALF]].map(([X, Y]) => [(C * (Y - X) * 10 - vb.x) / c, (((X + Y) / 2 - LOW) * 10 - vb.y) / c]);
   for (let j = Math.floor(Math.min(...pts.map(p => p[1]))); j <= Math.max(...pts.map(p => p[1])); j++) for (let i = Math.floor(Math.min(...pts.map(p => p[0]))); i <= Math.max(...pts.map(p => p[0])); i++) {
    const m = (vb.x + (i + .5) * c) / C / 10, p = 2 * ((vb.y + (j + .5) * c) / 10 + LOW), X = (p - m) / 2, Y = (p + m) / 2; if (Math.abs(Y - y) > HALF || X < lo || X > hi) continue;
    if ((.3 + 1.0 * Math.abs(X - a) / 66) * wear > B4[(j & 3) * 4 + (i & 3)]) out += `M${Math.round(vb.x + i * c)} ${Math.round(vb.y + j * c)}h${Math.ceil(c)}v${Math.ceil(c)}h${-Math.ceil(c)}z`; } }
  path.setAttribute('d', out);
 };
 const fade = t => { wear = Math.max(0, wear - Math.min(50, t - (last || t - 16)) / 1000 / 4); last = t; draw(); raf = wear > 0 ? requestAnimationFrame(fade) : (far = 1, last = 0); };
 B.onput = x => { if (x > far || x > 1.05) { cancelAnimationFrame(raf); raf = last = 0; far = Math.max(far, x); wear = 1; draw(); } else if (wear > 0) raf ||= requestAnimationFrame(fade); };
})();
