#!/usr/bin/env bash
# Puts a build of the site live on the spark VM. The deploy workflow runs it on the
# self-hosted runner there; it also works by hand:
#
#   deploy/deploy.sh <folder with dist/ and deploy/spark.caddy>
#
# Each build goes into its own release folder, and the `current` symlink switches
# over in one step, so visitors never see a half-copied site. The last 5 releases
# stay for a quick rollback: point `current` at an older one.
set -euo pipefail

src=${1:?usage: deploy.sh <folder with dist/ and deploy/spark.caddy>}
sites=${SITES_DIR:-$HOME/sites}
web=${WEB_CONTAINER:-makernight-prod-web-1}
keep=5

[ -f "$src/dist/index.html" ] || { echo "no dist/index.html in $src" >&2; exit 1; }

# Check the site block on its own before it can reach the live Caddy: a broken
# file in SITES_DIR would also stop the Maker Night site at its next restart.
docker run --rm -v "$(realpath "$src/deploy/spark.caddy"):/etc/caddy/Caddyfile:ro" \
  caddy:2 caddy validate --adapter caddyfile --config /etc/caddy/Caddyfile >/dev/null

# Visitors' messages, before the site that sends them. Caddy reaches the service on the
# network they share. If it doesn't start, the site stays as it is.
SITE_NETWORK=$(docker inspect -f '{{range $name, $_ := .NetworkSettings.Networks}}{{println $name}}{{end}}' "$web" | sed -n 1p)
export SITE_NETWORK
docker compose -f "$(dirname "$0")/../messages/compose.yaml" up -d --build --wait

# The traffic dashboard. The site doesn't need it, so it goes live even if this fails.
docker compose -f "$(dirname "$0")/../monitor/compose.yaml" up -d --build --wait ||
  echo "::warning::the traffic dashboard didn't start"

name=$(date -u +%Y%m%dT%H%M%SZ)-${GITHUB_SHA:-manual}
name=${name:0:24}
mkdir -p "$sites/spark/releases"
cp -a "$src/dist" "$sites/spark/releases/$name"
ln -sfn "releases/$name" "$sites/spark/current.new"
mv -T "$sites/spark/current.new" "$sites/spark/current"
echo "live: releases/$name"

if ! cmp -s "$src/deploy/spark.caddy" "$sites/spark.caddy"; then
  [ -f "$sites/spark.caddy" ] && cp "$sites/spark.caddy" "$sites/spark.caddy.prev"
  cp "$src/deploy/spark.caddy" "$sites/spark.caddy.new"
  mv "$sites/spark.caddy.new" "$sites/spark.caddy"
  if ! docker exec "$web" caddy reload --config /etc/caddy/Caddyfile; then
    echo "caddy reload failed, putting the previous site block back" >&2
    if [ -f "$sites/spark.caddy.prev" ]; then mv "$sites/spark.caddy.prev" "$sites/spark.caddy"; else rm "$sites/spark.caddy"; fi
    exit 1
  fi
  echo "caddy reloaded with the new site block"
fi

# Old releases, newest first; never the one `current` points at
ls -1dt "$sites"/spark/releases/*/ | tail -n +$((keep + 1)) | while read -r old; do
  [ "$(realpath "$old")" = "$(realpath "$sites/spark/current")" ] || rm -rf "$old"
done

# The catch-all Maker Night site also answers 200, so compare the page itself
if curl -fsS -H 'Host: spark-hpi.de' http://127.0.0.1/ | cmp -s - "$sites/spark/current/index.html"; then
  echo "spark-hpi.de serves this release"
else
  echo "spark-hpi.de does not serve this release (is SITES_DIR mounted into $web?)" >&2
  exit 1
fi
