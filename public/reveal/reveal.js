(() => {
  const poster = document.querySelector(".poster");
  const layer = poster.querySelector(".drawing");
  const toggle = poster.querySelector(".xray");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const mirror = window.createSparkMirror?.(poster, reduced);
  const supportsPath = CSS.supports("clip-path", 'path("M0 0L1 0L1 1Z")');
  // The motto reveal rewrites the intro under the lens. The real paragraph
  // stays where it is for screen readers and is only clipped away in the lens.
  const intro = poster.querySelector(".intro p");
  const motto = intro && layer.querySelector(".motto");
  const page = "M-99999 -99999H99999V99999H-99999Z";
  if (motto) motto.hidden = !CSS.supports("clip-path", `path(evenodd, "${page}")`);
  // The rest of the homepage takes the same lens (PageLens.astro): the grid
  // behind the paper and the X-ray layers over things with more behind them.
  const pageLayers = [...document.querySelectorAll(".lens-field, .xr")];
  const ground = poster.closest("main") || poster;
  const lit = new Set();
  let locked = false;
  let active = false;
  let pointer = "";
  let frame = 0;
  let last = 0;
  let radius = 0;
  // Lens position in window coordinates, so it stays under a still pointer
  // while the page scrolls. Each layer gets the outline in its own coordinates.
  let x = 0, y = 0, targetX = 0, targetY = 0;
  let tailX = 0, tailY = 0;
  let introX = 0, introY = 0;
  let shown = "";

  // A soft trailing edge stretches into the wake of a fast pointer.
  // Quadratic segments keep the boundary smooth, even at full-screen scale.
  // The outline and the flick drops come back apart, moved by -ox, -oy, so
  // the intro can take the same lens in its own coordinates.
  function pool(r, size, ox = 0, oy = 0) {
    const dx = tailX - x, dy = tailY - y;
    const distance = Math.hypot(dx, dy);
    const stretch = Math.min(distance, r * 1.15);
    const angle = Math.atan2(dy, dx);
    const phase = (x + y) / size;
    const points = [];
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16;
      const wobble = .065 * Math.sin(3 * a + phase) + .043 * Math.cos(5 * a - phase);
      const wake = Math.max(0, Math.cos(a - angle)) ** 6;
      const length = r * (1 + wobble) + stretch * wake;
      points.push([x + length * Math.cos(a), y + length * Math.sin(a)]);
    }
    // A moved copy rounds like the original before it moves, so the edges agree.
    const at = (v, o) => o ? +v.toFixed(1) - o : v.toFixed(1);
    const mid = ([ax, ay], [bx, by]) => at((ax + bx) / 2, ox) + " " + at((ay + by) / 2, oy);
    let edge = "M" + mid(points[31], points[0]);
    points.forEach(([px, py], i) => {
      edge += "Q" + at(px, ox) + " " + at(py, oy) + " " + mid(points[i], points[(i + 1) % 32]);
    });
    edge += "Z";
    // Two small drops peel away on a flick and melt back into the lens.
    let drops = "";
    const speed = Math.min(1, distance / size);
    if (speed > .24 && !locked) {
      for (const [gap, offset, scale] of [[1.77, .62, .16], [2.13, -.44, .075]]) {
        const a = angle + offset * speed;
        const d = r * gap * speed;
        const cx = x + d * Math.cos(a), cy = y + d * Math.sin(a);
        const s = r * scale * speed;
        drops += `M${cx - s - ox} ${cy - oy}a${s} ${s} 0 1 1 ${2*s} 0a${s} ${s} 0 1 1 ${-2*s} 0Z`;
      }
    }
    return { edge, drops };
  }

  // Show the drawing through "" (closed), "none" (pinned open) or a lens of
  // the given size. Without a view, the last one is drawn again, for example
  // after the intro moved or the reveal changed.
  // The lens as a clip-path for something whose box starts at (left, top).
  function outline(view, left, top) {
    if (!supportsPath) return `circle(${radius}px at ${x - left}px ${y - top}px)`;
    const shape = pool(radius, view, left, top);
    return 'path("' + shape.edge + shape.drops + '")';
  }

  function clip(view = shown) {
    shown = view;
    const swap = motto && !motto.hidden && poster.dataset.reveal === "motto";
    const rect = poster.getBoundingClientRect();
    let lens = "", drops = "";
    if (typeof view === "string") {
      layer.style.clipPath = view;
      if (view) lens = "inset(50%)";
      // "" hands the page layers back to their CSS (hidden), "none" shows them all.
      for (const l of pageLayers) l.style.clipPath = view;
      lit.clear();
    } else {
      layer.style.clipPath = outline(view, rect.left, rect.top);
      if (swap && supportsPath) {
        // The paragraph keeps everything but the lens, its inner box everything
        // but the drops. A drop can overlap the lens, and one even-odd path
        // would show the paragraph again where it does.
        const own = pool(radius, view, rect.left + introX, rect.top + introY);
        lens = `path(evenodd, "${page}${own.edge}")`;
        if (own.drops) drops = `path(evenodd, "${page}${own.drops}")`;
      }
      // Only layers the lens (with its wake and drops) can reach are clipped.
      const reach = radius * 2.5;
      for (const l of pageLayers) {
        const b = l.getBoundingClientRect();
        if (x + reach > b.left && x - reach < b.right && y + reach > b.top && y - reach < b.bottom) {
          l.style.clipPath = outline(view, b.left, b.top);
          lit.add(l);
        } else if (lit.delete(l)) l.style.clipPath = "";
      }
    }
    if (motto) {
      intro.style.clipPath = swap ? lens : "";
      intro.firstElementChild.style.clipPath = swap ? drops : "";
    }
  }

  // Pin the motto onto the real paragraph. The inverse clip shares the offset.
  function place() {
    const outer = poster.getBoundingClientRect(), box = intro.getBoundingClientRect();
    introX = box.left - outer.left;
    introY = box.top - outer.top;
    motto.style.left = introX + "px";
    motto.style.top = introY + "px";
    clip();
  }

  function draw(time) {
    frame = 0;
    const dt = Math.max(0, Math.min(time - last, 50));
    last = time;
    const rect = poster.getBoundingClientRect();
    const size = Math.min(rect.width * .29, rect.height * .21);
    // X-ray mode opens the whole page, so the circle has to cover the window.
    const cover = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 1.14;
    const goal = locked ? cover * 1.18 : active ? size : 0;
    const ease = (n, to, ms) => Math.abs(n - to) < .25 ? to : to + (n - to) * Math.exp(-dt / ms);
    x = mirror?.enabled && active ? targetX : ease(x, targetX, 42);
    y = mirror?.enabled && active ? targetY : ease(y, targetY, 42);
    tailX = ease(tailX, x, 145);
    tailY = ease(tailY, y, 145);
    radius = ease(radius, goal, locked ? 170 : 83);

    if ((locked && radius >= cover) || (!locked && !active && radius === 0)) {
      poster.classList.remove("exploring");
      mirror?.layers(!locked, locked);
      clip(locked ? "none" : "");
      return;
    }
    // The poster only works (WebGL board, trace signals) while the lens is on it.
    const onPoster = y - radius * 2.5 < rect.bottom && y + radius * 2.5 > rect.top;
    poster.classList.toggle("exploring", active && onPoster);
    mirror?.layers(true, locked || onPoster);
    clip(size);
    if (radius !== goal || tailX !== targetX || tailY !== targetY || x !== targetX || y !== targetY) {
      frame = requestAnimationFrame(draw);
    }
  }

  function update() {
    if (reduced.matches || document.hidden) {
      poster.classList.remove("exploring");
      cancelAnimationFrame(frame);
      frame = radius = 0;
      mirror?.layers(!locked, locked);
      clip(locked ? "none" : "");
    } else if (!frame) {
      last = performance.now() - 16;
      frame = requestAnimationFrame(draw);
    }
  }

  function hideLens() {
    if (!active) return;
    active = false;
    update();
  }

  function leave() {
    mirror?.aim(0, 0);
    hideLens();
  }

  // One lens for the whole page: a mouse opens it anywhere. Touch inspects
  // the poster only, so the rest of the page just scrolls.
  function aim(event) {
    if (reduced.matches) return;
    pointer = event.pointerType;
    if (!(pointer === "mouse" ? ground : poster).contains(event.target)) return leave();
    const rect = poster.getBoundingClientRect();
    mirror?.aim(2 * (event.clientX - rect.left) / rect.width - 1, 2 * (event.clientY - rect.top) / rect.height - 1);
    if (locked) return;
    targetX = event.clientX;
    targetY = event.clientY;
    if (!radius) {
      x = tailX = targetX;
      y = tailY = targetY;
    }
    active = true;
    update();
  }

  function setLocked(on) {
    active = false;
    locked = on;
    toggle.setAttribute("aria-pressed", String(on));
    if (on && !radius) {
      const rect = poster.getBoundingClientRect();
      targetX = x = tailX = rect.left + rect.width / 2;
      targetY = y = tailY = rect.top + rect.height * .58;
    }
    update();
  }

  // Touch stays scrollable. A horizontal drag inspects, the switch pins either view.
  document.addEventListener("pointermove", aim, { passive: true });
  poster.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch") aim(event);
  });
  poster.addEventListener("pointerup", (event) => {
    if (event.pointerType !== "mouse") leave();
  });
  document.documentElement.addEventListener("pointerleave", leave);
  poster.addEventListener("pointercancel", leave);
  // A mouse lens stays put while the page scrolls under it; a touch lens closes.
  window.addEventListener("scroll", () => {
    if (pointer !== "mouse") leave();
    else if (radius && !locked) update();
  }, { passive: true });
  window.addEventListener("blur", leave);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      active = false;
      update();
    }
  });
  window.addEventListener("resize", () => setLocked(locked));
  reduced.addEventListener("change", () => setLocked(locked));
  toggle.addEventListener("click", () => setLocked(!locked));

  if (motto) {
    const watch = new ResizeObserver(place);
    watch.observe(poster);
    watch.observe(intro.parentElement);
  }

  const pickers = poster.querySelector(".pickers");
  const finish = pickers.querySelector(".finish-picker select");
  const reveal = pickers.querySelector(".reveal-picker select");
  const front = poster.querySelector("img.device");
  const board = layer.querySelector("img");
  const boardPicker = pickers.querySelector(".board-picker select");
  const boards = {
    mix: "/reveal/board.webp",
    production: "/reveal/board-production.webp",
    macro: "/reveal/board-macro.webp",
  };

  function bindSelection(select, key, apply) {
    try {
      const saved = localStorage.getItem(key);
      if ([...select.options].some(option => option.value === saved)) select.value = saved;
    } catch { /* Storage is optional. */ }
    apply();
    select.addEventListener("change", () => {
      apply();
      try { localStorage.setItem(key, select.value); } catch { /* No persistence. */ }
    });
  }

  bindSelection(boardPicker, "spark.board", () => {
    const src = boards[boardPicker.value];
    if (board.getAttribute("src") !== src) board.src = src;
    mirror?.setBoard(board.src);
  });
  bindSelection(finish, "spark.starFinish", () => {
    const src = "/reveal/stars/" + finish.value + ".webp";
    if (front.getAttribute("src") !== src) front.src = src;
    mirror?.select(finish.value === "mirror");
    if (locked || active) setLocked(false);
  });
  bindSelection(reveal, "spark.reveal", () => {
    poster.dataset.reveal = reveal.value;
    clip();
  });
  pickers.hidden = false;
  document.addEventListener("pointerdown", event => {
    if (!pickers.contains(event.target)) pickers.open = false;
  });
  pickers.addEventListener("focusout", event => {
    if (event.relatedTarget && !pickers.contains(event.relatedTarget)) pickers.open = false;
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      if (pickers.open) {
        pickers.open = false;
        pickers.querySelector("summary").focus();
      } else setLocked(false);
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
    if (event.target.matches("input, select, textarea, [contenteditable]") || !/^[1-8]$/.test(event.key)) return;
    if (poster.getBoundingClientRect().bottom <= 0) return;
    finish.selectedIndex = Number(event.key) - 1;
    finish.dispatchEvent(new Event("change"));
  });

  // Keep the normal artwork available if the optional second layer fails.
  board.decode().then(() => {
    toggle.hidden = false;
    pickers.querySelector(".reveal-picker").hidden = false;
  }).catch(() => { layer.hidden = true; });
})();
