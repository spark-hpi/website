/** entry.ts — reads one line of Caddy's access log. */
import { BlockList, isIP, isIPv6 } from "node:net";
import { sourceOf } from "../messages/limits.ts";
import { siteOf, type Site } from "./sites.ts";

export interface Entry {
  at: number;
  site: Site;
  /**
   * Who asked, an IPv6 address as its /64 network. Empty where we don't store addresses,
   * and null if the proxy didn't tell us.
   */
  source: string | null;
  method: string;
  uri: string;
  status: number;
  /** Until the answer was sent, in milliseconds */
  ms: number;
  bytes: number;
  userAgent: string;
}

const URI_MAX = 1000;
const USER_AGENT_MAX = 300;

// Addresses that can't be a visitor's: the proxy's, Docker's, this machine's
const own = new BlockList();
for (const [net, bits] of [
  ["10.0.0.0", 8],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
] as const)
  own.addSubnet(net, bits, "ipv4");
own.addSubnet("fc00::", 7, "ipv6");
own.addSubnet("fe80::", 10, "ipv6");
own.addAddress("::1", "ipv6");
const isOwn = (ip: string) => own.check(ip, isIPv6(ip) ? "ipv6" : "ipv4");

const text = (value: unknown, max = 200) => String(value ?? "").slice(0, max);
const number = (value: unknown) => (Number.isFinite(value) ? (value as number) : 0);

export function parseEntry(line: string): Entry | null {
  let data: any;
  try {
    data = JSON.parse(line);
  } catch {
    return null;
  }
  const request = data?.request;
  if (typeof request !== "object" || request === null) return null;
  const site = siteOf(text(request.host));
  if (!site) return null;

  const header = (name: string) => {
    const value = request.headers?.[name];
    return Array.isArray(value) ? value.join(", ") : "";
  };
  const peer = text(request.remote_ip);
  // Only the last address in X-Forwarded-For is the proxy's word. Those before it are
  // the visitor's own claim. And only our proxy, which has a private address, is believed.
  const forwarded = header("X-Forwarded-For").split(",").at(-1)!.trim();
  let source: string | null = null;
  if (!site.addresses) source = "";
  else if (isIP(peer) && !isOwn(peer)) source = sourceOf(peer);
  else if (isIP(forwarded)) source = sourceOf(forwarded);

  return {
    at: Math.round(number(data.ts) * 1000) || Date.now(),
    site,
    source,
    method: text(request.method, 20),
    uri: text(request.uri, URI_MAX),
    status: number(data.status),
    ms: number(data.duration) * 1000,
    bytes: number(data.size),
    userAgent: header("User-Agent").slice(0, USER_AGENT_MAX),
  };
}
