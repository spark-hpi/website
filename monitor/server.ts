/**
 * server.ts — the dashboard's web server. It has no login: main.ts opens it only on the
 * Tailscale addresses, and it refuses everyone who isn't on the tailnet. It only reads.
 */
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { refusal } from "../messages/tailnet.ts";
import { KINDS, type Kind } from "./classify.ts";
import { isRange, report, Usual, type Range } from "./report.ts";
import { MINUTE, type HitFilter, type Store } from "./store.ts";

const file = (name: string, type: string) => ({
  type: `${type}; charset=utf-8`,
  body: readFileSync(new URL(`page/${name}`, import.meta.url)),
});
const HITS = 100;
// In a flood the tables are large, so several open pages share one answer
const FRESH = 4_000;

export function dashboardServer(store: Store) {
  const files: Record<string, ReturnType<typeof file>> = {
    "/": file("index.html", "text/html"),
    "/page.js": file("page.js", "text/javascript"),
    "/page.css": file("page.css", "text/css"),
  };
  const reports = new Map<Range, { at: number; body: string }>();
  let usual: { at: number; value: Usual } | undefined;

  const reportFor = (range: Range) => {
    const now = Date.now();
    let known = reports.get(range);
    if (!known || known.at < now - FRESH) {
      if (!usual || usual.at < now - 5 * MINUTE) usual = { at: now, value: new Usual(store, now) };
      known = { at: now, body: JSON.stringify(report(store, range, now, usual.value)) };
      reports.set(range, known);
    }
    return known.body;
  };

  return createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, (req, res) => {
    const reply = (status: number, type: string, body: string | Buffer) => {
      res.writeHead(status, {
        "Content-Type": type,
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(body);
    };
    const refuse = (status: number, text: string) => reply(status, "text/plain", text);
    try {
      const reason = refusal(req);
      if (reason) return refuse(403, reason);
      if (req.method !== "GET") return refuse(405, "Only GET.");

      const url = new URL(req.url ?? "/", "http://dashboard");
      if (Object.hasOwn(files, url.pathname)) {
        const { type, body } = files[url.pathname];
        return reply(200, type, body);
      }
      if (url.pathname === "/report") {
        const range = url.searchParams.get("range");
        if (!isRange(range)) return refuse(400, "Unknown range.");
        return reply(200, "application/json", reportFor(range));
      }
      if (url.pathname === "/requests") {
        const show = url.searchParams.get("show") ?? "attempts";
        if (!["attempts", "errors", "all"].includes(show)) return refuse(400, "Unknown filter.");
        const source = url.searchParams.get("source") ?? undefined;
        const hits = store
          .hits(show as HitFilter, HITS, source)
          .map((hit) => ({ ...hit, kind: hit.kind && KINDS[hit.kind as Kind] }));
        return reply(200, "application/json", JSON.stringify(hits));
      }
      refuse(404, "Not found.");
    } catch (error) {
      console.error(error);
      if (!res.headersSent) refuse(500, "Something went wrong. The log has more.");
    }
  });
}
