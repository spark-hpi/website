/**
 * store.ts — what we know about the traffic, in a SQLite file.
 *
 *   counts   per minute and site: requests, errors, attack attempts by kind. No addresses.
 *   gauges   per minute: the machine's load, and whether the site answered.
 *   sources  per minute and address: how many requests. Deleted after a week.
 *   hits     single requests. Deleted after a week.
 *
 * The collector and the dashboard each have the file open. A flood mustn't fill the disk,
 * so the last two also have a maximum number of rows.
 */
import { randomBytes } from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { Kind } from "./classify.ts";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
export const KEEP_ADDRESSES = 7 * DAY;
export const KEEP_COUNTS = 90 * DAY;
const HITS_MAX = 300_000;
const SOURCES_MAX = 300_000;

export const minuteOf = (at: number) => Math.floor(at / MINUTE) * MINUTE;

export type Count =
  "requests" | "bots" | "errors" | "attempts" | "ms" | "bytes" | "missed" | "unaddressed" | Kind;
export type Gauge =
  "cpu" | "memory" | "disk" | "received" | "sent" | "inside" | "proxy" | "heard";

export interface Hit {
  at: number;
  host: string;
  source: string;
  method: string;
  uri: string;
  status: number;
  ms: number;
  userAgent: string;
  /** Empty for an ordinary request */
  kind: Kind | "";
}

export interface SourceRow {
  source: string;
  requests: number;
  attempts: number;
  firstAt: number;
  lastAt: number;
}

export interface Batch {
  counts: { at: number; host: string; name: Count; n: number }[];
  sources: { at: number; source: string; requests: number; attempts: number }[];
  hits: Hit[];
}

export type HitFilter = "attempts" | "errors" | "all";

export class Store {
  #db: DatabaseSync;
  /** Our own checks carry it, so that nobody else can pass their requests off as one */
  readonly token: string;

  constructor(path: string) {
    this.#db = new DatabaseSync(path);
    this.#db.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA temp_store = MEMORY;
      CREATE TABLE IF NOT EXISTS counts (
        at INTEGER, host TEXT, name TEXT, n REAL NOT NULL,
        PRIMARY KEY (at, host, name)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS gauges (
        at INTEGER, name TEXT, value REAL NOT NULL,
        PRIMARY KEY (at, name)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS sources (
        at INTEGER, source TEXT, requests INTEGER NOT NULL, attempts INTEGER NOT NULL,
        PRIMARY KEY (at, source)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS hits (
        id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, host TEXT NOT NULL,
        source TEXT NOT NULL, method TEXT NOT NULL, uri TEXT NOT NULL,
        status INTEGER NOT NULL, ms REAL NOT NULL, user_agent TEXT NOT NULL, kind TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS hits_at ON hits (at);
      CREATE INDEX IF NOT EXISTS hits_source ON hits (source, id);
      CREATE INDEX IF NOT EXISTS hits_attempts ON hits (id) WHERE kind <> '';
      CREATE INDEX IF NOT EXISTS hits_errors ON hits (id) WHERE status >= 500;
      CREATE TABLE IF NOT EXISTS meta (name TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
    this.#db
      .prepare("INSERT OR IGNORE INTO meta VALUES ('token', ?)")
      .run(randomBytes(16).toString("hex"));
    this.token = String(
      this.#db.prepare("SELECT value FROM meta WHERE name = 'token'").get()!.value,
    );
  }

  #all<T>(sql: string, ...values: SQLInputValue[]): T[] {
    return this.#db.prepare(sql).all(...values) as T[];
  }

  write({ counts, sources, hits }: Batch) {
    this.#db.exec("BEGIN IMMEDIATE");
    try {
      const count = this.#db.prepare(
        `INSERT INTO counts VALUES (?, ?, ?, ?)
         ON CONFLICT DO UPDATE SET n = n + excluded.n`,
      );
      for (const { at, host, name, n } of counts) count.run(at, host, name, n);
      const source = this.#db.prepare(
        `INSERT INTO sources VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET
         requests = requests + excluded.requests, attempts = attempts + excluded.attempts`,
      );
      for (const s of sources) source.run(s.at, s.source, s.requests, s.attempts);
      const hit = this.#db.prepare(
        `INSERT INTO hits (at, host, source, method, uri, status, ms, user_agent, kind)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const h of hits)
        hit.run(h.at, h.host, h.source, h.method, h.uri, h.status, h.ms, h.userAgent, h.kind);
      this.#db.exec("COMMIT");
    } catch (error) {
      this.#db.exec("ROLLBACK");
      throw error;
    }
  }

  gauge(at: number, name: Gauge, value: number) {
    this.#db
      .prepare("INSERT INTO gauges VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET value = excluded.value")
      .run(minuteOf(at), name, value);
  }

  prune(now = Date.now()) {
    const run = (sql: string, ...values: number[]) => this.#db.prepare(sql).run(...values);
    run("DELETE FROM hits WHERE at < ?", now - KEEP_ADDRESSES);
    run("DELETE FROM hits WHERE id <= (SELECT max(id) FROM hits) - ?", HITS_MAX);
    run("DELETE FROM sources WHERE at < ?", now - KEEP_ADDRESSES);
    run(
      `DELETE FROM sources WHERE at <=
       (SELECT at FROM sources ORDER BY at DESC LIMIT 1 OFFSET ?)`,
      SOURCES_MAX,
    );
    run("DELETE FROM counts WHERE at < ?", now - KEEP_COUNTS);
    run("DELETE FROM gauges WHERE at < ?", now - KEEP_COUNTS);
  }

  // JavaScript's numbers arrive in SQLite as decimals, which wouldn't round down: hence
  // the CASTs.

  /** Sums per bucket of `step` milliseconds, site and name */
  counts(from: number, to: number, step: number) {
    return this.#all<{ at: number; host: string; name: Count; n: number }>(
      `SELECT at / CAST(?1 AS INTEGER) * CAST(?1 AS INTEGER) AS at, host, name, sum(n) AS n FROM counts
       WHERE at >= ?2 AND at < ?3 GROUP BY 1, 2, 3 ORDER BY 1`,
      step, from, to,
    );
  }

  /** Per bucket the average and the lowest value (a check that failed is -1) */
  gauges(from: number, to: number, step: number) {
    return this.#all<{ at: number; name: Gauge; average: number; lowest: number }>(
      `SELECT at / CAST(?1 AS INTEGER) * CAST(?1 AS INTEGER) AS at, name, avg(value) AS average, min(value) AS lowest FROM gauges
       WHERE at >= ?2 AND at < ?3 GROUP BY 1, 2 ORDER BY 1`,
      step, from, to,
    );
  }

  /** The last values of a gauge, newest first */
  latest(name: Gauge, limit = 1) {
    return this.#all<{ at: number; value: number }>(
      "SELECT at, value FROM gauges WHERE name = ? ORDER BY at DESC LIMIT ?",
      name, limit,
    );
  }

  /** Whether a check of the homepage ever succeeded */
  everWorked(name: "inside" | "proxy"): boolean {
    return this.#all("SELECT 1 FROM gauges WHERE name = ? AND value >= 0 LIMIT 1", name).length > 0;
  }

  sources(from: number, order: "requests" | "attempts", limit: number): SourceRow[] {
    return this.#all<SourceRow>(
      `SELECT source, sum(requests) AS requests, sum(attempts) AS attempts,
         min(at) AS firstAt, max(at) AS lastAt
       FROM sources WHERE at >= ? GROUP BY source HAVING sum(${order}) > 0
       ORDER BY sum(${order}) DESC, lastAt DESC LIMIT ?`,
      from, limit,
    );
  }

  countSources(from: number): { all: number; attempts: number } {
    return this.#all<{ all: number; attempts: number }>(
      `SELECT count(DISTINCT source) AS "all",
         count(DISTINCT source) FILTER (WHERE attempts > 0) AS attempts
       FROM sources WHERE at >= ?`,
      from,
    )[0];
  }

  hits(filter: HitFilter, limit: number, source?: string): Hit[] {
    const where = [
      filter === "attempts" ? "kind <> ''" : filter === "errors" ? "status >= 500" : "1",
      source === undefined ? "1" : "source = ?",
    ].join(" AND ");
    return this.#all<Hit>(
      `SELECT at, host, source, method, uri, status, ms, user_agent AS userAgent, kind
       FROM hits WHERE ${where} ORDER BY id DESC LIMIT ?`,
      ...(source === undefined ? [limit] : [source, limit]),
    );
  }

  /** Attempts to fetch something that isn't ours, which still got a page */
  answered(host: string, from: number, limit: number): Hit[] {
    return this.#all<Hit>(
      `SELECT at, host, source, method, uri, status, ms, user_agent AS userAgent, kind
       FROM hits WHERE at >= ? AND host = ? AND kind IN ('secrets', 'exploits')
         AND status BETWEEN 200 AND 299 AND method <> 'OPTIONS' ORDER BY id DESC LIMIT ?`,
      from, host, limit,
    );
  }

  close() {
    this.#db.close();
  }
}
