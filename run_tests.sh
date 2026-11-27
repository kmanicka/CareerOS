#!/bin/sh
# Every offline test: ontology (step 1), shared base (step 2), skill scripts and fact-check
# mutation suite (step 3), and the namespace rename on a copy of the project.
# Agent runs (source packs, trigger evals, trials) cost money and are run separately:
#   plugin/careeros/tests/packs/run_packs.py, claude plugin eval plugin/careeros --tag trigger,
#   plugin/careeros/tests/trials/run_trials.py
set -eu
HERE="$(cd "$(dirname "$0")" && pwd)"
PY="${PYTHON:-python3}"
VENV_PY="${VENV_PY:-$HERE/.venv/bin/python}"
[ -x "$VENV_PY" ] || VENV_PY="$PY"
echo "== Step 1: ontology"
PYTHONPATH="$HERE/plugin/careeros/shared/vendor" "$PY" "$HERE/tests/validate.py" | tail -1
echo "== Step 2: shared base"
"$PY" "$HERE/plugin/careeros/tests/test_base.py" 2>&1 | tail -1
echo "== Step 3: skill scripts"
"$PY" "$HERE/plugin/careeros/tests/test_skills.py" 2>&1 | tail -3
echo "== Namespace rename on a copy"
TMP="$(mktemp -d)"
cp -R "$HERE/ontology" "$HERE/examples" "$HERE/queries" "$HERE/tests" "$HERE/tools" "$HERE/releases" "$TMP/"
"$PY" "$HERE/tools/rename_namespace.py" --to https://careeros.rename-test.org/ --project "$TMP" > /dev/null
PYTHONPATH="$HERE/plugin/careeros/shared/vendor" "$PY" "$TMP/tests/validate.py" | tail -1
rm -rf "$TMP"
