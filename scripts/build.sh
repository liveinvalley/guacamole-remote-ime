#!/usr/bin/env bash
# Builds the extension: a .jar is a ZIP file with the manifest at its top.
set -euo pipefail
cd "$(dirname "$0")/.."
version="$(node -p 'require("./package.json").version')"
jar="$PWD/dist/guacamole-remote-ime-$version.jar"
mkdir -p dist
rm -f "$jar"
cp LICENSE dist/LICENSE
(cd src && zip -q -X "$jar" guac-manifest.json menu.html remote-ime.js)
(cd dist && zip -q -X "$jar" LICENSE && rm LICENSE)
unzip -l "$jar"
