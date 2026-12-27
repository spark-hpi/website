/**
 * limits.ts — how many messages the site takes, so nobody can flood the inbox.
 *
 * Counts are kept in memory only: no visitor's address is ever written to disk,
 * and a restart starts over.
 */
import { isIPv4 } from "node:net";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

interface Limit {
  count: number;
  period: number;
}

// Per address. Everyone on the university's Wi-Fi may share one, so not too strict.
export const SOURCE_LIMITS: Limit[] = [
  { count: 3, period: 10 * MINUTE },
  { count: 20, period: DAY },
];
// For everyone together, against a flood from many addresses
export const TOTAL_LIMIT: Limit = { count: 100, period: HOUR };

export class Limiter {
  #sent: { source: string; at: number }[] = [];

  /** Whether this source may send now. A yes counts as sent. */
  take(source: string, now = Date.now()): boolean {
    this.forget(now);
    const within = (sent: { at: number }[], { count, period }: Limit) =>
      sent.filter((s) => s.at > now - period).length < count;
    const own = this.#sent.filter((s) => s.source === source);
    if (!within(this.#sent, TOTAL_LIMIT)) return false;
    if (!SOURCE_LIMITS.every((limit) => within(own, limit))) return false;
    this.#sent.push({ source, at: now });
    return true;
  }

  /** Drops the addresses that no limit needs anymore. */
  forget(now = Date.now()) {
    this.#sent = this.#sent.filter((s) => s.at > now - DAY);
  }

  get size() {
    return this.#sent.length;
  }
}

/**
 * What the limits count an address as. A connection has a whole IPv6 /64
 * network, so its owner could use a new address for each message.
 */
export function sourceOf(address: string): string {
  if (isIPv4(address)) return address;
  let host: string;
  try {
    // Brings every spelling of an IPv6 address into the same short form
    host = new URL(`http://[${address.replace(/%.*$/, "")}]`).hostname;
  } catch {
    return "unknown";
  }
  const [left, right] = host.slice(1, -1).split("::");
  const head = left ? left.split(":") : [];
  const tail = right ? right.split(":") : [];
  const zeros = Array<string>(8 - head.length - tail.length).fill("0");
  const groups = [...head, ...zeros, ...tail];
  // An IPv4 address written as IPv6 (::ffff:192.0.2.1)
  if (groups.slice(0, 6).join(":") === "0:0:0:0:0:ffff") {
    return groups
      .slice(6)
      .flatMap((g) => [parseInt(g, 16) >> 8, parseInt(g, 16) & 255])
      .join(".");
  }
  return groups.slice(0, 4).join(":") + "::/64";
}
