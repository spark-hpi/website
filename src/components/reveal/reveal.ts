/**
 * reveal.ts — the poster's behaviour: the window in the star, the lens that
 * follows a mouse, and opening the whole poster into its blueprint.
 *
 * Everything is one shape on the blueprint grid (trace-lens.ts). On the poster
 * it clips the drawing layer (and cuts the claim out where the motto shows);
 * on the rest of the page it clips the grid behind the paper (PageLens.astro),
 * under all content, so the lens never covers anything there is to read.
 *
 * Mouse: the lens follows, a click on the star opens it. Touch: a tap on the
 * star opens it, a sideways drag looks around. Keyboard: the "Look inside"
 * button, Escape closes. Reduced motion: no following, opening is immediate.
 */
import { CELL, LensField, octagon, onGrid, toPath, type Lens, type Point } from "./trace-lens";

interface Mirror {
  readonly enabled: boolean;
  select(on: boolean): void;
  setBoard(source: string): void;
  layers(front: boolean, back: boolean): void;
  aim(x: number, y: number): void;
}
declare global {
  interface Window {
    createSparkMirror?: (poster: Element, reduced: MediaQueryList) => Mirror;
  }
}

/** The window's place in the star, as shares of the star's size from its centre. */
const WINDOW = { x: 0.13, y: 0.12, r: 0.2 };
const OPEN_MS = 720;

const poster = document.querySelector<HTMLElement>(".poster");
if (poster && CSS.supports("clip-path", 'path("M0 0L1 0L1 1Z")')) start(poster);

function start(poster: HTMLElement) {
  const find = <T extends Element>(selector: string) => poster.querySelector<T>(selector)!;
  const ground = poster.closest<HTMLElement>("main")!;
  const field = ground.querySelector<HTMLElement>(".lens-field");
  const drawing = find<HTMLElement>(".drawing");
  const line = find<SVGPathElement>(".lens-line path");
  const fieldLine = ground.querySelector<SVGPathElement>(".lens-field + .lens-line path");
  const star = find<HTMLImageElement>("img.device");
  const board = drawing.querySelector<HTMLImageElement>("img.device")!;
  const claim = find<HTMLElement>(".claim");
  const motto = find<HTMLElement>(".motto");
  const button = find<HTMLButtonElement>(".look");
  const leader = find<SVGSVGElement>(".leader");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const mirror = window.createSparkMirror?.(poster, reduced);

  const onPoster = new LensField();
  const onPage = new LensField();
  // All positions are in px from the corner of <main>, which is also the
  // corner of the poster and of every grid.
  let star0: Lens = { x: 0, y: 0, r: 0 }; // centre and size of the star
  let hole: Lens = { x: 0, y: 0, r: 0 }; // the window in it
  let full = 0; // the lens radius that covers the poster
  let claimAt: Point = [0, 0];
  let pointer: { x: number; y: number } | null = null; // in window px
  let radius = 0; // of the lens under the pointer
  let last = { x: 0, y: 0 }; // where that lens was, for when the pointer is gone
  let along: "x" | "y" = "x"; // the axis it moves on
  let open = false;
  let opened = 0; // 0 closed … 1 open
  let frame = 0;
  let time = 0;

  const smooth = (t: number) => t * t * (3 - 2 * t);
  const lensSize = () => Math.min(132, Math.max(84, innerWidth * 0.085));

  function lenses(): { poster: Lens[]; page: Lens[] } {
    const window = { ...hole, r: hole.r + (full - hole.r) * smooth(opened) };
    if (radius < 1) return { poster: [window], page: [] };
    const box = ground.getBoundingClientRect();
    if (pointer) {
      const dx = Math.abs(pointer.x - last.x), dy = Math.abs(pointer.y - last.y);
      if (Math.max(dx, dy) > 2) along = dx > dy ? "x" : "y";
      last = pointer;
    }
    const lens = { x: last.x - box.left, y: last.y - box.top, r: radius };
    return { poster: [window, lens], page: [lens] };
  }

  function paint() {
    const isOpen = opened === 1;
    const swaps = poster.dataset.reveal === "motto";
    const loops = isOpen ? [] : onPoster.outline();
    const shape = toPath(loops);
    drawing.style.clipPath = isOpen ? "none" : `path("${shape}")`;
    line.setAttribute("d", shape);
    // The claim keeps everything but the lens, where the motto reads instead.
    const everything = "M-9999 -9999H9999V9999H-9999Z";
    claim.style.clipPath = !swaps ? "" : isOpen ? "inset(50%)" : `path(evenodd, "${everything}${toPath(loops, ...claimAt)}")`;
    if (field && fieldLine) {
      const under = toPath(onPage.outline());
      field.style.clipPath = under ? `path("${under}")` : "";
      fieldLine.setAttribute("d", under);
    }
    mirror?.layers(!isOpen, true);
  }

  function draw(now: number) {
    frame = 0;
    const dt = Math.max(1, Math.min(now - time, 50));
    time = now;
    const goal = pointer ? lensSize() : 0;
    radius = Math.abs(radius - goal) < 0.5 ? goal : goal + (radius - goal) * Math.exp(-dt / 70);
    opened = Math.min(1, Math.max(0, opened + (open ? dt : -dt) / OPEN_MS));
    const { poster: a, page: b } = lenses();
    const lanes = opened % 1 ? undefined : along;
    const moving = [onPoster.step(dt, a, lanes), onPage.step(dt, b, lanes)].some(Boolean);
    paint();
    if (moving || radius !== goal || opened !== +open) wake();
  }

  function wake() {
    if (frame || document.hidden) return;
    if (performance.now() - time > 100) time = performance.now() - 16;
    frame = requestAnimationFrame(draw);
  }

  /** Straight to the end state: first paint, a new layout, reduced motion. */
  function jump() {
    if (reduced.matches) {
      pointer = null;
      radius = 0;
      opened = +open;
    }
    const { poster: a, page: b } = lenses();
    onPoster.settle(a);
    onPage.settle(b);
    paint();
  }

  function layout() {
    const box = poster.getBoundingClientRect(), s = star.getBoundingClientRect(), c = claim.getBoundingClientRect();
    const size = star.offsetWidth;
    star0 = { x: s.left + s.width / 2 - box.left, y: s.top + s.height / 2 - box.top, r: size };
    hole = onGrid({ x: star0.x + size * WINDOW.x, y: star0.y + size * WINDOW.y, r: size * WINDOW.r });
    full = CELL * 2 + Math.max(...[0, box.width].flatMap((x) => [0, box.height].map((y) => octagon(x - hole.x, y - hole.y))));
    onPoster.resize(Math.ceil(box.width / CELL), Math.ceil(box.height / CELL));
    claimAt = [c.left - box.left, c.top - box.top];
    motto.style.left = claimAt[0] + "px";
    motto.style.top = claimAt[1] + "px";
    route(box);
    jump();
  }

  /** The trace from a pad on the window's edge to the button that opens it. */
  function route(box: DOMRect) {
    const window = new LensField();
    window.settle([hole]);
    const edge = window.outline().flat(), to = button.getBoundingClientRect();
    if (!edge.length || !to.width) return;
    const end = { x: to.left - box.left - 12, y: to.top - box.top + to.height / 2 };
    const right = Math.max(...edge.map(([x]) => x)), bottom = Math.max(...edge.map(([, y]) => y));
    // From the window's side if there is room beside it, else from its foot.
    // Either way 45° and level (or straight down), like any other trace.
    const beside = end.x - right > Math.abs(end.y - hole.y);
    const from = beside ? { x: right, y: hole.y } : { x: hole.x, y: bottom };
    const dx = end.x - from.x, dy = end.y - from.y, bend = Math.min(Math.abs(dx), Math.abs(dy));
    const mid = dx > dy ? { x: from.x + bend, y: end.y } : { x: from.x, y: end.y - bend };
    leader.innerHTML = `<path d="M${from.x} ${from.y}L${mid.x} ${mid.y}L${end.x} ${end.y}"/><circle cx="${from.x}" cy="${from.y}" r="8"/>`;
  }

  function setOpen(on: boolean) {
    if (open === on || button.hidden) return;
    open = on;
    poster.classList.toggle("open", on);
    // The button says what the next press does.
    const text = button.textContent!;
    button.textContent = button.dataset.open!;
    button.dataset.open = text;
    if (reduced.matches) jump();
    else wake();
  }

  function overStar(event: MouseEvent) {
    if ((event.target as Element).closest("a, button, details")) return false;
    const box = poster.getBoundingClientRect();
    return Math.hypot(event.clientX - box.left - star0.x, event.clientY - box.top - star0.y) < star0.r * 0.4;
  }

  function leave() {
    if (!pointer) return;
    pointer = null;
    mirror?.aim(0, 0);
    poster.classList.remove("exploring", "on-star");
    if (!reduced.matches) wake();
  }

  function aim(event: PointerEvent) {
    if (reduced.matches || !ground.contains(event.target as Node)) return leave();
    pointer = { x: event.clientX, y: event.clientY };
    const box = poster.getBoundingClientRect();
    const near = box.bottom > 0;
    poster.classList.toggle("exploring", near && poster.contains(event.target as Node));
    poster.classList.toggle("on-star", near && overStar(event));
    // The chrome turns toward the pointer, but only while it can be seen.
    if (near) mirror?.aim((2 * (event.clientX - box.left)) / box.width - 1, (2 * (event.clientY - box.top)) / box.height - 1);
    wake();
  }

  document.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse" || pointer) aim(event);
  }, { passive: true });
  // Touch looks around only from the star, so the page scrolls as usual.
  poster.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" && overStar(event)) aim(event);
  });
  for (const type of ["pointerup", "pointercancel"] as const) {
    document.addEventListener(type, (event) => { if (event.pointerType !== "mouse") leave(); });
  }
  document.documentElement.addEventListener("pointerleave", leave);
  window.addEventListener("blur", leave);
  // The page moves under a still mouse.
  window.addEventListener("scroll", () => { if (pointer) wake(); }, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) leave();
    else jump();
  });

  poster.addEventListener("click", (event) => { if (overStar(event)) setOpen(!open); });
  button.addEventListener("click", () => setOpen(!open));
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") setOpen(false); });

  reduced.addEventListener("change", layout);
  document.fonts.ready.then(layout);
  const resized = new ResizeObserver(layout);
  resized.observe(poster);
  resized.observe(claim.parentElement!);

  studio(poster, { star, board, mirror, repaint: paint, close: () => setOpen(false) });

  // Without a board there is nothing to look inside of: keep the plain star.
  board.decode().then(
    () => { button.hidden = false; layout(); },
    () => { drawing.hidden = true; line.parentElement!.style.display = "none"; },
  );
}

interface Studio {
  star: HTMLImageElement;
  board: HTMLImageElement;
  mirror?: Mirror;
  repaint(): void;
  close(): void;
}

/**
 * The pickers for star finish, board and reveal. Visitors always get the
 * defaults; with ?studio in the address the pickers show, the keys 1–8 choose
 * a finish, and the choices are remembered for the next time.
 */
function studio(poster: HTMLElement, { star, board, mirror, repaint, close }: Studio) {
  const on = new URLSearchParams(location.search).has("studio");
  const pickers = poster.querySelector<HTMLDetailsElement>(".pickers")!;
  const select = (name: string) => pickers.querySelector<HTMLSelectElement>(`.${name}-picker select`)!;
  const finish = select("finish"), boards = select("board"), reveal = select("reveal");
  const files: Record<string, string> = {
    mix: "/reveal/board.webp",
    production: "/reveal/board-production.webp",
    macro: "/reveal/board-macro.webp",
  };

  function bind(picker: HTMLSelectElement, key: string, apply: () => void) {
    if (on) {
      try {
        const saved = localStorage.getItem(key);
        if ([...picker.options].some((option) => option.value === saved)) picker.value = saved!;
      } catch { /* Storage is optional. */ }
    }
    apply();
    picker.addEventListener("change", () => {
      apply();
      try { localStorage.setItem(key, picker.value); } catch { /* Not remembered, then. */ }
    });
  }
  const show = (image: HTMLImageElement, src: string) => { if (image.getAttribute("src") !== src) image.src = src; };

  bind(boards, "spark.board", () => { show(board, files[boards.value]); mirror?.setBoard(board.src); });
  bind(finish, "spark.starFinish", () => {
    show(star, `/reveal/stars/${finish.value}.webp`);
    mirror?.select(finish.value === "mirror");
    close();
  });
  bind(reveal, "spark.reveal", () => { poster.dataset.reveal = reveal.value; repaint(); });
  if (!on) return;

  pickers.hidden = false;
  document.addEventListener("pointerdown", (event) => { if (!pickers.contains(event.target as Node)) pickers.open = false; });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && pickers.open) {
      pickers.open = false;
      pickers.querySelector("summary")!.focus();
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !/^[1-8]$/.test(event.key)) return;
    if ((event.target as Element).matches("input, select, textarea, [contenteditable]")) return;
    finish.selectedIndex = Number(event.key) - 1;
    finish.dispatchEvent(new Event("change"));
  });
}
