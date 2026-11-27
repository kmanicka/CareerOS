"""Numbered migrations, run when the workspace's ontology version is older than the plugin's.

Each migration takes a snapshot first, works on profile.ttl, and is idempotent.
A workspace newer than the plugin is refused: update the plugin instead.
"""
from __future__ import annotations

from .gateway import nt, validate
from .terms import ONTOLOGY_VERSION, ontology_graph
from .workspace import GRAPH_FILES, Workspace, WorkspaceError, atomic_write, today


def _v(s: str) -> tuple:
    return tuple(int(x) for x in s.split("."))


def run(ws: Workspace) -> dict:
    have = ws.manifest.get("ontology_version", "0.1.0")
    if _v(have) > _v(ONTOLOGY_VERSION):
        raise WorkspaceError(f"This workspace uses ontology {have}, newer than this plugin's {ONTOLOGY_VERSION}. "
                             "Update the plugin; nothing was changed.")
    if have == ONTOLOGY_VERSION:
        return {"ok": True, "migrated": False, "version": have}
    with ws.lock():
        snap = ws.journal_dir() / "snapshots" / f"before-{ONTOLOGY_VERSION}"
        snap.mkdir(parents=True, exist_ok=True)
        for name in GRAPH_FILES:
            if ws.path(name).exists():
                atomic_write(snap / name, ws.path(name).read_bytes())
        profile, derived = ws.load_all()
        before = set(profile)
        steps = []
        if _v(have) < (0, 2, 0):
            from .m010_to_020 import migrate
            report = migrate(profile, owner=ws.owner, today=today(), onto=ontology_graph())
            steps.append({"to": "0.2.0", **report})
        violations, warnings = validate(profile, derived)
        if violations:
            raise WorkspaceError("Migration would leave the graph invalid; nothing was changed: " + "; ".join(violations[:5]))
        atomic_write(ws.path("profile.ttl"), profile.serialize(format="turtle").encode())
        ws.append_journal({"skill": "migrate", "summary": f"migrated {have} -> {ONTOLOGY_VERSION}", "source": None,
                           "added": {"profile.ttl": sorted(nt(t) for t in set(profile) - before)},
                           "removed": {"profile.ttl": sorted(nt(t) for t in before - set(profile))}})
        ws.manifest["ontology_version"] = ONTOLOGY_VERSION
        ws.record_hash()
        return {"ok": True, "migrated": True, "from": have, "to": ONTOLOGY_VERSION, "steps": steps,
                "snapshot": str(snap), "warnings": warnings}
