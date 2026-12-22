// "The maker club", routed as copper traces on the drawing layer. The geometry
// is rebuilt in poster pixels whenever the poster resizes, so every bend sits
// on a subdivision of the 24px blueprint grid drawn by `.drawing`.
(() => {
  const poster = document.querySelector(".poster");
  const svg = poster?.querySelector(".slogan");
  const box = poster?.querySelector(".word");
  if (!svg || !box) return;

  const NS = "http://www.w3.org/2000/svg";
  const GRID = 24;
  const SPLITS = [["THE MAKER CLUB"], ["THE MAKER", "CLUB"], ["THE", "MAKER", "CLUB"]];

  // Polylines in cells: w width, h cap height, c chamfer, m middle line.
  // Like real routing, every bend is a 45° mitre and never a right angle.
  function glyph(ch, w, h, c, m) {
    const arm = (y, dir) => {
      // From the stem at height m, run 45° to the side, then square off.
      const room = dir < 0 ? y : h - y, d = Math.min(w, room);
      const p = [[0, y], [d, y + dir * d]];
      if (d < w) p.push([w, y + dir * d]);
      else if (d < room) p.push([w, dir < 0 ? 0 : h]);
      return p;
    };
    switch (ch) {
      case "T": return [[[0, 0], [w, 0]], [[w / 2, 0], [w / 2, h]]];
      case "H": return [[[0, 0], [0, h]], [[0, m], [w, m]], [[w, 0], [w, h]]];
      case "E": return [[[w, 0], [c, 0], [0, c], [0, h - c], [c, h], [w, h]], [[0, m], [w - 1, m]]];
      case "M": return [[[0, h], [0, 0], [w / 2, w / 2], [w, 0], [w, h]]];
      case "A": return [[[0, h], [0, c], [c, 0], [w - c, 0], [w, c], [w, h]], [[0, m], [w, m]]];
      case "K": return [[[0, 0], [0, h]], arm(m, -1), arm(m, 1)];
      case "R": {
        const a = Math.max(1, Math.floor(w * .4));
        return [
          [[0, h], [0, 0], [w - c, 0], [w, c], [w, m - c], [w - c, m], [0, m]],
          [[a, m], [w, m + w - a], [w, h]],
        ];
      }
      case "C": return [[[w, 0], [c, 0], [0, c], [0, h - c], [c, h], [w, h]]];
      case "L": return [[[0, 0], [0, h - c], [c, h], [w, h]]];
      case "U": return [[[0, 0], [0, h - c], [c, h], [w - c, h], [w, h - c], [w, 0]]];
      case "B": {
        const u = w - 1;
        return [
          [[0, h], [0, 0], [u - c, 0], [u, c], [u, m - c], [u - c, m], [0, m]],
          [[u - c, m], [w - c, m], [w, m + c], [w, h - c], [w - c, h], [0, h]],
        ];
      }
    }
    return [];
  }

  const advance = (ch, w) => ch === "M" ? w + 2 : w;

  function measure(line, w, gap, space) {
    let x = 0;
    const letters = [];
    for (const ch of line) {
      if (ch === " ") { x += space; continue; }
      letters.push({ ch, x });
      x += advance(ch, w) + gap;
    }
    return { letters, width: x - gap };
  }

  // Pick the split and letter size that give the tallest legible lettering.
  // One line stays in the top of the wordmark box, clear of the star's tips.
  function fit(width, height, cell) {
    const cols = Math.floor(width / cell), rows = Math.floor(height / cell);
    let best = null;
    for (const lines of SPLITS) {
      for (let w = 9; w >= 2; w--) {
        const gap = cell === 6 && w <= 3 ? 1 : Math.max(1, Math.round(w * .55));
        const space = Math.max(2, Math.round(w * .7));
        const sets = lines.map(line => measure(line, w, gap, space));
        if (Math.max(...sets.map(s => s.width)) > cols) continue;
        const lead = Math.max(1, Math.round(w * .3));
        const room = lines.length === 1 ? Math.floor(rows * .56) : rows;
        const h = Math.min(Math.floor((room - lead * (lines.length - 1)) / lines.length), Math.round(w * 2.8));
        if (h < Math.max(4, Math.ceil(w * 1.8))) continue;
        const score = h - lines.length * .5;
        if (!best || score > best.score) best = { lines, sets, w, h, gap, lead, score };
        // On phones, keep the second line clear of the star's upper tips.
        if (width < 700 && lines.length === 1) return best;
        break;
      }
    }
    return best;
  }

  // A free end gets a pad. An end that lands on another stroke is a junction.
  function onSegment([px, py], [ax, ay], [bx, by]) {
    const cross = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
    if (Math.abs(cross) > 1e-6) return false;
    return px >= Math.min(ax, bx) - 1e-6 && px <= Math.max(ax, bx) + 1e-6 &&
      py >= Math.min(ay, by) - 1e-6 && py <= Math.max(ay, by) + 1e-6;
  }
  function freeEnds(strokes) {
    const ends = [];
    strokes.forEach((stroke, i) => {
      for (const [point, skip] of [[stroke[0], 0], [stroke.at(-1), stroke.length - 2]]) {
        const touches = strokes.some((other, j) => other.some((a, k) => {
          const b = other[k + 1];
          return b && !(j === i && k === skip) && onSegment(point, a, b);
        }));
        if (!touches) ends.push(point);
      }
    });
    return ends;
  }

  const make = (name, attributes = {}) => {
    const node = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  };

  let built = "";
  function build() {
    const frame = poster.getBoundingClientRect();
    const rect = box.getBoundingClientRect();
    if (!frame.width || !rect.width) return;
    const key = [frame.width, frame.height, rect.left, rect.top, rect.width, rect.height].join();
    if (key === built) return;
    built = key;

    // The tightest one-line drawing needs 41 cells. Halve the step on
    // narrow screens so the traces still fit at a 320px viewport.
    const CELL = rect.width < 41 * 12 ? 6 : 12;
    const plan = fit(rect.width, rect.height, CELL);
    svg.replaceChildren();
    svg.setAttribute("viewBox", `0 0 ${frame.width} ${frame.height}`);
    if (!plan) return;

    const { lines, sets, w, h, gap, lead } = plan;
    const c = Math.max(1, Math.round(w * .3));
    const m = Math.round(h * .46);
    const cap = h * CELL;
    const stroke = Math.max(3, Math.min(22, cap * .09));
    const blockWidth = Math.max(...sets.map(s => s.width)) * CELL;
    // Snap the origin to the visible grid lines; their 1px rule starts at 24k.
    const snap = v => Math.round(v / GRID) * GRID + .5;
    const left = snap(rect.left - frame.left + (rect.width - blockWidth) / 2);
    const top = snap(rect.top - frame.top);
    // One packet per trace at a time, at a steady speed, with a short rest.
    const pulse = Math.max(14, cap * .2), speed = Math.max(220, cap * 2.9);
    svg.style.setProperty("--p", pulse.toFixed(1) + "px");

    const groups = {};
    // A packet is three dashes sharing one head: glow, fading streak, core.
    for (const [name, width] of [["shadow", stroke], ["traces", stroke], ["halos", stroke * 1.8], ["tails", stroke * .5], ["pulses", stroke * .5], ["pads", 0]]) {
      groups[name] = svg.appendChild(make("g", { class: name, ...(width ? { "stroke-width": width.toFixed(2) } : {}) }));
    }

    sets.forEach((set, row) => {
      const y0 = top + row * (h + lead) * CELL;
      for (const { ch, x } of set.letters) {
        const strokes = glyph(ch, advance(ch, w), h, c, m);
        const px = ([gx, gy]) => [left + (x + gx) * CELL, y0 + gy * CELL];
        for (const points of strokes) {
          const [sx] = px(points[0]);
          // Sweep the signal left to right, one line after the other.
          const order = ((sx - left) / Math.max(1, blockWidth)) * .82 + row * .18 / lines.length;
          const d = points.map((p, i) => (i ? "L" : "M") + px(p).map(v => v.toFixed(1)).join(" ")).join("");
          const style = `--d:${order.toFixed(3)}`;
          let length = 0;
          points.forEach((p, i) => { if (i) length += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) * CELL; });
          const rest = length + cap * .9;
          const signal = `${style};--g:${rest.toFixed(1)}px;--t:${((pulse + rest) / speed).toFixed(3)}s`;
          for (const name of ["shadow", "traces"]) groups[name].append(make("path", { d, pathLength: 1, style }));
          for (const name of ["halos", "tails", "pulses"]) groups[name].append(make("path", { d, style: signal }));
        }
        for (const end of freeEnds(strokes)) {
          const [cx, cy] = px(end);
          const order = ((cx - left) / Math.max(1, blockWidth)) * .82 + row * .18 / lines.length;
          const pad = make("g", { style: `--d:${order.toFixed(3)}` });
          pad.append(
            make("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: (stroke * .88).toFixed(2) }),
            make("circle", { class: "drill", cx: cx.toFixed(1), cy: cy.toFixed(1), r: (stroke * .34).toFixed(2) }),
          );
          groups.pads.append(pad);
        }
      }
    });
  }

  let pending = 0;
  const schedule = () => {
    if (!pending) pending = requestAnimationFrame(() => { pending = 0; build(); });
  };
  new ResizeObserver(schedule).observe(poster);
  window.addEventListener("resize", schedule);
  build();
})();
