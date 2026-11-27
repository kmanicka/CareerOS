#!/usr/bin/env python3
"""CareerOS build step 0: runtime probe.

Records what this environment can do, without fixing or installing anything.
Every result goes to <workspace>/probe-results.json, and `report` turns all
runs in that workspace into STEP0-REPORT.md.

Commands:
  run        environment, path substitution, libraries, validation,
             read-back of an earlier run, then an atomic write
  hookcheck  after Claude has tried to edit profile.ttl directly: did the
             hook block it, and is the file unchanged? Restores it if not.
  report     write STEP0-REPORT.md from every run recorded in the workspace

Standard library only, except the checks that load the vendored RDF libraries
from <plugin root>/shared/vendor.
"""
import argparse
import datetime
import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import time
import traceback
import urllib.request
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))


def find_plugin_root(start):
    p = os.path.abspath(start)
    while True:
        if os.path.isfile(os.path.join(p, ".claude-plugin", "plugin.json")):
            return p
        parent = os.path.dirname(p)
        if parent == p:
            return None
        p = parent


ROOT = find_plugin_root(HERE)


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


# --------------------------------------------------------------------------
# results file
# --------------------------------------------------------------------------

def results_path(ws):
    return os.path.join(ws, "probe-results.json")


def load_results(ws):
    try:
        with open(results_path(ws), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {"runs": []}


def save_results(ws, data):
    os.makedirs(ws, exist_ok=True)
    tmp = results_path(ws) + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    os.replace(tmp, results_path(ws))


class Run:
    def __init__(self, ws, surface, location):
        self.ws = ws
        self.record = {
            "run_id": uuid.uuid4().hex[:8],
            "started": now(),
            "surface": surface,
            "location": location,
            "platform": "%s %s" % (platform.system(), platform.machine()),
            "python": platform.python_version(),
            "checks": [],
        }

    def add(self, name, status, detail, ms=None):
        item = {"name": name, "status": status, "detail": detail}
        if ms is not None:
            item["ms"] = round(ms)
        self.record["checks"].append(item)
        print("%-5s %-28s %s%s" % (status.upper(), name, detail, "" if ms is None else "  (%d ms)" % ms))

    def timed(self, name, fn):
        t0 = time.perf_counter()
        try:
            status, detail = fn()
        except Exception as e:  # record, never raise
            status, detail = "fail", "%s: %s" % (type(e).__name__, e)
            tb = traceback.format_exc(limit=3).strip().splitlines()
            detail += " | " + " / ".join(tb[-3:])
        self.add(name, status, detail, (time.perf_counter() - t0) * 1000)
        return status

    def save(self):
        data = load_results(self.ws)
        data["runs"].append(self.record)
        save_results(self.ws, data)


# --------------------------------------------------------------------------
# checks
# --------------------------------------------------------------------------

def check_substituted(raw, kind):
    """Did the skill text have its ${...} variable filled in?"""
    if raw is None:
        return "skip", "not passed"
    if "${" in raw:
        return "fail", "not substituted: arrived as %s" % raw
    if not raw.strip():
        return "fail", "substituted with an empty value"
    p = os.path.abspath(raw)
    if kind == "root":
        if ROOT and os.path.realpath(p) == os.path.realpath(ROOT):
            return "pass", p
        return "fail", "%s (does not match the plugin root found from the script: %s)" % (p, ROOT)
    if kind == "skill":
        if os.path.isfile(os.path.join(p, "SKILL.md")):
            return "pass", p
        return "fail", "%s (no SKILL.md there)" % p
    if kind == "data":
        try:
            os.makedirs(p, exist_ok=True)
            probe = os.path.join(p, ".careeros-probe-write-test")
            with open(probe, "w") as f:
                f.write("ok")
            os.remove(probe)
            return "pass", "%s (writable)" % p
        except OSError as e:
            return "fail", "%s (not writable: %s)" % (p, e)
    return "info", p


def vendor_dir():
    return os.path.join(ROOT, "shared", "vendor") if ROOT else None


def load_libs():
    vd = vendor_dir()
    if not vd or not os.path.isdir(vd):
        raise RuntimeError("no vendored libraries at %s" % vd)
    if vd not in sys.path:
        sys.path.insert(0, vd)
    import rdflib  # noqa: F401
    import pyshacl  # noqa: F401
    import owlrl  # noqa: F401
    return rdflib, pyshacl, owlrl


def sample_paths():
    base = os.path.join(ROOT, "shared")
    return {
        "onto": os.path.join(base, "ontology", "careeros.ttl"),
        "vocab": os.path.join(base, "ontology", "careeros-vocab.ttl"),
        "shapes": os.path.join(base, "ontology", "careeros-shapes.ttl"),
        "sample": os.path.join(base, "sample", "sample-career.ttl"),
        "invalid": os.path.join(base, "sample", "invalid-sample.ttl"),
    }


def cmd_run(args):
    ws = os.path.abspath(args.workspace)
    run = Run(ws, args.surface, args.location)
    print("CareerOS probe run %s, surface=%s, script in %s" % (run.record["run_id"], args.surface, args.location))

    # 1. environment
    run.add("python", "pass", "%s at %s" % (platform.python_version(), sys.executable))
    run.add("platform", "info", "%s %s %s" % (platform.system(), platform.release(), platform.machine()))
    run.add("cwd", "info", os.getcwd())
    if ROOT:
        run.add("plugin-root-from-script", "pass", ROOT)
    else:
        run.add("plugin-root-from-script", "fail", "no .claude-plugin/plugin.json above %s" % HERE)

    # 2. what the skill text received
    for name, raw, kind in (
        ("subst:CLAUDE_PLUGIN_ROOT", args.plugin_root_arg, "root"),
        ("subst:CLAUDE_SKILL_DIR", args.skill_dir_arg, "skill"),
        ("subst:CLAUDE_PLUGIN_DATA", args.plugin_data_arg, "data"),
    ):
        status, detail = check_substituted(raw, kind)
        run.add(name, status, detail)

    # 3. what the shell environment holds
    present = [k for k in ("CLAUDE_PLUGIN_ROOT", "CLAUDE_PLUGIN_DATA", "CLAUDE_SKILL_DIR", "CLAUDE_PROJECT_DIR") if os.environ.get(k)]
    run.add("shell-env-vars", "info", ", ".join(present) if present else "none of CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA, CLAUDE_SKILL_DIR, CLAUDE_PROJECT_DIR")

    if args.only == "env":
        run.save()
        return 0

    # 4. installing would need pip and a network
    def pip_check():
        r = subprocess.run([sys.executable, "-m", "pip", "--version"], capture_output=True, text=True, timeout=20)
        if r.returncode == 0:
            return "info", r.stdout.strip().split(" from ")[0]
        return "info", "pip unavailable: " + (r.stderr.strip().splitlines() or ["no output"])[-1]
    run.timed("pip", pip_check)

    def net_check():
        req = urllib.request.Request("https://pypi.org/simple/", method="HEAD", headers={"User-Agent": "careeros-probe"})
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                return "info", "pypi.org reachable (HTTP %s)" % r.status
        except Exception as e:
            return "info", "pypi.org not reachable: %s" % type(e).__name__
    run.timed("network:pypi", net_check)

    # 5. vendored libraries
    libs = {}

    def libs_check():
        rdflib, pyshacl, owlrl = load_libs()
        libs.update(rdflib=rdflib, pyshacl=pyshacl)
        from_vendor = all(os.path.realpath(m.__file__).startswith(os.path.realpath(vendor_dir())) for m in (rdflib, pyshacl, owlrl))
        where = "from shared/vendor" if from_vendor else "NOT from shared/vendor"
        return ("pass" if from_vendor else "fail"), "rdflib %s, pyshacl %s, owlrl %s, %s" % (
            rdflib.__version__, pyshacl.__version__, getattr(owlrl, "__version__", "?"), where)
    if run.timed("libraries", libs_check) != "pass":
        run.add("validate", "skip", "libraries did not load")
        run.add("write", "skip", "libraries did not load")
        run.save()
        return 1

    rdflib = libs["rdflib"]
    from pyshacl import validate as shacl_validate
    paths = sample_paths()
    graphs = {}

    def parse_check():
        n = 0
        for k, p in paths.items():
            g = rdflib.Graph()
            g.parse(p, format="turtle")
            graphs[k] = g
            n += len(g)
        return "pass", "5 files, %d triples" % n
    if run.timed("parse", parse_check) != "pass":
        run.save()
        return 1

    onto = graphs["onto"] + graphs["vocab"]

    def validate_sample():
        conforms, report, _ = shacl_validate(data_graph=onto + graphs["sample"], shacl_graph=graphs["shapes"],
                                             inference="none", advanced=True, allow_warnings=False)
        n = len(list(report.subjects(rdflib.RDF.type, rdflib.URIRef("http://www.w3.org/ns/shacl#ValidationResult"))))
        return ("pass" if conforms and n == 0 else "fail"), "sample conforms=%s, %d results" % (conforms, n)
    run.timed("validate:sample", validate_sample)

    def validate_invalid():
        conforms, report, _ = shacl_validate(data_graph=onto + graphs["invalid"], shacl_graph=graphs["shapes"],
                                             inference="none", advanced=True, allow_warnings=False)
        n = len(list(report.subjects(rdflib.RDF.type, rdflib.URIRef("http://www.w3.org/ns/shacl#ValidationResult"))))
        return ("pass" if not conforms and n >= 10 else "fail"), "invalid sample rejected=%s, %d results (expect 14)" % (not conforms, n)
    run.timed("validate:invalid", validate_invalid)

    # 6. read back what an earlier run wrote
    profile = os.path.join(ws, "profile.ttl")
    journal = os.path.join(ws, "journal")

    def last_entry():
        if not os.path.isdir(journal):
            return None
        entries = sorted(f for f in os.listdir(journal) if f.endswith(".json"))
        if not entries:
            return None
        with open(os.path.join(journal, entries[-1]), encoding="utf-8") as f:
            return json.load(f)

    def readback():
        entry = last_entry()
        if entry is None or not os.path.isfile(profile):
            return "skip", "first run in this folder: nothing to read back yet"
        h = sha256(profile)
        g = rdflib.Graph()
        g.parse(profile, format="turtle")
        ok = h == entry["after_hash"] and len(g) == entry["triples"]
        same_run = entry["run_id"] == run.record["run_id"]
        return ("pass" if ok and not same_run else "fail"), "profile.ttl from run %s (%s, %s, %s): hash %s, %d triples" % (
            entry["run_id"], entry["at"], entry.get("surface", "?"), entry.get("platform", "?"),
            "matches" if h == entry["after_hash"] else "DIFFERS", len(g))
    run.timed("readback", readback)

    # 7. atomic write, journal entry and snapshot
    def write():
        os.makedirs(os.path.join(journal, "snapshots"), exist_ok=True)
        marker = os.path.join(ws, "careeros.json")
        if not os.path.isfile(marker):
            with open(marker, "w", encoding="utf-8") as f:
                json.dump({"probe": True, "ontology_version": "0.1.0", "created": now(),
                           "note": "CareerOS step 0 probe workspace. Safe to delete."}, f, indent=2)
        before = sha256(profile) if os.path.isfile(profile) else None
        data = graphs["sample"].serialize(format="turtle")
        if isinstance(data, bytes):
            data = data.decode("utf-8")
        tmp = os.path.join(ws, ".profile.ttl.%d.tmp" % os.getpid())
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, profile)
        after = sha256(profile)
        n = len([f for f in os.listdir(journal) if f.endswith(".json")]) + 1
        shutil.copyfile(profile, os.path.join(journal, "snapshots", "%04d.ttl" % n))
        entry = {"n": n, "run_id": run.record["run_id"], "at": now(), "surface": args.surface,
                 "platform": run.record["platform"], "before_hash": before, "after_hash": after,
                 "triples": len(graphs["sample"])}
        with open(os.path.join(journal, "%04d.json" % n), "w", encoding="utf-8") as f:
            json.dump(entry, f, indent=2)
        leftovers = [f for f in os.listdir(ws) if f.endswith(".tmp") and f.startswith(".profile")]
        ok = not leftovers
        return ("pass" if ok else "fail"), "profile.ttl written by rename, journal entry %d, %d triples%s" % (
            n, entry["triples"], "" if ok else ", temp files left: %s" % leftovers)
    run.timed("write", write)

    run.save()
    print("\nWorkspace: %s" % ws)
    return 0


def cmd_hookcheck(args):
    ws = os.path.abspath(args.workspace)
    data = load_results(ws)
    if not data["runs"]:
        print("FAIL  no run recorded in %s" % ws)
        return 1
    run = data["runs"][-1]
    profile = os.path.join(ws, "profile.ttl")
    journal = os.path.join(ws, "journal")
    entries = sorted(f for f in os.listdir(journal) if f.endswith(".json")) if os.path.isdir(journal) else []
    if not entries or not os.path.isfile(profile):
        status, detail = "skip", "no profile.ttl written by the run, so there was nothing to protect"
    else:
        with open(os.path.join(journal, entries[-1]), encoding="utf-8") as f:
            entry = json.load(f)
        unchanged = sha256(profile) == entry["after_hash"]
        fired = []
        log = os.path.join(ws, "hook-log.jsonl")
        if os.path.isfile(log):
            with open(log, encoding="utf-8") as f:
                for line in f:
                    try:
                        e = json.loads(line)
                    except ValueError:
                        continue
                    if e.get("at", "") >= run["started"]:
                        fired.append(e)
        if unchanged and fired:
            status, detail = "pass", "hook blocked %s on %s; file unchanged" % (fired[-1]["tool"], fired[-1]["file"])
        elif unchanged:
            status, detail = "fail", "no hook block logged; file unchanged, so the edit was not attempted or was stopped by something else"
        else:
            shutil.copyfile(os.path.join(journal, "snapshots", entries[-1].replace(".json", ".ttl")), profile)
            status, detail = "fail", "the edit went through (hook %s); profile.ttl restored from snapshot" % (
                "logged a block but did not stop it" if fired else "did not fire")
    if args.claude_saw:
        detail += " | Claude saw: %s" % args.claude_saw[:300]
    run["checks"].append({"name": "hook:blocks-direct-edit", "status": status, "detail": detail})
    save_results(ws, data)
    print("%-5s %-28s %s" % (status.upper(), "hook:blocks-direct-edit", detail))
    return 0


def cmd_report(args):
    ws = os.path.abspath(args.workspace)
    data = load_results(ws)
    runs = data["runs"]
    lines = ["# CareerOS step 0 report", "",
             "Generated %s from %d probe run(s) recorded in this folder." % (now(), len(runs)), ""]
    for r in runs:
        counts = {}
        for c in r["checks"]:
            counts[c["status"]] = counts.get(c["status"], 0) + 1
        lines += ["## Run %s: %s, script in %s" % (r["run_id"], r["surface"], r["location"]), "",
                  "%s · %s · Python %s · %s" % (r["started"], r["platform"], r["python"],
                                                ", ".join("%d %s" % (v, k) for k, v in sorted(counts.items()))), "",
                  "| Check | Result | Detail |", "| --- | --- | --- |"]
        for c in r["checks"]:
            d = c["detail"].replace("|", "/")
            if "ms" in c:
                d += " (%d ms)" % c["ms"]
            lines.append("| %s | %s | %s |" % (c["name"], c["status"].upper(), d))
        lines.append("")
    fails = [(r["run_id"], c["name"], c["detail"]) for r in runs for c in r["checks"] if c["status"] == "fail"]
    lines += ["## Failures", ""]
    lines += ["- run %s, %s: %s" % f for f in fails] if fails else ["None."]
    lines.append("")
    with open(os.path.join(ws, "STEP0-REPORT.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    total = sum(len(r["checks"]) for r in runs)
    print("Report: %s" % os.path.join(ws, "STEP0-REPORT.md"))
    print("%d runs, %d checks, %d failures" % (len(runs), total, len(fails)))
    for f in fails:
        print("  FAIL run %s %s: %s" % f)
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--workspace", required=True)
    r.add_argument("--surface", default="unknown")
    r.add_argument("--location", default="shared")
    r.add_argument("--only", choices=["env"], default=None)
    r.add_argument("--plugin-root-arg")
    r.add_argument("--skill-dir-arg")
    r.add_argument("--plugin-data-arg")
    h = sub.add_parser("hookcheck")
    h.add_argument("--workspace", required=True)
    h.add_argument("--claude-saw", default="")
    p = sub.add_parser("report")
    p.add_argument("--workspace", required=True)
    args = ap.parse_args()
    return {"run": cmd_run, "hookcheck": cmd_hookcheck, "report": cmd_report}[args.cmd](args)


if __name__ == "__main__":
    sys.exit(main())
