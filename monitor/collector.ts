/**
 * collector.ts — counts what Caddy tells us about each request.
 *
 * Caddy sends its log over UDP, so a slow or stopped collector can never hold up the
 * site. In a flood we count everything, but keep only some of the single requests.
 */
import { readFileSync } from "node:fs";
import { isBot, kindOf } from "./classify.ts";
import { parseEntry } from "./entry.ts";
import { type Batch, type Count, type Hit, minuteOf, type Store } from "./store.ts";

// Per flush, which comes every 2 seconds
const HITS_MAX = 200;
const ATTEMPTS_MAX = 200;
// Per minute
const SOURCES_MAX = 1000;

export class Collector {
  #store: Store;
  #counts = new Map<string, Batch["counts"][number]>();
  #sources = new Map<string, Batch["sources"][number]>();
  #hits: Hit[] = [];
  #attempts: Hit[] = [];
  /** The addresses already counted this minute */
  #seen = new Set<string>();
  #seenAt = 0;

  constructor(store: Store) {
    this.#store = store;
  }

  #count(at: number, host: string, name: Count, n = 1) {
    const key = `${at} ${host} ${name}`;
    const row = this.#counts.get(key);
    if (row) row.n += n;
    else this.#counts.set(key, { at, host, name, n });
  }

  add(line: string) {
    const entry = parseEntry(line);
    if (!entry) return;
    const { site, source, status, userAgent } = entry;
    if (userAgent === `spark-monitor/${this.#store.token}`) {
      this.#store.gauge(entry.at, "heard", 1);
      return;
    }
    const at = minuteOf(entry.at);
    const kind = kindOf(entry);
    this.#count(at, site.host, "requests");
    this.#count(at, site.host, "ms", entry.ms);
    this.#count(at, site.host, "bytes", entry.bytes);
    if (kind) {
      this.#count(at, site.host, "attempts");
      this.#count(at, site.host, kind);
    } else if (isBot(userAgent)) this.#count(at, site.host, "bots");
    if (status >= 500) this.#count(at, site.host, "errors");
    if (source === null) this.#count(at, site.host, "unaddressed");
    if (source) this.#countSource(at, source, kind !== null);

    const kept = kind ? this.#attempts : this.#hits;
    if (kept.length < (kind ? ATTEMPTS_MAX : HITS_MAX))
      kept.push({
        at: entry.at,
        host: site.host,
        source: source ?? "",
        method: entry.method,
        uri: entry.uri,
        status,
        ms: entry.ms,
        userAgent,
        kind: kind ?? "",
      });
  }

  #countSource(at: number, source: string, attempt: boolean) {
    if (at > this.#seenAt) {
      this.#seenAt = at;
      this.#seen.clear();
    }
    if (!this.#seen.has(source)) {
      if (this.#seen.size >= SOURCES_MAX) return;
      this.#seen.add(source);
    }
    const key = `${at} ${source}`;
    let row = this.#sources.get(key);
    if (!row) this.#sources.set(key, (row = { at, source, requests: 0, attempts: 0 }));
    row.requests++;
    if (attempt) row.attempts++;
  }

  /** Log lines that came faster than we could read them */
  missed(n: number, now = Date.now()) {
    this.#count(minuteOf(now), "", "missed", n);
  }

  flush() {
    const batch: Batch = {
      counts: [...this.#counts.values()],
      sources: [...this.#sources.values()],
      hits: [...this.#hits, ...this.#attempts].sort((a, b) => a.at - b.at),
    };
    if (!batch.counts.length) return;
    this.#store.write(batch);
    // Only now, so a failed write is tried again
    this.#counts.clear();
    this.#sources.clear();
    this.#hits = [];
    this.#attempts = [];
  }
}

/** How many packets Linux threw away because this port's queue was full. */
export function droppedPackets(port: number, table = readFileSync("/proc/net/udp", "utf8")) {
  const local = `:${port.toString(16).toUpperCase().padStart(4, "0")}`;
  let dropped = 0;
  for (const line of table.split("\n").slice(1)) {
    const fields = line.trim().split(/\s+/);
    if (fields[1]?.endsWith(local)) dropped += Number(fields.at(-1)) || 0;
  }
  return dropped;
}
