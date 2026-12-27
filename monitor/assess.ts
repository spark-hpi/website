/**
 * assess.ts — the dashboard's first line: is this normal, or an attack?
 *
 * Every site on the internet is probed for holes around the clock, so attempts alone are
 * no reason to worry. What counts is how much more there is than usual, whether visitors
 * notice, and whether an attempt got an answer. The numbers to change are at the top.
 */
import type { Hit } from "./store.ts";

/** All per 5 minutes. A visit to the homepage alone is about 40 requests. */
const LIMITS = {
  busy: { requests: 600, timesUsual: 5 },
  flood: { requests: 6000, timesUsual: 20 },
  // One address. A whole campus may share one, so this is far more than one person needs.
  oneSource: { watch: 1500, attack: 6000 },
  errors: { count: 10, share: 0.05 },
  spam: 10,
  login: { watch: 20, attack: 200 },
};
/** Per hour */
const ATTEMPTS = { count: 300, timesUsual: 5 };
const MACHINE = { cpu: 0.9, memory: 0.95, disk: 0.9 };

export type Level = "ok" | "watch" | "attack";
export interface Reason {
  level: Exclude<Level, "ok">;
  title: string;
  detail: string;
}

export interface Situation {
  /** The last 5 minutes */
  recent: { requests: number; errors: number; spam: number; login: number };
  /** Requests in 5 minutes that are normal at this time, or null while we're still learning */
  usual: number | null;
  /** Who sent the most in the last 5 minutes */
  top: { source: string; requests: number } | null;
  attempts: { hour: number; usualHour: number | null; day: number; sources: number };
  /** Attempts of the last day that got a page instead of an error */
  answered: Pick<Hit, "uri" | "source">[];
  /** Averages of the last 5 minutes, 0 to 1 */
  machine: { cpu: number; memory: number; disk: number } | null;
  /** The last checks of the homepage, newest first: milliseconds, or -1 if it didn't come */
  inside: number[];
  outside: number[];
  /** Whether the log still reaches us */
  hearing: boolean;
  /** The share of the last hour's requests without a visitor's address */
  unaddressed: number;
}

const count = (n: number) => Math.round(n).toLocaleString("en-GB");
const percent = (share: number) => `${Math.round(share * 100)}%`;
const times = (n: number, usual: number | null) =>
  usual ? `${count(n / usual)}× the usual amount` : "far more than this site needs";
const down = (checks: number[]) => checks.length >= 2 && checks.slice(0, 2).every((ms) => ms < 0);

export function assess(s: Situation): { level: Level; title: string; detail: string; reasons: Reason[] } {
  const reasons: Reason[] = [];
  const add = (level: Reason["level"], title: string, detail: string) =>
    reasons.push({ level, title, detail });
  const { recent, usual, top } = s;
  const above = (limit: { requests: number; timesUsual: number }) =>
    recent.requests >= limit.requests && recent.requests >= (usual ?? 0) * limit.timesUsual;
  const perMinute = count(recent.requests / 5);

  if (down(s.inside))
    add("attack", "The site is down", "The server doesn't answer requests for the homepage.");
  else if (down(s.outside))
    add(
      "attack",
      "Visitors can't reach the site",
      "The server itself answers, so the problem is the proxy in front of it or the line between them. A flood that stops at the proxy looks like this too.",
    );

  if (above(LIMITS.flood))
    add(
      "attack",
      "The site is being flooded",
      `${perMinute} requests a minute, ${times(recent.requests, usual)}.`,
    );
  else if (above(LIMITS.busy))
    add(
      "watch",
      "Much more traffic than usual",
      `${perMinute} requests a minute, ${times(recent.requests, usual)}. Someone may have shared a link. If a few addresses send most of it, it's no rush of visitors.`,
    );

  if (top && top.requests >= LIMITS.oneSource.watch)
    add(
      top.requests >= LIMITS.oneSource.attack ? "attack" : "watch",
      "One address sends a lot",
      `${top.source} sent ${count(top.requests)} requests in 5 minutes. If it doesn't stop, block it on the proxy.`,
    );

  if (recent.errors >= LIMITS.errors.count && recent.errors >= recent.requests * LIMITS.errors.share)
    add(
      "attack",
      "Visitors get errors",
      `${count(recent.errors)} of ${count(recent.requests)} requests in the last 5 minutes failed on the server.`,
    );

  if (s.answered.length)
    add(
      "watch",
      "An attack attempt got an answer",
      `${s.answered[0].uri.slice(0, 80)} should not exist, but the site answered. Look at what it returns.`,
    );

  if (recent.login >= LIMITS.login.watch)
    add(
      recent.login >= LIMITS.login.attack ? "attack" : "watch",
      "Someone is guessing the Maker Night login",
      `${count(recent.login)} tries in 5 minutes.`,
    );
  if (recent.spam >= LIMITS.spam)
    add(
      "watch",
      "Someone is flooding the message form",
      `The limit turned away ${count(recent.spam)} messages in 5 minutes.`,
    );
  if (
    s.attempts.hour >= ATTEMPTS.count &&
    s.attempts.hour >= (s.attempts.usualHour ?? 0) * ATTEMPTS.timesUsual
  )
    add(
      "watch",
      "More attack attempts than usual",
      `${count(s.attempts.hour)} in the last hour${s.attempts.usualHour === null ? "" : `, usually ${count(s.attempts.usualHour)}`}.`,
    );

  if (s.machine) {
    const { cpu, memory, disk } = s.machine;
    if (cpu >= MACHINE.cpu) add("watch", "The processor is at its limit", `${percent(cpu)} busy.`);
    if (memory >= MACHINE.memory) add("watch", "The memory is almost full", `${percent(memory)} used.`);
    if (disk >= MACHINE.disk) add("watch", "The disk is almost full", `${percent(disk)} used.`);
  }
  if (!s.hearing)
    add(
      "watch",
      "This dashboard is blind",
      "The web server's log doesn't arrive, so the numbers below are missing requests.",
    );
  else if (s.unaddressed > 0.5)
    add(
      "watch",
      "Visitors' addresses are missing",
      "The proxy doesn't pass them on in X-Forwarded-For, so nobody can be told apart.",
    );

  reasons.sort((a, b) => Number(b.level === "attack") - Number(a.level === "attack"));
  if (reasons.length) return { ...reasons[0], reasons };

  const { day, sources } = s.attempts;
  return {
    level: "ok",
    title: "All calm",
    detail: day
      ? `${count(day)} attack ${day === 1 ? "attempt" : "attempts"} in the last 24 hours${sources ? ` from ${count(sources)} ${sources === 1 ? "address" : "addresses"}` : ""}. On spark-hpi.de they all came up empty. Every site sees such scans.`
      : "No attack attempts in the last 24 hours.",
    reasons,
  };
}
