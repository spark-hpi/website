/**
 * tailnet.ts — for pages without a login that only our tailnet may open: the messages'
 * admin panel and the traffic dashboard (monitor/, which copies this file into its image).
 */
import type { IncomingMessage, Server } from "node:http";
import { BlockList, isIPv6 } from "node:net";
import { networkInterfaces } from "node:os";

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
 * Names these pages answer to: localhost, a tailnet name, a bare name or address.
 * Any other domain would be a website pointing its own name at our address to
 * read the page through a tailnet user's browser (DNS rebinding).
 */
export function isAdminHost(host = ""): boolean {
  const name = host.replace(/:\d+$/, "").toLowerCase();
  return /^(\[[\da-f:]+\]|\d+\.\d+\.\d+\.\d+|[\w-]+|[\w.-]+\.ts\.net)$/.test(name);
}

/** Why this request may not see the page, or null if it may. */
export function refusal(req: IncomingMessage): string | null {
  if (!isTailnet(req.socket.remoteAddress)) return "Only for the tailnet.";
  // Tailscale marks what comes in from the internet through `tailscale funnel`
  if (req.headers["tailscale-funnel-request"])
    return "Only for the tailnet. Turn off tailscale funnel.";
  if (!isAdminHost(req.headers.host)) return "Unknown host name.";
  return null;
}

/**
 * Listens on the Tailscale addresses and nowhere else. After a reboot, Tailscale
 * may come up later than we do, so this keeps looking for them.
 */
export function listenOnTailnet(port: number, name: string, create: () => Server) {
  const servers = new Map<string, Server>();
  const look = () => {
    for (const { address, scopeid } of networkInterfaces().tailscale0 ?? []) {
      // scopeid: a link-local IPv6 address, which nobody types in
      if (scopeid || servers.has(address)) continue;
      const server = create();
      servers.set(address, server);
      server.on("error", (error) => {
        console.error(error.message);
        servers.delete(address);
      });
      server.listen(port, address, () => console.log(`${name} on ${address}, port ${port}`));
    }
  };
  look();
  if (!servers.size) console.log("waiting for Tailscale");
  setInterval(look, 5_000);
}
