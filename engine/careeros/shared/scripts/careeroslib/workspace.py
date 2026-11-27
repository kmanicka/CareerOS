"""The person's CareerOS folder: manifest, graph files, lock, journal.

Layout (created by `careeros.py init`):

    <workspace>/
      careeros.json   manifest: versions, owner, data namespace, last graph hash
      profile.ttl     facts and their sources
      derived.ttl     gap assessments and generated documents (rebuildable)
      profile.md      readable summary, rendered by script
      sources/        each document as received
      targets/        saved postings, one folder per target
      outputs/        resumes, sheets, reports
      journal/        one JSON entry per change, snapshots every N entries

Only the gateway writes profile.ttl and derived.ttl. Every write goes to a
temporary file that is fsync'ed and renamed over the original, so a crash
leaves either the old file or the new one, never half of each.
"""
from __future__ import annotations

import datetime
import hashlib
import json
import os
import secrets
import time
from pathlib import Path

from .terms import COS, ONTOLOGY_VERSION, ontology_graph
from rdflib import Graph, Literal, Namespace, URIRef
from rdflib.namespace import RDF, RDFS, XSD

MANIFEST = "careeros.json"
GRAPH_FILES = ("profile.ttl", "derived.ttl")
SNAPSHOT_EVERY = 20
LOCK_STALE_SECONDS = 120
DIRS = ("sources", "targets", "outputs", "journal", "journal/snapshots")


class WorkspaceError(Exception):
    """A problem the person or the skill must act on; the message says what."""


def now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")


def today() -> datetime.date:
    override = os.environ.get("CAREEROS_TODAY")
    return datetime.date.fromisoformat(override) if override else datetime.date.today()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    return sha256_bytes(path.read_bytes()) if path.exists() else sha256_bytes(b"")


def atomic_write(path: Path, data: bytes) -> None:
    tmp = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    with open(tmp, "wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


class Workspace:
    def __init__(self, root: str | Path):
        self.root = Path(root).expanduser().resolve()
        self.manifest_path = self.root / MANIFEST
        if not self.manifest_path.exists():
            raise WorkspaceError(f"No CareerOS workspace at {self.root} (no {MANIFEST}). Run `init` first.")
        self.manifest = json.loads(self.manifest_path.read_text())
        self.ns = Namespace(self.manifest["data_namespace"])
        self.owner = URIRef(self.manifest["owner"])

    # ---------------------------------------------------------------- setup
    @classmethod
    def init(cls, root: str | Path, owner_name: str, plugin_version: str) -> "Workspace":
        root = Path(root).expanduser().resolve()
        root.mkdir(parents=True, exist_ok=True)
        if (root / MANIFEST).exists():
            return cls(root)
        for d in DIRS:
            (root / d).mkdir(parents=True, exist_ok=True)
        ns = f"urn:careeros:ws-{secrets.token_hex(4)}:"
        owner = URIRef(ns + "me")
        g = Graph()
        g.bind("cos", COS)
        g.bind("d", Namespace(ns))
        g.add((owner, RDF.type, COS.Person))
        g.add((owner, RDFS.label, Literal(owner_name)))
        g.add((owner, COS.isCareerOwner, Literal(True)))
        src = URIRef(ns + "src-setup")
        g.add((src, RDF.type, COS.Source))
        g.add((src, COS.sourceType, COS.SourceType_Conversation))
        g.add((src, COS.retrievedOn, Literal(today().isoformat(), datatype=XSD.date)))
        profile = g.serialize(format="turtle").encode()
        derived = Graph()
        derived.bind("cos", COS)
        derived.bind("d", Namespace(ns))
        atomic_write(root / "profile.ttl", profile)
        atomic_write(root / "derived.ttl", derived.serialize(format="turtle").encode())
        manifest = {
            "careeros": True,
            "ontology_version": ONTOLOGY_VERSION,
            "ontology_namespace": str(COS),
            "plugin_version": plugin_version,
            "data_namespace": ns,
            "owner": str(owner),
            "created": now_iso(),
            "last_hash": None,
            "journal_entries": 0,
        }
        atomic_write(root / MANIFEST, json.dumps(manifest, indent=2).encode())
        snap = root / "journal" / "snapshots" / "00000"
        snap.mkdir(parents=True, exist_ok=True)
        atomic_write(snap / "profile.ttl", profile)
        atomic_write(snap / "derived.ttl", (root / "derived.ttl").read_bytes())
        ws = cls(root)
        ws.record_hash()
        return ws

    # ---------------------------------------------------------------- graphs
    def path(self, name: str) -> Path:
        return self.root / name

    def graph_hash(self) -> str:
        h = hashlib.sha256()
        for name in GRAPH_FILES:
            h.update(name.encode())
            h.update(self.path(name).read_bytes() if self.path(name).exists() else b"")
        return h.hexdigest()

    def load(self, name: str) -> Graph:
        g = Graph()
        g.bind("cos", COS)
        g.bind("d", self.ns)
        if self.path(name).exists():
            g.parse(self.path(name), format="turtle")
        return g

    def load_all(self) -> tuple[Graph, Graph]:
        return self.load("profile.ttl"), self.load("derived.ttl")

    def union(self, with_ontology: bool = True) -> Graph:
        profile, derived = self.load_all()
        g = Graph()
        for part in (profile, derived) + ((ontology_graph(),) if with_ontology else ()):
            for t in part:
                g.add(t)
        return g

    def iri(self, local_id: str) -> URIRef:
        if local_id == "me":
            return self.owner
        if local_id.startswith(("urn:", "http://", "https://")):
            return URIRef(local_id)
        return self.ns[local_id]

    def local(self, iri) -> str:
        if iri == self.owner:
            return "me"
        s = str(iri)
        if s.startswith(str(self.ns)):
            return s[len(str(self.ns)):]
        if s.startswith(str(COS)):
            return "cos:" + s[len(str(COS)):]
        return s

    def reload(self) -> None:
        """Re-read the manifest: another writer may have changed it."""
        self.manifest = json.loads(self.manifest_path.read_text())

    def record_hash(self) -> None:
        self.manifest["last_hash"] = self.graph_hash()
        atomic_write(self.manifest_path, json.dumps(self.manifest, indent=2).encode())

    def check_untouched(self) -> None:
        """Refuse to write if someone edited the graph files outside the gateway."""
        if self.manifest.get("last_hash") and self.manifest["last_hash"] != self.graph_hash():
            raise WorkspaceError(
                "The graph files changed outside CareerOS since the last recorded change. "
                "Run `adopt` to validate and accept the edit, or `restore` to return to the last journal entry.")

    # ---------------------------------------------------------------- lock
    def lock(self) -> "Lock":
        return Lock(self.root / ".careeros.lock", self)

    # ---------------------------------------------------------------- journal
    def journal_dir(self) -> Path:
        return self.root / "journal"

    def journal_entries(self) -> list[dict]:
        out = []
        for p in sorted(self.journal_dir().glob("[0-9][0-9][0-9][0-9][0-9].json")):
            out.append(json.loads(p.read_text()))
        return out

    def append_journal(self, entry: dict) -> dict:
        n = self.manifest.get("journal_entries", 0) + 1
        entry = {"n": n, "at": now_iso(), **entry}
        atomic_write(self.journal_dir() / f"{n:05d}.json", json.dumps(entry, indent=1).encode())
        if n % SNAPSHOT_EVERY == 0:
            snap = self.journal_dir() / "snapshots" / f"{n:05d}"
            snap.mkdir(parents=True, exist_ok=True)
            for name in GRAPH_FILES:
                if self.path(name).exists():
                    atomic_write(snap / name, self.path(name).read_bytes())
        self.manifest["journal_entries"] = n
        return entry


class Lock:
    """One writer at a time. A lock older than LOCK_STALE_SECONDS is broken."""

    def __init__(self, path: Path, ws: "Workspace | None" = None):
        self.path = path
        self.ws = ws

    def __enter__(self):
        for _ in range(2):
            try:
                fd = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
                os.write(fd, f"{os.getpid()} {time.time()}".encode())
                os.close(fd)
                if self.ws is not None:
                    self.ws.reload()
                return self
            except FileExistsError:
                try:
                    age = time.time() - float(self.path.read_text().split()[1])
                except (OSError, ValueError, IndexError):
                    age = LOCK_STALE_SECONDS + 1
                if age > LOCK_STALE_SECONDS:
                    self.path.unlink(missing_ok=True)
                    continue
                raise WorkspaceError("Another CareerOS session is writing to this workspace. Try again in a moment.")
        raise WorkspaceError("Could not take the workspace lock.")

    def __exit__(self, *exc):
        self.path.unlink(missing_ok=True)
