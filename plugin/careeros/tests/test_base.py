"""Step 2 tests: the shared base. Run with the system Python; the libraries are vendored.

    python3 plugin/careeros/tests/test_base.py

Done when: malformed changes are rejected with the files untouched, an
interrupted write leaves a valid graph, undo and restore work, and a quick
log saves within the time limit.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

PLUGIN = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PLUGIN / "shared" / "vendor"))
sys.path.insert(0, str(PLUGIN / "shared" / "scripts"))
os.environ.setdefault("CAREEROS_TODAY", "2026-11-26")

from careeroslib import queries, store  # noqa: E402
from careeroslib.gateway import Gateway, Rejected  # noqa: E402
from careeroslib.terms import COS  # noqa: E402
from careeroslib.workspace import Workspace, WorkspaceError  # noqa: E402

QUICK_LOG_SECONDS = 5.0
RESUME = "Ada Example\nAcme Analytics — Associate Product Manager, Jun 2020 – Dec 2021\nSkills: SQL, Spanish\n"


def files_state(ws: Workspace) -> dict:
    return {n: ws.path(n).read_bytes() for n in ("profile.ttl", "derived.ttl")}


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="careeros-test-"))
        self.ws = Workspace.init(self.tmp / "ws", "Ada Example", "test")
        resume = self.tmp / "resume.txt"
        resume.write_text(RESUME)
        r = store.add_source(self.ws, "profile-builder", "Resume", file=str(resume))
        self.src = r["source"]

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def apply(self, ops, skill="profile-builder", **kw):
        return Gateway(self.ws).apply({"skill": skill, "source": self.src, "operations": ops, **kw})

    def position_ops(self, **over):
        fields = {"heldBy": "me", "atOrganization": "org-acme",
                  "startDate": {"value": "2020-06-01", "precision": "Month"},
                  "endDate": {"value": "2021-12-31", "precision": "Month"},
                  "jobTitle": "Associate Product Manager"}
        fields.update(over)
        return [
            {"op": "create", "id": "org-acme", "type": "Organization", "fields": {"label": "Acme Analytics"}},
            {"op": "create", "id": "pos-acme", "type": "Position", "fields": fields,
             "evidence": {"startDate": {"quote": "Jun 2020"}, "endDate": {"quote": "Dec 2021"},
                          "jobTitle": {"quote": "Associate Product Manager"},
                          "atOrganization": {"quote": "Acme Analytics"}}},
        ]

    def assertRejected(self, ops, fragment, skill="profile-builder", **kw):
        before = files_state(self.ws)
        with self.assertRaises(Rejected) as cm:
            self.apply(ops, skill=skill, **kw)
        self.assertIn(fragment, " ".join(cm.exception.problems))
        self.assertEqual(before, files_state(self.ws), "a refused change must leave the files byte-identical")
        return cm.exception


class GatewayAccepts(Base):
    def test_position_with_claims(self):
        r = self.apply(self.position_ops())
        self.assertTrue(r["ok"])
        self.assertEqual(len(r["claims_created"]), 4)
        g = self.ws.union(with_ontology=False)
        self.assertIn((self.ws.iri("pos-acme"), COS.derivedFrom, self.ws.iri(self.src)), g)
        self.assertEqual(self.ws.manifest["last_hash"], self.ws.graph_hash())

    def test_same_source_twice_is_one_source(self):
        resume = self.tmp / "resume.txt"
        again = store.add_source(self.ws, "profile-builder", "Resume", file=str(resume))
        self.assertTrue(again["already_known"])
        self.assertEqual(again["source"], self.src)

    def test_quick_log_within_budget(self):
        self.apply(self.position_ops())
        t0 = time.perf_counter()
        Gateway(self.ws).apply({"skill": "achievement-capture", "source": self.src, "operations": [
            {"op": "create", "id": "ach-1", "type": "Achievement",
             "fields": {"label": "Shipped the analytics pilot", "achievedBy": "me", "duringPosition": "pos-acme",
                        "impactStatement": "Pilot live with three teams."}}]})
        self.assertLess(time.perf_counter() - t0, QUICK_LOG_SECONDS)

    def test_skill_without_level_is_allowed(self):
        r = self.apply([{"op": "create", "id": "sk-spanish", "type": "Skill", "fields": {"label": "Spanish",
                                                                                        "skillCategory": "cos:SkillCategory_Language"}},
                        {"op": "create", "id": "sp-spanish", "type": "SkillProficiency",
                         "fields": {"proficiencyOf": "me", "ofSkill": "sk-spanish", "assessedOn": "2026-11-26"}}])
        self.assertTrue(r["ok"])

    def test_position_without_start_is_a_warning(self):
        ops = self.position_ops()
        del ops[1]["fields"]["startDate"]
        del ops[1]["evidence"]["startDate"]
        r = self.apply(ops)
        self.assertTrue(any("startDate" in w for w in r["warnings"]))


class GatewayRefuses(Base):
    def test_unknown_property(self):
        ops = self.position_ops()
        ops[1]["fields"]["employer"] = "org-acme"
        self.assertRejected(ops, "'employer' is not a property")

    def test_mistyped_class(self):
        self.assertRejected([{"op": "create", "id": "x", "type": "Postion", "fields": {}}], "not a record type")

    def test_property_not_allowed_on_class(self):
        self.assertRejected([{"op": "create", "id": "org-x", "type": "Organization",
                              "fields": {"label": "X", "jobTitle": "Boss"}}], "not allowed on a Organization")

    def test_stale_base(self):
        self.assertRejected(self.position_ops(), "stale base", base="0" * 64)

    def test_duplicate_id(self):
        self.apply(self.position_ops())
        self.assertRejected([{"op": "create", "id": "org-acme", "type": "Organization",
                              "fields": {"label": "Acme"}}], "already exists")

    def test_dangling_reference(self):
        ops = self.position_ops()
        ops[1]["fields"]["atOrganization"] = "org-nowhere"
        self.assertRejected(ops[1:], "does not exist")

    def test_bad_controlled_value(self):
        ops = self.position_ops(employmentType="cos:EmploymentType_Hourly")
        self.assertRejected(ops, "not a declared controlled value")

    def test_value_of_wrong_scale(self):
        ops = self.position_ops(employmentType="cos:WorkArrangement_Remote")
        self.assertRejected(ops, "is not a EmploymentType")

    def test_wrong_datatype(self):
        ops = self.position_ops(directReports="four")
        self.assertRejected(ops, "needs a integer")

    def test_outside_scope(self):
        self.assertRejected(self.position_ops(), "may not write Position", skill="target-job")

    def test_outside_reader_cannot_touch_owner(self):
        self.assertRejected([{"op": "update", "id": "me", "set": {"headline": "Hacked"}}],
                            "may not change the career owner", skill="target-job")

    def test_missing_evidence(self):
        ops = self.position_ops()
        del ops[1]["evidence"]["jobTitle"]
        self.assertRejected(ops, "jobTitle is a value an employer can check")

    def test_ungrounded_quote(self):
        ops = self.position_ops()
        ops[1]["evidence"]["jobTitle"] = {"quote": "Senior Product Manager"}
        self.assertRejected(ops, "is not in sources/")

    def test_overwrite_needs_approval(self):
        self.apply(self.position_ops())
        self.assertRejected([{"op": "update", "id": "pos-acme", "set": {"jobTitle": "Product Manager"},
                              "evidence": {"jobTitle": {"quote": "Product Manager"}}}], "need the person's approval")

    def test_goal_needs_approval(self):
        self.assertRejected([{"op": "create", "id": "goal-1", "type": "Goal",
                              "fields": {"label": "Lead a team", "goalOf": "me",
                                         "progressStatus": "cos:ProgressStatus_NotStarted"}}],
                            "need the person's approval", skill="skill-gap")

    def test_rejected_value_is_never_proposed_again(self):
        self.apply(self.position_ops())
        claim = "claim-pos-acme-jobTitle"
        Gateway(self.ws).apply({"skill": "profile-builder", "source": self.src, "approved": True, "operations": [
            {"op": "update", "id": "pos-acme", "set": {"jobTitle": "Product Analyst"},
             "evidence": {"jobTitle": {"quote": "Ada Example"}}},
            {"op": "review", "claim": claim, "state": "Rejected"}]})
        self.assertRejected([{"op": "update", "id": "pos-acme", "set": {"jobTitle": "Associate Product Manager"},
                              "evidence": {"jobTitle": {"quote": "Associate Product Manager"}}}],
                            "already rejected", approved=True)

    def test_invalid_result(self):
        ops = self.position_ops(startDate={"value": "2020-06-15", "precision": "Year"})
        self.assertRejected(ops, "fill rule")

    def test_unknown_skill(self):
        with self.assertRaises(Rejected):
            Gateway(self.ws).apply({"skill": "intruder", "operations": []})


class Durability(Base):
    def test_interrupted_write_leaves_valid_graph(self):
        before = files_state(self.ws)
        real_replace = os.replace

        def crash(src, dst):
            if str(dst).endswith("profile.ttl"):
                raise OSError("power cut")
            return real_replace(src, dst)

        with mock.patch("careeroslib.workspace.os.replace", side_effect=crash):
            with self.assertRaises(OSError):
                self.apply(self.position_ops())
        self.assertEqual(before["profile.ttl"], self.ws.path("profile.ttl").read_bytes())
        Workspace(self.ws.root).load_all()  # still parses

    def test_lock_refuses_second_writer(self):
        with self.ws.lock():
            with self.assertRaises(WorkspaceError):
                with Workspace(self.ws.root).lock():
                    pass

    def test_undo_last_and_by_source(self):
        h0 = self.ws.graph_hash()
        self.apply(self.position_ops())
        store.undo(Workspace(self.ws.root))
        ws = Workspace(self.ws.root)
        self.assertNotIn((ws.iri("pos-acme"), None, None), ws.union(with_ontology=False))
        self.apply(self.position_ops())
        store.undo(Workspace(self.ws.root), source=self.src)
        ws = Workspace(self.ws.root)
        self.assertNotIn((ws.iri(self.src), None, None), ws.union(with_ontology=False))
        self.assertNotEqual(h0, "")

    def test_outside_edit_detected_then_restored(self):
        self.apply(self.position_ops())
        p = self.ws.path("profile.ttl")
        p.write_text(p.read_text().replace("Associate Product Manager", "Chief Product Officer"))
        ws = Workspace(self.ws.root)
        with self.assertRaises(WorkspaceError):
            Gateway(ws).apply({"skill": "profile-builder", "operations": []})
        store.restore(ws)
        self.assertIn("Associate Product Manager", p.read_text())
        # past the outside-edit check now: an empty change set is refused for being empty, not for the edit
        with self.assertRaisesRegex(Rejected, "no operations"):
            Gateway(Workspace(self.ws.root)).apply({"skill": "profile-builder", "operations": []})

    def test_misspelled_change_set_is_refused(self):
        # "ops" instead of "operations" once journaled a silent no-op
        with self.assertRaisesRegex(Rejected, "unknown change-set keys"):
            Gateway(self.ws).apply({"skill": "profile-builder", "ops": [{"op": "review", "claim": "x", "state": "Confirmed"}]})

    def test_outside_edit_adopted_when_valid(self):
        self.apply(self.position_ops())
        p = self.ws.path("profile.ttl")
        p.write_text(p.read_text() + '\n<%sme> <https://careeros.example/ontology#phone> "+1 555 0100" .\n' % self.ws.ns)
        r = store.adopt(Workspace(self.ws.root))
        self.assertTrue(r["ok"])
        self.assertEqual(Workspace(self.ws.root).manifest["last_hash"], Workspace(self.ws.root).graph_hash())

    def test_forget_purges_journal(self):
        self.apply(self.position_ops())
        store.forget(Workspace(self.ws.root), "pos-acme")
        blob = "".join(p.read_text() for p in (self.ws.root / "journal").glob("*.json"))
        self.assertNotIn("pos-acme", blob)
        self.assertNotIn("pos-acme", self.ws.path("profile.ttl").read_text())


class Reads(Base):
    def test_query_scope(self):
        with self.assertRaises(WorkspaceError):
            queries.run(self.ws, "pay-history", "target-job")
        rows = queries.run(self.ws, "timeline", "profile-builder")["rows"]
        self.assertEqual(rows, [])

    def test_linkedin_allowlist(self):
        export = self.tmp / "export"
        export.mkdir()
        (export / "Positions.csv").write_text("Company Name,Title,Started On,Finished On\nAcme,PM,Jun 2020,\n")
        (export / "messages.csv").write_text("private")
        (export / "Connections.csv").write_text("private")
        r = store.add_source(self.ws, "profile-builder", "LinkedInExport", file=str(export))
        kept = sorted(p.name for p in (self.ws.root / r["saved_copy"]).iterdir())
        self.assertEqual(kept, ["Positions.csv"])


class Cli(Base):
    def run_cli(self, *args, stdin=None):
        cmd = [sys.executable, str(PLUGIN / "shared" / "scripts" / "careeros.py"), *args]
        p = subprocess.run(cmd, input=stdin, capture_output=True, text=True,
                           env={**os.environ, "PYTHONPATH": ""})
        return p.returncode, json.loads(p.stdout)

    def test_cli_apply_and_status(self):
        change = {"skill": "profile-builder", "source": self.src, "operations": self.position_ops()}
        code, res = self.run_cli("apply", "--workspace", str(self.ws.root), "--changes", "-", stdin=json.dumps(change))
        self.assertEqual(code, 0, res)
        code, st = self.run_cli("status", "--workspace", str(self.ws.root))
        self.assertEqual(st["records"].get("Position"), 1)
        code, res = self.run_cli("apply", "--workspace", str(self.ws.root), "--changes", "-",
                                 stdin=json.dumps({"skill": "profile-builder", "operations": [
                                     {"op": "create", "id": "x", "type": "Nope"}]}))
        self.assertEqual(code, 1)
        self.assertIn("problems", res)


class Migration(unittest.TestCase):
    def test_0_1_workspace_is_brought_forward(self):
        from careeroslib import migrations
        tmp = Path(tempfile.mkdtemp())
        try:
            ws = Workspace.init(tmp, "Jordan Rivera", "test")
            old = PLUGIN.parent.parent / "releases" / "0.1.0" / "examples" / "sample-career.ttl"
            ws.path("profile.ttl").write_bytes(old.read_bytes())
            ws.manifest.update({"ontology_version": "0.1.0", "owner": "https://careeros.example/data/jordan#jordan"})
            ws.record_hash()
            r = migrations.run(Workspace(tmp))
            self.assertTrue(r["migrated"])
            self.assertEqual(r["steps"][0]["claimsAdded"], 25)
            self.assertTrue((tmp / "journal" / "snapshots" / "before-0.2.0" / "profile.ttl").exists())
            again = migrations.run(Workspace(tmp))
            self.assertFalse(again["migrated"])
            newer = Workspace(tmp)
            newer.manifest["ontology_version"] = "9.0.0"
            newer.record_hash()
            with self.assertRaises(WorkspaceError):
                migrations.run(Workspace(tmp))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class Hook(unittest.TestCase):
    def run_hook(self, payload):
        p = subprocess.run([sys.executable, str(PLUGIN / "hooks" / "guard.py")], input=json.dumps(payload),
                           capture_output=True, text=True)
        return p.returncode

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        Workspace.init(self.tmp, "Ada", "test")

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_blocks_edit_of_graph(self):
        self.assertEqual(self.run_hook({"tool_name": "Edit", "tool_input": {"file_path": str(self.tmp / "profile.ttl")}}), 2)
        self.assertEqual(self.run_hook({"tool_name": "Write", "tool_input": {"file_path": str(self.tmp / "journal" / "00001.json")}}), 2)

    def test_allows_other_files(self):
        self.assertEqual(self.run_hook({"tool_name": "Write", "tool_input": {"file_path": str(self.tmp / "outputs" / "resume.md")}}), 0)
        self.assertEqual(self.run_hook({"tool_name": "Edit", "tool_input": {"file_path": "/tmp/elsewhere.ttl"}}), 0)

    def test_blocks_shell_writes_but_not_gateway(self):
        self.assertEqual(self.run_hook({"tool_name": "Bash", "cwd": str(self.tmp),
                                        "tool_input": {"command": "echo x >> profile.ttl"}}), 2)
        self.assertEqual(self.run_hook({"tool_name": "Bash", "cwd": str(self.tmp),
                                        "tool_input": {"command": "sed -i '' s/a/b/ derived.ttl"}}), 2)
        self.assertEqual(self.run_hook({"tool_name": "Bash", "cwd": str(self.tmp),
                                        "tool_input": {"command": "python3 careeros.py apply --changes c.json > out.json"}}), 0)
        self.assertEqual(self.run_hook({"tool_name": "Bash", "cwd": str(self.tmp),
                                        "tool_input": {"command": "cat profile.ttl | head"}}), 0)


if __name__ == "__main__":
    unittest.main(verbosity=1)
