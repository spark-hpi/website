# Spark

Source for [spark-hpi.de](https://spark-hpi.de), the website of Spark, a maker
club at the Hasso Plattner Institute. Workshops are authored in Markdown
(Obsidian-flavored: wikilinks, `up:` frontmatter, callouts) in
[spark-hpi/docs](https://github.com/spark-hpi/docs) and compiled into a static
Astro site.

## Prerequisites

- Node.js ≥ 22.18
- Git LFS (the docs repo stores its images in LFS; without it the build fails
  with `NoImageMetadata`)
- The workshop content. The canonical source is the separate repo
  **github.com/spark-hpi/docs** (workshops live under its `res/` folder).

## Setup

```sh
npm install
npm run sync          # clones spark-hpi/docs into ./content (gitignored)
cp .env.example .env  # sets CONTENT_PATH=./content/res
npm run dev
```

`CONTENT_PATH` points at the folder of workshops (here `./content/res`). Any
folder with this structure works — it does not have to be the docs repo:

```
<CONTENT_PATH>/
  01 Workshop Name.md               # workshop root
  01 Workshop Name/                 # optional child-page directory
    01 Intro.md                     # child pages; need `up: "[[01 Workshop Name]]"`
    02 Setup.md
    images/                         # images referenced by this workshop's pages
      cover.png
      diagram.svg
  02 Another Workshop.md
```

Child pages without an explicit `up:` in frontmatter are auto-parented to the
workshop whose name matches their enclosing folder.

## Authoring

- **Wikilinks:** `[[Other Workshop]]`, `[[Other Workshop|alias]]`,
  `[[Other Workshop#Heading]]`. Broken links render as muted strikethrough.
- **Images:** standard Markdown `![alt](images/foo.png)`. Images in
  `<workshop>/images/` are copied into `public/images/<workshop>/` at build
  time.
- **Callouts:** Obsidian-style. Supported types: `note`, `info`, `tip`,
  `success`, `warning`, `failure`, `danger`, `bug`, `example`, `quote`,
  `abstract`, `todo`, `question`. Fold markers (`+` / `-`) are parsed but
  ignored — callouts always render expanded.

  ```markdown
  > [!warning] Optional title
  > Body text.
  ```

- **Frontmatter** (all fields optional):

  ```yaml
  ---
  title: Workshop Name
  description: One-line homepage tagline
  order: 2                       # controls homepage order
  cover: images/my-workshop/cover.png
  authors: [Vadim, Lina]
  date: 2026-04-12
  up: "[[Parent Workshop]]"      # child pages only
  ---
  ```

## Commands

```sh
npm run dev       # dev server at http://localhost:4321 with hot reload
npm run build     # static build into dist/
npm run preview   # preview the built site locally
npm run sync      # pull (or clone) the docs repo into ./content
npm test          # vitest
npm run messages  # takes the homepage form's messages, admin at http://localhost:8081
```

## Deployment

`.github/workflows/pages.yaml` builds and deploys to GitHub Pages on every
push to `main` (custom domain spark-hpi.de). It checks out spark-hpi/docs with
LFS and builds with `CONTENT_PATH=content/res`. A push to the docs repo's
`main` triggers a rebuild through a `repository_dispatch` event
(`content-updated`), so new content goes live without touching this repo.

## Messages

Visitors can write to us at the top of the homepage. The service in `messages/`
stores what they send. One IP address may send 3 messages in 10 minutes and 20
a day, and all visitors together 100 an hour (`messages/limits.ts`).

The service has two ports. The public site passes only `/api/messages` on to the
first, which can't show messages. The second is the admin panel. It has **no
login**: whoever reaches it can read and delete everything. It listens only on
the server itself, at `127.0.0.1:8091`, and Tailscale passes it on to the tailnet.

Every deploy starts the service. The admin panel needs this once on the server.
Use `serve`, never `funnel`, which would open it to the internet:

```sh
sudo tailscale serve --bg --https=8444 http://127.0.0.1:8091
```

The messages are then at `https://spark.<tailnet>.ts.net:8444`. They are in the
Docker volume `spark-messages_data`. To back them up:

```sh
docker cp spark-messages-messages-1:/data/messages.sqlite3 .
```

## Where to look in the code

```
src/lib/load-content.ts  reads the markdown folder off disk
src/lib/hierarchy.ts     files → the workshop → chapter → subpage tree
src/lib/routes.ts        the ONE place a page's title, slug, and URL are decided
src/lib/rehype-markdown.ts  the remark/rehype plugins (markdown → HTML)
astro.config.mjs         where those plugins are registered into Astro
src/pages/               the routes (home, workshop, subpage, info, 404)
messages/                the service that takes visitors' messages, and its admin
```

Every module has a header comment explaining what it owns — start there.
