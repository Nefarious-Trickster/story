#!/bin/sh
# Build a publishable copy: same files, but three.js comes from the jsdelivr CDN instead of lib/.
set -e
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist/assets
cp -r js dist/js && cp -r assets/packed dist/assets/packed && cp -r assets/tex dist/assets/tex
sed 's#"three":"./lib/three.module.js","three/addons/":"./lib/addons/"#"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"#' index.html > dist/index.html
grep -q jsdelivr dist/index.html
find dist -type f | wc -l
