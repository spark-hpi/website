/**
 * server.ts — the two web servers for visitors' messages.
 *
 * publicServer takes messages and has no way to read them. adminServer shows
 * them and has no login: everyone on the tailnet may read everything. main.ts
 * opens it only on the Tailscale addresses, and it refuses all other visitors.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { BlockList, isIPv6 } from "node:net";
import { adminPage } from "./admin-page.ts";
import { Limiter, sourceOf } from "./limits.ts";
import { parseMessage } from "./message.ts";
import type { Store } from "./store.ts";

const BODY_MAX = 16 * 1024;
const PAGE_SIZE = 50;

/** The body as text, or null if it's too long. */
async function readBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > BODY_MAX) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function serve(handle: (req: IncomingMessage, res: ServerResponse) => Promise<void>) {
  return createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, (req, res) => {
    handle(req, res).catch((error) => {
      // A visitor who hangs up halfway is no error of ours
      if (!req.destroyed || req.complete) console.error(error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
}

export function publicServer(store: Store, limiter = new Limiter()) {
  return serve(async (req, res) => {
    const reply = (status: number, code: string) => {
      // The rest of a refused body isn't read, so the connection can't be reused
      if (!req.complete) res.setHeader("Connection", "close");
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code }));
    };
    if (req.url === "/healthz") return reply(200, "OK");
    if (req.url !== "/api/messages") return reply(404, "NOT_FOUND");
    if (req.method !== "POST") return reply(405, "METHOD_NOT_ALLOWED");
    // Other sites' pages can't send JSON here without asking first, which we never allow
    if (!req.headers["content-type"]?.startsWith("application/json"))
      return reply(415, "JSON_ONLY");

    const body = await readBody(req);
    if (body === null) return reply(413, "TOO_LONG");
    const message = parseMessage(body);
    if (!message) return reply(400, "INVALID");

    // deploy/spark.caddy sets the header and replaces one a visitor sends.
    // Only development lacks it.
    const address = req.headers["x-real-ip"] ?? req.socket.remoteAddress ?? "";
    if (!limiter.take(sourceOf(String(address)))) return reply(429, "RATE_LIMITED");
    store.add(message);
    reply(201, "SENT");
  });
}

// Tailscale's own address ranges, and this machine itself
const tailnet = new BlockList();
tailnet.addSubnet("100.64.0.0", 10, "ipv4");
tailnet.addSubnet("fd7a:115c:a1e0::", 48, "ipv6");
tailnet.addSubnet("127.0.0.0", 8, "ipv4");
tailnet.addAddress("::1", "ipv6");

/** Someone on the server's local network could still send packets to its Tailscale address. */
export const isTailnet = (address = "") =>
  tailnet.check(address, isIPv6(address) ? "ipv6" : "ipv4");

/**
 * Names the admin answers to: localhost, a tailnet name, a bare name or address.
 * Any other domain would be a website pointing its own name at our address to
 * read the messages through a tailnet user's browser (DNS rebinding).
 */
export function isAdminHost(host = ""): boolean {
  const name = host.replace(/:\d+$/, "").toLowerCase();
  return /^(\[[\da-f:]+\]|\d+\.\d+\.\d+\.\d+|[\w-]+|[\w.-]+\.ts\.net)$/.test(name);
}

export function adminServer(store: Store) {
  return serve(async (req, res) => {
    const refuse = (status: number, text: string) => {
      res.writeHead(status, { "Content-Type": "text/plain", Connection: "close" });
      res.end(text);
    };
    if (!isTailnet(req.socket.remoteAddress)) return refuse(403, "Only for the tailnet.");
    // Tailscale marks what comes in from the internet through `tailscale funnel`
    if (req.headers["tailscale-funnel-request"])
      return refuse(403, "Only for the tailnet. Turn off tailscale funnel.");
    if (!isAdminHost(req.headers.host)) return refuse(403, "Unknown host name.");

    const url = new URL(req.url ?? "/", "http://admin");
    const wanted = Math.floor(Number(url.searchParams.get("page"))) || 1;

    const id = url.pathname.match(/^\/messages\/(\d{1,15})$/)?.[1];
    if (id && req.method === "POST") {
      // Only our own page's buttons, not a form on another site
      if (req.headers.origin?.replace(/^https?:\/\//, "") !== req.headers.host)
        return refuse(403, "Wrong origin.");
      const action = new URLSearchParams((await readBody(req)) ?? "").get("action");
      if (action === "read" || action === "unread") store.setRead(Number(id), action === "read");
      else if (action === "delete") store.delete(Number(id));
      else return refuse(400, "Unknown action.");
      res.writeHead(303, { Location: `/?page=${wanted}` }).end();
      return;
    }
    if (url.pathname !== "/" || req.method !== "GET") return refuse(404, "Not found.");

    const { total, unread } = store.count();
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(Math.max(1, wanted), pages);
    const messages = store.list(PAGE_SIZE, (page - 1) * PAGE_SIZE);
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      "Referrer-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(adminPage({ messages, total, unread, page, pages }));
  });
}
