/* Every value of the drawing, in one place. Changed values live in the address (#{"draw":2}). */
window.PARAMS = [
 // key, label, min (or list of choices), max, step, start, unit, group
 ['sig', 'Signals', ['White', 'Pale gold', 'Gold', 'Amber', 'Copper', 'Coral', 'Own'], 0, 0, 'Pale gold', '', 'Colour of the waves'],
 ['sigA', 'Own: head', 0, 0, 0, '#ffe3a3', ''],
 ['sigB', 'Own: tail', 0, 0, 0, '#c9a25a', ''],
 ['inkAt', 'Starts at', 0, 5, .1, 0.1, 's', 'Hero comes in'],
 ['ink', 'Left to right', .4, 6, .1, 1.4, 's'],
 ['cell', 'Pixel size', 2, 24, 1, 6, 'px', 'Dither'],
 ['pattern', 'Pattern', ['Bayer 4', 'Bayer 2', 'Bayer 8', 'Dots', 'Lines', 'Sparks', 'Grain'], 0, 0, 'Bayer 4', ''],
 ['steps', 'Steps in the edge', 2, 16, 1, 16, ''],
 ['band', 'Width of the edge', 2, 100, 1, 38, '%'],
 ['angle', 'Direction', 0, 345, 15, 0, '°'],
 ['shape', 'Shape of the edge', ['Straight', 'Curved', 'Wave', 'From the Spark', 'To the Spark'], 0, 0, 'Straight', ''],
 ['rough', 'Rough edge', 0, 100, 1, 34, '%'],
 ['lead', 'First colour runs ahead', 0, 80, 1, 30, '%'],
 ['glide', 'Speed', ['Fast, then slow', 'Even', 'Soft at both ends', 'Slow, then fast'], 0, 0, 'Fast, then slow', ''],
 ['mnCell', 'Cell size', 3, 10, 1, 4, 'px', 'Photos load in steps'],
 ['mnTime', 'Reveal', .6, 5, .1, 1.2, 's'],
 ['mnStagger', 'One after another', 0, 1, .05, .6, ''],
 ['size', 'Big Spark: size', 80, 260, 1, 142, '%', 'Big Spark'],
 ['wave', 'Signal speed', 40, 300, 10, 130, ''],
 ['idle', 'Signals by themselves', ['Rare', 'Off'], 0, 0, 'Rare', ''],
 ['x', 'Left / right', 50, 120, .5, 94.5, '%'],
 ['y', 'Up / down', -20, 60, .5, 7, '%'],
 ['puddle', 'Puddle size', 30, 300, 5, 90, 'px', 'Puddle under the cursor'],
 ['lag', 'Inertia', 0, 100, 5, 40, '%'],
 ['spread', 'Letters open up', .2, 3, .05, .6, 's'],
 ['pDraw', 'Draw lines', .3, 6, .1, 1.4, 's', 'Project drawings'],
 ['open', 'Taking apart: speed', 30, 150, 5, 65, '%'],
 ['ease', 'Easing of the lines', 0, 1, .05, .35, ''],
 ['pStagger', 'Part after part', 0, 1, .05, 0.45, ''],
 ['tint', 'Colour dithers in', .1, 2, .05, .9, 's'],
 ['mDraw', 'Map: draw', .2, 4, .05, .45, 's'],
 ['search', 'Map: route search', .2, 8, .05, .7, 's'],
 ['mCell', 'Map: pixel size', 2, 6, 1, 2, 'px'],
 ['sGo', 'Moves with scrolling', 0, 150, 5, 70, '%', 'Dither light'],
 ['sMid', 'Middle blue', 0, 0, 0, '#25458c', ''],
 ['sRun', 'Photo strip runs by itself', 0, 120, 5, 30, 'px/s'],
 ['sWide', 'Reach behind the photos', 30, 200, 5, 105, '%'],
 ['gTall', 'Height of the borders', 30, 100, 5, 100, '%'],
 ['boom', 'Time until they explode', 2, 10, .5, 3.5, 's', 'Burnout'],
 ['smoke', 'Amount of smoke', 20, 250, 10, 100, '%'],
 ['smokePx', 'Smoke pixel size', 2, 10, 1, 4, 'px'],
 ['blue', 'Light blue', 0, 0, 0, '#85b3ff', '', 'Colour'],
 ['bg', 'Dark blue', 0, 0, 0, '#0c1327', ''],
];
// A browser or an extension may refuse to hand out the pixels of a canvas. Everything here copes with wrong pixels (DITHER.reads, ground.sees), so it gets empty ones instead of an error
try { document.createElement('canvas').getContext('2d').getImageData(0, 0, 1, 1); } catch { CanvasRenderingContext2D.prototype.getImageData = (x, y, w, h) => new ImageData(w, h); }
window.V = Object.fromEntries(PARAMS.map(p => [p[0], p[5]]));
window.START = {...V};
// only known keys with sensible values get in from the address
window.sane = v => Object.fromEntries(PARAMS.filter(([k, , a, b, , d]) => v && k in v && (Array.isArray(a) ? a.includes(v[k]) : typeof d === 'string' ? /^#[0-9a-f]{6}$/i.test(v[k]) : typeof v[k] === 'number' && v[k] >= a && v[k] <= b)).map(([k]) => [k, v[k]]));
try { Object.assign(V, sane(JSON.parse(decodeURIComponent(location.hash.slice(1))))); } catch {}
// a picture that never arrives holds nobody up: whatever waits for it goes on after a few seconds
window.soon = (p, s = 4) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise(f => setTimeout(f, s * 1000))]);
// steady pen like masswerk.at at 0, soft start and long roll-out at 1
window.pen = (t, a, d) => { const u = Math.max(0, Math.min(1, (t - a) / d)), s = u < .5 ? 8 * u ** 4 : 1 - (-2 * u + 2) ** 4 / 2; return u + (s - u) * V.ease; };
