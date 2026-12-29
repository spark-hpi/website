/* The game in a window on a page: <div class="kart" data-src="/kart/"> with a .bar (.size) and a .view (img, .play).
   Until play is pressed there is only one small picture. On a phone play goes straight to full screen and closing takes the game out again. */
document.querySelectorAll('.kart').forEach(box => {
 const view = box.querySelector('.view'), size = box.querySelector('.size'), play = box.querySelector('.play'), phone = matchMedia('(hover: none) and (pointer: coarse)'), root = document.documentElement; let game = null, wants = false, was = false;
 const tell = m => game?.contentWindow?.postMessage(m, location.origin), real = () => (document.fullscreenElement || document.webkitFullscreenElement) === box, isFull = () => real() || box.classList.contains('fill');
 const show = () => { const f = isFull(); box.classList.toggle('full', f); root.classList.toggle('kart-open', box.classList.contains('fill')); tell({ full: f }); };
 const open = () => { if (game) return; game = Object.assign(document.createElement('iframe'), { src: box.dataset.src, title: 'Spux Kart, a racing game', allow: 'fullscreen; autoplay; accelerometer; gyroscope; magnetometer; screen-wake-lock' }); game.onload = () => game?.contentWindow.focus(); view.append(game); play.hidden = true; };
 const close = () => { game?.remove(); game = null; play.hidden = false; play.focus({ preventScroll: true }); };
 const fill = () => { box.classList.add('fill'); show(); };
 async function grow() {
  open(); wants = true; const ask = box.requestFullscreen || box.webkitRequestFullscreen;
  if (!ask) return fill(); try { await ask.call(box, { navigationUI: 'hide' }); } catch { if (wants) fill(); return; }
  if (phone.matches) screen.orientation?.lock?.('landscape').catch(() => {}); }
 function shrink() { wants = false; if (real()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else { box.classList.remove('fill'); show(); if (phone.matches) close(); } }
 for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, () => { show(); if (real()) was = true; else if (was) { was = wants = false; if (phone.matches) close(); } });
 play.onclick = () => phone.matches ? grow() : open(); size.onclick = () => isFull() ? shrink() : grow();
 addEventListener('message', e => { if (!game || e.source !== game.contentWindow || e.origin !== location.origin) return; if (e.data.kart === 'size') isFull() ? shrink() : grow(); if (e.data.kart === 'ready') show(); });
 // scrolled out of sight it rests
 new IntersectionObserver(([e]) => tell({ away: !e.isIntersecting })).observe(view);
});
