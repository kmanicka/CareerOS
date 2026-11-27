#!/bin/sh
# Build the CareerOS step 0 probe plugin and package it for Cowork.
#
# 1. Vendor pinned, pure-Python copies of rdflib, pyshacl and owlrl (resolved
#    for Python 3.10 and later) into careeros-probe/shared/vendor.
# 2. Copy the ontology, shapes and sample data from the project.
# 3. Copy the shared probe script into the skill's own folder.
# 4. Validate the plugin and zip it to dist/careeros-probe.plugin.
set -eu

HERE="$(cd "$(dirname "$0")" && pwd)"
PROJECT="$(cd "$HERE/.." && pwd)"
PLUGIN="$HERE/careeros-probe"
DIST="$HERE/dist"
PY="${PYTHON:-python3}"

rm -rf "$PLUGIN/shared/vendor" "$PLUGIN/shared/ontology" "$PLUGIN/shared/sample" "$PLUGIN/skills/probe/scripts"
mkdir -p "$PLUGIN/shared/vendor" "$PLUGIN/shared/ontology" "$PLUGIN/shared/sample" "$PLUGIN/skills/probe/scripts" "$DIST"

"$PY" -m pip install --quiet --disable-pip-version-check --no-compile \
  --target "$PLUGIN/shared/vendor" \
  --python-version 3.10 --only-binary=:all: \
  rdflib==7.6.0 pyshacl==0.40.2 owlrl==7.6.2

# Console scripts and caches are not needed, and a bin/ folder is best avoided.
rm -rf "$PLUGIN/shared/vendor/bin"
find "$PLUGIN/shared/vendor" -name "__pycache__" -type d -prune -exec rm -rf {} +
ls "$PLUGIN/shared/vendor" | grep '\.dist-info$' | sed 's/\.dist-info$//' > "$PLUGIN/shared/vendor/VERSIONS.txt"

cp "$PROJECT/ontology/careeros.ttl" "$PROJECT/ontology/careeros-vocab.ttl" "$PROJECT/ontology/careeros-shapes.ttl" "$PLUGIN/shared/ontology/"
cp "$PROJECT/examples/sample-career.ttl" "$PROJECT/tests/invalid-sample.ttl" "$PLUGIN/shared/sample/"
cp "$PLUGIN/shared/scripts/probe.py" "$PLUGIN/skills/probe/scripts/probe.py"

FILES=$(find "$PLUGIN" -type f | wc -l | tr -d ' ')
SIZE=$(du -sk "$PLUGIN" | cut -f1)
echo "plugin: $FILES files, ${SIZE} KB"

if command -v claude >/dev/null 2>&1; then
  claude plugin validate "$PLUGIN"
fi

rm -f "$DIST/careeros-probe.plugin"
(cd "$PLUGIN" && zip -qr "$DIST/careeros-probe.plugin" . -x "*.DS_Store" -x "*__pycache__*")
ls -l "$DIST/careeros-probe.plugin"
