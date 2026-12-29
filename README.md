# Test version of spark-hpi.de

This branch is what https://spark-hpi.de/test shows, behind a password, for trying and commenting on new versions of the website.
**Never merge it into `main`.** Every push to it goes to the server (`.github/workflows/test.yaml`), and the live site stays as it is.

It is generated from Spark's design repository, so don't edit it here. The password is the repository's secret `TEST_PASSWORD`.
`main` only holds the route: `deploy/spark.caddy` passes `/test` on to this service.

Stored per comment: the text, the place on the page and a name if given. On the date in `compose.yaml` all comments are deleted.
