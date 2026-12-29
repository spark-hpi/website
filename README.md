# Test version of spark-hpi.de

This branch is what https://spark-hpi.de/test shows, behind a password, for trying and commenting on new versions of the website.
**Never merge it into `main`.** It holds only the pages. The workflow Deploy on `main`, started by hand with "test", puts them on the server.

It is generated from Spark's design repository, so don't edit it here. The password is the repository's secret `TEST_PASSWORD`.
The server behind it is in `test/` on `main`.

Stored per comment: the text, the place on the page and a name if given. On the date in `test/compose.yaml` all comments are deleted.
