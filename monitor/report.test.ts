import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { assess, type Situation } from "./assess";
import { isOutage } from "./machine";
import { isRange, report } from "./report";
import { DAY, HOUR, MINUTE, Store, type Count } from "./store";

const calm: Situation = {
  recent: { requests: 50, errors: 0, spam: 0, login: 0 },
  usual: 40,
  top: { source: "192.0.2.7", requests: 30 },
  attempts: { hour: 12, usualHour: 10, day: 240, sources: 9 },
  answered: [],
  machine: { cpu: 0.1, memory: 0.4, disk: 0.5 },
  inside: [3, 3],
  proxy: [60, 60],
  hearing: true,
  unaddressed: 0,
};
const recent = (more: Partial<Situation["recent"]>) => ({ ...calm.recent, ...more });

describe("assess", () => {
  it("stays calm about the usual scans", () => {
    expect(assess(calm)).toMatchObject({ level: "ok", title: "All calm" });
  });

  it("doesn't mind a few visitors on a quiet night", () => {
    expect(assess({ ...calm, usual: 0, recent: recent({ requests: 400 }) }).level).toBe("ok");
  });

  it.each<[string, string, Partial<Situation>]>([
    ["attack", "The site is being flooded", { recent: recent({ requests: 9000 }) }],
    ["attack", "The site is being flooded", { recent: recent({ requests: 9000 }), usual: null }],
    // An event day: busy, but nothing out of the ordinary for a flood
    ["watch", "Much more traffic than usual", { recent: recent({ requests: 9000 }), usual: 1000 }],
    ["watch", "One address sends a lot", { top: { source: "192.0.2.7", requests: 2000 } }],
    ["attack", "Visitors get errors", { recent: recent({ errors: 20 }) }],
    ["attack", "The site is down", { inside: [-1, -1], proxy: [-1, -1] }],
    ["attack", "Visitors can't reach the site", { proxy: [-1, -1] }],
    // It never worked, or visitors still come in, so nothing was written down
    ["ok", "All calm", { proxy: [] }],
    ["ok", "All calm", { proxy: [-1, 60] }],
    ["watch", "An attack attempt got an answer", { answered: [{ uri: "/.env", source: "x" }] }],
    ["attack", "Someone is guessing the Maker Night login", { recent: recent({ login: 300 }) }],
    ["watch", "Someone is flooding the message form", { recent: recent({ spam: 12 }) }],
    ["watch", "More attack attempts than usual", { attempts: { ...calm.attempts, hour: 900 } }],
    ["watch", "The processor is at its limit", { machine: { cpu: 0.97, memory: 0.4, disk: 0.5 } }],
    ["watch", "This dashboard is blind", { hearing: false }],
    ["watch", "Visitors' addresses are missing", { unaddressed: 1 }],
  ])("%s: %s", (level, title, more) => {
    expect(assess({ ...calm, ...more })).toMatchObject({ level, title });
  });

  it("puts the attack first", () => {
    const { title, reasons } = assess({ ...calm, hearing: false, recent: recent({ errors: 20 }) });
    expect(title).toBe("Visitors get errors");
    expect(reasons).toHaveLength(2);
  });
});

describe("report", () => {
  const NOW = Date.UTC(2026, 11, 27, 20, 0, 30);
  let store: Store;
  const add = (at: number, name: Count, n: number, host = "spark-hpi.de") =>
    store.write({ counts: [{ at: Math.floor(at / MINUTE) * MINUTE, host, name, n }], sources: [], hits: [] });
  beforeEach(() => (store = new Store(":memory:")));
  afterEach(() => store.close());

  it("works with nothing in it", () => {
    for (const range of ["1h", "24h", "7d", "30d"] as const) {
      const r = report(store, range, NOW);
      expect(r).toMatchObject({ learning: true, verdict: { level: "ok" } });
      expect(r.buckets.at(-1)!.at).toBeLessThanOrEqual(NOW);
    }
  });

  it("compares with the same time on other days", () => {
    for (let at = NOW - 3 * DAY; at < NOW; at += MINUTE) {
      store.gauge(at, "heard", 1);
      add(at, "requests", new Date(at).getUTCHours() >= 12 ? 4 : 0.4);
    }
    const r = report(store, "24h", NOW);
    expect(r.today.usualPerMinute).toBeCloseTo(4);
    expect(r.today.usualRequests).toBeCloseTo(12 * 12 * 22, -2);
    const at = (hour: number) => r.buckets.find((b) => new Date(b.at).getUTCHours() === hour)!;
    expect(at(18).usual).toBeCloseTo(40);
    expect(at(6).usual).toBeCloseTo(4);
    // Every minute lands in one bucket, whatever its size
    const requests = (range: "24h" | "7d" | "30d") =>
      report(store, range, NOW).buckets.reduce((n, b) => n + b.requests, 0);
    expect(requests("24h")).toBeCloseTo(12 * 12 * 22, -2);
    expect(requests("7d")).toBeCloseTo(3 * 12 * 12 * 22, -2);
    expect(requests("30d")).toBeCloseTo(3 * 12 * 12 * 22, -2);
  });

  it("sees a flood, also in what it couldn't read", () => {
    add(NOW - 2 * MINUTE, "requests", 1000);
    add(NOW - 2 * MINUTE, "missed", 20_000, "");
    expect(report(store, "1h", NOW).verdict).toMatchObject({ level: "attack", title: "The site is being flooded" });
  });

  it("believes a failed check through the proxy only if nobody gets through", () => {
    expect(isOutage(store, NOW)).toBe(false);
    store.gauge(NOW - 10 * MINUTE, "proxy", 60);
    expect(isOutage(store, NOW)).toBe(true);
    add(NOW - MINUTE, "requests", 1);
    expect(isOutage(store, NOW)).toBe(false);
  });

  it("calls it an outage after two failed checks in a row", () => {
    const title = () => report(store, "1h", NOW).verdict.title;
    store.gauge(NOW - 2 * MINUTE, "proxy", -1);
    store.gauge(NOW, "proxy", -1);
    expect(title()).toBe("All calm");
    store.gauge(NOW - MINUTE, "proxy", -1);
    expect(title()).toBe("Visitors can't reach the site");
    expect(report(store, "1h", NOW + 5 * MINUTE).verdict.title).toBe("All calm");
  });

  it("notices when the log stops", () => {
    store.gauge(NOW - MINUTE, "inside", 3);
    store.gauge(NOW - HOUR, "heard", 1);
    expect(report(store, "1h", NOW).verdict.title).toBe("This dashboard is blind");
    store.gauge(NOW - MINUTE, "heard", 1);
    expect(report(store, "1h", NOW).verdict.level).toBe("ok");
  });
});

it("knows its ranges", () => {
  expect(isRange("24h")).toBe(true);
  expect(isRange("constructor")).toBe(false);
  expect(isRange(null)).toBe(false);
});
