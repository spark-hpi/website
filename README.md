# Test version of spark-hpi.de

This branch is what https://spark-hpi.de/test shows, behind a password, for trying and commenting on new versions of the website.
**Never merge it into `main`.** It holds only the pages. The workflow Deploy on `main`, started by hand with "test", puts them on the server.

`site/` is generated from Spark's design repository and `site/b/` from the branch `feat/homepage-v2`, so don't edit them here. The password is the repository's secret `TEST_PASSWORD`.
The server behind it is in `test/` on `main`.

Stored per comment: the text, the place on the page, whether it is completed, and a name, a picture and tuned values if given. On the date in `test/compose.yaml` all comments are deleted.
