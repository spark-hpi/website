import { describe, expect, it } from "vitest";
import { Limiter, SOURCE_LIMITS, sourceOf, TOTAL_LIMIT } from "./limits";

const [SHORT, DAILY] = SOURCE_LIMITS;

describe("Limiter", () => {
  it("stops one source after its limit and lets others send", () => {
    const limiter = new Limiter();
    for (let i = 0; i < SHORT.count; i++) expect(limiter.take("a", i)).toBe(true);
    expect(limiter.take("a", 10)).toBe(false);
    expect(limiter.take("b", 10)).toBe(true);
  });

  it("lets a source send again after the period; refused tries don't extend it", () => {
    const limiter = new Limiter();
    for (let i = 0; i < SHORT.count; i++) limiter.take("a", 0);
    expect(limiter.take("a", SHORT.period - 1)).toBe(false);
    expect(limiter.take("a", SHORT.period)).toBe(true);
  });

  it("stops a slow but steady source at the daily limit", () => {
    const limiter = new Limiter();
    let taken = 0;
    for (let now = 0; now < DAILY.period; now += SHORT.period / 2)
      if (limiter.take("a", now)) taken++;
    expect(taken).toBe(DAILY.count);
  });

  it("stops a flood from many sources", () => {
    const limiter = new Limiter();
    for (let i = 0; i < TOTAL_LIMIT.count; i++) expect(limiter.take(`s${i}`, 0)).toBe(true);
    expect(limiter.take("new", 1)).toBe(false);
    expect(limiter.take("new", TOTAL_LIMIT.period)).toBe(true);
  });

  it("forgets addresses after a day", () => {
    const limiter = new Limiter();
    limiter.take("a", 0);
    limiter.forget(DAILY.period);
    expect(limiter.size).toBe(0);
  });
});

describe("sourceOf", () => {
  it("keeps IPv4 addresses apart", () => {
    expect(sourceOf("192.0.2.1")).toBe("192.0.2.1");
    expect(sourceOf("::ffff:192.0.2.1")).toBe("192.0.2.1");
  });

  it("counts an IPv6 /64 network as one, however it's written", () => {
    const source = sourceOf("2001:db8:1:2::1");
    expect(source).toBe("2001:db8:1:2::/64");
    expect(sourceOf("2001:0DB8:0001:0002:aaaa:bbbb:cccc:dddd")).toBe(source);
    expect(sourceOf("2001:db8:1:3::1")).not.toBe(source);
    expect(sourceOf("::1")).toBe("0:0:0:0::/64");
  });

  it("counts everything unreadable as one", () => {
    expect(sourceOf("nonsense")).toBe("unknown");
    expect(sourceOf("")).toBe("unknown");
  });
});
