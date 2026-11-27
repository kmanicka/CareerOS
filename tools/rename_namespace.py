#!/usr/bin/env python3
"""Rename the CareerOS ontology namespace everywhere, in one command.

    python tools/rename_namespace.py --to https://your-domain.org/careeros/ontology# \
        [--project DIR] [--workspace DIR ...]

The ontology ships under the placeholder https://careeros.example/ontology#.
Before data is published, the owner names a domain they control. This rewrites
the namespace (and the matching shapes, ontology and data-sample IRIs) in the
project's ontology, shapes, queries, samples, tests, tools and plugin scripts,
and in each given workspace: graph files, journal, snapshots and manifest.
Personal records use workspace-local urn:careeros: IRIs and are not touched.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

OLD = "https://careeros.example/"
TEXT_SUFFIXES = {".ttl", ".rq", ".py", ".json", ".md", ".sh"}
SKIP_PARTS = {"vendor", ".venv", "dist", "__pycache__", "results"}


def rewrite(path: Path, old: str, new: str) -> bool:
    try:
        text = path.read_text(encoding="utf-8")
    except (UnicodeDecodeError, OSError):
        return False
    if old not in text:
        return False
    path.write_text(text.replace(old, new), encoding="utf-8")
    return True


def files_under(root: Path):
    for p in root.rglob("*"):
        if p.is_file() and p.suffix in TEXT_SUFFIXES and not (set(p.parts) & SKIP_PARTS):
            yield p


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--to", required=True, help="new base, ending in / (e.g. https://acme.org/careeros/)")
    ap.add_argument("--project", default=str(Path(__file__).resolve().parent.parent))
    ap.add_argument("--workspace", action="append", default=[])
    args = ap.parse_args()
    new = args.to if args.to.endswith("/") else args.to + "/"
    changed = [str(p) for p in files_under(Path(args.project)) if rewrite(p, OLD, new)]
    for ws in args.workspace:
        root = Path(ws)
        for p in [root / "profile.ttl", root / "derived.ttl", root / "careeros.json", *root.glob("journal/**/*")]:
            if p.is_file() and rewrite(p, OLD, new):
                changed.append(str(p))
        manifest = root / "careeros.json"
        if manifest.exists():
            m = json.loads(manifest.read_text())
            m["last_hash"] = None  # the files changed on purpose; the next write records the new hash
            manifest.write_text(json.dumps(m, indent=2))
    print(json.dumps({"renamed_to": new, "files_changed": len(changed)}, indent=1))


if __name__ == "__main__":
    main()
