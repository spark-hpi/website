# CLAUDE.md

`site/` is the finished website, generated in the Spark design repository (see README). Don't edit it here, nor `test/`.
`messages/` took the messages of the old site's form (`POST /api/messages`, the new form opens the visitor's mail app), `monitor/` is the traffic dashboard, `test/` serves spark-hpi.de/test, `deploy/` puts both and
the site on the spark VM on every push to `main`, so work on branches.

```sh
npm test            # messages/ and monitor/
npm run messages    # :8080, admin :8091
npm run monitor     # :8092
npm run preview     # the site at :4321
```

Rules: **never route the messages admin in Caddy, publish it with `ports:` or let it listen beyond the tailnet**, and never let the
public server return messages. The monitor must not slow down or stop the site, and stores no addresses for Maker Night. Text in its
log is written by attackers: only `textContent`. Keep the privacy page true when either changes.

Do not add a `Co-Authored-By: Claude` trailer to commits.
