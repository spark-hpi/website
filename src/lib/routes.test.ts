import { describe, expect, it } from "vitest";
import { WORKSHOPS_BASE, nodeUrl, workshopUrl } from "./routes";

describe("routes", () => {
  it("puts every workshop under WORKSHOPS_BASE", () => {
    expect(WORKSHOPS_BASE).toBe("/workshops");
    expect(workshopUrl("how-to-home-server")).toBe("/workshops/how-to-home-server");
  });

  it("maps each tier to its URL", () => {
    expect(nodeUrl({ depth: 0, slug: "ws" }, "ws")).toBe("/workshops/ws");
    expect(nodeUrl({ depth: 1, slug: "setup" }, "ws")).toBe("/workshops/ws#setup");
    expect(nodeUrl({ depth: 2, slug: "debian" }, "ws")).toBe("/workshops/ws/debian");
  });
});
