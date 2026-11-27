#!/bin/sh
# Build the CareerOS plugin from the project sources and package it.
#   1. copy the ontology, shapes and queries into careeros/shared/
#   2. copy the 0.1 -> 0.2 migration into the script library
#   3. vendor pinned pure-Python libraries (Python 3.10 and later)
#   4. generate each skill's schema card
#   5. validate, then zip to dist/careeros.plugin (tests and evals left out)
set -eu
HERE="$(cd "$(dirname "$0")" && pwd)"
PROJECT="$(cd "$HERE/.." && pwd)"
P="$HERE/careeros"
PY="${PYTHON:-python3}"

rm -rf "$P/shared/ontology" "$P/shared/queries"
mkdir -p "$P/shared/ontology" "$P/shared/queries" "$HERE/dist"
cp "$PROJECT/ontology/careeros.ttl" "$PROJECT/ontology/careeros-vocab.ttl" "$PROJECT/ontology/careeros-shapes.ttl" "$P/shared/ontology/"
cp "$PROJECT"/queries/*.rq "$P/shared/queries/"
cp "$PROJECT/tools/migrate_0_1_to_0_2.py" "$P/shared/scripts/careeroslib/m010_to_020.py"

if [ ! -f "$P/shared/vendor/VERSIONS.txt" ] || [ "${REVENDOR:-0}" = "1" ]; then
  rm -rf "$P/shared/vendor"
  "$PY" -m pip install --quiet --disable-pip-version-check --no-compile --target "$P/shared/vendor" \
    --python-version 3.10 --only-binary=:all: \
    rdflib==7.6.0 pyshacl==0.40.2 owlrl==7.6.2 pypdf==5.4.0
  rm -rf "$P/shared/vendor/bin"
  find "$P/shared/vendor" -name "__pycache__" -type d -prune -exec rm -rf {} +
  ls "$P/shared/vendor" | grep '\.dist-info$' | sed 's/\.dist-info$//' > "$P/shared/vendor/VERSIONS.txt"
fi

for s in career-home profile-builder achievement-capture target-job skill-gap resume-builder; do
  if [ -d "$P/skills/$s" ]; then
    mkdir -p "$P/skills/$s/references"
    "$PY" "$P/shared/scripts/careeros.py" schema-card --skill "$s" > "$P/skills/$s/references/schema-card.md"
  fi
done
find "$P" -name "__pycache__" -type d -prune -exec rm -rf {} +

echo "plugin: $(find "$P" -type f -not -path '*/evals/*' -not -path '*/tests/*' | wc -l | tr -d ' ') files, $(du -sk "$P" | cut -f1) KB"
if command -v claude >/dev/null 2>&1; then claude plugin validate "$P" 2>&1 | grep -E "Validation|✘|error" || true; fi
rm -f "$HERE/dist/careeros.plugin"
(cd "$P" && zip -qr "$HERE/dist/careeros.plugin" . -x "*.DS_Store" -x "*__pycache__*" -x "evals/*" -x "tests/*")
ls -l "$HERE/dist/careeros.plugin"
