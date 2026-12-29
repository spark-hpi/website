# Spark

This is the website of Spark, the student maker club at Hasso Plattner Institute (HPI) in Potsdam. It is live at [spark-hpi.de](https://spark-hpi.de).

Spark builds hardware every week, runs events such as [Maker Night](https://spark-hpi.de/projects/maker-night-2026/), a robotics hackathon that lasts 24 hours, and publishes its work as open source. We meet on Thursdays at 17:00 in the HPI Maker Universe, and every HPI student can join ([how to join](https://spark-hpi.de/join/)). Clubs and companies who want to work with us can see how on the [partner page](https://spark-hpi.de/partners/).

## Changing something

`site/` is the finished website in plain HTML, CSS and JavaScript, which the server serves without a build step. It is generated from Spark's design repository (this state: `6beb724`), so **don't edit it here**, because the next update replaces the whole folder. Make changes to pages, texts and pictures in the design repository.

Everything else is edited in this repository: `messages/` (messages from the old contact form), `monitor/` (the traffic dashboard) and `deploy/` (the deploy script and the Caddy configuration).

To see the site on your own machine, run `npm run preview` (it needs Python 3) and open http://localhost:4321.

For the two services you need Node 22.18 or newer. `npm ci` followed by `npm test` runs their tests. `npm run messages` starts the message service on port 8080 with its admin panel on 8091, and `npm run monitor` starts the dashboard on port 8092. The dashboard reads the machine's load from `/proc`, so it runs on Linux but not on macOS.

**A push to `main` goes live**, so work on a branch. `.github/workflows/deploy.yaml` runs the tests and then, on the spark VM, `deploy/deploy.sh`. The script starts both services and switches the server over to the new `site/`. It keeps the last 5 releases for a rollback. If the message service doesn't start, the site stays as it was; if only the dashboard fails, the site still goes live.

## Trying a new version first

<https://spark-hpi.de/test> shows a version that is not live yet, behind a password (the secret `TEST_PASSWORD`), and visitors can leave comments on it. If the branch has a second version in `site/b/`, visitors can switch between the two or compare them with a slider. The pages come from the branch `test`, and the workflow Deploy, started by hand with "test", puts them on the server without touching the live site. The small server behind it is in `test/`, and `deploy/spark.caddy` passes `/test` on to it. **Never merge the branch `test` into `main`.**

## Messages

The contact form on the site opens the visitor's own mail app and no longer uses this service, which still runs for the messages it already holds. It still accepts messages at `/api/messages`: one IP address may send 3 in 10 minutes and 20 a day, and all visitors together 100 an hour (`messages/limits.ts`).

It runs as two containers. The public site passes only `/api/messages` on to the first, which can't show messages. The second is the admin panel, at <http://spark:8091> or the server's Tailscale IP, port 8091. It listens only on the Tailscale addresses and refuses visitors from anywhere else. It has **no login**, so everyone on the tailnet who can reach the server can read and delete everything. Never route the admin panel in Caddy, publish it with `ports:` or let it listen beyond the tailnet, and never let the public server return messages.

The messages are in the Docker volume `spark-messages_data`. To back them up:

```sh
docker cp spark-messages-messages-1:/data/messages.sqlite3 .
```

## Traffic dashboard

<http://spark:8092>, or the server's Tailscale IP, port 8092, shows whether the site is under attack: how many requests come in compared to the same time on other days, who tries to break in and with what, whether the site answers, and how busy the server is. Like the admin panel, it is only on the tailnet and has **no login**.

Caddy sends its access log to the service in `monitor/` (the `log` blocks in `deploy/spark.caddy`). If the service is down, the sites run on without it.

The numbers that count as an attack are at the top of `monitor/assess.ts`, and the patterns of attack attempts are in `monitor/classify.ts`. When there is an attack, block the address on the proxy in front of the server, because the dashboard only watches.

The dashboard can't see what that proxy stops, or a flood that already overloads it. It then says that visitors can't reach the site, because it also opens the homepage through the proxy once a minute. It does so over Tailscale (`CHECK_PROXY` in `monitor/compose.yaml`), since the server can't reach its own public address, so a fault of the public address alone goes unnoticed.

Addresses are deleted after 7 days and counts after 90. It stores no addresses for Maker Night, whose privacy page says so. Its log contains text written by attackers, so the page shows it only through `textContent`. Keep both privacy pages true when you change any of this.

## Licences

Our code is under the EUPL ([LICENSE.md](LICENSE.md)). Other terms apply to the following:

| What | Terms |
|---|---|
| The game code in `site/kart/`, derived from TuxKart | GNU GPL, version 2 ([credits](site/kart/CREDITS.md), [licence](site/kart/LICENSE)) |
| The circuit board art in `site/assets/board/` | CERN OHL v1.2 ([attribution](site/assets/board/ATTRIBUTION.txt)) |
| The drawing of the home server, made from the Framework Desktop's CAD files | CC BY 4.0 ([attribution](site/assets/framework.ATTRIBUTION.txt)) |
| The guides under `site/projects/home-server/guide/`, a snapshot of [spark-hpi/docs](https://github.com/spark-hpi/docs) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| Text quoted from Wikipedia on the TRMNL project page | CC BY-SA 4.0 |
| Fonts | Their licences lie beside them or are with their makers |
| Logos of partners | They belong to the partners |
| Photos of people | Not to be reused |

The [imprint](https://spark-hpi.de/impressum/) lists further sources. A push to spark-hpi/docs does not change the guides on the live site by itself.
