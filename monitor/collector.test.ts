import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Collector, droppedPackets } from "./collector";
import { parseEntry } from "./entry";
import { cpuTimes, memoryUse, traffic } from "./machine";
import { DAY, KEEP_ADDRESSES, MINUTE, Store } from "./store";

const NOW = Date.UTC(2026, 11, 27, 20, 0, 30);

/** A line as Caddy writes it */
const line = ({
  uri = "/",
  status = 200,
  host = "spark-hpi.de",
  remote = "10.80.0.2",
  forwarded = "192.0.2.7",
  userAgent = "Mozilla/5.0 Firefox/140.0",
  at = NOW,
} = {}) =>
  JSON.stringify({
    level: "info",
    ts: at / 1000,
    msg: "handled request",
    request: {
      remote_ip: remote,
      method: "GET",
      host,
      uri,
      headers: {
        "User-Agent": [userAgent],
        ...(forwarded && { "X-Forwarded-For": [forwarded] }),
      },
    },
    duration: 0.0025,
    size: 1200,
    status,
  });

describe("parseEntry", () => {
  const source = (...args: Parameters<typeof line>) => parseEntry(line(...args))!.source;

  it("believes only the proxy's word on who asks", () => {
    expect(source()).toBe("192.0.2.7");
    // The visitor sent a header of their own, and the proxy added to it
    expect(source({ forwarded: "8.8.8.8, 192.0.2.7" })).toBe("192.0.2.7");
    // Someone who came past the proxy
    expect(source({ remote: "203.0.113.9", forwarded: "8.8.8.8" })).toBe("203.0.113.9");
    expect(source({ forwarded: "" })).toBeNull();
    expect(source({ forwarded: "nonsense" })).toBeNull();
  });

  it("counts an IPv6 network as one", () => {
    expect(source({ forwarded: "2001:db8:1:2:3:4:5:6" })).toBe("2001:db8:1:2::/64");
  });

  it("never has an address for Maker Night, even if Caddy sent one", () => {
    expect(source({ host: "makernight.spark-hpi.de" })).toBe("");
  });

  it("ignores what it can't read and other sites", () => {
    for (const bad of ["", "{", "null", "[]", "{}", '{"request":1}', '{"request":{}}'])
      expect(parseEntry(bad)).toBeNull();
    expect(parseEntry(line({ host: "example.org" }))).toBeNull();
    expect(parseEntry(line({ host: "www.spark-hpi.de" }))!.site.host).toBe("spark-hpi.de");
  });
});

describe("Collector", () => {
  let store: Store;
  let collector: Collector;
  beforeEach(() => {
    store = new Store(":memory:");
    collector = new Collector(store);
  });
  afterEach(() => store.close());
  const counts = () =>
    Object.fromEntries(store.counts(NOW - DAY, NOW + DAY, 10 * DAY).map((c) => [c.name, c.n]));

  it("adds up requests over several flushes", () => {
    collector.add(line());
    collector.flush();
    collector.add(line({ uri: "/.env", status: 404 }));
    collector.add(line({ status: 502 }));
    collector.flush();
    collector.flush();
    expect(counts()).toMatchObject({ requests: 3, attempts: 1, secrets: 1, errors: 1, ms: 7.5 });
    expect(store.sources(0, "requests", 5)).toMatchObject([
      { source: "192.0.2.7", requests: 3, attempts: 1 },
    ]);
    expect(store.hits("attempts", 5)).toMatchObject([{ uri: "/.env", kind: "secrets" }]);
    expect(store.hits("errors", 5)).toHaveLength(1);
  });

  it("counts a flood in full but keeps only some of its requests", () => {
    for (let i = 0; i < 5000; i++) collector.add(line({ forwarded: `198.51.${i >> 8}.${i & 255}` }));
    collector.add(line({ uri: "/.env" }));
    collector.flush();
    expect(counts().requests).toBe(5001);
    expect(store.hits("all", 1000)).toHaveLength(201);
    expect(store.hits("attempts", 10)).toHaveLength(1);
    expect(store.countSources(0).all).toBe(1000);
  });

  it("leaves out its own checks, but not somebody who claims to be one", () => {
    collector.add(line({ userAgent: `spark-monitor/${store.token}` }));
    collector.add(line({ userAgent: "spark-monitor/guess" }));
    collector.flush();
    expect(counts().requests).toBe(1);
    expect(store.latest("heard")).toHaveLength(1);
  });

  it("forgets addresses after a week and keeps the counts", () => {
    collector.add(line({ at: NOW - KEEP_ADDRESSES - MINUTE }));
    collector.add(line());
    collector.flush();
    store.prune(NOW);
    expect(store.hits("all", 5)).toHaveLength(1);
    expect(store.sources(0, "requests", 5)).toMatchObject([{ requests: 1 }]);
    expect(
      store.counts(0, NOW + DAY, 100 * DAY).filter((c) => c.name === "requests").reduce((n, c) => n + c.n, 0),
    ).toBe(2);
  });
});

it("reads Linux's numbers", () => {
  expect(cpuTimes("cpu  10 0 10 70 10 0 0 0 0 0\ncpu0 1")).toEqual({ busy: 20, total: 100 });
  expect(memoryUse("MemTotal: 1000 kB\nMemFree: 1 kB\nMemAvailable: 250 kB\n")).toBe(0.75);
  expect(
    traffic(
      "Inter-|\n face |\n    lo: 9 0 0 0 0 0 0 0 9 0\n  eth0: 100 1 0 0 0 0 0 0 200 1\n",
      "Iface\tDestination\nbr0\t0011\neth0\t00000000\t0101A8C0\n",
    ),
  ).toEqual({ received: 100, sent: 200 });
  const udp = "  sl  local_address rem ... drops\n 1: 00000000:2328 00000000:0000 07 0:0 0:0 0 0 0 5 2 0 42\n 2: 00000000:0035 x 7\n";
  expect(droppedPackets(9000, udp)).toBe(42);
});
