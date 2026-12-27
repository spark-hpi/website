import type { AddressInfo } from "node:net";
import { request, type Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SENDER_MAX, TEXT_MAX } from "./message";
import { adminServer, publicServer } from "./server";
import { Store } from "./store";
import { isAdminHost, isTailnet } from "./tailnet";

let store: Store;
let servers: Server[];
let publicUrl: string;
let adminUrl: string;

async function listen(server: Server) {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

beforeEach(async () => {
  store = new Store(":memory:");
  servers = [];
  publicUrl = await listen(publicServer(store));
  adminUrl = await listen(adminServer(store));
});
afterEach(() => {
  for (const server of servers) {
    server.close();
    server.closeAllConnections();
  }
  store.close();
});

const send = (body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${publicUrl}/api/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

/** fetch() can't set Host, so this one uses node:http */
const statusWith = (headers: Record<string, string>) =>
  new Promise<number>((done, fail) =>
    request(adminUrl, { headers }, (res) => {
      res.resume();
      done(res.statusCode!);
    })
      .on("error", fail)
      .end(),
  );

describe("public server", () => {
  it("stores a message", async () => {
    const res = await send({ text: " Hello\nyou ", sender: "ada@example.org" });
    expect(res.status).toBe(201);
    expect(store.list(10)).toMatchObject([
      { text: "Hello\nyou", sender: "ada@example.org", read: false },
    ]);
  });

  it.each([
    ["no JSON", "{"],
    ["null", "null"],
    ["no text", { sender: "x" }],
    ["a blank text", { text: " \n " }],
    ["a text that isn't one", { text: ["x"] }],
    ["a long text", { text: "x".repeat(TEXT_MAX + 1) }],
    ["a long sender", { text: "x", sender: "x".repeat(SENDER_MAX + 1) }],
  ])("refuses %s", async (_, body) => {
    expect((await send(body)).status).toBe(400);
    expect(store.count().total).toBe(0);
  });

  it("takes the longest message in any script", async () => {
    expect((await send({ text: "\n語".repeat(TEXT_MAX / 2) + "" })).status).toBe(201);
  });

  it("refuses a huge body and other content types", async () => {
    expect((await send("x".repeat(20_000))).status).toBe(413);
    expect((await send({ text: "x" }, { "Content-Type": "text/plain" })).status).toBe(415);
  });

  it("limits each visitor, also in a burst", async () => {
    const burst = await Promise.all(
      Array.from({ length: 10 }, () => send({ text: "x" }, { "X-Real-IP": "192.0.2.1" })),
    );
    expect(burst.filter((r) => r.status === 201)).toHaveLength(3);
    expect(burst.filter((r) => r.status === 429)).toHaveLength(7);
    expect((await send({ text: "x" }, { "X-Real-IP": "192.0.2.2" })).status).toBe(201);
    expect(store.count().total).toBe(4);
  });

  it("never shows messages", async () => {
    store.add({ text: "secret", sender: "" });
    for (const path of ["/", "/api/messages", "/messages/1", "/api/messages/1"]) {
      const res = await fetch(publicUrl + path);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(await res.text()).not.toContain("secret");
    }
  });
});

describe("admin server", () => {
  const act = (id: number, action: string, origin = adminUrl) =>
    fetch(`${adminUrl}/messages/${id}`, {
      method: "POST",
      headers: { Origin: origin },
      body: new URLSearchParams({ action }),
      redirect: "manual",
    });

  it("shows messages with their HTML escaped", async () => {
    store.add({ text: "<script>alert(1)</script>", sender: '"><img src=x>' });
    const html = await (await fetch(adminUrl)).text();
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
  });

  it("splits long lists into pages", async () => {
    for (let i = 1; i <= 51; i++) store.add({ text: `number-${i}.`, sender: "" });
    expect(await (await fetch(adminUrl)).text()).not.toContain("number-1.");
    expect(await (await fetch(`${adminUrl}/?page=2`)).text()).toContain("number-1.");
    expect((await fetch(`${adminUrl}/?page=-1e999`)).status).toBe(200);
  });

  it("marks as read and deletes", async () => {
    store.add({ text: "x", sender: "" });
    expect((await act(1, "read")).status).toBe(303);
    expect(store.count()).toEqual({ total: 1, unread: 0 });
    await act(1, "unread");
    expect(store.count().unread).toBe(1);
    await act(1, "delete");
    expect(store.count().total).toBe(0);
  });

  it("refuses forms from other sites", async () => {
    store.add({ text: "x", sender: "" });
    expect((await act(1, "delete", "https://evil.example")).status).toBe(403);
    expect((await act(1, "delete", "null")).status).toBe(403);
    expect(store.count().total).toBe(1);
  });

  it("refuses the internet and foreign host names", async () => {
    expect(await statusWith({ Host: "spark.example.ts.net:8091" })).toBe(200);
    expect(await statusWith({ "Tailscale-Funnel-Request": "?1" })).toBe(403);
    expect(await statusWith({ Host: "spark-hpi.de" })).toBe(403);
  });

  it("knows the tailnet's addresses", () => {
    for (const address of ["100.64.0.1", "100.127.255.254", "fd7a:115c:a1e0::1", "127.0.0.1"])
      expect(isTailnet(address), address).toBe(true);
    for (const address of [undefined, "", "192.168.1.5", "10.80.0.2", "100.128.0.1", "2001:db8::1", "::ffff:8.8.8.8"])
      expect(isTailnet(address), address).toBe(false);
  });

  it("knows its own names", () => {
    for (const host of ["localhost:8091", "spark:8091", "100.64.0.1", "[::1]:8091", "a.b.ts.net"])
      expect(isAdminHost(host), host).toBe(true);
    for (const host of [undefined, "", "evil.example", "ts.net.evil.example", "xts.net", "1.2.3.4.evil.example"])
      expect(isAdminHost(host), host).toBe(false);
  });
});
