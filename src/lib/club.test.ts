import { describe, expect, it } from "vitest";
import { axisDate, ditherIndex, eventDate, formatDateRange, kindLabel, listBuilds, newestFirst, splitByTime } from "./club";

const D = (s: string) => new Date(s + "T00:00:00Z");
const ev = (date: string, extra: { endDate?: string; draft?: boolean } = {}) => ({
  id: date,
  data: { date: D(date), endDate: extra.endDate ? D(extra.endDate) : undefined, draft: extra.draft },
});

describe("formatDateRange", () => {
  it("formats a single day", () => expect(formatDateRange(D("2026-07-01"))).toBe("1 Jul 2026"));
  it("collapses a range within a month", () =>
    expect(formatDateRange(D("2026-11-20"), D("2026-11-21"))).toBe("20–21 Nov 2026"));
  it("spans months", () => expect(formatDateRange(D("2026-11-30"), D("2026-12-02"))).toBe("30 Nov – 2 Dec 2026"));
  it("spans years", () =>
    expect(formatDateRange(D("2026-12-31"), D("2027-01-01"))).toBe("31 Dec 2026 – 1 Jan 2027"));
  it("treats an equal end as a single day", () => expect(formatDateRange(D("2026-07-01"), D("2026-07-01"))).toBe("1 Jul 2026"));
});

describe("eventDate", () => {
  it("uses the exact range by default", () =>
    expect(eventDate({ date: D("2026-11-20"), endDate: D("2026-11-21") })).toEqual({ label: "20–21 Nov 2026", iso: "2026-11-20" }));
  it("prefers a rough `when`, with a datetime only as precise as the year", () =>
    expect(eventDate({ date: D("2027-10-01"), when: "Fall 2027" })).toEqual({ label: "Fall 2027", iso: "2027" }));
});

describe("axisDate", () => {
  it("drops the year, which the axis shows once", () => {
    expect(axisDate({ date: D("2026-04-14") })).toBe("14 Apr");
    expect(axisDate({ date: D("2026-11-20"), endDate: D("2026-11-21") })).toBe("20–21 Nov");
    expect(axisDate({ date: D("2026-12-31"), endDate: D("2027-01-01") })).toBe("31 Dec – 1 Jan");
  });
  it("does the same for a rough `when`", () => {
    expect(axisDate({ date: D("2027-10-01"), when: "Fall 2027" })).toBe("Fall");
    expect(axisDate({ date: D("2026-06-01"), when: "May–June 2026" })).toBe("May–June");
  });
  it("keeps a year that is all there is", () => expect(axisDate({ date: D("2028-01-01"), when: "2028" })).toBe("2028"));
});

describe("kindLabel", () => {
  it("names the kind", () => expect(kindLabel({ title: "How To Home Server", kind: "workshop" })).toBe("Workshop"));
  it("says nothing the title already says", () => {
    expect(kindLabel({ title: "Spark × TRMNL Hackathon", kind: "hackathon" })).toBe("");
    expect(kindLabel({ title: "Summer kick-off 2026", kind: "kick-off" })).toBe("");
  });
});

describe("listBuilds", () => {
  const shops = [
    { slug: "a", url: "/workshops/a", title: "Shop A", text: "About A" },
    { slug: "b", url: "/workshops/b", title: "Shop B" },
  ];
  it("puts the guide first, then the code", () => {
    const [sim, a] = listBuilds(
      [
        { name: "Sim", text: "s", code: [["Code", "https://x.test"]] },
        { name: "Thing A", text: "t", guide: "a", code: [["Case", "https://y.test"]] },
      ],
      shops,
    );
    expect(sim.links).toEqual([["Code", "https://x.test"]]);
    expect(a.links).toEqual([["Guide", "/workshops/a"], ["Case", "https://y.test"]]);
  });
  it("adds workshops nobody listed", () =>
    expect(listBuilds([{ name: "Thing A", text: "t", guide: "a" }], shops).at(-1)).toEqual({
      name: "Shop B",
      text: undefined,
      links: [["Guide", "/workshops/b"]],
    }));
  it("drops a guide that is gone, and a build left without links", () =>
    expect(listBuilds([{ name: "Old", text: "o", guide: "gone" }], []).length).toBe(0));
});

describe("newestFirst / splitByTime", () => {
  const list = [ev("2026-04-14"), ev("2026-11-20", { endDate: "2026-11-21" }), ev("2026-07-01", { draft: true }), ev("2027-01-10")];

  it("drops drafts and sorts newest first", () =>
    expect(newestFirst(list).map((e) => e.id)).toEqual(["2027-01-10", "2026-11-20", "2026-04-14"]));

  it("keeps an event upcoming through its last day", () => {
    const { upcoming, past } = splitByTime(list, new Date("2026-11-21T22:00:00Z"));
    expect(upcoming.map((e) => e.id)).toEqual(["2026-11-20", "2027-01-10"]);
    expect(past.map((e) => e.id)).toEqual(["2026-04-14"]);
  });

  it("moves it to past the day after", () => {
    const { upcoming } = splitByTime(list, new Date("2026-11-22T00:00:00Z"));
    expect(upcoming.map((e) => e.id)).toEqual(["2027-01-10"]);
  });
});

describe("ditherIndex", () => {
  it("maps the ends of the range to the ends of the palette", () => {
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        expect(ditherIndex(0, x, y, 6)).toBe(0);
        expect(ditherIndex(1, x, y, 6)).toBe(5);
      }
  });
  it("mixes two neighbouring steps for a value between them", () => {
    const seen = new Set<number>();
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) seen.add(ditherIndex(0.5, x, y, 6));
    expect([...seen].sort()).toEqual([2, 3]);
  });
});
