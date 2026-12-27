import { request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, it } from "vitest";
import { dashboardServer } from "./server";
import { Store } from "./store";

let store: Store;
let server: Server;
beforeEach(async () => {
  store = new Store(":memory:");
  server = dashboardServer(store);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
});
afterEach(() => {
  server.close();
  server.closeAllConnections();
  store.close();
});

/** fetch() can't set Host, so this uses node:http */
const get = (path: string, headers: Record<string, string> = {}, method = "GET") =>
  new Promise<{ status: number; type: string; body: string }>((done, fail) => {
    const port = (server.address() as AddressInfo).port;
    request({ host: "127.0.0.1", port, path, headers, method }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => done({ status: res.statusCode!, type: res.headers["content-type"]!, body }));
    })
      .on("error", fail)
      .end();
  });

it("serves the page and its numbers", async () => {
  expect(await get("/")).toMatchObject({ status: 200, type: "text/html; charset=utf-8" });
  expect((await get("/page.js")).status).toBe(200);
  expect((await get("/page.css")).status).toBe(200);
  expect(JSON.parse((await get("/report?range=24h")).body).verdict.level).toBe("ok");
  expect(JSON.parse((await get("/requests?show=all&source=192.0.2.7")).body)).toEqual([]);
});

it("refuses everything else", async () => {
  expect((await get("/", { Host: "evil.example" })).status).toBe(403);
  expect((await get("/", { "Tailscale-Funnel-Request": "?1" })).status).toBe(403);
  expect((await get("/", {}, "POST")).status).toBe(405);
  expect((await get("/main.ts")).status).toBe(404);
  expect((await get("/constructor")).status).toBe(404);
  expect((await get("/report?range=constructor")).status).toBe(400);
  expect((await get("/requests?show=1")).status).toBe(400);
});
