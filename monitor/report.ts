/** report.ts — everything the dashboard's page shows, read from the store. */
import { assess } from "./assess.ts";
import { KINDS, type Kind } from "./classify.ts";
import { SITES, SPARK } from "./sites.ts";
import { DAY, HOUR, MINUTE, minuteOf, type Count, type Store } from "./store.ts";

const WINDOW = 5 * MINUTE;
/** The homepage is checked every minute. After this long without a check, we don't know. */
const CHECKED = 3 * MINUTE;

export const RANGES = {
  "1h": { length: HOUR, step: MINUTE },
  "24h": { length: DAY, step: 10 * MINUTE },
  "7d": { length: 7 * DAY, step: HOUR },
  "30d": { length: 30 * DAY, step: 6 * HOUR },
} as const;
export type Range = keyof typeof RANGES;
export const isRange = (s: string | null): s is Range => s !== null && Object.hasOwn(RANGES, s);

/**
 * What's normal, from the past week: requests per 5 minutes at the same time of day,
 * within half an hour. The median of the days, so that one attack or one event doesn't
 * become the norm. Only times at which the dashboard was running count.
 */
export class Usual {
  #requests = new Map<number, number>();
  #attempts = new Map<number, number>();
  #running = new Set<number>();
  #now: number;

  constructor(store: Store, now: number) {
    this.#now = now;
    const from = now - 8 * DAY;
    for (const { at, name, n } of store.counts(from, now, WINDOW)) {
      const sums = name === "requests" ? this.#requests : name === "attempts" ? this.#attempts : null;
      sums?.set(at, (sums.get(at) ?? 0) + n);
    }
    for (const { at, name } of store.gauges(from, now, WINDOW))
      if (name === "heard") this.#running.add(at);
  }

  #average(sums: Map<number, number>, from: number, to: number, least: number): number | null {
    let sum = 0;
    let windows = 0;
    for (let at = Math.ceil(from / WINDOW) * WINDOW; at < to; at += WINDOW) {
      if (!this.#running.has(at)) continue;
      windows++;
      sum += sums.get(at) ?? 0;
    }
    return windows >= least ? sum / windows : null;
  }

  #at(sums: Map<number, number>, at: number): number | null {
    const days: number[] = [];
    for (let day = 1; day <= 7; day++) {
      const then = at - day * DAY;
      const average = this.#average(sums, then - HOUR / 2, then + HOUR / 2, 6);
      if (average !== null) days.push(average);
    }
    // In its first day, the hours before have to do
    if (!days.length) return this.#average(sums, this.#now - DAY, this.#now - HOUR, 24);
    days.sort((a, b) => a - b);
    const middle = days.length >> 1;
    return days.length % 2 ? days[middle] : (days[middle - 1] + days[middle]) / 2;
  }

  requests = (at: number) => this.#at(this.#requests, at);
  attemptsPerHour = (at: number) => {
    const n = this.#at(this.#attempts, at);
    return n === null ? null : (n * HOUR) / WINDOW;
  };

  /** Requests on a normal day, from the days we watched almost completely */
  day(): number | null {
    const days: number[] = [];
    for (let day = 1; day <= 7; day++) {
      const to = this.#now - day * DAY;
      const average = this.#average(this.#requests, to - DAY, to, (0.9 * DAY) / WINDOW);
      if (average !== null) days.push((average * DAY) / WINDOW);
    }
    days.sort((a, b) => a - b);
    return days.length ? days[days.length >> 1] : null;
  }
}

const sum = (rows: { name: Count; n: number }[], name: Count) =>
  rows.reduce((total, row) => (row.name === name ? total + row.n : total), 0);
/** Requests, with those a flood kept us from reading */
const all = (rows: { name: Count; n: number }[]) => sum(rows, "requests") + sum(rows, "missed");

export function report(store: Store, range: Range, now = Date.now(), usual = new Usual(store, now)) {
  const minute = minuteOf(now);
  const recent = store.counts(minute - 4 * MINUTE, now, WINDOW);
  // The minute that has only just begun would make it look like less traffic
  const before = store.counts(minute - WINDOW, minute, WINDOW);
  const hour = store.counts(now - HOUR, now, HOUR);
  const day = store.counts(now - DAY, now, DAY);
  const daySources = store.countSources(now - DAY);
  const top = store.sources(minute - 4 * MINUTE, "requests", 1)[0];
  const values = (name: "inside" | "proxy") => {
    const rows = store.latest(name, 2);
    // Two checks in a row, or only the last one
    return rows.filter((row, i) => row.at > now - CHECKED && rows[0].at - row.at <= i * MINUTE)
      .map((row) => row.value);
  };
  const machine = Object.fromEntries(
    store.gauges(now - WINDOW, now, 2 * now).map((g) => [g.name, g.average]),
  );
  const hourRequests = SITES.filter((s) => s.addresses).reduce(
    (n, s) => n + sum(hour.filter((c) => c.host === s.host), "requests"),
    0,
  );
  const heard = store.latest("heard")[0]?.at ?? null;
  // Our own checks go through the log once a minute, so silence means it's broken. Unless
  // the check itself didn't get through.
  const inside = values("inside");
  const proxy = values("proxy");
  const hearing = (heard !== null && heard > now - WINDOW) || !inside.some((ms) => ms >= 0);
  const answered = store.answered(SPARK.host, now - DAY, 5);

  const requests = Math.max(all(recent), all(before));

  const verdict = assess({
    recent: {
      requests,
      errors: sum(recent, "errors"),
      spam: sum(recent, "spam"),
      login: sum(recent, "login"),
    },
    usual: usual.requests(now),
    top: top ?? null,
    attempts: {
      hour: sum(hour, "attempts"),
      usualHour: usual.attemptsPerHour(now),
      day: sum(day, "attempts"),
      sources: daySources.attempts,
    },
    answered,
    machine: "cpu" in machine ? { cpu: machine.cpu, memory: machine.memory, disk: machine.disk } : null,
    inside,
    proxy,
    hearing,
    unaddressed: hourRequests >= 20 ? sum(hour, "unaddressed") / hourRequests : 0,
  });

  const { length, step } = RANGES[range];
  const from = Math.floor((now - length) / step) * step + step;
  const buckets = Array.from({ length: Math.floor((now - from) / step) + 1 }, (_, i) => {
    const at = from + i * step;
    const expected = length <= DAY ? usual.requests(at + step / 2) : null;
    return {
      at,
      requests: 0,
      attempts: 0,
      errors: 0,
      usual: expected === null ? null : (expected * step) / WINDOW,
      cpu: null as number | null,
      memory: null as number | null,
      received: null as number | null,
      sent: null as number | null,
      down: false,
    };
  });
  const bucket = (at: number) => buckets[Math.round((at - from) / step)];
  const total = store.counts(from, now, step);
  for (const { at, name, n } of total)
    if (name === "missed") bucket(at).requests += n;
    else if (name === "requests" || name === "attempts" || name === "errors") bucket(at)[name] += n;
  for (const { at, name, average, lowest } of store.gauges(from, now, step)) {
    if (name === "cpu" || name === "memory" || name === "received" || name === "sent")
      bucket(at)[name] = average;
    if ((name === "inside" || name === "proxy") && lowest < 0) bucket(at).down = true;
  }

  const since = Math.max(from, now - 7 * DAY);
  return {
    now,
    range,
    step,
    verdict,
    learning: usual.requests(now) === null,
    today: {
      perMinute: requests / 5,
      usualPerMinute: usual.requests(now) === null ? null : usual.requests(now)! / 5,
      requests: all(day),
      usualRequests: usual.day(),
      attempts: sum(day, "attempts"),
      attemptSources: daySources.attempts,
      sources: daySources.all,
      bots: sum(day, "bots"),
      errors: sum(day, "errors"),
      missed: sum(day, "missed"),
      inside: inside[0] ?? null,
      proxy: proxy[0] ?? null,
    },
    machine: { cpu: machine.cpu, memory: machine.memory, disk: machine.disk },
    buckets,
    sites: SITES.map(({ host, addresses }) => {
      const rows = total.filter((row) => row.host === host);
      return {
        host,
        addresses,
        requests: sum(rows, "requests"),
        attempts: sum(rows, "attempts"),
        bots: sum(rows, "bots"),
        errors: sum(rows, "errors"),
        bytes: sum(rows, "bytes"),
      };
    }),
    kinds: (Object.keys(KINDS) as Kind[])
      .map((kind) => ({ name: KINDS[kind], n: sum(total, kind) }))
      .filter(({ n }) => n)
      .sort((a, b) => b.n - a.n),
    attackers: store.sources(since, "attempts", 10).map((row) => {
      const hits = store.hits("attempts", 50, row.source);
      return {
        ...row,
        kinds: [...new Set(hits.map((hit) => KINDS[hit.kind as Kind]))],
        tried: [...new Set(hits.map((hit) => hit.uri))].slice(0, 3),
      };
    }),
    busiest: store.sources(since, "requests", 10).map((row) => ({
      ...row,
      userAgent: store.hits("all", 1, row.source)[0]?.userAgent ?? "",
    })),
  };
}
