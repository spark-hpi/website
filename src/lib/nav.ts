/**
 * nav.ts — the one list of top-level sections, shared by SiteHeader and the
 * homepage poster (RevealHero), which draws its own masthead.
 * Blog joins once a published post exists.
 */
import { WORKSHOPS_BASE } from "./routes";

// Checked with a plain glob, not getCollection("blog"): Astro warns on every
// page that queries an empty collection.
const posts = import.meta.glob<{ frontmatter: { draft?: boolean } }>(
  ["../content/blog/**/*.md", "!../content/blog/**/_*.md"],
  { eager: true },
);
const hasPosts = Object.values(posts).some((p) => !p.frontmatter.draft);

export const NAV = [
  { href: "/events", label: "Events" },
  { href: "/team", label: "Team" },
  { href: WORKSHOPS_BASE, label: "Workshops" },
  ...(hasPosts ? [{ href: "/blog", label: "Blog" }] : []),
];
