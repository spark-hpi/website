/**
 * main.ts — starts the servers. In development (`npm run messages`) both on this
 * machine only. On the server, compose.yaml runs each in its own container:
 *   node main.ts public   takes messages
 *   node main.ts admin    the admin panel, on this machine's Tailscale addresses
 */
import { Limiter } from "./limits.ts";
import { adminServer, publicServer } from "./server.ts";
import { Store } from "./store.ts";
import { listenOnTailnet } from "./tailnet.ts";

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

if (role === "public") startPublic("0.0.0.0");
else if (role === "admin") listenOnTailnet(8091, "admin", () => adminServer(store));
else {
  startPublic("127.0.0.1");
  adminServer(store).listen(8091, "127.0.0.1", () => console.log("admin on http://localhost:8091"));
}
