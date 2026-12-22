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

export interface Build {
  name: string;
  text: string;
  /** Slug of the workshop that explains it. */
  guide?: string;
  /** Repositories, as [label, address]. */
  code?: [string, string][];
}

/**
 * "Build it yourself" on the homepage, below the Spox (which has its own
 * drawing there, SpoxPlan.astro). Workshops nobody lists here come after these
 * by themselves, see listBuilds() in src/lib/club.ts.
 */
export const BUILDS: Build[] = [
  {
    name: "Home server",
    text: "From an old laptop or a Raspberry Pi to your own server, with Docker, Home Assistant and a VPN.",
    guide: "how-to-home-server",
  },
  {
    name: "TRMNL e-ink display",
    text: "Write a plugin for it, print a case with a stand, or run your own server behind it.",
    guide: "trmnl-hackathon",
    code: [
      ["Plugins", "https://github.com/spark-hpi/trmnl-plugins"],
      ["Case", "https://github.com/spark-hpi/trmnl-case"],
      ["Server", "https://github.com/spark-hpi/larapaper"],
    ],
  },
  {
    name: "spark-sim",
    text: "Program a Zumo 2040 robot in the browser, with real MicroPython and MuJoCo physics. We built it for Maker Night.",
    code: [["Code", "https://github.com/spark-hpi/spark-sim"]],
  },
  {
    name: "Digital maker landscape",
    text: "Where to find other makers, the right tools, and places that make parts for you.",
    guide: "the-digital-maker-landscape",
  },
];

/** Organizations we have worked with, and what we did together. */
export const PARTNERS = [
  { name: "HPI Engine", href: "https://engine.hpi.de", note: "Supported Maker Night 2026" },
  { name: "HPI Maker Universe", href: "https://maker.hpi.de", note: `Where we meet every ${CLUB.weekly.day}` },
  { name: "Ambrosys", href: "https://ambrosys.de", note: "Supported Maker Night 2026" },
  { name: "TRMNL", href: "https://usetrmnl.com", note: "Hosted our hackathon in Berlin" },
] as const;
