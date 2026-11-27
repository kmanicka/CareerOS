"""Shared test fixtures: the Jordan Rivera sample as a CareerOS workspace."""
from __future__ import annotations

import json
import shutil
import tempfile
from pathlib import Path

PLUGIN = Path(__file__).resolve().parent.parent
PROJECT = PLUGIN.parent.parent
SAMPLE = PROJECT / "examples" / "sample-career.ttl"


def jordan_workspace() -> Path:
    from careeroslib.workspace import Workspace
    root = Path(tempfile.mkdtemp(prefix="careeros-jordan-"))
    ws = Workspace.init(root, "Jordan Rivera", "test")
    shutil.rmtree(root / "journal")
    (root / "journal" / "snapshots").mkdir(parents=True)
    (root / "profile.ttl").write_bytes(SAMPLE.read_bytes())
    m = json.loads((root / "careeros.json").read_text())
    m.update({"data_namespace": "https://careeros.example/data/jordan#",
              "owner": "https://careeros.example/data/jordan#jordan", "journal_entries": 0})
    (root / "careeros.json").write_text(json.dumps(m, indent=2))
    snap = root / "journal" / "snapshots" / "00000"
    snap.mkdir()
    for n in ("profile.ttl", "derived.ttl"):
        (snap / n).write_bytes((root / n).read_bytes())
    # saved copies the sample's sources point at, so quotes can be checked
    for rel, text in {
        "sources/2026-11-21-session-achievements.md": "I ran the pricing switch end to end. NRR went from about 104 to 109.",
        "targets/lumen-gpm/posting-2026-09-28.html": "<h1>Group Product Manager, Patient Access</h1><p>Sets product strategy for a multi-squad area. "
            "Aligns clinical, operations and engineering leaders. Manages and grows a team of product managers. "
            "Healthcare experience a plus.</p>",
    }.items():
        p = root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
    Workspace(root).record_hash()
    return root
