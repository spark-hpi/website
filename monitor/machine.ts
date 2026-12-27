/**
 * machine.ts — how the server itself is doing, and whether the site answers.
 * Runs on the host's network, so /proc shows the host's numbers, not the container's.
 */
import { readFileSync, statfsSync } from "node:fs";
import { request as http } from "node:http";
import { request as https } from "node:https";
import { SPARK } from "./sites.ts";
import { MINUTE, minuteOf, type Store } from "./store.ts";

/** Busy and total time of all processors since the start, from /proc/stat */
export function cpuTimes(stat: string): { busy: number; total: number } {
  const times = stat.split("\n", 1)[0].trim().split(/\s+/).slice(1, 9).map(Number);
  const total = times.reduce((a, b) => a + b, 0);
  return { busy: total - times[3] - times[4], total };
}

/** The share of memory in use, 0 to 1 */
export function memoryUse(meminfo: string): number {
  const field = (name: string) => Number(meminfo.match(new RegExp(`^${name}:\\s+(\\d+)`, "m"))?.[1]);
  return 1 - field("MemAvailable") / field("MemTotal");
}

/** Bytes received and sent since the start on the network card that leads out */
export function traffic(dev: string, route: string): { received: number; sent: number } {
  const card = route.split("\n").map((l) => l.split("\t")).find((f) => f[1] === "00000000")?.[0];
  const line = dev.split("\n").find((l) => l.trim().startsWith(`${card}:`));
  const fields = line?.split(":")[1].trim().split(/\s+/).map(Number) ?? [];
  return { received: fields[0] ?? 0, sent: fields[8] ?? 0 };
}

export function diskUse(path: string): number {
  const { blocks, bfree, bavail } = statfsSync(path);
  // As df counts it: what's reserved for root is neither used nor free
  return (blocks - bfree) / (blocks - bfree + bavail);
}

const read = (path: string) => readFileSync(path, "utf8");
const sample = () => ({
  at: Date.now(),
  ...cpuTimes(read("/proc/stat")),
  ...traffic(read("/proc/net/dev"), read("/proc/net/route")),
});

/** How long the homepage takes in milliseconds, or -1 if it doesn't come. */
function check(url: string, token: string): Promise<number> {
  return new Promise((done) => {
    const started = performance.now();
    const request = (url.startsWith("https") ? https : http)(
      url,
      {
        // The proxy is asked by its address, but must have the site's certificate
        servername: SPARK.host,
        headers: { Host: SPARK.host, "User-Agent": `spark-monitor/${token}` },
        signal: AbortSignal.timeout(10_000),
        agent: false,
      },
      (res) => {
        res.resume();
        res.on("end", () => done(res.statusCode === 200 ? performance.now() - started : -1));
        res.on("error", () => done(-1));
      },
    );
    request.on("error", () => done(-1));
    request.end();
  });
}

/**
 * Whether a failed check through the proxy means that visitors can't get through either.
 * Not if it never worked, because then this machine just can't reach the proxy, and not
 * if visitors' requests keep coming in.
 */
export function isOutage(store: Store, now: number): boolean {
  if (!store.everWorked("proxy")) return false;
  const visits = store.counts(minuteOf(now) - MINUTE, now + MINUTE, MINUTE);
  return !visits.some(({ name }) => name === "requests");
}

/** Once a minute, writes down the machine's load and whether the site answers. */
export function watchMachine(store: Store, disk: string, urls: { inside: string; proxy: string }) {
  let before = sample();
  const look = async () => {
    const after = sample();
    const seconds = (after.at - before.at) / 1000;
    store.gauge(after.at, "cpu", (after.busy - before.busy) / (after.total - before.total || 1));
    store.gauge(after.at, "memory", memoryUse(read("/proc/meminfo")));
    store.gauge(after.at, "disk", diskUse(disk));
    // After a restart of the card the counters start over
    store.gauge(after.at, "received", Math.max(0, after.received - before.received) / seconds);
    store.gauge(after.at, "sent", Math.max(0, after.sent - before.sent) / seconds);
    before = after;
    const [inside, proxy] = await Promise.all([
      check(urls.inside, store.token),
      check(urls.proxy, store.token),
    ]);
    store.gauge(after.at, "inside", inside);
    if (proxy >= 0 || isOutage(store, Date.now())) store.gauge(after.at, "proxy", proxy);
  };
  const run = () => look().catch(console.error);
  setTimeout(run, 2_000);
  setInterval(run, 60_000);
}
