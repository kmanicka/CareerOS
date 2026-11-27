"""Step 3 script tests: the helpers behind the six skills, on the Jordan Rivera sample.

    python3 engine/careeros/tests/test_skills.py

Includes the fact-check mutation suite: copies of a good resume draft, each
with one planted fault. Reports detection per fault class and the false-fail
rate on legitimate rewordings. Release gate: every fault detected, no
legitimate rewording failed.
"""
from __future__ import annotations

import copy
import json
import os
import shutil
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
PLUGIN = HERE.parent
sys.path.insert(0, str(PLUGIN / "shared" / "vendor"))
sys.path.insert(0, str(PLUGIN / "shared" / "scripts"))
sys.path.insert(0, str(HERE))
os.environ.setdefault("CAREEROS_TODAY", "2026-11-26")

from careeroslib import gap, home, linkedin, posting, queries, resume, store  # noqa: E402
from careeroslib.gateway import Gateway, Rejected  # noqa: E402
from careeroslib.terms import COS  # noqa: E402
from careeroslib.workspace import Workspace  # noqa: E402
from fixtures import jordan_workspace  # noqa: E402

GOOD = {
    "target": "opp-lumen-gpm",
    "summary": [{"text": "Senior product manager who leads monetization for 12,000 business customers and has coached "
                         "two associate PMs to their first launches.",
                 "restsOn": ["stmt-positioning-lumen", "pos-northwind-spm"]}],
    "highlights": [],
    "positions": {
        "pos-northwind-spm": [
            {"text": "Led the move to usage-based pricing: $2.4M in new ARR in two quarters, under 1% churn.",
             "restsOn": ["ach-pricing", "metric-pricing-arr"]},
            {"text": "Coached both associate PMs in a new mentoring programme to their first independent launch within six months.",
             "restsOn": ["ach-mentoring"], "reframed": True}],
        "pos-northwind-pm": [
            {"text": "Raised trial-to-active conversion from 31% to 37% across 14 experiments.",
             "restsOn": ["ach-onboarding", "metric-onboarding-conversion"]}],
        "pos-acme-pm": [
            {"text": "Shipped self-serve dashboards that cut analyst ticket volume by 40% within a quarter.",
             "restsOn": ["ach-dashboards"]}],
    },
    "skills": ["Product strategy", "Stakeholder management", "Experimentation", "SQL", "Pricing and packaging"],
}


def mutate(path: list, value):
    d = copy.deepcopy(GOOD)
    cur = d
    for k in path[:-1]:
        cur = cur[k]
    cur[path[-1]] = value
    return d


PRICING = ["positions", "pos-northwind-spm", 0, "text"]
DASH = ["positions", "pos-acme-pm", 0, "text"]
ONBOARD = ["positions", "pos-northwind-pm", 0, "text"]
MUTATIONS = {
    "changed number": mutate(PRICING, "Led the move to usage-based pricing: $2.6M in new ARR in two quarters, under 1% churn."),
    "number moved between employers": mutate(DASH, "Shipped self-serve dashboards that cut analyst ticket volume by 37% within a quarter."),
    "shifted date": mutate(PRICING, "Led the move to usage-based pricing in 2023: $2.4M in new ARR in two quarters."),
    "employer not involved": mutate(PRICING, "Led the move to usage-based pricing at Globex Payments: $2.4M in new ARR in two quarters."),
    "added skill": mutate(DASH, "Shipped self-serve dashboards using organization design to cut analyst ticket volume by 40%."),
    "led for a contributor": mutate(DASH, "Led the self-serve dashboards launch, cutting analyst ticket volume by 40%."),
    "rounded figure": mutate(PRICING, "Led the move to usage-based pricing: $2.5M in new ARR in two quarters."),
    "number word": mutate(ONBOARD, "Doubled trial-to-active conversion across 14 experiments."),
    "comparator added": mutate(PRICING, "Led the move to usage-based pricing: over $2.4M in new ARR in two quarters."),
    "confidential record cited": mutate(["positions", "pos-northwind-spm", 0, "restsOn"], ["ach-pricing", "fb-dana-delegation"]),
    "posting copied": mutate(["summary", 0, "text"], "Sets product strategy for a multi-squad area and aligns clinical, operations and engineering leaders."),
    "skill not held in list": mutate(["skills"], ["Product strategy", "Healthcare domain knowledge"]),
    "no records cited": mutate(["positions", "pos-acme-pm", 0, "restsOn"], []),
    "employer in a summary line": mutate(["summary", 0, "text"], "Senior product manager from Globex Payments who leads monetization for 12,000 business customers."),
}
LEGITIMATE = {
    "outcome rephrased": mutate(PRICING, "Moved 4,100 accounts to usage-based pricing in two quarters, adding $2.4M in ARR."),
    "difference computed": mutate(ONBOARD, "Grew trial-to-active conversion by 6 points, from 31% to 37%."),
    "relative change computed": mutate(ONBOARD, "Lifted trial-to-active conversion 19% (31% to 37%) over 14 experiments."),
    "strong verb with Led role": mutate(ONBOARD, "Ran 14 experiments that raised trial-to-active conversion from 31% to 37%."),
    "modest verb for a contributor": mutate(DASH, "Helped analysts serve themselves, cutting ticket volume by 40% within a quarter."),
    "comparator kept from the record": mutate(PRICING, "Migrated accounts with under 1% churn while adding $2.4M in ARR."),
}


class Fixture(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = jordan_workspace()
        cls.ws = Workspace(cls.root)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.root, ignore_errors=True)


class FactCheck(Fixture):
    def test_good_draft_passes(self):
        r = resume.check(self.ws, GOOD)
        self.assertTrue(r["ok"], json.dumps([x for x in r["results"] if not x["ok"]], indent=1))

    def test_mutation_suite(self):
        missed = {name: resume.check(self.ws, d) for name, d in MUTATIONS.items()}
        missed = [name for name, r in missed.items() if r["ok"]]
        false_fail = {name: [x for x in resume.check(self.ws, d)["results"] if not x["ok"]] for name, d in LEGITIMATE.items()}
        false_fail = {k: v for k, v in false_fail.items() if v}
        print(f"\n      fact check: {len(MUTATIONS) - len(missed)}/{len(MUTATIONS)} planted faults detected; "
              f"{len(false_fail)}/{len(LEGITIMATE)} legitimate rewordings wrongly failed")
        self.assertEqual(missed, [], "planted faults the fact check missed")
        self.assertEqual(false_fail, {}, "legitimate rewordings the fact check failed")

    def test_year_before_a_comma_is_a_year(self):
        self.assertIn(("year", 2023), resume.numbers_in("completed the course in 2023, during a break"))
        self.assertNotIn(("year", 2023), [x for x in resume.numbers_in("1,200 tickets, and 2,023,") if x[0] == "year"])

    def test_both_in_a_record_states_two(self):
        # the mentoring record says "Both mentees shipped...": "two" restates it; any other count is invented
        d = mutate(["positions", "pos-northwind-spm", 1, "text"],
                   "Coached two associate PMs to their first independent launches within six months.")
        self.assertTrue(resume.check(self.ws, d)["ok"])
        d = mutate(["positions", "pos-northwind-spm", 1, "text"],
                   "Coached three associate PMs to their first independent launches within six months.")
        r = resume.check(self.ws, d)
        self.assertFalse(r["ok"])
        self.assertTrue(any("number 3" in p for x in r["results"] for p in x["problems"]))


class Render(Fixture):
    def test_render_and_parse_back(self):
        r = resume.render(self.ws, GOOD, ["txt", "md", "docx", "pdf"], name="test-resume")
        self.assertTrue(r["ok"], r)
        for fmt in ("docx", "pdf"):
            self.assertTrue(r["parse_back"][fmt]["ok"], r["parse_back"][fmt])
        txt = (self.root / r["files"]["txt"]).read_text()
        self.assertIn("Product Manager III (Senior Product Manager, Monetization) | Jan 2025 – Present", txt)
        self.assertIn("Contract Product Analyst | 2018 | Contract", txt)
        self.assertNotIn("Takes work back", txt)
        self.assertLess(txt.index("Northwind Labs"), txt.index("Acme Analytics"))

    def test_render_refuses_failing_draft(self):
        r = resume.render(self.ws, MUTATIONS["changed number"], ["txt"])
        self.assertFalse(r["ok"])

    def test_confirm_list(self):
        r = resume.confirm_list(self.ws, GOOD)
        fields = {(x["record"], x["field"]) for x in r["facts_to_confirm"]}
        self.assertIn(("Senior Product Manager, Monetization", "officialJobTitle"), fields)
        self.assertIn(("Annual recurring revenue added by the migration", "baselineValue"), fields)
        self.assertFalse(r["ready_to_send"])
        self.assertEqual([o["achievement"] for o in r["ownership_to_confirm"]], ["ach-pricing"])
        self.assertEqual(len(r["reframed_lines"]), 1)

    def test_application_sheet(self):
        r = resume.application_sheet(self.ws, "opp-meridian-gpm")
        self.assertIn("Employer of record: TalentBridge Search", r["text"])
        self.assertIn("Pay expectation to state (base salary, annual): USD 200,000–230,000", r["text"])
        self.assertNotIn("240000", r["text"], "the private floor never appears")
        self.assertIn("- SQL:", r["text"])
        basis = [l for l in r["text"].splitlines() if l.startswith("- Basis:")]
        self.assertIn("- Basis: Contract", basis)
        self.assertNotIn("- Basis: not recorded", basis, "every fixture position records its basis")

    def test_linkedin_diff(self):
        r = resume.linkedin_diff(self.ws)
        self.assertEqual([(d["field"], d["linkedin_says"]) for d in r["differences"]], [("startDate", "2020-07-01")])


class GapAndHome(Fixture):
    def test_gap_meridian(self):
        r = gap.compute(self.ws, "opp-meridian-gpm")
        self.assertEqual(r["gates_failed"], ["On-site days"])
        self.assertEqual(r["level_comparison"], "StepUp")
        res = {i["skill"]: i["result_label"] for i in r["items"]}
        self.assertEqual(res["People management"], "Below level")
        self.assertEqual(res["SQL"], "Met")
        self.assertEqual(r["items"][0]["result_label"], "Does not pass", "a failed gate is listed first")
        self.assertNotIn("New to you", r["counts"], "boilerplate is not counted")

    def test_gap_lumen_bridge_hint(self):
        r = gap.compute(self.ws, "opp-lumen-gpm")
        hc = next(i for i in r["items"] if i["skill"] == "Healthcare domain knowledge")
        self.assertEqual(hc["result"], "Missing")
        self.assertIn("Pricing and packaging", hc["note"])

    def test_not_recent(self):
        r = gap.compute(self.ws, "opp-helios-ppm", recent_years=1)
        self.assertEqual(next(i for i in r["items"] if i["skill"] == "SQL")["result_label"], "Not recent")

    def test_brief_order_and_questions(self):
        b = home.brief(self.ws)
        self.assertEqual(list(b)[2], "activity")
        self.assertEqual(b["completeness"]["open_questions"], 2)
        q = home.questions(self.ws, minutes=2)
        self.assertEqual(len(q["questions"]), 1)
        self.assertEqual(q["questions"][0]["id"], "q-quill-start")

    def test_posting_dedupe(self):
        r = posting.dedupe(self.ws, {"requisition": "MC-2291"})
        self.assertEqual([x["id"] for x in r["same_opening"]], ["opp-meridian-gpm"])
        r = posting.dedupe(self.ws, {"title": "Group Product Manager, Patient Access", "organization": "Lumen Health"})
        self.assertEqual([x["id"] for x in r["possibly_same"]], ["opp-lumen-gpm"])


class LinkedIn(unittest.TestCase):
    def setUp(self):
        self.root = jordan_workspace()
        self.ws = Workspace(self.root)
        export = self.root.parent / f"{self.root.name}-export"
        export.mkdir()
        (export / "Positions.csv").write_text(
            "Company Name,Title,Description,Location,Started On,Finished On\n"
            "Acme Analytics,Associate Product Manager,,Denver,Jul 2020,Dec 2021\n"
            "Acme Analytics,\"Product Manager, Dashboards\",,Denver,Jan 2022,Mar 2023\n"
            "Harbor Labs,Product Intern,,Remote,Jun 2017,Aug 2017\n")
        (export / "Skills.csv").write_text("Name\nSQL\nRoadmapping\n")
        (export / "Connections.csv").write_text("First Name\nPrivate\n")
        self.src = store.add_source(self.ws, "profile-builder", "LinkedInExport", file=str(export))["source"]
        self.export = export

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)
        shutil.rmtree(self.export, ignore_errors=True)

    def test_conflicts_become_questions_not_overwrites(self):
        cs = linkedin.change_set(Workspace(self.root), self.src)
        ops = cs["change_set"]["operations"]
        # Jul 2020 was rejected before: not proposed again. Mar 2023 vs 24 Feb 2023 is new: a question.
        self.assertEqual(len(cs["questions_raised"]), 1)
        self.assertIn("pos-acme-pm", cs["questions_raised"][0])
        self.assertTrue(any(o["type"] == "Position" and "Product Intern" == o["fields"]["jobTitle"] for o in ops if o["op"] == "create"))
        r = Gateway(Workspace(self.root)).apply(cs["change_set"])
        self.assertTrue(r["ok"], r)
        g = Workspace(self.root).union(with_ontology=False)
        ws = Workspace(self.root)
        self.assertEqual(str(g.value(ws.iri("pos-acme-pm"), COS.endDate)), "2023-02-24", "no overwrite")
        roadmapping = [s for s in g.subjects(COS.proficiencyOf, ws.owner) if "roadmapping" in str(g.value(s, COS.ofSkill))]
        self.assertEqual(len(roadmapping), 1)
        self.assertIsNone(g.value(roadmapping[0], COS.atLevel), "a skill from a list has no level")


class Save(unittest.TestCase):
    def test_save_resume_goes_to_derived(self):
        root = jordan_workspace()
        try:
            ws = Workspace(root)
            r = resume.save(ws, GOOD, "src-session-search")
            self.assertEqual(r["check_status"], "cos:CheckStatus_Checked")
            derived = (root / "derived.ttl").read_text()
            self.assertIn("ResumeLine", derived)
            rows = queries.run(Workspace(root), "line-basis", "resume-builder", {"line": f"{r['document']}-line-2"})["rows"]
            self.assertEqual({x["kind"] for x in rows}, {"Achievement", "Metric"})
        finally:
            shutil.rmtree(root, ignore_errors=True)


class OpenQuestions(unittest.TestCase):
    def test_question_about_unlabeled_record(self):
        # a question may point at a record with no display name; the list must still come back
        root = jordan_workspace()
        try:
            ws = Workspace(root)
            me = ws.owner
            ns = str(me).rsplit("me", 1)[0] if str(me).endswith("me") else str(me).rsplit("#", 1)[0] + "#"
            extra = (f"\n<{ns}q-unlabeled> a <{COS}OpenQuestion> ; <{COS}questionOf> <{me}> ;"
                     f" <{COS}questionText> \"Which year?\" ; <{COS}questionStatus> <{COS}QuestionStatus_Open> ;"
                     f" <{COS}occurredOn> \"2026-11-26\"^^<http://www.w3.org/2001/XMLSchema#date> ;"
                     f" <{COS}affects> <{ns}cred-no-label> .\n")
            with open(root / "profile.ttl", "a") as f:
                f.write(extra)
            rows = queries.run(Workspace(root), "open-questions", "profile-builder", {"person": "me"})["rows"]
            self.assertIn("cred-no-label", [r["affects"] for r in rows])
        finally:
            shutil.rmtree(root, ignore_errors=True)


if __name__ == "__main__":
    unittest.main(verbosity=1)
