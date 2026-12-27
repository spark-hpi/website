/**
 * main.ts — starts the servers. In development (`npm run messages`) both on this
 * machine only. On the server, compose.yaml runs each in its own container:
 *   node main.ts public   takes messages
 *   node main.ts admin    the admin panel, on this machine's Tailscale addresses
 */
import type { Server } from "node:http";
import { networkInterfaces } from "node:os";
import { Limiter } from "./limits.ts";
import { adminServer, publicServer } from "./server.ts";
import { Store } from "./store.ts";

const role = process.argv[2] ?? "development";
const store = new Store(process.env.DATABASE ?? "messages.sqlite3");

function startPublic(host: string) {
  const limiter = new Limiter();
  // Addresses go after a day even when no new message comes in
  setInterval(() => limiter.forget(), 10 * 60_000).unref();
  publicServer(store, limiter).listen(8080, host, () =>
    console.log(`taking messages on http://${host}:8080/api/messages`),
  );
}

/**
 * Listens on the Tailscale addresses and nowhere else. After a reboot, Tailscale
 * may come up later than we do, so this keeps looking for them.
 */
function startAdminOnTailnet() {
  const servers = new Map<string, Server>();
  const look = () => {
    for (const { address, scopeid } of networkInterfaces().tailscale0 ?? []) {
      // scopeid: a link-local IPv6 address, which nobody types in
      if (scopeid || servers.has(address)) continue;
      const server = adminServer(store);
      servers.set(address, server);
      server.on("error", (error) => {
        console.error(error.message);
        servers.delete(address);
      });
      server.listen(8091, address, () => console.log(`admin on ${address}, port 8091`));
    }
  };
  look();
  if (!servers.size) console.log("waiting for Tailscale");
  setInterval(look, 5_000);
}

if (role === "public") startPublic("0.0.0.0");
else if (role === "admin") startAdminOnTailnet();
else {
  startPublic("127.0.0.1");
  adminServer(store).listen(8091, "127.0.0.1", () => console.log("admin on http://localhost:8091"));
}
