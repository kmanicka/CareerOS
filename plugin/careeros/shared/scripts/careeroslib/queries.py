"""Named reads. No skill loads the graph into the conversation: it runs a
named query, scoped to the skill, and gets capped JSON rows back."""
from __future__ import annotations

import datetime
from decimal import Decimal
from pathlib import Path

from rdflib import Literal, URIRef
from rdflib.namespace import XSD

from .terms import PLUGIN_ROOT
from .workspace import Workspace, WorkspaceError, today

QUERY_DIR = PLUGIN_ROOT / "shared" / "queries"
ALL = ["career-home", "profile-builder", "achievement-capture", "target-job", "skill-gap", "resume-builder"]
INSIDE = [s for s in ALL if s != "target-job"]

# name: (file stem, parameters, skills allowed)
CATALOG: dict[str, tuple[str, list[str], list[str]]] = {
    "timeline":           ("cq01-career-timeline", ["person"], INSIDE),
    "skills":             ("cq02-skills-inventory", ["person"], INSIDE),
    "gap-for-role":       ("cq03-skill-gap-for-role", ["person", "role"], INSIDE),
    "pipeline":           ("cq04-application-pipeline", ["person"], INSIDE),
    "pay-comparison":     ("cq05-compensation-comparison", ["person"], ["career-home"]),
    "pay-history":        ("cq06-compensation-history", ["person"], ["career-home"]),
    "evidence-for":       ("cq07-evidence-for-opportunity", ["person", "opportunity"], INSIDE),
    "fit":                ("cq08-opportunity-fit", ["person"], INSIDE),
    "goals":              ("cq09-goals-overview", ["person"], INSIDE),
    "next-actions":       ("cq10-next-actions", ["person", "asOf"], INSIDE),
    "expiring":           ("cq11-expiring-credentials", ["person", "before"], INSIDE),
    "stale-contacts":     ("cq12-stale-contacts", ["person", "asOf"], ["career-home"]),
    "referral-paths":     ("cq13-referral-paths", ["person"], ALL),
    "feedback-to-action": ("cq14-feedback-to-action", ["person"], ["career-home", "skill-gap"]),
    "unreviewed":         ("cq15-unreviewed-facts", ["person", "document"], INSIDE),
    "source-contribution": ("cq16-source-contribution", ["source"], INSIDE),
    "gates":              ("cq17-eligibility-gates", ["person", "opportunity"], ["career-home", "skill-gap", "resume-builder"]),
    "core-without-evidence": ("cq18-core-without-evidence", ["person", "opportunity"], INSIDE),
    "composite-target":   ("cq19-composite-target", ["role"], ALL),
    "line-basis":         ("cq20-resume-line-basis", ["line"], INSIDE),
    "open-questions":     ("cq21-open-questions", ["person"], INSIDE),
    "not-interview-ready": ("cq22-achievements-not-interview-ready", ["person"], INSIDE),
    "timeline-problems":  ("cq23-timeline-problems", ["person"], INSIDE),
    "story":              ("cq24-story-for-target", ["person", "target"], INSIDE),
    "scope":              ("cq25-scope-held", ["person"], INSIDE),
    "bridge-candidates":  ("cq26-bridge-candidates", ["person", "opportunity"], INSIDE),
    "latest-gap":         ("cq27-latest-gap-assessment", ["person", "target"], INSIDE),
}
DATE_PARAMS = {"asOf", "before"}


def py(value):
    if value is None:
        return None
    if isinstance(value, Literal):
        v = value.toPython()
        if isinstance(v, Decimal):
            return float(v) if v != v.to_integral_value() else int(v)
        if isinstance(v, (int, float, bool)):
            return v
        if isinstance(v, (datetime.date, datetime.datetime)):
            return v.isoformat()
        return str(value)
    return str(value)


def run(ws: Workspace, name: str, skill: str, params: dict[str, str] | None = None, limit: int = 50,
        text_cap: int = 400) -> dict:
    if name not in CATALOG:
        raise WorkspaceError(f"Unknown query {name!r}. Known: {', '.join(sorted(CATALOG))}")
    stem, needed, allowed = CATALOG[name]
    if skill not in allowed:
        raise WorkspaceError(f"{skill} may not run {name}: it reads data outside that skill's scope.")
    params = dict(params or {})
    bindings = {}
    for p in needed:
        if p == "person":
            bindings["person"] = ws.owner
        elif p in DATE_PARAMS:
            bindings[p] = Literal(params.get(p) or today().isoformat(), datatype=XSD.date)
        else:
            if p not in params:
                raise WorkspaceError(f"{name} needs --param {p}=<record id>")
            bindings[p] = ws.iri(params[p])
    g = ws.union()
    text = (QUERY_DIR / f"{stem}.rq").read_text()
    result = g.query(text, initBindings=bindings)
    cols = [str(v) for v in result.vars]
    rows = []
    for i, r in enumerate(result):
        if i >= limit:
            break
        row = {}
        for c in cols:
            v = py(r[c])
            if isinstance(v, str):
                v = ws.local(v) if v.startswith(("urn:careeros:", "https://careeros.example/ontology#")) else v
                if len(v) > text_cap:
                    v = v[:text_cap] + "…"
            row[c] = v
        rows.append(row)
    return {"query": name, "rows": rows, "truncated": len(rows) == limit}
