#!/usr/bin/env python3
"""Validate the CareerOS ontology end to end.

    pip install -r requirements.txt
    python tests/validate.py            # all checks
    python tests/validate.py --show     # also print every query's result table

Checks, in order:
  1. Syntax     every Turtle file parses
  2. Hygiene    every term is labelled, documented, named by convention,
                and every cos: term used anywhere is actually declared
  3. Reasoning  OWL 2 RL closure of ontology + sample data is consistent and
                yields the derived facts the ontology promises; a planted
                contradiction is caught
  4. Shapes     the sample data conforms to the SHACL shapes; the invalid
                sample fails in exactly the expected ways
  5. Queries    each competency question returns the expected answer
"""
from __future__ import annotations

import re
import sys
import warnings
from decimal import Decimal
from pathlib import Path

from rdflib import Graph, Literal, Namespace, URIRef
from rdflib.namespace import OWL, RDF, RDFS, XSD

warnings.filterwarnings("ignore", category=UserWarning, module="rdflib")

ROOT = Path(__file__).resolve().parent.parent
COS = Namespace("https://careeros.example/ontology#")
EX = Namespace("https://careeros.example/data/jordan#")
BAD = Namespace("https://careeros.example/data/invalid#")
SH = Namespace("http://www.w3.org/ns/shacl#")

CORE = ROOT / "ontology" / "careeros.ttl"
VOCAB = ROOT / "ontology" / "careeros-vocab.ttl"
SHAPES = ROOT / "ontology" / "careeros-shapes.ttl"
ALIGN = ROOT / "ontology" / "careeros-align.ttl"
SAMPLE = ROOT / "examples" / "sample-career.ttl"
INVALID = ROOT / "tests" / "invalid-sample.ttl"
QUERIES = ROOT / "queries"

SHOW = "--show" in sys.argv
failures: list[str] = []


def check(ok: bool, message: str) -> None:
    print(f"  {'ok  ' if ok else 'FAIL'}  {message}")
    if not ok:
        failures.append(message)


def load(*paths: Path) -> Graph:
    g = Graph()
    for p in paths:
        g.parse(p, format="turtle")
    return g


def local(term) -> str:
    return str(term).split("#")[-1]


# --------------------------------------------------------------------------
# 1. Syntax
# --------------------------------------------------------------------------
print("\n1. Syntax")
graphs: dict[Path, Graph] = {}
for path in (CORE, VOCAB, SHAPES, ALIGN, SAMPLE, INVALID):
    try:
        graphs[path] = load(path)
        check(True, f"{path.relative_to(ROOT)} parses ({len(graphs[path])} triples)")
    except Exception as exc:  # noqa: BLE001 - report any parser error
        check(False, f"{path.relative_to(ROOT)} parses: {exc}")
if failures:
    sys.exit(1)

core, vocab = graphs[CORE], graphs[VOCAB]
onto = core + vocab


# --------------------------------------------------------------------------
# 2. Hygiene
# --------------------------------------------------------------------------
print("\n2. Hygiene")


def cos_terms(g: Graph) -> set[URIRef]:
    return {t for triple in g for t in triple if isinstance(t, URIRef) and t.startswith(COS)}


classes = {s for s in core.subjects(RDF.type, OWL.Class) if isinstance(s, URIRef) and s.startswith(COS)}
obj_props = set(core.subjects(RDF.type, OWL.ObjectProperty)) & cos_terms(core)
data_props = set(core.subjects(RDF.type, OWL.DatatypeProperty)) & cos_terms(core)
properties = obj_props | data_props
individuals = {s for s in vocab.subjects(RDF.type, None) if isinstance(s, URIRef) and s.startswith(COS)} - classes
declared = classes | properties | individuals

print(f"        {len(classes)} classes, {len(obj_props)} object properties, "
      f"{len(data_props)} datatype properties, {len(individuals)} controlled values")

unlabelled = sorted(local(t) for t in declared if (t, RDFS.label, None) not in onto)
check(not unlabelled, f"every term has an rdfs:label {unlabelled or ''}")

undocumented = sorted(local(t) for t in classes | properties if (t, RDFS.comment, None) not in onto)
check(not undocumented, f"every class and property has an rdfs:comment {undocumented or ''}")

bad_case = sorted(local(c) for c in classes if not local(c)[0].isupper()) + \
           sorted(local(p) for p in properties if not local(p)[0].islower())
check(not bad_case, f"classes are UpperCamelCase, properties lowerCamelCase {bad_case or ''}")

both = sorted(local(p) for p in obj_props & data_props)
check(not both, f"no property is both object and datatype property {both or ''}")

bad_values = sorted(
    local(i) for i in individuals
    if not any(local(i).startswith(local(c) + "_") for c in onto.objects(i, RDF.type))
)
check(not bad_values, f"controlled values are named <Class>_<Value> {bad_values or ''}")

for path in (CORE, VOCAB, SHAPES, ALIGN, SAMPLE, INVALID):
    unknown = sorted(local(t) for t in cos_terms(graphs[path]) - declared)
    check(not unknown, f"{path.name} uses only declared cos: terms {unknown or ''}")

query_files = sorted(QUERIES.glob("*.rq"))
for qf in query_files:
    used = {COS[name] for name in re.findall(r"\bcos:([A-Za-z_][\w]*)", qf.read_text())}
    unknown = sorted(local(t) for t in used - declared)
    check(not unknown, f"{qf.name} uses only declared cos: terms {unknown or ''}")

# Derived properties are inferred, never asserted: chain results, inverses,
# and super-properties that only exist to group their sub-properties.
derived = (set(core.subjects(OWL.propertyChainAxiom, None))
           | set(core.objects(None, OWL.inverseOf))
           | (set(core.objects(None, RDFS.subPropertyOf)) & properties))
unused = sorted(
    local(p) for p in properties - derived
    if (None, p, None) not in graphs[SAMPLE] and (None, p, None) not in vocab
)
check(not unused, f"every assertable property is exercised by the sample data {unused or ''}")
asserted_derived = sorted(local(p) for p in derived if (None, p, None) in graphs[SAMPLE])
check(not asserted_derived, f"no derived property is asserted in the sample data {asserted_derived or ''}")

uninstantiated = sorted(
    local(c) for c in classes
    if not any(True for _ in (graphs[SAMPLE] + vocab).subjects(RDF.type, c))
    and not any(True for _ in core.subjects(RDFS.subClassOf, c))
)
print(f"        leaf classes with no instance in the sample: {', '.join(uninstantiated) or 'none'}")


# --------------------------------------------------------------------------
# 3. Reasoning
# --------------------------------------------------------------------------
print("\n3. Reasoning (OWL 2 RL)")
import owlrl  # noqa: E402


def closure(g: Graph) -> tuple[Graph, list[str]]:
    out = Graph()
    for t in g:
        out.add(t)
    owlrl.DeductiveClosure(owlrl.OWLRL_Semantics).expand(out)
    errors = [str(o) for s, p, o in out if local(p) == "error" or str(p).endswith("/error")]
    errors += [str(s) for s in out.subjects(RDF.type, None)
               if any(str(o).endswith("ErrorMessage") for o in out.objects(s, RDF.type))
               and not errors]
    return out, errors


asserted = onto + graphs[SAMPLE]
inferred, errors = closure(asserted)
check(not errors, f"ontology + sample data is consistent {errors[:3] or ''}")
print(f"        {len(asserted)} asserted triples -> {len(inferred)} after closure")

expected_inferences = [
    ((EX.jordan, COS.holdsPosition, EX["pos-northwind-spm"]), "inverse: heldBy -> holdsPosition"),
    ((EX.jordan, COS.workedAt, EX.northwind), "chain: holdsPosition o atOrganization -> workedAt"),
    ((EX.jordan, COS.workedAt, EX.brightpath), "chain reaches past positions"),
    ((EX.jordan, COS.hasSkill, EX["sk-sql"]), "chain: hasSkillProficiency o ofSkill -> hasSkill"),
    ((EX["role-gpm"], COS.requiresSkill, EX["sk-people-mgmt"]), "chain: hasSkillRequirement o ofSkill -> requiresSkill"),
    ((EX["goal-gpm"], COS.concernsPerson, EX.jordan), "sub-property: goalOf -> concernsPerson"),
    ((EX["offer-globex"], RDF.type, COS.Offer), "asserted type survives"),
    ((EX["opp-lumen-gpm"], RDF.type, COS.Opportunity), "subclass: JobOpening -> Opportunity"),
    ((EX["award-impact-2025"], RDF.type, COS.Achievement), "subclass: Award -> Achievement"),
    ((EX["sk-ab-testing"], URIRef("http://www.w3.org/2004/02/skos/core#broader"), EX["sk-experimentation"]),
     "sub-property: broaderSkill -> skos:broader"),
]
for triple, why in expected_inferences:
    check(triple in inferred, f"infers {why}")

check((EX.jordan, COS.workedAt, EX.lumen) not in inferred, "does not infer workedAt for an organization only applied to")
record_kinds = {local(c) for s in inferred.subjects(COS.concernsPerson, EX.jordan)
                for c in asserted.objects(s, RDF.type)}
check(len(record_kinds) >= 15, f"concernsPerson gathers {len(record_kinds)} kinds of record about one person")

contradiction = Graph()
for t in onto:
    contradiction.add(t)
contradiction.add((BAD.thing, RDF.type, COS.Person))
contradiction.add((BAD.thing, RDF.type, COS.Organization))
_, errors = closure(contradiction)
check(bool(errors), "a node typed both Person and Organization is flagged as inconsistent")

contradiction = Graph()
for t in onto:
    contradiction.add(t)
contradiction.add((BAD.pos, COS.atOrganization, COS.ProficiencyLevel_Novice))
contradiction.add((BAD.pos, COS.atOrganization, COS.ProficiencyLevel_Expert))
_, errors = closure(contradiction)
check(bool(errors), "two values for a functional property that are known to differ are flagged")


# --------------------------------------------------------------------------
# 4. Shapes
# --------------------------------------------------------------------------
print("\n4. Shapes (SHACL)")
from pyshacl import validate  # noqa: E402


def shacl(data: Graph):
    # Validate the union of data + ontology + vocabulary, so that subclass and
    # controlled-value membership resolve; inference stays off so that a wrong
    # type is reported rather than inferred away.
    conforms, report, _ = validate(
        data_graph=onto + data, shacl_graph=graphs[SHAPES],
        inference="none", advanced=True, allow_warnings=False,
    )
    results = []
    for r in report.subjects(RDF.type, SH.ValidationResult):
        focus = report.value(r, SH.focusNode)
        path = report.value(r, SH.resultPath)
        results.append((
            local(focus) if isinstance(focus, URIRef) else "_:blank",
            local(path) if isinstance(path, URIRef) else None,
            local(report.value(r, SH.resultSeverity)),
            local(report.value(r, SH.sourceConstraintComponent)),
            str(report.value(r, SH.resultMessage) or ""),
        ))
    return conforms, results


conforms, results = shacl(graphs[SAMPLE])
check(conforms and not results, f"sample data conforms with no violations or warnings ({len(results)} results)")
for focus, path, severity, component, message in results[:20]:
    print(f"          {severity}: {focus} / {path}: {message}")

conforms, results = shacl(Graph())
check(conforms and not results, f"the controlled vocabularies themselves conform ({len(results)} results)")
for focus, path, severity, component, message in results[:20]:
    print(f"          {severity}: {focus} / {path}: {message}")

expected_problems = {
    ("pos-dates", "startDate", "Violation"),
    ("pos-no-holder", "heldBy", "Violation"),
    ("sp-no-level", "atLevel", "Violation"),
    ("sp-no-level", "interestLevel", "Violation"),
    ("sp-wrong-scale", "atLevel", "Violation"),
    ("pkg", "currency", "Violation"),
    ("_:blank", None, "Violation"),          # the amount-less component (sh:or)
    ("app", "applicationStatus", "Violation"),
    ("goal", "targetsRole", "Violation"),
    ("goal", "progressPercent", "Violation"),
    ("rel", "withPerson", "Violation"),
    ("cred", "issuedOn", "Violation"),
    ("skill-unnamed", "label", "Violation"),
    ("achievement", "impactStatement", "Warning"),
}
conforms, results = shacl(graphs[INVALID])
found = {(focus, path, severity) for focus, path, severity, _, _ in results}
check(not conforms, "invalid sample is rejected")
missing, extra = expected_problems - found, found - expected_problems
check(not missing, f"every planted problem is reported {sorted(missing, key=str) or ''}")
check(not extra, f"nothing else is reported {sorted(extra, key=str) or ''}")
if SHOW:
    for focus, path, severity, component, message in sorted(results, key=str):
        print(f"          {severity:9} {focus:15} {str(path):18} {message}")


# --------------------------------------------------------------------------
# 5. Competency questions
# --------------------------------------------------------------------------
print("\n5. Competency questions (SPARQL)")
data = onto + graphs[SAMPLE]
JORDAN = {"person": EX.jordan}
TODAY = Literal("2026-11-24", datatype=XSD.date)


def py(value):
    """Convert an RDF term to a plain Python value for comparison."""
    if value is None:
        return None
    if isinstance(value, Literal):
        v = value.toPython()
        if isinstance(v, Decimal):
            return float(v)
        if isinstance(v, (int, float, bool)):
            return v
        return str(value)
    return local(value)


def run(name: str, **params) -> list[dict]:
    qf = next(QUERIES.glob(f"{name}-*.rq"))
    result = data.query(qf.read_text(), initBindings=params)
    cols = [str(v) for v in result.vars]
    rows = [{c: py(r[c]) for c in cols} for r in result]
    title = qf.read_text().splitlines()[0].lstrip("# ").strip()
    print(f"\n  {title}  [{len(rows)} rows]")
    if SHOW and rows:
        widths = {c: min(46, max(len(c), *(len(str(r[c] if r[c] is not None else "")) for r in rows))) for c in cols}
        print("      " + "  ".join(c.ljust(widths[c]) for c in cols))
        for r in rows:
            print("      " + "  ".join(str(r[c] if r[c] is not None else "").ljust(widths[c])[:widths[c]] for c in cols))
    return rows


def col(rows, name):
    return [r[name] for r in rows]


rows = run("cq01", **JORDAN)
check(col(rows, "organization") == ["Brightpath Consulting", "Acme Analytics", "Acme Analytics",
                                    "Northwind Labs", "Northwind Labs"], "five positions in chronological order")
check([r["endDate"] for r in rows].count(None) == 1 and rows[-1]["endDate"] is None
      and rows[-1]["seniority"] == "Senior", "exactly one current position, at Senior level")

rows = run("cq02", **JORDAN)
by_skill = {r["skill"]: r for r in rows}
check(len(rows) == 8 and rows[0]["skill"] == "Product strategy", "eight skills, strongest and most wanted first")
check(by_skill["Product strategy"]["achievements"] == 2,
      "product strategy is evidenced through a narrower skill (pricing) plus the award")
check(by_skill["People management"]["achievements"] == 1 and by_skill["Financial modelling"]["achievements"] == 0,
      "coaching evidence rolls up to people management; financial modelling has none")
check(by_skill["SQL"]["interest"] == 2 and by_skill["SQL"]["lastUsedOn"] == "2025-03-14",
      "SQL shows as competent but unwanted and going stale")

rows = run("cq03", person=EX.jordan, role=EX["role-gpm"])
check({(r["skill"], r["importance"], r["gap"]) for r in rows} ==
      {("People management", "Required", 1), ("Financial modelling", "Preferred", 1)},
      "group PM: one required gap (people management), one preferred gap (financial modelling)")
check(rows[0]["skill"] == "People management", "required gaps are listed before preferred ones")

rows = run("cq03", person=EX.jordan, role=EX["role-dop"])
gaps = {r["skill"]: r["gap"] for r in rows}
check(gaps == {"Organization design": 3, "People management": 2, "Financial modelling": 2,
               "Product strategy": 1, "Stakeholder management": 1}, "director: five gaps, including a skill never recorded")
check(next(r for r in rows if r["skill"] == "Organization design")["currentLevel"] is None,
      "a missing skill shows no current level and counts from zero")

rows = run("cq04", **JORDAN)
check(col(rows, "organization") == ["Globex Payments", "Lumen Health"], "two live applications, offer stage first; rejected one excluded")
lumen = rows[1]
check(lumen["interviewsPassed"] == 3 and lumen["nextInterview"].startswith("2026-12-02T16:00"),
      "Lumen: three interviews passed, case study next on 2 December")
check(rows[0]["interviewsPassed"] == 3 and rows[0]["nextInterview"] is None, "Globex: three passed, nothing scheduled")

rows = run("cq05", **JORDAN)
by_source = {r["source"]: r for r in rows}
check(len(rows) == 2 and rows[0]["source"].startswith("Globex"), "one live offer ranked above the current package")
check(by_source["Current position"]["recurringAnnual"] == 237000 and by_source["Current position"]["oneTime"] == 0,
      "current package is the latest one: 237,000 recurring")
globex = rows[0]
check((globex["recurringAnnual"], globex["oneTime"], globex["firstYear"]) == (307000, 25000, 332000),
      "Globex offer: 307,000 recurring + 25,000 signing = 332,000 first year")

rows = run("cq06", **JORDAN)
check(col(rows, "annualTotal") == [177000, 220000, 237000], "three packages show pay growth 177k -> 220k -> 237k")

rows = run("cq07", person=EX.jordan, opportunity=EX["opp-lumen-gpm"])
evidence: dict[str, list] = {}
for r in rows:
    evidence.setdefault(r["skill"], []).append(r["achievement"])
check(evidence["Healthcare domain knowledge"] == [None], "healthcare domain knowledge has no supporting achievement")
check(evidence["People management"] == ["Started the associate PM mentoring programme"],
      "people management is backed by the mentoring programme (via coaching)")
check(evidence["Stakeholder management"][0] == "Led the migration to usage-based pricing"
      and len(evidence["Stakeholder management"]) == 2, "stakeholder management has two stories, newest first")

rows = run("cq08", **JORDAN)
fit = {r["organization"]: (r["skillsMet"], r["requiredSkills"], r["fitPercent"]) for r in rows}
check(fit == {"Lumen Health": (2, 3, 67), "Helios Energy": (2, 3, 67),
              "Northwind Labs": (2, 3, 67), "Globex Payments": (1, 4, 25)},
      "fit is 2/3 for the three group/principal roles and 1/4 for the director role")
check(rows[0]["organization"] == "Lumen Health" and rows[-1]["organization"] == "Globex Payments",
      "ties are broken by interest; the closed opening is excluded")

rows = run("cq09", **JORDAN)
by_goal = {r["goal"]: r for r in rows}
check(len(rows) == 5 and "Earn the product owner certification" not in by_goal, "five open goals; the completed one is excluded")
check(col(rows, "priority") == ["High", "High", "Medium", "Medium", "Low"]
      and rows[0]["goal"] == "Reach competent people management", "ordered by priority, then due date")
gpm = by_goal["Become a Group Product Manager"]
check((gpm["openActions"], gpm["activeLearning"]) == (2, 2), "the role goal counts work done on its sub-goals")
check((by_goal["Become a Director of Product"]["openActions"],
       by_goal["Become a Director of Product"]["activeLearning"]) == (0, 0),
      "the director goal has nothing moving it yet")
check(by_goal["Reach competent people management"]["parentGoal"] == "Become a Group Product Manager",
      "sub-goals name their parent")

rows = run("cq10", person=EX.jordan, asOf=TODAY)
check(col(rows, "action") == ["Catch up with Taylor", "Ask Dana about taking on a direct report in Q1",
                               "Prepare the case study for the Lumen final round", "Answer the Globex offer",
                               "Renew the product owner certification"], "five open actions, overdue first then by due date")
check(col(rows, "overdue") == [True, True, False, False, False], "two are overdue as of 24 November 2026")

rows = run("cq11", person=EX.jordan, before=Literal("2027-06-30", datatype=XSD.date))
check(len(rows) == 1 and rows[0]["qualification"] == "Certified Product Owner" and rows[0]["expiresOn"] == "2027-02-15",
      "the product owner certification lapses in February 2027; degrees never expire")

rows = run("cq12", person=EX.jordan, asOf=TODAY)
check(col(rows, "contact") == ["Taylor Brooks", "Morgan Patel"], "two contacts are past their cadence, strongest tie first")
check(col(rows, "nextDue") == ["2026-08-30", "2026-07-17"], "due dates are last contact plus cadence")

rows = run("cq13", **JORDAN)
check({(r["organization"], r["contact"]) for r in rows} == {("Helios Energy", "Morgan Patel"), ("Northwind Labs", "Dana Lee")},
      "a contact at each un-applied opening; openings already applied to are excluded")
check(next(r for r in rows if r["contact"] == "Dana Lee")["relationship"] in ("Manager, Sponsor", "Sponsor, Manager"),
      "multiple relationship types are combined")

rows = run("cq14", **JORDAN)
check(col(rows, "skill") == ["Organization design", "People management"], "two development areas, newest first")
check((rows[0]["openGoals"], rows[0]["openLearning"], rows[0]["currentLevel"]) == (0, 0, None),
      "organization design feedback has no goal, learning or recorded level: not acted on")
check((rows[1]["openGoals"], rows[1]["openLearning"]) == (1, 2),
      "people management feedback is covered by a goal and two learning activities")


# --------------------------------------------------------------------------
print()
if failures:
    print(f"FAILED: {len(failures)} check(s)")
    for f in failures:
        print(f"  - {f}")
    sys.exit(1)
print("All checks passed.")
