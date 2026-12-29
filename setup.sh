#!/bin/sh
# Starts or updates https://spark-hpi.de/test on the spark VM. The workflow test.yaml runs it there on every push to the branch `test`.
# The live site is not touched: its Caddy passes /test on to this container (deploy/spark.caddy on main). Comments stay.
set -eu
cd "$(dirname "$0")"
WEB="${WEB_CONTAINER:-makernight-prod-web-1}"
[ "${#TEST_PASSWORD}" -ge 10 ] || { echo "the secret TEST_PASSWORD is missing or shorter than 10 characters" >&2; exit 1; }
SITE_NETWORK=$(docker inspect -f '{{range $n, $_ := .NetworkSettings.Networks}}{{println $n}}{{end}}' "$WEB" | sed -n 1p); export SITE_NETWORK

old=$(docker compose images -q test 2>/dev/null || true)
docker compose up -d --build --wait
new=$(docker compose images -q test)
[ -z "$old" ] || [ "$old" = "$new" ] || docker rmi "$old" >/dev/null 2>&1 || true

# asked from inside the live site's Caddy, the way visitors reach it
code=$(docker exec "$WEB" wget -S -qO /dev/null http://spark-test:4750/test/ 2>&1 | sed -n 's/.*HTTP\/1.[01] \([0-9]*\).*/\1/p' | tail -1)
[ "$code" = 401 ] || { echo "the test site should ask for a password (401) but answers: ${code:-nothing}" >&2; docker compose logs --tail 20; exit 1; }
echo "the test site runs"
