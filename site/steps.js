/* A photo in whole cells, for the steps in which photos come in (photo.js, strip.js, pages/pages.js). From the file's bytes createImageBitmap decodes and
   scales beside the page; read from the <img> the same work held a frame for 75 to 200 ms on a slow machine. */
window.steps = {
 // copy with one pixel per cell of S px: the part that object-fit: cover shows in a box of w x h
 async base(im, w, h, S) {
  const f = Math.max(w / im.naturalWidth, h / im.naturalHeight), W = w / f, H = h / f, cols = Math.ceil(w / S), rows = Math.ceil(h / S), crop = [(im.naturalWidth - W) / 2, (im.naturalHeight - H) / 2, W * cols * S / w, H * rows * S / h];
  try { const b = await createImageBitmap(await (await fetch(im.currentSrc || im.src, {cache: 'force-cache'})).blob(), ...crop.map(Math.round), {resizeWidth: cols * 2, resizeHeight: rows * 2, resizeQuality: 'high'}); if (b.width === cols * 2) return DITHER.sprite(b, cols, rows, [0, 0, b.width, b.height]); } catch {}
  return DITHER.sprite(im, cols, rows, crop);
 },
 // the same with cells L times as large, made from that copy
 larger: (c, L) => { const n = Math.ceil(c.width / L), m = Math.ceil(c.height / L); return L === 1 ? c : DITHER.sprite(c, n, m, [0, 0, Math.min(c.width, n * L), Math.min(c.height, m * L)]); }
};
