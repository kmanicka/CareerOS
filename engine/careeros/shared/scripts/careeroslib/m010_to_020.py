#!/usr/bin/env python3
"""Bring a CareerOS 0.1 career graph forward to ontology version 0.2.

    python tools/migrate_0_1_to_0_2.py IN.ttl OUT.ttl [--owner IRI] [--today YYYY-MM-DD]

Version 0.2 adds rules that every 0.1 graph breaks: records must name a
source, the career owner's checkable fields need claims, and value objects
may not be blank nodes. This script makes the smallest change that satisfies
them without inventing anything:

  1. marks the career owner (the person most records belong to, or --owner)
  2. names every blank node of a kind a later session must point at
     (requirements, pay components, path steps), with stable names derived
     from their content
  3. adds one source, "<owner namespace>src-legacy-0-1", of type Legacy
  4. links every record that needs a source and has none to that source
  5. adds an Unreviewed claim of origin Legacy for each checkable value of
     the owner's positions and credentials, so the person is asked to review
     them before they reach an employer

Nothing is removed or changed. Running it on its own output changes nothing.
Take a snapshot first: the output is re-serialized, so comments are lost.
"""
from __future__ import annotations

import argparse
import datetime
import hashlib
import sys
from collections import Counter
from pathlib import Path

from rdflib import BNode, Graph, Literal, Namespace, URIRef
from rdflib.namespace import RDF, RDFS, XSD

ROOT = Path(__file__).resolve().parent.parent
COS = Namespace("https://careeros.example/ontology#")

OWNER_PROPERTIES = [
    "heldBy", "proficiencyOf", "awardedTo", "undertakenBy", "achievedBy", "createdBy", "contributor",
    "visionOf", "goalOf", "assignedTo", "pathOf", "preferencesOf", "submittedBy", "relationshipOf",
    "interactionOf", "feedbackFor", "reviewOf", "eventFor", "reflectionBy", "questionOf", "screeningOf",
    "authorizationOf", "transitionOf", "statementOf", "assessmentOf",
]
SOURCED_CLASSES = ["Opportunity", "Offer", "Interview", "Milestone", "CompensationPackage"]
NAMED_CLASSES = ["Requirement", "CompensationComponent", "PathStep", "Metric", "ResumeLine",
                 "GapItem", "Claim", "OpenQuestion", "Source"]
CHECKABLE = ["startDate", "endDate", "jobTitle", "officialJobTitle", "atOrganization", "employerOfRecord",
             "issuedOn", "ofQualification", "baselineValue", "resultValue"]


def load_ontology() -> Graph:
    onto = Graph()
    for name in ("careeros.ttl", "careeros-vocab.ttl"):
        onto.parse(ROOT / "ontology" / name, format="turtle")
    return onto


def subclasses(onto: Graph, cls: URIRef) -> set[URIRef]:
    found, todo = {cls}, [cls]
    while todo:
        for sub in onto.subjects(RDFS.subClassOf, todo.pop()):
            if isinstance(sub, URIRef) and sub not in found:
                found.add(sub)
                todo.append(sub)
    return found


def instances(data: Graph, onto: Graph, cls_name: str) -> set:
    return {s for c in subclasses(onto, COS[cls_name]) for s in data.subjects(RDF.type, c)}


def namespace_of(iri: URIRef) -> str:
    s = str(iri)
    return s[: s.rfind("#") + 1] if "#" in s else s[: s.rfind("/") + 1]


def local(iri) -> str:
    s = str(iri)
    return s[max(s.rfind("#"), s.rfind("/")) + 1:]


def find_owner(data: Graph) -> URIRef:
    marked = list(data.subjects(COS.isCareerOwner, Literal(True)))
    if marked:
        return marked[0]
    counts = Counter(o for p in OWNER_PROPERTIES for o in data.objects(None, COS[p]))
    if not counts:
        sys.exit("No records about any person: nothing to migrate.")
    (top, n), *rest = counts.most_common(2) + [(None, 0)]
    if rest and rest[0][1] == n:
        sys.exit(f"Two people own {n} records each; pass --owner to say whose career this is.")
    return top


def name_blank_nodes(data: Graph, onto: Graph, ns: str) -> int:
    """Give stable names to blank nodes of the kinds a later session must point at."""
    targets = {b for name in NAMED_CLASSES for b in instances(data, onto, name) if isinstance(b, BNode)}
    renamed = 0
    for b in sorted(targets, key=lambda n: sorted(str(t) for t in data.predicate_objects(n))):
        parents = list(data.subject_predicates(b))
        parent, via = parents[0] if parents else (None, None)
        body = sorted(f"{p} {o if not isinstance(o, BNode) else '_'}" for p, o in data.predicate_objects(b))
        digest = hashlib.sha1(("|".join([str(parent), str(via)] + body)).encode()).hexdigest()[:10]
        kind = local(data.value(b, RDF.type) or "node").lower()
        stem = local(parent) if isinstance(parent, URIRef) else "record"
        new = URIRef(f"{ns}{stem}-{kind}-{digest}")
        for p, o in list(data.predicate_objects(b)):
            data.add((new, p, o))
            data.remove((b, p, o))
        for s, p in list(data.subject_predicates(b)):
            data.add((s, p, new))
            data.remove((s, p, b))
        renamed += 1
    return renamed


def migrate(data: Graph, owner: URIRef | None = None, today: datetime.date | None = None,
            onto: Graph | None = None) -> dict:
    onto = onto if onto is not None else load_ontology()
    today = today or datetime.date.today()
    owner = owner or find_owner(data)
    ns = namespace_of(owner)
    report = {"owner": str(owner)}

    report["ownerMarked"] = (owner, COS.isCareerOwner, None) not in data
    data.add((owner, COS.isCareerOwner, Literal(True)))

    report["blankNodesNamed"] = name_blank_nodes(data, onto, ns)

    legacy = URIRef(f"{ns}src-legacy-0-1")
    if (legacy, RDF.type, COS.Source) not in data:
        data.add((legacy, RDF.type, COS.Source))
        data.add((legacy, COS.sourceType, COS.SourceType_Legacy))
        data.add((legacy, COS.retrievedOn, Literal(today.isoformat(), datatype=XSD.date)))
        data.add((legacy, RDFS.comment, Literal("Records migrated from CareerOS 0.1, whose sources were not recorded.")))

    needing = {s for p in OWNER_PROPERTIES for s in data.subjects(COS[p], None)}
    needing |= {s for name in SOURCED_CLASSES for s in instances(data, onto, name)}
    unsourced = sorted((s for s in needing if (s, COS.derivedFrom, None) not in data), key=str)
    for s in unsourced:
        data.add((s, COS.derivedFrom, legacy))
    report["recordsLinkedToLegacySource"] = len(unsourced)

    records = set(data.subjects(COS.heldBy, owner)) | set(data.subjects(COS.awardedTo, owner))
    for holder in set(data.subjects(COS.achievedBy, owner)) | set(data.subjects(COS.heldBy, owner)):
        records |= set(data.objects(holder, COS.hasMetric))
    claims = 0
    for rec in sorted(records, key=str):
        is_metric = (rec, RDF.type, COS.Metric) in data
        for prop in CHECKABLE:
            if is_metric and prop not in ("baselineValue", "resultValue"):
                continue
            for value in sorted(data.objects(rec, COS[prop]), key=str):
                if has_accepted_claim(data, rec, COS[prop], value):
                    continue
                cid, n = URIRef(f"{ns}claim-{local(rec)}-{prop}"), 1
                while (cid, None, None) in data:
                    n += 1
                    cid = URIRef(f"{ns}claim-{local(rec)}-{prop}-{n}")
                data.add((cid, RDF.type, COS.Claim))
                data.add((cid, COS.claimAbout, rec))
                data.add((cid, COS.claimProperty, COS[prop]))
                data.add((cid, COS.claimedResource if isinstance(value, URIRef) else COS.claimedValue, value))
                data.add((cid, COS.derivedFrom, legacy))
                data.add((cid, COS.claimOrigin, COS.ClaimOrigin_Legacy))
                data.add((cid, COS.reviewState, COS.ReviewState_Unreviewed))
                claims += 1
    report["claimsAdded"] = claims
    return report


def has_accepted_claim(data: Graph, rec, prop, value) -> bool:
    for claim in data.subjects(COS.claimAbout, rec):
        if (claim, COS.claimProperty, prop) not in data:
            continue
        if (claim, COS.reviewState, COS.ReviewState_Rejected) in data:
            continue
        stated = data.value(claim, COS.claimedResource) or data.value(claim, COS.claimedValue)
        if stated == value or (isinstance(stated, Literal) and isinstance(value, Literal)
                               and stated.toPython() == value.toPython()):
            return True
    return False


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("input")
    ap.add_argument("output")
    ap.add_argument("--owner", help="IRI of the career owner, when it cannot be worked out")
    ap.add_argument("--today", help="date to record on the legacy source (default: today)")
    args = ap.parse_args()
    data = Graph()
    data.parse(args.input, format="turtle")
    report = migrate(data, URIRef(args.owner) if args.owner else None,
                     datetime.date.fromisoformat(args.today) if args.today else None)
    data.bind("cos", COS)
    data.serialize(args.output, format="turtle")
    for k, v in report.items():
        print(f"{k}: {v}")


if __name__ == "__main__":
    main()
