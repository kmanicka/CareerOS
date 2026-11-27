#!/usr/bin/env python3
"""CareerOS command line: the only way skills read and write a career graph.

Every command prints one JSON object. Exit code 0 = done; 1 = refused, with
the reasons in "problems" or "error"; 2 = environment problem (no Python
libraries): skills then work read-only and never write the graph by hand.

    careeros.py <command> --workspace DIR [options]

Commands
  init            create a workspace: --owner-name NAME
  status          graph hash, counts, journal length, untouched check
  doctor          check Python, the libraries and the validator
  apply           apply a change set: --changes FILE (or - for stdin) [--dry-run]
  undo            undo the last change, or --txn N, or every change from --source ID
  restore         return the files to what the journal says (after an outside edit)
  adopt           validate an outside edit and accept it into the journal
  forget          purge a record or source everywhere: --record ID
  add-source      save a source: --type T (--file F | --text T) [--url U] [--name N] --skill S
  quote-check     is --quote in the saved copy of --source?
  text            print the text of a saved source: --source ID
  query           run a named query: --name N --skill S [--param k=v ...] [--limit N]
  match           find existing records: --kind organization|skill|role|... --label L
  render-profile  regenerate profile.md
  schema-card     the records a skill may write: --skill S
  migrate         bring the workspace graph to the plugin's ontology version
  brief, questions, gap, posting-dedupe, linkedin, resume, application-sheet:
                  skill helpers, see each skill's SKILL.md
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
PLUGIN_ROOT = HERE.parent.parent
VENDOR = PLUGIN_ROOT / "shared" / "vendor"
if VENDOR.is_dir():
    sys.path.insert(0, str(VENDOR))
sys.path.insert(0, str(HERE))

PLUGIN_VERSION = json.loads((PLUGIN_ROOT / ".claude-plugin" / "plugin.json").read_text()).get("version", "0")


def out(obj, code=0):
    print(json.dumps(obj, indent=1, ensure_ascii=False, default=str))
    sys.exit(code)


def main():
    ap = argparse.ArgumentParser(description="CareerOS command line")
    ap.add_argument("command")
    ap.add_argument("--workspace", "-w")
    ap.add_argument("--owner-name")
    ap.add_argument("--changes")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--txn", type=int)
    ap.add_argument("--source")
    ap.add_argument("--record")
    ap.add_argument("--type")
    ap.add_argument("--file")
    ap.add_argument("--text")
    ap.add_argument("--url")
    ap.add_argument("--name")
    ap.add_argument("--skill")
    ap.add_argument("--quote")
    ap.add_argument("--param", action="append", default=[])
    ap.add_argument("--limit", type=int, default=50)
    ap.add_argument("--kind")
    ap.add_argument("--label")
    ap.add_argument("--target")
    ap.add_argument("--draft")
    ap.add_argument("--formats", default="txt,md,docx,pdf")
    ap.add_argument("--minutes", type=int)
    ap.add_argument("--years", type=float, default=3.0)
    ap.add_argument("--sub")
    args = ap.parse_args()

    try:
        import rdflib  # noqa: F401
        import pyshacl  # noqa: F401
    except ImportError as exc:
        out({"ok": False, "error": f"CareerOS cannot run here: {exc}. Work read-only and never edit the graph "
                                   "files by hand.", "environment": True}, 2)

    from careeroslib import store
    from careeroslib.gateway import Gateway, Rejected
    from careeroslib.workspace import Workspace, WorkspaceError

    try:
        if args.command == "doctor":
            from careeroslib.gateway import validate
            from careeroslib.terms import ontology_graph
            t0 = time.perf_counter()
            ontology_graph()
            from rdflib import Graph
            validate(Graph(), Graph())
            out({"ok": True, "python": sys.version.split()[0], "rdflib": rdflib.__version__,
                 "pyshacl": pyshacl.__version__, "validator_seconds": round(time.perf_counter() - t0, 2),
                 "plugin_version": PLUGIN_VERSION})
        if not args.workspace:
            out({"ok": False, "error": "--workspace is required"}, 1)
        if args.command == "init":
            if not args.owner_name:
                out({"ok": False, "error": "--owner-name is required"}, 1)
            ws = Workspace.init(args.workspace, args.owner_name, PLUGIN_VERSION)
            out({"ok": True, "workspace": str(ws.root), "owner": "me", "graph_hash": ws.graph_hash()})
        ws = Workspace(args.workspace)
        params = dict(p.split("=", 1) for p in args.param)
        cmd = args.command
        if cmd == "status":
            from rdflib.namespace import RDF
            g = ws.union(with_ontology=False)
            counts = {}
            for _, _, c in g.triples((None, RDF.type, None)):
                k = str(c).split("#")[-1]
                counts[k] = counts.get(k, 0) + 1
            touched = ws.manifest.get("last_hash") not in (None, ws.graph_hash())
            out({"ok": True, "graph_hash": ws.graph_hash(), "outside_edit": touched,
                 "journal_entries": ws.manifest.get("journal_entries", 0),
                 "ontology_version": ws.manifest.get("ontology_version"), "records": counts})
        if cmd == "apply":
            raw = sys.stdin.read() if args.changes in (None, "-") else Path(args.changes).read_text()
            change = json.loads(raw)
            if args.skill:
                change["skill"] = args.skill
            out(Gateway(ws).apply(change, dry_run=args.dry_run))
        if cmd == "undo":
            out(store.undo(ws, txn=args.txn, source=args.source))
        if cmd == "restore":
            out(store.restore(ws))
        if cmd == "adopt":
            out(store.adopt(ws))
        if cmd == "forget":
            out(store.forget(ws, args.record))
        if cmd == "add-source":
            out(store.add_source(ws, args.skill or "profile-builder", args.type, file=args.file, text=args.text,
                                 url=args.url, name=args.name))
        if cmd == "quote-check":
            out(store.quote_check(ws, args.source, args.quote))
        if cmd == "text":
            from careeroslib.terms import COS
            from careeroslib.textio import extract_text
            u = ws.union(with_ontology=False)
            copy = u.value(ws.iri(args.source), COS.savedCopy)
            if copy is None:
                out({"ok": False, "error": f"{args.source} has no saved copy"}, 1)
            print(extract_text(ws.root / str(copy)))
            sys.exit(0)
        if cmd == "query":
            from careeroslib import queries
            out(queries.run(ws, args.name, args.skill or "", params, limit=args.limit))
        if cmd == "match":
            from careeroslib.render import match
            out(match(ws, args.kind, args.label))
        if cmd == "render-profile":
            from careeroslib.render import render_profile
            render_profile(ws)
            out({"ok": True, "file": str(ws.path("profile.md"))})
        if cmd == "migrate":
            from careeroslib import migrations
            out(migrations.run(ws))
        if cmd in ("brief", "questions"):
            from careeroslib import home
            out(home.brief(ws) if cmd == "brief" else home.questions(ws, limit=args.limit, minutes=args.minutes))
        if cmd == "gap":
            from careeroslib import gap
            out(gap.compute(ws, args.target, recent_years=args.years))
        if cmd == "posting-dedupe":
            from careeroslib import posting
            out(posting.dedupe(ws, params))
        if cmd == "linkedin":
            from careeroslib import linkedin
            out(linkedin.change_set(ws, args.source))
        if cmd == "resume":
            from careeroslib import resume
            out(resume.dispatch(ws, args))
        if cmd == "application-sheet":
            from careeroslib import resume
            out(resume.application_sheet(ws, args.target))
        out({"ok": False, "error": f"unknown command {cmd!r}"}, 1)
    except Rejected as r:
        out({"ok": False, "problems": r.problems}, 1)
    except WorkspaceError as e:
        out({"ok": False, "error": str(e)}, 1)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "schema-card":
        sys.path.insert(0, str(VENDOR))
        sys.path.insert(0, str(HERE))
        from careeroslib.render import schema_card
        skill = sys.argv[sys.argv.index("--skill") + 1]
        print(schema_card(skill))
        sys.exit(0)
    main()
