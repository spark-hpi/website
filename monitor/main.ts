/**
 * main.ts — starts the two halves. compose.yaml runs each in its own container:
 *   node main.ts collect     takes Caddy's log
 *   node main.ts dashboard   shows it, on this machine's Tailscale addresses, and
 *                            watches the machine
 * Without either, both on this machine only, for development (`npm run monitor`).
 */
import { createSocket } from "node:dgram";
import { createServer } from "node:http";
import { listenOnTailnet } from "../messages/tailnet.ts";
import { Collector, droppedPackets } from "./collector.ts";
import { watchMachine } from "./machine.ts";
import { dashboardServer } from "./server.ts";
import { MINUTE, Store } from "./store.ts";

const LOG_PORT = 9000;
const DASHBOARD_PORT = 8092;

const role = process.argv[2] ?? "development";
const path = process.env.DATABASE ?? "monitor.sqlite3";
const store = new Store(path);

function collect(host: string) {
  const collector = new Collector(store);
  const socket = createSocket({ type: "udp4", recvBufferSize: 4 * 1024 * 1024 });
  socket.on("message", (packet) => collector.add(packet.toString("utf8")));
  socket.on("error", (error) => {
    console.error(error);
    process.exit(1);
  });
  socket.bind(LOG_PORT, host, () => console.log(`taking Caddy's log on ${host}:${LOG_PORT}`));
  // For compose.yaml's health check
  createServer((_, res) => res.end("OK")).listen(LOG_PORT, "127.0.0.1");

  const attempt = (work: () => void) => () => {
    try {
      work();
    } catch (error) {
      console.error(error);
    }
  };
  let dropped = 0;
  const flush = attempt(() => {
    const now = droppedPackets(LOG_PORT);
    if (now > dropped) collector.missed(now - dropped);
    dropped = now;
    collector.flush();
  });
  setInterval(flush, 2_000);
  attempt(() => store.prune())();
  setInterval(attempt(() => store.prune()), 10 * MINUTE);
  for (const signal of ["SIGTERM", "SIGINT"] as const)
    process.on(signal, () => {
      flush();
      process.exit();
    });
}

function watch() {
  watchMachine(store, path, {
    inside: process.env.CHECK_INSIDE ?? "http://127.0.0.1/",
    outside: process.env.CHECK_OUTSIDE ?? "https://spark-hpi.de/",
  });
}

if (role === "collect") collect("0.0.0.0");
else if (role === "dashboard") {
  watch();
  listenOnTailnet(DASHBOARD_PORT, "dashboard", () => dashboardServer(store));
} else {
  collect("127.0.0.1");
  watch();
  dashboardServer(store).listen(DASHBOARD_PORT, "127.0.0.1", () =>
    console.log(`dashboard on http://localhost:${DASHBOARD_PORT}`),
  );
}
