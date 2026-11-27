#!/usr/bin/env python3
"""PreToolUse guard: only the CareerOS gateway writes a career graph.

Blocks, inside any folder holding a CareerOS manifest (careeros.json with
"careeros": true):
  - Write, Edit, MultiEdit or NotebookEdit on graph files (.ttl), the manifest
    or anything under journal/
  - shell commands that write to those files (redirection, tee, sed -i, cp,
    mv, rm, truncate, python -c open(...,'w')) unless the command runs the
    CareerOS script itself.
Everything else passes untouched. Exit code 2 blocks; stderr goes to Claude.
Standard library only, so it runs even where the RDF libraries do not.
"""
import json
import os
import re
import sys

PROTECTED = re.compile(r"(\.ttl\b|careeros\.json\b|(^|/)journal(/|\b))")


def workspace_of(path):
    d = path if os.path.isdir(path) else os.path.dirname(path)
    while True:
        m = os.path.join(d, "careeros.json")
        if os.path.isfile(m):
            try:
                with open(m, encoding="utf-8") as f:
                    if json.load(f).get("careeros") is True:
                        return d
            except (OSError, ValueError):
                pass
        parent = os.path.dirname(d)
        if parent == d:
            return None
        d = parent


def block(reason):
    sys.stderr.write("CareerOS: " + reason + " Use the careeros.py gateway (apply, undo, restore) instead.\n")
    return 2


def main():
    try:
        data = json.load(sys.stdin)
    except Exception:
        return 0
    tool = data.get("tool_name", "")
    ti = data.get("tool_input") or {}
    cwd = data.get("cwd") or os.getcwd()
    if tool in ("Write", "Edit", "MultiEdit", "NotebookEdit"):
        path = ti.get("file_path") or ti.get("notebook_path") or ""
        if not path:
            return 0
        path = os.path.abspath(os.path.join(cwd, path))
        ws = workspace_of(path)
        if ws and PROTECTED.search(os.path.relpath(path, ws)):
            return block(f"{os.path.basename(path)} is part of the career graph and is written only by the gateway.")
        return 0
    if tool == "Bash":
        cmd = ti.get("command", "")
        if "careeros.py" in cmd or not PROTECTED.search(cmd):
            return 0
        writes = re.search(r"(>|\btee\b|\bsed\s+-i|\bcp\b|\bmv\b|\brm\b|\btruncate\b|\bdd\b|open\([^)]*['\"][wa])", cmd)
        if writes and (workspace_of(cwd) or re.search(r"careeros\.json|profile\.ttl|derived\.ttl", cmd)):
            return block("this command would change the career graph files directly.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
