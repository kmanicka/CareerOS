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
  4. Shapes     the sample data conforms to the SHACL shapes with exactly the
                warnings planted in it; the invalid sample fails in exactly
                the expected ways
  5. Queries    each competency question returns the expected answer
  6. Migration  the frozen 0.1 sample, migrated to 0.2, conforms; migrating
                again changes nothing; the answers it gave in 0.1 still hold
"""
from __future__ import annotations

import re
import sys
import warnings
from decimal import Decimal
from pathlib import Path

from rdflib import BNode, Graph, Literal, Namespace, URIRef
from rdflib.compare import isomorphic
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
SAMPLE_0_1 = ROOT / "releases" / "0.1.0" / "examples" / "sample-career.ttl"
VERSION = "0.2.0"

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

stale = sorted(path.name for path in (CORE, VOCAB, SHAPES, ALIGN)
               if (None, OWL.versionInfo, Literal(VERSION)) not in graphs[path])
check(not stale, f"every ontology file declares version {VERSION} {stale or ''}")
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
    # type is reported rather than inferred away. Warnings do not stop a graph
    # from conforming; the tests below compare them one by one.
    conforms, report, text = validate(
        data_graph=onto + data, shacl_graph=graphs[SHAPES],
        inference="none", advanced=True, allow_warnings=True,
    )
    if not isinstance(report, Graph):
        raise RuntimeError(f"SHACL validation could not run: {text}")
    results = []
    for r in report.subjects(RDF.type, SH.ValidationResult):
        focus = report.value(r, SH.focusNode)
        path = report.value(r, SH.resultPath)
        results.append((
            local(focus) if isinstance(focus, URIRef) else "_:" + local(data.value(focus, RDF.type) or "blank"),
            local(path) if isinstance(path, URIRef) else None,
            local(report.value(r, SH.resultSeverity)),
            local(report.value(r, SH.sourceConstraintComponent)),
            str(report.value(r, SH.resultMessage) or ""),
        ))
    return conforms, results


conforms, results = shacl(graphs[SAMPLE])
sample_found = {(focus, path, severity) for focus, path, severity, _, _ in results}
check(conforms and sample_found == {("pos-quill-contract", "startDate", "Warning")},
      f"sample data conforms; its one warning is the contract role with no start date ({len(results)} results)")
for focus, path, severity, component, message in results[:20]:
    print(f"          {severity}: {focus} / {path}: {message}")

conforms, results = shacl(Graph())
check(conforms and not results, f"the controlled vocabularies themselves conform ({len(results)} results)")
for focus, path, severity, component, message in results[:20]:
    print(f"          {severity}: {focus} / {path}: {message}")

expected_problems = {
    ("pos-dates", "startDate", "Violation"),
    ("pos-no-holder", "heldBy", "Violation"),
    ("sp-no-level", "interestLevel", "Violation"),   # the missing level is allowed since 0.2
    ("sp-wrong-scale", "atLevel", "Violation"),
    ("pkg", "currency", "Violation"),
    ("_:BaseSalary", None, "Violation"),     # no amount (sh:or), and a blank node since 0.2
    ("app", "applicationStatus", "Violation"),
    ("goal", "targetsRole", "Violation"),
    ("goal", "progressPercent", "Violation"),
    ("rel", "withPerson", "Violation"),
    ("cred", "issuedOn", "Violation"),
    ("skill-unnamed", "label", "Violation"),
    ("achievement", "impactStatement", "Warning"),
    # added in 0.2
    ("ach-unsourced", "derivedFrom", "Violation"),
    ("pos-unclaimed", "startDate", "Violation"),     # its only claim was rejected
    ("pos-unclaimed", "jobTitle", "Violation"),
    ("pos-unclaimed", "atOrganization", "Violation"),
    ("_:SkillRequirement", None, "Violation"),
    ("pos-precision", "startDate", "Violation"),
    ("claim-incomplete", "derivedFrom", "Violation"),
    ("claim-incomplete", None, "Violation"),
    ("pos-undated", "startDate", "Warning"),
    ("gap-item", None, "Violation"),
    ("elig-no-tier", "requirementTier", "Violation"),
    ("q-answered", None, "Violation"),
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
check(col(rows, "organization") == ["Quill Retail", "Brightpath Consulting", "Acme Analytics", "Acme Analytics",
                                    "Northwind Labs", "Northwind Labs"],
      "six positions in chronological order; the one with no start date is listed, first")
check((rows[0]["startDate"], rows[0]["endPrecision"]) == (None, "Year")
      and (rows[1]["startPrecision"], rows[1]["endPrecision"]) == ("Month", "Month"),
      "dates known only to the year or month say so")
check([r["endDate"] for r in rows].count(None) == 1 and rows[-1]["endDate"] is None
      and rows[-1]["seniority"] == "Senior", "exactly one current position, at Senior level")

rows = run("cq02", **JORDAN)
by_skill = {r["skill"]: r for r in rows}
check(len(rows) == 9 and rows[0]["skill"] == "Product strategy", "nine skills, strongest and most wanted first")
check(rows[-1]["skill"] == "Spanish" and rows[-1]["level"] is None,
      "a skill claimed with no level is kept, with no level, last")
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

rows = run("cq03", person=EX.jordan, role=EX["opp-meridian-gpm"])
check({(r["skill"], r["requiredLevel"], r["gap"]) for r in rows} ==
      {("Communication", None, 1), ("People management", "Competent", 1), ("Financial modelling", "Competent", 1)},
      "an opportunity works too; a requirement with no level is a gap only when the skill is not held (SQL is held)")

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
check(fit == {"Meridian Care": (3, 4, 75), "Lumen Health": (2, 3, 67), "Helios Energy": (2, 3, 67),
              "Northwind Labs": (2, 3, 67), "Globex Payments": (1, 4, 25)},
      "fit is 3/4 at Meridian, 2/3 for the other group/principal roles and 1/4 for the director role")
check(col(rows, "organization")[:2] == ["Meridian Care", "Lumen Health"] and rows[-1]["organization"] == "Globex Payments",
      "ties are broken by interest; the closed opening is excluded")
check(fit["Meridian Care"][1] == 4,
      "a requirement with no importance counts, a boilerplate or preferred one does not, one with no level is met by holding the skill")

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

rows = run("cq15", person=EX.jordan, document=EX["resume-lumen"])
check(len(rows) == 10, f"ten values are still unreviewed ({len(rows)})")
check({(r["field"], r["reliedOn"]) for r in rows[:2]} == {("officialJobTitle", True), ("baselineValue", True)}
      and not any(r["reliedOn"] for r in rows[2:]),
      "two of them back the Lumen resume and come first: the official title and the ARR baseline")

rows = run("cq16", source=EX["src-linkedin-export"])
check([(r["field"], r["value"], r["state"]) for r in rows] == [("startDate", "2020-07-01", "Rejected")],
      "LinkedIn's only checkable contribution was a start date the person rejected")
rows = run("cq16", source=EX["src-cv-2019"])
check(len(rows) == 4 and {r["state"] for r in rows} == {"Unreviewed"}, "the 2019 CV gave four values, none reviewed yet")

rows = run("cq17", person=EX.jordan, opportunity=EX["opp-meridian-gpm"])
check([(r["gate"], r["result"]) for r in rows] ==
      [("On-site days", "Does not pass"), ("Location", "Passes"), ("Sponsorship", "Passes"), ("Travel", "Passes")],
      "Meridian: four days on site fails Jordan's three-day limit and is listed first; the other gates pass")

rows = run("cq18", person=EX.jordan, opportunity=EX["opp-meridian-gpm"])
check([(r["skill"], r["held"], r["currentLevel"]) for r in rows] == [("Financial modelling", True, "Advanced beginner")],
      "Meridian: financial modelling is core, held, and shown by no achievement")
rows = run("cq18", person=EX.jordan, opportunity=EX["opp-lumen-gpm"])
check(rows == [], "Lumen: every core requirement has evidence")

rows = run("cq19", role=EX["role-gpm"])
counts = {r["skill"]: (r["postings"], r["coreIn"]) for r in rows}
check(counts["People management"] == (3, 2) and counts["Product strategy"] == (3, 2)
      and counts["Stakeholder management"] == (2, 2) and "Communication" not in counts,
      "across three open group PM postings: strategy and people management in all three; boilerplate left out")
check(col(rows, "skill")[:2] == ["People management", "Product strategy"], "most-asked skills first")

rows = run("cq20", line=EX["resume-lumen-line-2"])
check([(r["kind"], r["unreviewedFacts"]) for r in rows] == [("Achievement", 0), ("Metric", 1)],
      "the ARR line rests on an achievement and a metric, whose baseline is not yet reviewed")

rows = run("cq21", **JORDAN)
check([(r["status"], r["affects"]) for r in rows] == [("Open", "Contract Product Analyst"), ("Skipped for now", "Spanish")],
      "two questions wait: the open one first; the answered one is not listed")

rows = run("cq22", **JORDAN)
check([(r["achievement"], r["missingOwnRole"], r["missingMetric"]) for r in rows] ==
      [("Northwind Product Impact Award 2025", True, True), ("Shipped self-serve dashboards", False, True),
       ("Started the associate PM mentoring programme", False, True)],
      "three achievements are not interview-ready; the pricing and onboarding stories are")

rows = run("cq23", **JORDAN)
check([(r["problem"], r["endPrecision"]) for r in rows] == [("overlap", "Year")]
      and rows[0]["later"] == "Business Analyst, Brightpath Consulting",
      "one possible overlap: the contract ends in a year-only date that runs past the Brightpath start; no gaps")

rows = run("cq24", person=EX.jordan, target=EX["opp-lumen-gpm"])
check(col(rows, "kind") == ["Positioning", "Why the change", "Separation wording"],
      "the story for Lumen: positioning for that target, then why the change, then the separation wording")
rows = run("cq24", person=EX.jordan, target=EX["opp-meridian-gpm"])
check(col(rows, "kind") == ["Why the change", "Separation wording"], "no positioning line is approved for Meridian yet")

rows = run("cq25", **JORDAN)
check((rows[0]["teamSize"], rows[0]["budgetOwned"], rows[0]["gradeLevel"], rows[0]["scopeMissing"]) == (9, 400000, "P5", False)
      and col(rows, "scopeMissing").count(True) == 5,
      "scope is recorded for the current role only; five earlier roles cannot be levelled yet")

rows = run("cq26", person=EX.jordan, opportunity=EX["opp-lumen-gpm"])
check([(r["skillAsked"], r["relatedSkill"], r["examples"]) for r in rows] ==
      [("Healthcare domain knowledge", "Pricing and packaging", 1)],
      "healthcare is not held; pricing is a related skill with one example, a candidate only")
rows = run("cq26", person=EX.jordan, opportunity=EX["role-dop"])
check([(r["skillAsked"], r["relatedSkill"], r["myLevel"]) for r in rows] ==
      [("Organization design", "People management", "Advanced beginner")],
      "for the director role, people management is the nearest skill to organization design")

rows = run("cq27", person=EX.jordan, target=EX["opp-lumen-gpm"])
check(len(rows) == 4 and {r["recommendation"] for r in rows} == {"Apply while closing a gap"},
      "the Lumen assessment recommends applying while closing a gap")
check([(r["requirement"], r["result"], r["response"]) for r in rows[:2]] ==
      [("Healthcare domain knowledge", "Possibly transferable", "Accept"),
       ("People management", "Below level", "Address in the story")],
      "the two gaps chosen for action come first, in the words the person sees")


# --------------------------------------------------------------------------
# 6. Migration
# --------------------------------------------------------------------------
print("\n6. Migration from 0.1")
sys.path.insert(0, str(ROOT / "tools"))
from migrate_0_1_to_0_2 import migrate  # noqa: E402
import datetime  # noqa: E402

old = load(SAMPLE_0_1)
report = migrate(old, today=datetime.date(2026, 11, 26))
check(report["ownerMarked"] and report["blankNodesNamed"] == 44 and report["claimsAdded"] == 25,
      f"the 0.1 sample is migrated: owner marked, 44 blank nodes named, 25 claims added ({report})")
conforms, results = shacl(old)
check(conforms and not results, f"the migrated 0.1 sample conforms to the 0.2 shapes ({len(results)} results)")
for focus, path, severity, component, message in results[:10]:
    print(f"          {severity}: {focus} / {path}: {message}")
check(not any(isinstance(s, BNode) for s in old.subjects()), "no blank nodes remain")
legacy_claims = list(old.subjects(COS.claimOrigin, COS.ClaimOrigin_Legacy))
check(len(legacy_claims) == 25 and all((c, COS.reviewState, COS.ReviewState_Unreviewed) in old for c in legacy_claims),
      "every migrated claim is marked legacy and unreviewed, so the person reviews it before it is used")

again = Graph()
for t in old:
    again.add(t)
second = migrate(again, today=datetime.date(2026, 12, 1))
check(isomorphic(old, again) and second["claimsAdded"] == 0 and second["recordsLinkedToLegacySource"] == 0,
      "migrating a migrated graph changes nothing")

data = onto + old
rows = run("cq01", **JORDAN)
check(col(rows, "organization") == ["Brightpath Consulting", "Acme Analytics", "Acme Analytics",
                                    "Northwind Labs", "Northwind Labs"], "0.1 answer kept: five positions")
rows = run("cq05", **JORDAN)
check((rows[0]["recurringAnnual"], rows[0]["oneTime"], rows[0]["firstYear"]) == (307000, 25000, 332000),
      "0.1 answer kept: the Globex offer totals")
rows = run("cq08", **JORDAN)
check({r["organization"]: (r["skillsMet"], r["requiredSkills"]) for r in rows} ==
      {"Lumen Health": (2, 3), "Helios Energy": (2, 3), "Northwind Labs": (2, 3), "Globex Payments": (1, 4)},
      "0.1 answer kept: opportunity fit")


# --------------------------------------------------------------------------
print()
if failures:
    print(f"FAILED: {len(failures)} check(s)")
    for f in failures:
        print(f"  - {f}")
    sys.exit(1)
print("All checks passed.")
