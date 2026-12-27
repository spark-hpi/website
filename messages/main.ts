/**
 * main.ts — starts both servers: `npm run messages` in development, the
 * container from compose.yaml on the server.
 */
import { Limiter } from "./limits.ts";
import { adminServer, publicServer } from "./server.ts";
import { Store } from "./store.ts";

const host = process.env.HOST ?? "127.0.0.1";
const store = new Store(process.env.DATABASE ?? "messages.sqlite3");
const limiter = new Limiter();

// Addresses go after a day even when no new message comes in
setInterval(() => limiter.forget(), 10 * 60_000).unref();

publicServer(store, limiter).listen(8080, host, () =>
  console.log(`taking messages on http://${host}:8080/api/messages`),
);
adminServer(store).listen(8081, host, () => console.log(`admin on http://${host}:8081`));
