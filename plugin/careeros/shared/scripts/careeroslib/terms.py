"""What the ontology declares, computed once from the shipped files.

The gateway uses this to refuse anything the ontology does not declare: an
unknown class or property, a property not allowed on a record of that type,
a value of the wrong kind, or a controlled value that does not exist.
"""
from __future__ import annotations

import functools
from pathlib import Path

from rdflib import Graph, Namespace, URIRef
from rdflib.namespace import OWL, RDF, RDFS, XSD

HERE = Path(__file__).resolve().parent
PLUGIN_ROOT = HERE.parent.parent.parent
ONTOLOGY_DIR = PLUGIN_ROOT / "shared" / "ontology"
COS = Namespace("https://careeros.example/ontology#")
SH = Namespace("http://www.w3.org/ns/shacl#")
ONTOLOGY_VERSION = "0.2.0"

OWNER_PROPERTIES = [
    "heldBy", "proficiencyOf", "awardedTo", "undertakenBy", "achievedBy", "createdBy", "contributor",
    "visionOf", "goalOf", "assignedTo", "pathOf", "preferencesOf", "submittedBy", "relationshipOf",
    "interactionOf", "feedbackFor", "reviewOf", "eventFor", "reflectionBy", "questionOf", "screeningOf",
    "authorizationOf", "transitionOf", "statementOf", "assessmentOf",
]
SOURCED_CLASSES = ["Opportunity", "Offer", "Interview", "Milestone", "CompensationPackage"]
CHECKABLE = ["startDate", "endDate", "jobTitle", "officialJobTitle", "atOrganization", "employerOfRecord",
             "issuedOn", "ofQualification", "baselineValue", "resultValue"]
METRIC_CHECKABLE = ["baselineValue", "resultValue"]
# Records that live in derived.ttl: rebuildable outputs, kept apart so the fact file stays small.
DERIVED_CLASSES = ["GapAssessment", "GapItem", "ResumeLine"]
# Properties any record may carry.
GENERIC = ["derivedFrom", "notes", "description", "isConfidential", "regarding", "url", "currency",
           "originalPhrase"]
# Confidential by kind, whether or not flagged.
CONFIDENTIAL_CLASSES = ["CompensationPackage", "CompensationComponent", "Feedback", "PerformanceReview",
                        "Reflection", "SalaryBenchmark"]
PRECISION_OF = {"startDate": "startDatePrecision", "endDate": "endDatePrecision",
                "issuedOn": "issuedOnPrecision", "occurredOn": "occurredOnPrecision"}


def local(iri) -> str:
    s = str(iri)
    return s.split("#")[-1] if "#" in s else s


@functools.lru_cache(maxsize=1)
def ontology_graph() -> Graph:
    g = Graph()
    for name in ("careeros.ttl", "careeros-vocab.ttl"):
        g.parse(ONTOLOGY_DIR / name, format="turtle")
    return g


@functools.lru_cache(maxsize=1)
def shapes_graph() -> Graph:
    g = Graph()
    g.parse(ONTOLOGY_DIR / "careeros-shapes.ttl", format="turtle")
    return g


class Terms:
    def __init__(self):
        o = ontology_graph()
        self.g = o
        self.classes = {s for s in o.subjects(RDF.type, OWL.Class) if isinstance(s, URIRef) and s.startswith(COS)}
        self.object_props = {s for s in o.subjects(RDF.type, OWL.ObjectProperty) if s.startswith(COS)}
        self.data_props = {s for s in o.subjects(RDF.type, OWL.DatatypeProperty) if s.startswith(COS)}
        self.functional = {s for s in o.subjects(RDF.type, OWL.FunctionalProperty) if s.startswith(COS)}
        self.controlled_classes = self.subclasses(COS.ControlledValue)
        self.values = {s for c in self.controlled_classes for s in o.subjects(RDF.type, c) if isinstance(s, URIRef)}
        self.derived_props = set(o.subjects(OWL.propertyChainAxiom, None)) | set(o.objects(None, OWL.inverseOf))
        self.derived_props |= {COS.concernsPerson}
        self._allowed = self._allowed_properties()

    # ------------------------------------------------------------- classes
    def subclasses(self, cls: URIRef) -> set[URIRef]:
        found, todo = {cls}, [cls]
        while todo:
            for sub in self.g.subjects(RDFS.subClassOf, todo.pop()):
                if isinstance(sub, URIRef) and sub not in found:
                    found.add(sub)
                    todo.append(sub)
        return found

    def superclasses(self, cls: URIRef) -> set[URIRef]:
        found, todo = {cls}, [cls]
        while todo:
            for sup in self.g.objects(todo.pop(), RDFS.subClassOf):
                if isinstance(sup, URIRef) and sup not in found:
                    found.add(sup)
                    todo.append(sup)
        return found

    def is_a(self, cls: URIRef, ancestor_name: str) -> bool:
        return COS[ancestor_name] in self.superclasses(cls)

    # ------------------------------------------------------------- properties
    def prop(self, name: str) -> URIRef:
        p = COS[name.removeprefix("cos:")]
        if p not in self.object_props and p not in self.data_props:
            raise KeyError(name)
        return p

    def is_object(self, p: URIRef) -> bool:
        return p in self.object_props

    def range_type(self, p: URIRef):
        r = self.g.value(p, RDFS.range)
        return r if isinstance(r, URIRef) else None

    def _domain_classes(self, p: URIRef) -> set[URIRef]:
        out = set()
        for d in self.g.objects(p, RDFS.domain):
            if isinstance(d, URIRef):
                out.add(d)
            else:
                lst = self.g.value(d, OWL.unionOf)
                if lst is not None:
                    from rdflib.collection import Collection
                    out |= {c for c in Collection(self.g, lst) if isinstance(c, URIRef)}
        return out

    def _allowed_properties(self) -> dict[URIRef, set[URIRef]]:
        """Class -> properties a record of exactly that class may carry."""
        sh = shapes_graph()
        by_class: dict[URIRef, set[URIRef]] = {c: set() for c in self.classes}
        for shape in set(sh.subjects(RDF.type, SH.NodeShape)):
            targets = [t for t in sh.objects(shape, SH.targetClass) if t in self.classes]
            paths = {sh.value(ps, SH.path) for ps in sh.objects(shape, SH.property)}
            paths = {p for p in paths if isinstance(p, URIRef) and p.startswith(COS)}
            for t in targets:
                for sub in self.subclasses(t):
                    by_class.setdefault(sub, set()).update(paths)
        for p in self.object_props | self.data_props:
            for d in self._domain_classes(p):
                for sub in self.subclasses(d):
                    by_class.setdefault(sub, set()).add(p)
        generic = {COS[n] for n in GENERIC}
        for c in by_class:
            by_class[c] |= generic
            for date_prop, prec in PRECISION_OF.items():
                if COS[date_prop] in by_class[c]:
                    by_class[c].add(COS[prec])
        # Undomained properties used on these kinds of record in practice
        for c in self.subclasses(COS.Metric) | self.subclasses(COS.Position) | self.subclasses(COS.Project) \
                | self.subclasses(COS.LearningActivity) | self.subclasses(COS.Relationship) | self.subclasses(COS.CareerEvent):
            by_class[c] |= {COS.startDate, COS.endDate, COS.startDatePrecision, COS.endDatePrecision}
        for c in self.subclasses(COS.Achievement) | self.subclasses(COS.CareerEvent) | self.subclasses(COS.Interaction) \
                | self.subclasses(COS.Feedback) | self.subclasses(COS.Reflection) | self.subclasses(COS.OpenQuestion) \
                | self.subclasses(COS.GapAssessment):
            by_class[c] |= {COS.occurredOn, COS.occurredOnPrecision}
        for c in self.subclasses(COS.Agent) | self.subclasses(COS.Position) | self.subclasses(COS.Opportunity) \
                | self.subclasses(COS.Organization) | self.subclasses(COS.EligibilityRequirement):
            by_class[c] |= {COS.locatedIn}
        # Display names: everything people pick from a list or read in a report
        for c in by_class:
            by_class[c].add(RDFS.label)
        return by_class

    def allowed(self, cls: URIRef) -> set[URIRef]:
        return self._allowed.get(cls, set())

    def label(self, term) -> str:
        v = self.g.value(term, RDFS.label)
        return str(v) if v is not None else local(term)


@functools.lru_cache(maxsize=1)
def terms() -> Terms:
    return Terms()


XSD_OF = {
    XSD.date: "date", XSD.dateTime: "dateTime", XSD.decimal: "decimal", XSD.integer: "integer",
    XSD.boolean: "boolean", XSD.string: "string", XSD.anyURI: "anyURI",
}
