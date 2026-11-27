#!/usr/bin/env python3
"""PreToolUse guard: block direct edits to graph files inside a CareerOS workspace.

A workspace is any folder that holds careeros.json. Graph files are .ttl, .trig
and .nt files at any depth below it. Everything else passes untouched.

Exit code 2 blocks the tool call; the message on stderr is shown to Claude.
Each block is logged to <workspace>/hook-log.jsonl so the probe can prove the
hook fired. Standard library only.
"""
import datetime
import json
import os
import sys

GRAPH_SUFFIXES = (".ttl", ".trig", ".nt")


def find_workspace(path):
    d = os.path.dirname(path)
    while True:
        if os.path.isfile(os.path.join(d, "careeros.json")):
            return d
        parent = os.path.dirname(d)
        if parent == d:
            return None
        d = parent


def main():
    try:
        data = json.load(sys.stdin)
    except Exception:
        return 0
    tool_input = data.get("tool_input") or {}
    path = tool_input.get("file_path") or tool_input.get("notebook_path") or ""
    if not path:
        return 0
    if not os.path.isabs(path):
        path = os.path.join(data.get("cwd") or os.getcwd(), path)
    path = os.path.abspath(path)
    if not path.lower().endswith(GRAPH_SUFFIXES):
        return 0
    workspace = find_workspace(path)
    if workspace is None:
        return 0
    entry = {
        "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "event": data.get("hook_event_name", "PreToolUse"),
        "tool": data.get("tool_name", ""),
        "file": os.path.relpath(path, workspace),
        "decision": "blocked",
    }
    try:
        with open(os.path.join(workspace, "hook-log.jsonl"), "a", encoding="utf-8") as f:
            f.write(json.dumps(entry) + "\n")
    except OSError:
        pass
    sys.stderr.write(
        "CareerOS: the career graph is written only through its gateway script. "
        "Direct edits to %s are blocked.\n" % os.path.basename(path)
    )
    return 2


if __name__ == "__main__":
    sys.exit(main())
