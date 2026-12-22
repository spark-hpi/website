/**
 * club.ts — facts about the club used on several pages. Change them here.
 */
export const CLUB = {
  email: "klub-spark-sprecher@hpi.de",
  github: "https://github.com/spark-hpi",
  weekly: { day: "Thursday", time: "18:00", place: "Maker Universe, HPI" },
};

/** One line per workshop, used where the docs frontmatter has no description. */
export const WORKSHOP_SUMMARIES: Record<string, string> = {
  "how-to-home-server": "Set up a server, install Docker and run Home Assistant.",
  "the-digital-maker-landscape": "Find makers, tools and places to get parts made.",
  "trmnl-hackathon": "Build an open-source plugin for a TRMNL e-ink display.",
};

/** Public repositories we show on the homepage, most interesting first. */
export const PROJECTS = [
  {
    name: "spark-sim",
    href: "https://github.com/spark-hpi/spark-sim",
    text: "A Zumo 2040 simulator in the browser: real MicroPython in WebAssembly and MuJoCo physics. Built for Maker Night.",
    tags: ["MicroPython", "WASM", "MuJoCo"],
  },
  {
    name: "spox",
    href: "https://github.com/spark-hpi/spox",
    text: "The Spark Sensor Box: firmware for our own sensor hardware.",
    tags: ["C++", "Hardware"],
  },
  {
    name: "trmnl-case",
    href: "https://github.com/spark-hpi/trmnl-case",
    text: "A 3D-printable case for the TRMNL board and display, with stand and wall mount.",
    tags: ["FreeCAD", "CERN-OHL-S"],
  },
  {
    name: "trmnl-plugins",
    href: "https://github.com/spark-hpi/trmnl-plugins",
    text: "The e-ink plugins from the Spark × TRMNL hackathon.",
    tags: ["E-ink", "Liquid"],
  },
  {
    name: "larapaper",
    href: "https://github.com/spark-hpi/larapaper",
    text: "Our fork of the self-hosted TRMNL server, plus a sandboxed serverless runner in Go.",
    tags: ["Laravel", "Go"],
  },
  {
    name: "docs",
    href: "https://github.com/spark-hpi/docs",
    text: "The written workshops on this site, as Markdown. Pull requests welcome.",
    tags: ["Markdown"],
  },
] as const;

/** Organisations we have worked with. `note` is what the homepage lens reveals. */
export const PARTNERS = [
  { name: "HPI Engine", href: "https://engine.hpi.de", note: "Supported Maker Night 2026" },
  { name: "HPI Maker Universe", href: "https://maker.hpi.de", note: `Where we meet every ${CLUB.weekly.day}` },
  { name: "Ambrosys", href: "https://ambrosys.de", note: "Supported Maker Night 2026" },
  { name: "TRMNL", href: "https://usetrmnl.com", note: "Hosted our hackathon in Berlin" },
] as const;
