# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```sh
npm run dev          # astro dev — http://localhost:4321
npm run build        # static build into dist/
npm run preview      # serve the built site
npm run sync         # git pull (or clone) spark-hpi/docs into ./content
npm test             # vitest run --passWithNoTests
npm run test:watch   # vitest in watch mode
npx vitest run path/to/file.test.ts                  # single test file
npx vitest run -t "pattern"                          # filter by test name
npm run generate-link-previews                        # fetch OG metadata for new/stale external links, update src/data/link-previews.json
npm run refresh-link-previews                         # wipe src/data/link-previews.json, then regenerate it from scratch
```

Requires Node ≥ 22.12, Git LFS, and a `.env` with `CONTENT_PATH` pointing at the workshop Markdown folder. The canonical content is the separate repo **github.com/spark-hpi/docs**; `npm run sync` clones/pulls it into `./content` (gitignored), and `.env` sets `CONTENT_PATH=./content/res` (see `.env.example`). Without `CONTENT_PATH`, `loadContent()` throws and the site cannot build. The docs repo stores images in LFS: without `git lfs pull` they are pointer files and the build fails with `NoImageMetadata`.

**Deploy:** `.github/workflows/deploy.yaml` builds and tests on GitHub's runners, then deploys to the spark VM through the self-hosted runner (label `spark-deploy`) with `deploy/deploy.sh`, on every push to `main`, so work on branches. A push to the docs repo's `main` triggers a rebuild via `repository_dispatch` (`content-updated`).

## Architecture

This is a static Astro site: the club homepage of Spark, with the workshop docs as one section under `/workshops`. The workshops are a folder of Obsidian-flavored Markdown that lives **outside** the repo at `CONTENT_PATH` (the docs repo); this repo holds the site and the build pipeline. Club content (team, events, later blog) goes into this repo as Astro content collections.

### Content pipeline

1. **`astro.config.mjs`** — at config evaluation time, calls `copyImages(CONTENT_PATH, cwd)` (`src/lib/copy-images.ts`) which mirrors `<CONTENT_PATH>/<workshop>/images/` into `public/images/<workshop>/`. Editing `astro.config.mjs` re-runs this.
2. **`src/lib/load-content.ts`** scans `CONTENT_PATH` for `.md` files at root and one level deep. It parses frontmatter (`src/lib/frontmatter.ts`) and produces `RawPage`s. Pages in a workshop subdirectory with no explicit `up:` are **auto-parented** to the workshop whose name matches the enclosing folder.
3. **`src/lib/hierarchy.ts`** turns `RawPage[]` into a 3-tier `Hierarchy` (`depth: 0 | 1 | 2`). Lookups: `byFilename` (relpath, e.g. `"01 Foo/02 Bar.md"`) and `byBasename` (filename without extension, used by wikilink resolution). Children are sorted via `comparePages` in `src/lib/sort-key.ts` (numeric prefix → order frontmatter → title).
4. **`src/content.config.ts`** declares the `docs` content collection: a `glob()` loader over every `.md` file under `CONTENT_PATH`, with `generateId: ({entry}) => entry` so an entry's `id` equals its hierarchy `filename` (e.g. `"How to Home Server/Proxmox.md"`). Pages render **through this collection** — the route files look up the entry by `node.filename` and call Astro's `render(entry)` → `<Content/>` + `headings[]`. The *structure* (parent/tier/slug/url) still comes from `load-content.ts` + `hierarchy.ts` (the synchronous fs scan), NOT the collection; the collection is purely the render provider.

### Markdown rendering

Rendering is **native Astro** — there is no hand-rolled `unified` processor. Markdown is parsed and rendered by Astro's `render(entry)`, and the project's remark/rehype plugins are registered in **`astro.config.mjs`** under `markdown: { remarkPlugins, rehypePlugins }`. `smartypants: false` keeps straight quotes/dashes; `syntaxHighlight: false` + `rehypeHighlight` keeps highlight.js (`.hljs` spans) so the copy button and theme CSS keep working. Astro's built-in GFM runs around these plugins.

Pipeline order (after Astro's parse + GFM):
`remarkCallouts → remarkWikilinks → [Astro mdast→hast] → rehypeHeadingIds → rehypeWrapTables → rehypeImagePaths → rehypeLinkPreviewKeys → rehypeHighlight`

- **`rehype-markdown.ts`** holds three small rehype plugins: `rehypeHeadingIds` forces a `slugify()` id on every h1–h6 (overriding Astro's github-slugger, so all ids come from the single slugger); `rehypeWrapTables` wraps `<table>` for horizontal scroll; `rehypeImagePaths` rewrites `images/foo.png` → `/images/<workshopDir>/foo.png` (workshop dir = last two segments of the entry path), treats a numeric `title` as a max-width, and promotes lone-image paragraphs into `<figure class="md-figure">` with `alt` as caption (unless `alt` looks like a filename).
- **`remark-wikilinks.ts`** turns `[[Name]]`, `[[Name|alias]]`, `[[Name#Heading]]`, and image embeds `![[file.png|200|caption]]` into mdast links/images. Resolution is via the `WikiResolver` built from the hierarchy by `buildWikiResolver` (also in this file), called once at config time in `astro.config.mjs`. Unresolved names render as `<span class="broken">` (muted strikethrough).
- **`remark-callouts.ts`** parses Obsidian `> [!type] Title` callouts. Fold markers (`+`/`-`) parse but are ignored.
- **`toc.ts`** builds the sidebar TOC from Astro's `headings[]` (`headingsToToc` recomputes each id as `slugify(heading.text)`, ignoring Astro's own `headings[].slug`, so the TOC ids match the DOM ids by construction). The two route files feed the result to `TocRail.astro` + `ScrollSpy.astro`. Wiki-linked sub-pages are merged in under their parent chapter; glossary pages (title `/^glossary$/i`) are split out. The `Footnotes` heading is filtered out of the TOC.

**Single-slugger invariant:** every heading id, every `[[Page#Heading]]` wikilink anchor, every link-preview heading key, and the TOC's `data-toc-link` all come from the same `slugify()`. If you swap the heading-id generator you must swap the others, or in-page anchors silently 404.

### Link previews (hover popovers)

`src/lib/previews.ts` exports two entry points. `buildPreviewMap` (memoized) runs at build time inside `LinkPreviews.astro` (workshop pages only, via `Docs.astro`): it walks every node to register internal preview entries (workshop / chapter / subpage / heading-anchored) and reads external-link metadata from the committed cache — it never touches the network, so `astro dev`/`astro build` startup isn't blocked on OpenGraph fetches. `generateLinkPreviews` does the actual fetching: it's invoked by `scripts/generate-link-previews.ts` (`npm run generate-link-previews`), which walks the same hierarchy, fetches OpenGraph metadata for any external `https?://` link not already cached (or whose cached failure is stale), and writes `src/data/link-previews.json`. Failed fetches are remembered for 7 days. `npm run refresh-link-previews` wipes the cache and re-runs the generator.

The preview map is serialized into a `<script type="application/json" id="link-previews">` tag by `LinkPreviews.astro`; an inline script there wires hover behavior. Anchor keys come from `rehype-link-preview-keys.ts`, which adds `data-preview-key` attributes during rendering.

### Routing and layouts

- `src/pages/index.astro` — homepage: the reveal poster (`RevealHero.astro`), then coming up, timeline, about + what we do, workshops, Tuesdays, open-source projects, partners, join. Styles in `src/styles/home.css`
- `src/pages/events/index.astro` + `events/[slug].astro` — events from the `events` collection (`src/content/events/*.md`)
- `src/pages/team.astro` — team from the `team` collection (`src/content/team.yaml`; names and roles only, no e-mails)
- `src/pages/blog/index.astro` + `blog/[slug].astro` — the `blog` collection (`src/content/blog/`, `_template.md` documents the fields). The Blog nav link appears once a non-draft post exists.
- `src/pages/impressum.astro` — legal notice (§ 5 DDG)
- `src/pages/workshops/index.astro` — workshop list (`WorkshopList.astro`)
- `src/pages/workshops/[workshop]/index.astro` — workshop page; `getStaticPaths` lists every depth-0 node
- `src/pages/workshops/[workshop]/[subpage].astro` — depth-2 subpages
- `src/pages/info.astro`, `src/pages/404.astro`
- Workshop URLs come from `src/lib/routes.ts`: `WORKSHOPS_BASE` (`/workshops`) + `workshopUrl()`/`nodeUrl()`, precomputed onto `node.url` by `hierarchy.ts`. Build URLs from `node.url`, never by hand. Slugs: `slugify(stripNumericPrefix(title || shortName(filename)))` — so `"01 My Workshop.md"` → `/workshops/my-workshop`. The wiki resolver and route generation MUST use the same slug rules.
- `astro.config.mjs` generates `redirects` from every old root-level workshop URL (`/how-to-home-server/...`) to its `/workshops/...` URL (static meta-refresh pages; the sitemap skips them).
- **Layouts:** `Base.astro` = head, pre-paint theme script, `SiteHeader` and `SiteFooter`. `NAV` in `src/lib/nav.ts` is the one place to add sections; both `SiteHeader` and the homepage poster read it. Pages must not render header/footer themselves; the one exception is the homepage, which passes `header={false}` because its poster carries its own masthead. `Docs.astro` wraps Base for workshop pages and adds `LinkPreviews` + `CodeCopy`, so non-docs pages don't ship the preview map.

### Reveal poster (homepage)

`RevealHero.astro` + `src/styles/reveal.css` draw the poster: the SPARK wordmark, a chrome star, and an X-ray lens that reveals the circuit board in the star and, by default, swaps the intro for the motto ("Hardware or nothing."; the picker also offers the wordmark and "The maker club" routed as traces). The behaviour is plain JS in `public/reveal/`: `reveal.js` (the one lens for the whole homepage, X-ray switch, star-finish/board/reveal pickers, keys 1-8), `mirror.js` + `mirror-map.js` (WebGL chrome, from `../spark-local`, generated by spark-chrome-studies; mirror.js takes the board from the drawing layer's `<img>`, and 2x boards), `slogan.js` (trace lettering). Defaults: reveal motto, star finish mirror, board mix (`public/reveal/board.webp`; `board-production.webp` and `board-macro.webp` are the alternatives, all 2508 px). A visitor's picks persist in localStorage (`spark.reveal`, `spark.starFinish`, `spark.board`) and win over the defaults. Star finishes are `public/reveal/stars/*.webp`.

The rest of the homepage reuses the poster's vocabulary (`home.css`): Clash Grotesk on paper, the blueprint grid, white traces, copper pads. There is one lens: `reveal.js` follows the mouse over all of `main` (touch: the poster only) and clips the poster's drawing, the grid behind the paper (`.lens-field`, from `PageLens.astro`, under all content) and every X-ray layer (`.xr`, absolutely positioned over its host) to the same outline, so it crosses from the poster into the page without a seam; the X-ray switch opens the whole page. A layer marks something with more behind it: event `facts` on timeline photos, a workshop's chapters behind its summary, each partner's `note` (`src/data/club.ts`), the circuit board inside the Join star. To add one, put an `.xr` element in a positioned host; the lens finds it. All grids (poster drawing, field, timeline strip, Join band, layers) start at the field's corner: `PageLens.astro` sets `--gx`/`--gy` on each (ResizeObserver on `main`), so they form one continuous board; a new grid element needs adding to its selector. Keyboard focus shows a link's layer whole.

### Voxel star (`src/components/voxel/`)

The voxel star (no longer on the homepage, which uses the reveal poster) is a Three.js voxel system, loaded only on capable devices via dynamic import in `VoxelStar.astro`.

- **`index.ts`** is the entry: rasterizes `/star_monocolor.svg` to a mask (`rasterize.ts`), voxelizes (`voxelize.ts`), creates `InstancedMesh`es (`skin-solid.ts`), runs a fixed-step physics loop (`physics.ts`) and a per-mode force function.
- **Modes** (`modes/{explode,repel,magnet,tilt,gravity}.ts`) implement the `Mode` interface and self-register via `modes/index.ts`. Mobile (`hover: none` + `pointer: coarse`) is forced to `explode`. `prefers-reduced-motion` forces `idle: still` unless overridden by `localStorage["spark-voxel-idle-override"]`.
- **`settings.ts`** owns the `VoxelSettings` shape, `RANGES` (clamps), localStorage key `spark-voxel-settings`, and emits a `SETTINGS_EVENT` (`spark:voxel-settings`) custom event that `init()` subscribes to for live updates.
- **`theme.ts`** watches `--fg` so the voxel re-colors with theme switches.
- Disable via `?voxel=off` query param or by setting `enabled: false` in saved settings.

### Theming

Dark is the default: `<html data-theme="dark">`, and Base.astro's inline pre-paint script switches to light only when `localStorage["spark-theme"]` is `"light"` (the footer button toggles dark ⇄ light; an old stored `"system"` counts as dark). It also applies the per-theme color overrides (`spark-colors-light` / `spark-colors-dark`) to `--bg`/`--fg`/`--link` before first paint. The palette is the poster's, for every page, in `:root` of `src/styles/global.css`: paper `--bg`, ink `--fg`, one blue `--link`, and the blueprint board `--grid`/`--lines`/`--trace`/`--pad`; `.start` (reveal.css) only aliases them as `--paper`/`--ink`/`--blue`.

### Club content and brand

- Collections `events`, `team`, `blog` are declared in `src/content.config.ts` next to `docs`. Shared helpers (date ranges, newest-first, upcoming/past split, Bayer dither for the avatars) are in `src/lib/club.ts` (tested); club facts (contact, weekly meetup, projects, partners) in `src/data/club.ts`.
- **Spark Lens** images: `npm run lens` (`scripts/spark-lens.ts`) turns photos (per event: `<slug>` = cover, `<slug>-N` = gallery; Maker Night photos may come from both days, Friday and Saturday) from the club Nextcloud (`SPARK_NEXTCLOUD`, default `~/repos/spark/nextcloud`; on some machines `~/Nextcloud/Sporga`) listed in `scripts/lens-photos.json` into WebPs in the tones of one colorway (a smooth gradient map, no dithering; 1200 px wide, 1600 for 16:9) in `public/media/lens/`. The crop finds the subject by itself (`attention`); an entry's `position` ("north", "centre", …) overrides that, which portrait photos often need. They are committed, so the build doesn't need the Nextcloud. Show them with `Lens.astro` (hatched frame, colorway swatches). An entry's `aspect` (e.g. 0.75) makes a portrait crop; `Lens` frames every photo in its own shape (`src/lib/lens.ts` reads it from `lens-photos.json`), and on wide screens the event gallery is one row at one height, each tile as wide as its photo. The homepage timeline is `Timeline.astro`: a strip of blueprint board with one copper pad per event, past and upcoming. Upcoming events are teasers (a dashed empty footprint, a blank board showing the date); an event's optional `facts` list is what the lens reveals on its photo, or what a photo-less past event shows on its board. An event whose day isn't known gets `when: "Fall 2027"` (shown instead of the date everywhere, through `eventDate()` in `src/lib/club.ts`); its `date` then only sorts it. Colorways are in `src/data/colorways.ts`; purple P1 is for Maker Night only. Photos are monochrome, one hue per event so no two look alike: P1 Maker Night, P10 Home Server, P14 Totality (Spox), P15 the homepage's Thursdays photos, P26 Ember (TRMNL), P27 Fuchsia (kick-off SS26), P28 Verdigris (kick-off WS26). Give a new event a monochrome colorway nobody uses yet.
- The wordmark (`Wordmark.astro`) is the Clash Display Semibold lettering (SPARK + THE MAKER CLUB) as SVG outlines in `src/assets/brand/`. No Telegram link on the site (Vadim, 10.12.). Every page speaks Clash Grotesk (`--display`, `public/fonts/ClashGrotesk-Variable.woff2`) for headings, labels, navigation and buttons (pills); long text (workshop prose, event bodies) stays EB Garamond, and Departure Mono is for code only. `SiteHeader.astro` mirrors the poster's masthead. The team page shows the whole core team in one grid in `team.yaml` order (four columns on desktop: the four club speakers, then everyone else on the row below), each avatar mounted on a piece of board, then a band to write to the speakers. `Wordmark.astro` is no longer used by the header.
- `PixelAvatar.astro` draws a dithered star per team member until there are photos.

## Conventions

- Tests live alongside source as `*.test.ts` and run in node (`vitest.config.ts`). Pure logic modules (slugify, sort-key, hierarchy, frontmatter, remark plugins, voxel math) have unit tests; rendering/Astro layers don't.
- TypeScript is `astro/tsconfigs/strict`. No build-time TS check beyond what Astro runs.
- The repo uses Astro v6; the only integration is `@astrojs/sitemap` (needs `site` in `astro.config.mjs`).
- Do not add a `Co-Authored-By: Claude` trailer to commits — the user wants human-only attribution.
