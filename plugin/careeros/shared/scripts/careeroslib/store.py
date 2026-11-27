"""Journal operations and sources: undo, restore, adopt, forget, add-source."""
from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

from rdflib import Graph, Literal, URIRef
from rdflib.namespace import RDF, XSD

from .gateway import Rejected, nt, parse_nt, validate
from .terms import COS
from .textio import normalize
from .workspace import GRAPH_FILES, Workspace, WorkspaceError, atomic_write, sha256_bytes, sha256_file, today

LINKEDIN_ALLOWED = {"Profile.csv", "Positions.csv", "Education.csv", "Skills.csv", "Certifications.csv",
                    "Languages.csv"}


def _write(ws: Workspace, graphs: dict[str, Graph]) -> None:
    for name, g in graphs.items():
        g.bind("cos", COS)
        g.bind("d", ws.ns)
        atomic_write(ws.path(name), g.serialize(format="turtle").encode())


def _apply_entry(graphs: dict[str, Graph], entry: dict, inverse: bool = False) -> None:
    for name in GRAPH_FILES:
        add = entry.get("removed" if inverse else "added", {}).get(name, [])
        rem = entry.get("added" if inverse else "removed", {}).get(name, [])
        for t in parse_nt(rem):
            graphs[name].remove(t)
        for t in parse_nt(add):
            graphs[name].add(t)


def undo(ws: Workspace, txn: int | None = None, source: str | None = None) -> dict:
    with ws.lock():
        ws.check_untouched()
        entries = ws.journal_entries()
        if txn is not None:
            chosen = [e for e in entries if e["n"] == txn]
        elif source is not None:
            chosen = [e for e in entries if e.get("source") == source and not e.get("undoes")]
        else:
            chosen = [entries[-1]] if entries else []
        if not chosen:
            raise WorkspaceError("Nothing to undo.")
        undone = {n for e in entries for n in e.get("undoes", [])}
        chosen = [e for e in chosen if e["n"] not in undone]
        if not chosen:
            raise WorkspaceError("That change was already undone.")
        graphs = dict(zip(GRAPH_FILES, ws.load_all()))
        before = {n: set(g) for n, g in graphs.items()}
        for e in reversed(chosen):
            _apply_entry(graphs, e, inverse=True)
        violations, warnings = validate(graphs["profile.ttl"], graphs["derived.ttl"])
        if violations:
            raise Rejected(["undoing would leave the graph invalid (a later change depends on it): " + v
                            for v in violations])
        before_hash = ws.graph_hash()
        _write(ws, graphs)
        entry = ws.append_journal({
            "skill": "undo", "summary": f"undo of {[e['n'] for e in chosen]}", "source": None,
            "undoes": [e["n"] for e in chosen], "before_hash": before_hash, "after_hash": ws.graph_hash(),
            "added": {n: sorted(nt(t) for t in set(graphs[n]) - before[n]) for n in GRAPH_FILES},
            "removed": {n: sorted(nt(t) for t in before[n] - set(graphs[n])) for n in GRAPH_FILES},
        })
        ws.record_hash()
        return {"ok": True, "txn": entry["n"], "undid": entry["undoes"], "warnings": warnings}


def replay(ws: Workspace) -> dict[str, Graph]:
    """The graph as the journal says it should be."""
    entries = ws.journal_entries()
    snaps = sorted(s for s in (ws.journal_dir() / "snapshots").glob("[0-9]*") if s.name.isdigit()
                   and int(s.name) <= ws.manifest.get("journal_entries", 0))
    start, graphs = 0, {n: Graph() for n in GRAPH_FILES}
    if snaps:
        snap = snaps[-1]
        start = int(snap.name)
        for n in GRAPH_FILES:
            if (snap / n).exists():
                graphs[n].parse(snap / n, format="turtle")
    for e in entries:
        if e["n"] > start:
            _apply_entry(graphs, e)
    return graphs


def restore(ws: Workspace) -> dict:
    with ws.lock():
        graphs = replay(ws)
        _write(ws, graphs)
        ws.record_hash()
        return {"ok": True, "restored_to_entry": ws.manifest.get("journal_entries", 0)}


def adopt(ws: Workspace) -> dict:
    """Accept an edit made outside the gateway, if the result is valid."""
    with ws.lock():
        current = dict(zip(GRAPH_FILES, ws.load_all()))
        violations, warnings = validate(current["profile.ttl"], current["derived.ttl"])
        if violations:
            raise Rejected(["the edited files are not valid, so they cannot be adopted: " + v for v in violations])
        expected = replay(ws)
        before_hash = ws.manifest.get("last_hash")
        entry = ws.append_journal({
            "skill": "adopt", "summary": "adopted an edit made outside CareerOS", "source": None,
            "before_hash": before_hash, "after_hash": ws.graph_hash(),
            "added": {n: sorted(nt(t) for t in set(current[n]) - set(expected[n])) for n in GRAPH_FILES},
            "removed": {n: sorted(nt(t) for t in set(expected[n]) - set(current[n])) for n in GRAPH_FILES},
        })
        ws.record_hash()
        return {"ok": True, "txn": entry["n"], "warnings": warnings}


def forget(ws: Workspace, record: str) -> dict:
    """Purge a record or source everywhere: graph, claims about it, journal, snapshots, saved files."""
    with ws.lock():
        ws.check_untouched()
        target = ws.iri(record)
        graphs = dict(zip(GRAPH_FILES, ws.load_all()))
        u = Graph()
        for g in graphs.values():
            for t in g:
                u.add(t)
        if (target, None, None) not in u:
            raise WorkspaceError(f"No record {record}.")
        if target == ws.owner:
            raise WorkspaceError("To forget the career owner, delete the whole workspace folder.")
        doomed = {target} | set(u.subjects(COS.claimAbout, target))
        if (target, RDF.type, COS.Source) in u:
            doomed |= set(u.subjects(COS.derivedFrom, target)) & set(u.subjects(RDF.type, COS.Claim))
            copy = u.value(target, COS.savedCopy)
            if copy:
                p = ws.root / str(copy)
                if p.is_dir():
                    shutil.rmtree(p, ignore_errors=True)
                elif p.exists():
                    p.unlink()
        marks = {d.n3() for d in doomed}
        for g in graphs.values():
            for t in list(g):
                if t[0] in doomed or t[2] in doomed:
                    g.remove(t)
        _write(ws, graphs)
        # Journal and snapshots: drop every line that mentions a forgotten record.
        for p in sorted(ws.journal_dir().glob("[0-9]*.json")):
            e = json.loads(p.read_text())
            for key in ("added", "removed"):
                for name, lines in e.get(key, {}).items():
                    e[key][name] = [ln for ln in lines if not any(m in ln for m in marks)]
            atomic_write(p, json.dumps(e, indent=1).encode())
        for snap in (ws.journal_dir() / "snapshots").glob("[0-9]*"):
            for name in GRAPH_FILES:
                f = snap / name
                if f.exists():
                    g = Graph()
                    g.parse(f, format="turtle")
                    for t in list(g):
                        if t[0] in doomed or t[2] in doomed:
                            g.remove(t)
                    atomic_write(f, g.serialize(format="turtle").encode())
        ws.record_hash()
        return {"ok": True, "forgotten": sorted(ws.local(d) for d in doomed)}


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:40] or "source"


def add_source(ws: Workspace, skill: str, source_type: str, file: str | None = None, text: str | None = None,
               url: str | None = None, name: str | None = None) -> dict:
    """Save a copy of a source in the workspace and record it. The same content twice is one source."""
    from .gateway import Gateway
    stamp = today().isoformat()
    if text is not None:
        data = text.encode()
        digest = sha256_bytes(data)
        rel = Path("sources") / f"{stamp}-{slug(name or 'session')}-{digest[:6]}.md"
    elif file:
        src = Path(file).expanduser()
        if not src.exists():
            raise WorkspaceError(f"No file at {src}")
        if src.is_dir():
            if source_type != "LinkedInExport":
                raise WorkspaceError("Only a LinkedIn data export may be added as a folder.")
            kept = sorted(f for f in src.iterdir() if f.name in LINKEDIN_ALLOWED)
            if not kept:
                raise WorkspaceError(f"No allowed LinkedIn files in {src}: expected some of {sorted(LINKEDIN_ALLOWED)}")
            digest = sha256_bytes(b"".join(f.read_bytes() for f in kept))
            rel = Path("sources") / f"{stamp}-linkedin-export-{digest[:6]}"
        else:
            data = src.read_bytes()
            digest = sha256_bytes(data)
            rel = Path("sources") / f"{stamp}-{slug(name or src.stem)}-{digest[:6]}{src.suffix.lower()}"
    else:
        raise WorkspaceError("Give --file or --text.")
    u = ws.union(with_ontology=False)
    for s in u.subjects(COS.contentHash, Literal(digest)):
        return {"ok": True, "source": ws.local(s), "already_known": True, "saved_copy": str(u.value(s, COS.savedCopy))}
    dest = ws.root / rel
    if text is not None:
        atomic_write(dest, data)
    elif Path(file).expanduser().is_dir():
        dest.mkdir(parents=True, exist_ok=True)
        for f in kept:
            shutil.copyfile(f, dest / f.name)
    else:
        atomic_write(dest, data)
    sid = f"src-{slug(name or (Path(file).stem if file else 'session'))}-{digest[:6]}"
    fields = {"sourceType": f"cos:SourceType_{source_type}", "retrievedOn": stamp,
              "savedCopy": str(rel), "contentHash": digest}
    if url:
        fields["url"] = url
    result = Gateway(ws).apply({"skill": skill, "summary": f"saved source {rel}", "source": sid,
                                "operations": [{"op": "create", "id": sid, "type": "Source", "fields": fields}]})
    return {"ok": True, "source": sid, "already_known": False, "saved_copy": str(rel), "txn": result["txn"]}


def quote_check(ws: Workspace, source: str, quote: str) -> dict:
    from .textio import extract_text, grounded
    u = ws.union(with_ontology=False)
    copy = u.value(ws.iri(source), COS.savedCopy)
    if copy is None:
        raise WorkspaceError(f"Source {source} has no saved copy.")
    text = extract_text(ws.root / str(copy))
    return {"grounded": grounded(quote, text), "source": source}
