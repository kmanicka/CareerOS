"""profile.md, schema cards and match candidates: text produced by script, never by hand."""
from __future__ import annotations

import re

from rdflib import URIRef
from rdflib.namespace import RDF, RDFS, SKOS

from . import queries, scopes
from .terms import COS, local, shapes_graph, terms
from .workspace import Workspace, atomic_write, today

SH = "http://www.w3.org/ns/shacl#"


def _q(ws, name, **params):
    stem, needed, _ = queries.CATALOG[name]
    return queries.run(ws, name, "career-home" if "career-home" in queries.CATALOG[name][2] else "profile-builder",
                       params, limit=200)["rows"]


def render_profile(ws: Workspace) -> str:
    g = ws.union(with_ontology=False)
    me = ws.owner
    name = str(g.value(me, RDFS.label) or "Career profile")
    lines = [f"# {name}", ""]
    if g.value(me, COS.headline):
        lines += [str(g.value(me, COS.headline)), ""]
    lines += [f"_Generated from the career graph on {today().isoformat()}. Do not edit: "
              "changes go through CareerOS. Pay and feedback are not shown here._", ""]
    for tp in g.subjects(COS.transitionOf, me):
        kinds = ", ".join(terms().label(k) for k in g.objects(tp, COS.transitionType))
        lines += ["## Direction", "", f"- Transition: {kinds}"]
        if g.value(tp, COS.movingToward):
            lines.append(f"- Moving toward: {g.value(tp, COS.movingToward)}")
        lines.append("")
    rows = _q(ws, "timeline")
    if rows:
        lines += ["## Experience", ""]
        for r in reversed(rows):
            when = f"{r['startDate'] or '?'} to {r['endDate'] or 'now'}"
            lines.append(f"- {r['jobTitle'] or r['role'] or 'Position'}, {r['organization']} ({when})")
        lines.append("")
    rows = _q(ws, "skills")
    if rows:
        lines += ["## Skills", ""]
        for r in rows:
            lvl = r["level"] or "level not recorded"
            lines.append(f"- {r['skill']}: {lvl}, {r['achievements']} achievement(s)")
        lines.append("")
    creds = list(g.subjects(COS.awardedTo, me))
    if creds:
        lines += ["## Credentials", ""]
        for c in creds:
            q = g.value(c, COS.ofQualification)
            label = (g.value(q, RDFS.label) if q is not None else None) or g.value(c, RDFS.label) or local(q if q is not None else c)
            lines.append(f"- {label} ({g.value(c, COS.issuedOn) or 'date not recorded'})")
        lines.append("")
    achs = list(g.subjects(COS.achievedBy, me))
    if achs:
        lines += ["## Achievements", ""]
        for a in sorted(achs, key=str):
            if (a, COS.isConfidential, None) in g and str(g.value(a, COS.isConfidential)) == "true":
                continue
            lines.append(f"- {g.value(a, RDFS.label) or local(a)}: {g.value(a, COS.impactStatement) or 'no result recorded'}")
        lines.append("")
    rows = _q(ws, "fit")
    if rows:
        lines += ["## Targets", ""]
        for r in rows:
            lines.append(f"- {r['opportunity']} ({r['organization'] or 'employer not named'}): "
                         f"{r['skillsMet']} of {r['requiredSkills']} required skills held")
        lines.append("")
    rows = _q(ws, "open-questions")
    lines += ["## Open questions", "", f"{len(rows)} waiting." if rows else "None.", ""]
    text = "\n".join(lines)
    atomic_write(ws.path("profile.md"), text.encode())
    return text


def schema_card(skill: str) -> str:
    t = terms()
    sh = shapes_graph()
    required: dict = {}
    for shape in sh.subjects(RDF.type, URIRef(SH + "NodeShape")):
        for target in sh.objects(shape, URIRef(SH + "targetClass")):
            for ps in sh.objects(shape, URIRef(SH + "property")):
                if sh.value(ps, URIRef(SH + "minCount")) is not None and sh.value(ps, URIRef(SH + "severity")) is None:
                    required.setdefault(target, set()).add(sh.value(ps, URIRef(SH + "path")))
    out = [f"# Records {skill} may write", "",
           "Field: type. `id` = a record id; `cos:Class_Value` = a controlled value. * = required.", ""]
    seen = set()
    for name in scopes.WRITE_SCOPE[skill]:
        for cls in sorted(t.subclasses(COS[name]), key=str):
            if cls in seen or cls in t.controlled_classes:
                continue
            seen.add(cls)
            req = set()
            for sup in t.superclasses(cls):
                req |= required.get(sup, set())
            fields = []
            for p in sorted(t.allowed(cls), key=lambda x: local(x)):
                if p in t.derived_props:
                    continue
                if p == RDFS.label:
                    kind = "text"
                elif t.is_object(p):
                    rng = t.range_type(p)
                    kind = f"cos:{local(rng)}_…" if rng in t.controlled_classes else (f"id of {local(rng)}" if rng else "id")
                else:
                    rng = t.range_type(p)
                    kind = local(rng) if rng else "literal"
                star = "*" if p in req else ""
                fields.append(f"{'label' if p == RDFS.label else local(p)}{star}: {kind}")
            out.append(f"**{local(cls)}**: " + "; ".join(fields))
            out.append("")
    return "\n".join(out)


def norm_label(s: str) -> str:
    s = s.lower().replace("&", " and ")
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    s = re.sub(r"\b(inc|incorporated|llc|ltd|limited|corp|corporation|co|company|plc|gmbh|the)\b", " ", s)
    s = re.sub(r"\bmgmt\b", "management", s)
    return re.sub(r"\s+", " ", s).strip()


def match(ws: Workspace, kind: str, label: str) -> dict:
    cls = {"organization": COS.Organization, "skill": COS.Skill, "role": COS.Role,
           "opportunity": COS.Opportunity, "qualification": COS.Qualification, "person": COS.Person,
           "location": COS.Location}.get(kind)
    if cls is None:
        raise ValueError(f"kind must be one of organization, skill, role, opportunity, qualification, person, location")
    g = ws.union()
    t = terms()
    target = norm_label(label)
    tw = set(target.split())
    exact, similar = [], []
    for c in t.subclasses(cls):
        for s in g.subjects(RDF.type, c):
            if not str(s).startswith(str(ws.ns)):
                continue
            names = [str(x) for x in g.objects(s, RDFS.label)] + [str(x) for x in g.objects(s, SKOS.altLabel)] \
                + [str(x) for x in g.objects(s, COS.requisitionId)] + [str(x) for x in g.objects(s, COS.url)]
            best = 0.0
            for n in names:
                nn = norm_label(n)
                if nn == target or n == label:
                    best = 1.0
                    break
                nw = set(nn.split())
                if nw and tw:
                    best = max(best, len(nw & tw) / len(nw | tw))
            entry = {"id": ws.local(s), "label": str(g.value(s, RDFS.label) or ""), "score": round(best, 2)}
            if best == 1.0:
                exact.append(entry)
            elif best >= 0.4:
                similar.append(entry)
    similar.sort(key=lambda e: -e["score"])
    return {"exact": exact, "similar": similar[:5],
            "rule": "link an exact match; ask the person about a similar one; create a new record otherwise"}
