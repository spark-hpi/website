# Spark

The website [spark-hpi.de](https://spark-hpi.de) of Spark, the maker club at the Hasso Plattner Institute.

## The site

`site/` is what the server serves: plain HTML, CSS and JavaScript, no build step. **It is generated, don't edit it here.**
It comes from the Spark design repository (this state: `599f73e`), from the repository's root:

```sh
(cd design/home && sh tools/build.sh)                  # pages from their sources
python3 design/home/tools/release.py /tmp/site          # the clean copy, with a list of what is still open
python3 testsite/pr/prepare.py <clone of this repo>     # puts it here as one commit
```

`npm run preview` shows it at http://localhost:4321.

The guides under `/projects/home-server/guide/` are a snapshot of
[spark-hpi/docs](https://github.com/spark-hpi/docs): a push there no longer changes the live site by itself.

## Licences

`LICENSE.md` (EUPL) is for our code. Other terms apply to: `site/kart/` (GPL, from TuxKart, see `site/kart/CREDITS.md`),
`site/assets/board/` (CERN OHL 1.2, see `ATTRIBUTION.txt` there), the fonts (their licences lie beside them or with their makers),
logos of partners (theirs) and photos of people (not to be reused).

## Deployment

`.github/workflows/deploy.yaml` runs the tests and puts `site/` live on the spark VM on every push to `main`
(`deploy/deploy.sh`, `deploy/spark.caddy`).

## Messages

The new site's form opens the visitor's own mail app and does not use this service any more. It still runs for what it holds. The service in `messages/`
stores what they send. One IP address may send 3 messages in 10 minutes and 20
a day, and all visitors together 100 an hour (`messages/limits.ts`).

The service runs as two containers. The public site passes only `/api/messages`
on to the first, which can't show messages. The second is the admin panel, at
<http://spark:8091> or the server's Tailscale IP, port 8091. It listens only on
the Tailscale addresses and refuses visitors from anywhere else. It has **no
login**: everyone on the tailnet who can reach the server can read and delete
everything.

Every deploy starts both. The messages are in the Docker volume
`spark-messages_data`. To back them up:

```sh
docker cp spark-messages-messages-1:/data/messages.sqlite3 .
```

## Traffic dashboard

<http://spark:8092>, or the server's Tailscale IP, port 8092, shows whether the
site is under attack: how many requests come in compared to the same time on
other days, who tries to break in and with what, whether the site answers, and
how busy the server is. Like the messages, it is only on the tailnet and has
**no login**.

Caddy sends its access log to the service in `monitor/` (the `log` blocks in
`deploy/spark.caddy`). If the service is down, the sites run on without it.

- **What counts as an attack:** the numbers are at the top of
  `monitor/assess.ts`, the patterns of attack attempts in `monitor/classify.ts`.
- **What it can't see:** what the proxy in front of the server stops, or a flood
  that already overloads the proxy. It then says that visitors can't reach the
  site, because it also opens the homepage through the proxy once a minute. It
  does so over Tailscale (`CHECK_PROXY` in `monitor/compose.yaml`), since the
  server can't reach its own public address. So a fault of the public address
  alone goes unnoticed.
- **When there is an attack:** block the address on the proxy. The dashboard only
  watches.
- **Addresses** are deleted after 7 days, counts after 90. It stores none for Maker
  Night, whose privacy page says so. Keep both privacy pages true when changing this.

