"""Target Job helpers: is this posting an opening already recorded?"""
from __future__ import annotations

from rdflib.namespace import RDF, RDFS

from .render import norm_label
from .terms import COS, terms
from .workspace import Workspace


def dedupe(ws: Workspace, params: dict) -> dict:
    """params: requisition, url, title, organization (label). Returns openings that are the same."""
    g = ws.union(with_ontology=False)
    req, url = params.get("requisition"), params.get("url")
    title, org = norm_label(params.get("title", "")), norm_label(params.get("organization", ""))
    same, maybe = [], []
    for c in terms().subclasses(COS.Opportunity):
        for o in g.subjects(RDF.type, c):
            ids = {str(x) for x in g.objects(o, COS.requisitionId)}
            urls = {str(x) for x in g.objects(o, COS.url)} | {str(g.value(s, COS.url)) for s in g.objects(o, COS.derivedFrom)}
            otitle = norm_label(str(g.value(o, COS.jobTitle) or g.value(o, RDFS.label) or ""))
            oorg = norm_label(str(g.value(g.value(o, COS.atOrganization), RDFS.label) or ""))
            entry = {"id": ws.local(o), "label": str(g.value(o, RDFS.label) or ""), "open": str(g.value(o, COS.isOpen))}
            if (req and req in ids) or (url and url in urls):
                same.append(entry)
            elif title and otitle == title and (not org or not oorg or oorg == org):
                maybe.append(entry)
    return {"ok": True, "same_opening": same, "possibly_same": maybe,
            "rule": "Same requisition or address: add the new sighting as another source of that opening. "
                    "Same title and employer: ask the person. Otherwise record a new opening."}
