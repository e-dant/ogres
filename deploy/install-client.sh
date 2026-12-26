#!/bin/sh
# Run from the repository root on the VPS after building ogres-subpath.
set -eu
site=/opt/sites/ogres
mkdir -p "$site/release/latest"
cp -R site/web/. "$site/"
cp web/index.html "$site/play.html"
cp web/pinch.js "$site/"
cp web/releases.txt "$site/"
id=$(docker create ogres-subpath)
trap 'docker rm -v "$id" >/dev/null' EXIT
for asset in icons.svg ogres.app.css ogres.app.js; do
    docker cp "$id:/build/web/release/latest/$asset" "$site/release/latest/$asset.new"
    mv "$site/release/latest/$asset.new" "$site/release/latest/$asset"
done
