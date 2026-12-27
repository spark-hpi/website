/**
 * page.js — draws the dashboard and refreshes it every 10 seconds.
 *
 * Much of what it shows was written by attackers. So it never builds HTML from text:
 * everything goes through `el`, which only sets textContent.
 */
const REFRESH = 10_000;
const $ = (selector) => document.querySelector(selector);
const state = { range: "24h", show: "attempts", source: null, report: null };

function make(node, { on = {}, ...attributes }, children) {
  for (const [name, value] of Object.entries(attributes))
    if (value !== undefined && value !== false) node.setAttribute(name, value);
  for (const [name, handler] of Object.entries(on)) node.addEventListener(name, handler);
  node.append(...children.flat().filter((c) => c !== null && c !== undefined));
  return node;
}
const el = (tag, attributes = {}, ...children) =>
  make(document.createElement(tag), attributes, children);
const svg = (tag, attributes = {}, ...children) =>
  make(document.createElementNS("http://www.w3.org/2000/svg", tag), attributes, children);

const number = (n) => Math.round(n).toLocaleString("en-GB");
const small = (n) => (n > 0 && n < 10 ? n.toLocaleString("en-GB", { maximumFractionDigits: 1 }) : number(n));
const short = (n) => new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const percent = (n) => (n === undefined || n === null ? "–" : `${Math.round(n * 100)}%`);
const plural = (n, one, many) => `${number(n)} ${n === 1 ? one : many}`;
function size(bytes) {
  const units = ["B", "kB", "MB", "GB", "TB"];
  let i = 0;
  while (bytes >= 1000 && i < units.length - 1) (bytes /= 1000), i++;
  return `${bytes >= 10 || i === 0 ? Math.round(bytes) : bytes.toFixed(1)} ${units[i]}`;
}
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const full = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const day = 86_400_000;
const when = (at) => (Date.now() - at < day / 2 ? clock.format(at) : `${date.format(at)}, ${clock.format(at)}`);

/** How a number compares to a normal one, in words */
function compared(n, usual, unit) {
  if (usual === null) return "Still learning what's normal";
  const times = n / usual;
  if (usual < 1 && n < 5) return "Normal";
  if (times > 1.5) return `${times >= 10 ? number(times) : times.toFixed(1)}× the usual ${small(usual)}${unit}`;
  if (times < 0.5) return `Less than the usual ${small(usual)}${unit}`;
  return `Normal, usually ${small(usual)}${unit}`;
}

function drawVerdict({ verdict }) {
  const box = $("#verdict");
  box.className = verdict.level;
  box.querySelector("h2").textContent = verdict.title;
  box.querySelector("p").textContent = verdict.detail;
  box.querySelector("ul").replaceChildren(
    ...verdict.reasons.slice(1).map((r) => el("li", { class: r.level }, el("strong", {}, r.title), ` ${r.detail}`)),
  );
  document.title = `${{ ok: "", watch: "(!) ", attack: "(!!!) " }[verdict.level]}Traffic — Spark`;
}

function drawTiles({ today }) {
  const tile = (name, value, note) => el("div", {}, el("dt", {}, name), el("dd", {}, value), el("dd", { class: "muted" }, note));
  // Through the proxy, as visitors get it. If that can't be checked, on the server itself.
  const answer = today.proxy ?? today.inside;
  const errors = today.errors ? `${plural(today.errors, "server error", "server errors")} in 24 hours` : "No server errors in 24 hours";
  $("#tiles").replaceChildren(
    tile("Requests a minute, now", small(today.perMinute), compared(today.perMinute, today.usualPerMinute, "")),
    tile("Requests in 24 hours", number(today.requests), compared(today.requests, today.usualRequests, "")),
    tile("Attack attempts in 24 hours", number(today.attempts),
      !today.attempts ? "None so far" : today.attemptSources ? `From ${plural(today.attemptSources, "address", "addresses")}` : "From nobody we could tell apart"),
    tile("Homepage answers in", answer === null ? "–" : answer < 0 ? "Down" : `${number(answer)} ms`,
      today.proxy === null && today.inside !== null ? `Without the proxy, which can't be checked. ${errors}` : errors),
  );
}

/** A round number at or above n, for the top of a chart */
function ceiling(n) {
  const power = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 5, 10].map((step) => step * power).find((top) => top >= n * 0.999);
}

function timeLabels(buckets, step, x, height, most) {
  const long = buckets.length * step > 2 * day;
  // Over several days, one label where each day starts
  const spots = long
    ? buckets.flatMap((b, i) => (i && date.format(b.at) !== date.format(buckets[i - 1].at) ? [i] : []))
    : buckets.map((_, i) => i);
  const every = Math.ceil(spots.length / most);
  return spots
    .filter((_, k) => k % every === Math.floor(every / 2))
    .map((i) =>
      svg("text", { x: x(i + 0.5), y: height, "text-anchor": "middle" }, (long ? date : clock).format(buckets[i].at)),
    );
}

const tip = $("#tip");
function hint(text) {
  return {
    pointermove: (event) => {
      tip.textContent = text;
      tip.hidden = false;
      const { width, height } = tip.getBoundingClientRect();
      tip.style.left = `${Math.min(event.clientX + 14, innerWidth - width - 8)}px`;
      tip.style.top = `${Math.max(8, event.clientY - height - 12)}px`;
    },
    pointerleave: () => (tip.hidden = true),
  };
}

function drawRequests({ buckets, step, learning }) {
  const box = $("#requests");
  const width = box.clientWidth;
  const height = 240;
  const left = 44;
  const bottom = height - 24;
  const withUsual = buckets.some((b) => b.usual !== null);
  const top = ceiling(Math.max(5, ...buckets.map((b) => Math.max(b.requests, b.usual ?? 0))));
  const x = (i) => left + (i * (width - left)) / buckets.length;
  const y = (n) => bottom - (n / top) * (bottom - 10);
  const gap = (x(1) - x(0)) * 0.2;
  const per = step === 60_000 ? "minute" : step === 600_000 ? "10 minutes" : step === 3_600_000 ? "hour" : "6 hours";

  $("#legend").replaceChildren(...[
    el("span", {}, el("i", { class: "ordinary" }), `Requests per ${per}`),
    el("span", {}, el("i", { class: "attempts" }), "Attack attempts"),
    withUsual ? el("span", {}, el("i", { class: "usual" }), "Usual at that time") : learning ? el("span", {}, "The usual amount shows up after a few hours") : null,
    buckets.some((b) => b.down) ? el("span", {}, el("i", { class: "down" }), "Site didn't answer") : null,
  ].filter(Boolean));

  const parts = [];
  for (const n of [0, top / 2, top])
    parts.push(
      svg("line", { class: "grid", x1: left, x2: width, y1: y(n), y2: y(n) }),
      svg("text", { x: left - 8, y: y(n) + 4, "text-anchor": "end" }, short(n)),
    );
  buckets.forEach((b, i) => {
    const place = { x: x(i) + gap / 2, width: x(1) - x(0) - gap };
    if (b.down) parts.push(svg("rect", { class: "outage", x: x(i), width: x(1) - x(0), y: 10, height: bottom - 10 }));
    // At least a pixel, so that a single attempt among thousands of requests shows
    const attempts = b.attempts ? Math.max(1.5, bottom - y(b.attempts)) : 0;
    const whole = b.requests ? Math.max(attempts, bottom - y(b.requests)) : 0;
    if (whole > attempts) parts.push(svg("rect", { class: "bar", ...place, y: bottom - whole, height: whole - attempts }));
    if (attempts) parts.push(svg("rect", { class: "bad", ...place, y: bottom - attempts, height: attempts }));
  });
  if (withUsual) {
    let path = "";
    buckets.forEach((b, i) => {
      if (b.usual !== null) path += `${path && buckets[i - 1]?.usual !== null ? "L" : "M"}${x(i + 0.5)} ${y(b.usual)}`;
    });
    parts.push(svg("path", { class: "usual-line", d: path }));
  }
  buckets.forEach((b, i) => {
    const lines = [`${when(b.at)} to ${clock.format(b.at + step)}`, plural(b.requests, "request", "requests")];
    if (b.usual !== null) lines.push(`usually ${small(b.usual)}`);
    lines.push(plural(b.attempts, "attack attempt", "attack attempts"));
    if (b.errors) lines.push(plural(b.errors, "server error", "server errors"));
    if (b.down) lines.push("The site didn't always answer");
    parts.push(svg("rect", { class: "hover", x: x(i), width: x(1) - x(0), y: 0, height: bottom, on: hint(lines.join("\n")) }));
  });
  box.replaceChildren(
    svg("svg", { viewBox: `0 0 ${width} ${height}`, height, role: "img", "aria-label": `Requests per ${per}` },
      ...parts, ...timeLabels(buckets, step, x, height - 4, Math.floor(width / 90))),
  );
}

function lineChart(box, { buckets, step }, name, names, top, label) {
  const width = box.clientWidth;
  const height = 110;
  const bottom = height - 22;
  const x = (i) => (i * width) / buckets.length;
  const y = (n) => bottom - (Math.min(n, top) / top) * (bottom - 6);
  const lines = names.map((name, k) => {
    let path = "";
    let pen = false;
    buckets.forEach((b, i) => {
      if (b[name] === null) return void (pen = false);
      // A dot-long line, so that a lone value shows too
      path += `${pen ? "L" : "M"}${x(i + 0.5)} ${y(b[name])}${pen ? "" : "h0.1"}`;
      pen = true;
    });
    return svg("path", { class: k ? "line second" : "line", "stroke-linecap": "round", d: path || "M0 0" });
  });
  box.append(
    svg("svg", { viewBox: `0 0 ${width} ${height}`, height, role: "img", "aria-label": name },
      svg("line", { class: "grid", x1: 0, x2: width, y1: bottom, y2: bottom }),
      svg("line", { class: "grid", x1: 0, x2: width, y1: 6, y2: 6 }),
      ...lines,
      ...buckets.map((b, i) =>
        svg("rect", { class: "hover", x: x(i), width: x(1), y: 0, height: bottom,
          on: hint(b[names[0]] === null ? `${when(b.at)}\nno data` : `${when(b.at)}\n${label(b)}`) })),
      ...timeLabels(buckets, step, x, height - 4, 3)),
  );
}

function drawMachine(report) {
  const { machine, buckets } = report;
  const rate = (n) => `${size(n)}/s`;
  const last = buckets.findLast((b) => b.received !== null);
  const most = Math.max(1000, ...buckets.map((b) => Math.max(b.received ?? 0, b.sent ?? 0)));
  const chart = (title, value, names, top, label) => {
    const box = el("div", { class: "chart" }, el("h3", {}, title, " ", el("strong", {}, value)));
    $("#machine").append(box);
    lineChart(box, report, title, names, top, label);
  };
  $("#machine").replaceChildren();
  chart("Processor", percent(machine.cpu), ["cpu"], 1, (b) => percent(b.cpu));
  chart(`Memory (disk ${percent(machine.disk)} full)`, percent(machine.memory), ["memory"], 1, (b) => percent(b.memory));
  chart("Network, in and out", last ? `${rate(last.received)}, ${rate(last.sent)}` : "–", ["received", "sent"], most,
    (b) => `in ${rate(b.received)}\nout ${rate(b.sent)}`);
}

/** columns: [title, cell(row), class] */
function drawTable(selector, rows, columns, empty) {
  $(selector).replaceChildren(
    ...(rows.length
      ? [
          el("thead", {}, el("tr", {}, ...columns.map(([title, , kind]) => el("th", { class: kind }, title)))),
          el("tbody", {}, ...rows.map((row) => el("tr", {}, ...columns.map(([, cell, kind]) => el("td", { class: kind }, cell(row)))))),
        ]
      : [el("tbody", {}, el("tr", {}, el("td", { class: "muted" }, empty)))]),
  );
}

const address = (source, show) =>
  source ? el("button", { class: "mono", title: "Show its requests", on: { click: () => showSource(source, show) } }, source) : el("span", { class: "muted" }, "Not stored");
const list = (items, kind) => items.map((item) => el("div", { class: kind }, item));

function draw() {
  const { report } = state;
  if (!report) return;
  $("main").hidden = false;
  drawVerdict(report);
  drawTiles(report);
  drawRequests(report);
  drawMachine(report);

  const most = Math.max(1, ...report.kinds.map((kind) => kind.n));
  $("#kinds").replaceChildren(
    ...(report.kinds.length
      ? report.kinds.map(({ name, n }) => el("li", {}, el("span", {}, name), el("span", {}, number(n)), el("progress", { max: most, value: n, "aria-hidden": "true" })))
      : [el("li", { class: "muted" }, "None in this period.")]),
  );
  drawTable("#sites", report.sites, [
    ["Site", (r) => r.host, "nowrap"],
    ["Requests", (r) => number(r.requests), "n"],
    ["Attempts", (r) => number(r.attempts), "n"],
    ["Bots", (r) => number(r.bots), "n"],
    ["Errors", (r) => number(r.errors), "n"],
    ["Sent", (r) => size(r.bytes), "n"],
  ]);
  drawTable("#attackers", report.attackers, [
    ["Address", (r) => address(r.source, "attempts"), "nowrap"],
    ["Attempts", (r) => number(r.attempts), "n"],
    ["Last", (r) => when(r.lastAt), "nowrap"],
    ["What it does", (r) => list(r.kinds), "nowrap"],
    ["Tried", (r) => list(r.tried, "mono"), "wrap"],
  ], "Nobody in this period.");
  drawTable("#busiest", report.busiest, [
    ["Address", (r) => address(r.source, "all"), "nowrap"],
    ["Requests", (r) => number(r.requests), "n"],
    ["Attempts", (r) => el("span", { class: r.attempts ? "red" : undefined }, number(r.attempts)), "n"],
    ["Last", (r) => when(r.lastAt), "nowrap"],
    ["Browser or program", (r) => r.userAgent || "Didn't say", "wrap"],
  ], "Nobody in this period.");
  press("#ranges", state.range);
}

function drawHits(hits) {
  drawTable("#hits", hits, [
    ["Time", (r) => full.format(r.at), "nowrap"],
    ["Address", (r) => address(r.source, state.show), "nowrap"],
    ["Site", (r) => r.host.replace(".spark-hpi.de", ""), "nowrap"],
    ["Request", (r) => [el("div", { class: "mono" }, `${r.method} ${r.uri}`), el("div", { class: "muted" }, r.userAgent || "No browser name")], "wrap"],
    ["Answer", (r) => el("span", { class: r.status >= 500 ? "red" : undefined }, String(r.status)), "n"],
    ["Attack", (r) => r.kind || "–", "nowrap"],
  ], { attempts: "No attack attempts.", errors: "No errors.", all: "No requests yet." }[state.show]);
  press("#filters", state.show);
  $("#source").hidden = !state.source;
  $("#source span").textContent = `Only ${state.source}`;
}

const press = (group, value) => {
  for (const button of $(group).children) button.setAttribute("aria-pressed", button.value === value);
};

async function get(path) {
  const answer = await fetch(path, { signal: AbortSignal.timeout(15_000) });
  if (!answer.ok) throw new Error(await answer.text());
  return answer.json();
}

let asked = 0;
async function refresh() {
  const mine = ++asked;
  const query = new URLSearchParams({ show: state.show });
  if (state.source) query.set("source", state.source);
  try {
    const [report, hits] = await Promise.all([get(`/report?range=${state.range}`), get(`/requests?${query}`)]);
    // A click while this was on its way has asked again
    if (mine !== asked) return;
    state.report = report;
    draw();
    drawHits(hits);
    $("#updated").textContent = `Updated ${new Date(report.now).toLocaleTimeString("en-GB")}`;
  } catch {
    if (mine === asked) $("#updated").textContent = "Can't reach the dashboard, trying again";
  }
}

function showSource(source, show) {
  Object.assign(state, { source, show });
  refresh().then(() => $("#log").scrollIntoView({ behavior: "smooth" }));
}
$("#source button").addEventListener("click", () => {
  state.source = null;
  refresh();
});
for (const [group, name] of [["#ranges", "range"], ["#filters", "show"]])
  $(group).addEventListener("click", ({ target }) => {
    if (!target.value) return;
    state[name] = target.value;
    press(group, target.value);
    refresh();
  });

new ResizeObserver(() => draw()).observe($("#requests"));
setInterval(() => document.hidden || refresh(), REFRESH);
document.addEventListener("visibilitychange", () => document.hidden || refresh());
refresh();
