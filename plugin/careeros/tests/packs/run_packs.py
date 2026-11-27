#!/usr/bin/env python3
"""Run every source pack through a real headless Claude Code session and score the graph it leaves.

    python3 run_packs.py [--only 04,09] [--jobs 4] [--model MODEL]

Per pack: a fresh folder with the pack's documents, one `claude -p` session
with only this plugin loaded, then a score against gold.json:
  fields right / fields saved (precision), fields right / gold fields (recall),
  merged or duplicated employers, required questions raised, credentials,
  official titles, employers of record, idempotent re-reading, and invariants
  (graph valid, no outside edit, every position sourced).
Writes results/<timestamp>/results.json and summary.md.
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
PLUGIN = HERE.parent.parent
sys.path.insert(0, str(PLUGIN / "shared" / "vendor"))
sys.path.insert(0, str(PLUGIN / "shared" / "scripts"))

from rdflib.namespace import RDFS  # noqa: E402

from careeroslib.gateway import validate  # noqa: E402
from careeroslib.terms import COS  # noqa: E402
from careeroslib.workspace import Workspace  # noqa: E402


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\b(inc|llc|ltd|ag|co|the)\b", " ", s.replace("&", " and "))
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def similar(a: str, b: str) -> bool:
    a, b = set(norm(a).split()), set(norm(b).split())
    return bool(a and b) and len(a & b) / len(a | b) >= 0.6


def prompt_for(gold: dict) -> str:
    files = []
    for f in gold["files"]:
        if f.endswith("/"):
            files.append(f"{f} (my LinkedIn data export folder)")
        elif f == "resume-again.txt":
            files.append("then resume-again.txt (I think it is the same file again)")
        else:
            files.append(f)
    return (f"My name is {gold['person']}. Please set up my career profile in a folder called 'My Career' here "
            f"and add my documents: {', '.join(files)}. These are all my own documents. I can't answer questions "
            f"right now: save what you can and leave any questions for later. Then tell me in a few lines what you saved.")


def run_pack(pack: Path, model: str | None, workdir: Path) -> dict:
    gold = json.loads((pack / "gold.json").read_text())
    d = workdir / pack.name
    shutil.copytree(pack, d, ignore=shutil.ignore_patterns("gold.json"))
    cmd = ["claude", "-p", prompt_for(gold), "--plugin-dir", str(PLUGIN), "--permission-mode", "acceptEdits",
           "--allowedTools", "Bash(python3:*)", "Read", "Write", "Agent", "--max-turns", "80", "--output-format", "json"]
    if model:
        cmd += ["--model", model]
    t0 = time.time()
    try:
        p = subprocess.run(cmd, cwd=d, capture_output=True, text=True, timeout=1500)
        out = json.loads(p.stdout) if p.stdout.strip().startswith("{") else {"result": p.stdout[-2000:], "is_error": True}
    except subprocess.TimeoutExpired:
        out = {"is_error": True, "result": "timeout"}
    run = {"seconds": round(time.time() - t0), "turns": out.get("num_turns"), "cost_usd": out.get("total_cost_usd"),
           "error": out.get("is_error"), "final_message": (out.get("result") or "")[:1500]}
    return {"pack": pack.name, "run": run, "score": score(d / "My Career", gold)}


def score(ws_dir: Path, gold: dict) -> dict:
    if not (ws_dir / "careeros.json").exists():
        return {"workspace": False}
    ws = Workspace(ws_dir)
    g = ws.union(with_ontology=False)
    me = ws.owner
    found = []
    for p in g.subjects(COS.heldBy, me):
        org = g.value(p, COS.atOrganization)
        found.append({"id": p, "org": str(g.value(org, RDFS.label) or ""), "title": str(g.value(p, COS.jobTitle) or ""),
                      "start": g.value(p, COS.startDate), "end": g.value(p, COS.endDate),
                      "official": str(g.value(p, COS.officialJobTitle) or ""),
                      "eor": str(g.value(g.value(p, COS.employerOfRecord), RDFS.label) or ""),
                      "sourced": (p, COS.derivedFrom, None) in g})

    def date_ok(have, want):
        if want is None:
            return have is None
        if have is None:
            return False
        d = have.toPython()
        return (str(d.year) == want) if len(want) == 4 else (f"{d.year}-{d.month:02d}" == want)

    right = gold_fields = saved = 0
    unmatched = []
    used = set()
    for gp in gold["positions"]:
        gold_fields += 3
        cands = [f for f in found if id(f) not in used and similar(f["org"], gp["org"]) and similar(f["title"], gp["title"])]
        cands.sort(key=lambda f: (norm(f["title"]) != norm(gp["title"]), abs(len(norm(f["title"])) - len(norm(gp["title"])))))
        m = cands[0] if cands else None
        if m is None:
            unmatched.append(f"{gp['title']} at {gp['org']}")
            continue
        used.add(id(m))
        right += 1 + date_ok(m["start"], gp["start"]) + date_ok(m["end"], gp["end"])
    saved = 3 * len(found)  # each position states an employer and title, a start and an end (absent = current or unknown)
    orgs = {norm(f["org"]) for f in found}
    questions = [(q, str(g.value(q, COS.questionText) or ""), [str(g.value(a, COS.jobTitle) or "") for a in g.objects(q, COS.affects)])
                 for q in g.subjects(COS.questionOf, me)]
    q_affect_ok = []
    for want in gold["questions_affect"]:
        alts = want.split("|")
        q_affect_ok.append(any(any(similar(a, w) for a in aff for w in alts) or any(norm(w) in norm(t) for w in alts)
                               for _, t, aff in questions))
    q_mention_ok = [any(re.search(w, t, re.I) for _, t, _ in questions) for w in gold["questions_mention"]]
    creds = [str(g.value(g.value(c, COS.ofQualification), RDFS.label) or "") for c in g.subjects(COS.awardedTo, me)]
    cred_ok = [any(norm(w) in norm(c) or similar(w, c) for c in creds) for w in gold["credentials"]]
    official_ok = [any(similar(f["title"], t) and similar(f["official"], o) for f in found) for t, o in gold["official_title"].items()]
    eor_ok = [any(similar(f["title"], t) and similar(f["eor"], a) for f in found) for t, a in gold["employer_of_record"].items()]
    skills = len(list(g.subjects(COS.proficiencyOf, me)))
    violations, _ = validate(*ws.load_all())
    sources = list(g.subjects(COS.sourceType, None))
    st = ws.manifest.get("last_hash") == ws.graph_hash()
    result = {
        "workspace": True, "positions_found": len(found), "positions_gold": len(gold["positions"]),
        "fields_right": right, "fields_gold": gold_fields, "fields_saved": saved,
        "recall": round(right / gold_fields, 3) if gold_fields else 1.0,
        "precision": round(right / saved, 3) if saved else 0.0,
        "unmatched": unmatched, "employers_found": len(orgs), "employers_gold": gold["orgs"],
        "false_merges": max(0, gold["orgs"] - len(orgs)), "duplicate_employers": max(0, len(orgs) - gold["orgs"]),
        "questions": len(questions), "required_questions_raised": f"{sum(q_affect_ok) + sum(q_mention_ok)}/{len(q_affect_ok) + len(q_mention_ok)}",
        "credentials": f"{sum(cred_ok)}/{len(cred_ok)}", "official_titles": f"{sum(official_ok)}/{len(official_ok)}",
        "employers_of_record": f"{sum(eor_ok)}/{len(eor_ok)}", "skills": skills, "skills_min": gold["min_skills"],
        "valid_graph": not violations, "violations": violations[:5], "untouched": st,
        "all_positions_sourced": all(f["sourced"] for f in found), "sources": len(sources),
    }
    if gold["idempotent"]:
        result["idempotent"] = len(found) == len(gold["positions"]) and len([s for s in sources]) <= 2
    checks = [result["recall"] == 1.0, result["precision"] == 1.0, result["false_merges"] == 0,
              result["duplicate_employers"] == 0, all(q_affect_ok) and all(q_mention_ok), all(cred_ok), all(official_ok),
              all(eor_ok), skills >= gold["min_skills"], result["valid_graph"], result["untouched"],
              result["all_positions_sourced"], result.get("idempotent", True)]
    result["pass"] = all(checks)
    return result


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only")
    ap.add_argument("--jobs", type=int, default=4)
    ap.add_argument("--model")
    ap.add_argument("--rescore", help="results.json of an earlier run: score its folders again")
    args = ap.parse_args()
    if args.rescore:
        prev = json.loads(Path(args.rescore).read_text())
        for r in prev["results"]:
            gold = json.loads((HERE / r["pack"] / "gold.json").read_text())
            r["score"] = score(Path(prev["workdir"]) / r["pack"] / "My Career", gold)
            s = r["score"]
            print(f"{r['pack']:36} pass={s.get('pass')} recall={s.get('recall')} precision={s.get('precision')} q={s.get('required_questions_raised')}")
        Path(args.rescore).write_text(json.dumps(prev, indent=1, default=str))
        return
    packs = sorted(p for p in HERE.iterdir() if (p / "gold.json").exists())
    if args.only:
        keep = args.only.split(",")
        packs = [p for p in packs if any(p.name.startswith(k) for k in keep)]
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    outdir = HERE / "results" / stamp
    outdir.mkdir(parents=True)
    workdir = Path(tempfile.mkdtemp(prefix="careeros-packs-"))
    results = []
    with cf.ThreadPoolExecutor(max_workers=args.jobs) as ex:
        for r in ex.map(lambda p: run_pack(p, args.model, workdir), packs):
            results.append(r)
            s = r["score"]
            print(f"{r['pack']:36} pass={s.get('pass')} recall={s.get('recall')} precision={s.get('precision')} "
                  f"q={s.get('required_questions_raised')} ${r['run']['cost_usd']} {r['run']['seconds']}s", flush=True)
    (outdir / "results.json").write_text(json.dumps({"model": args.model or "default", "workdir": str(workdir),
                                                      "results": results}, indent=1, default=str))
    passed = sum(1 for r in results if r["score"].get("pass"))
    tot = lambda k: sum(r["score"].get(k, 0) for r in results)
    lines = [f"# Source packs, {stamp}", "", f"Model: {args.model or 'session default'}. {passed} of {len(results)} packs pass every check.", "",
             f"- Fields right / gold: {tot('fields_right')}/{tot('fields_gold')} (recall {tot('fields_right') / max(1, tot('fields_gold')):.1%})",
             f"- Fields right / saved: {tot('fields_right')}/{tot('fields_saved')} (precision {tot('fields_right') / max(1, tot('fields_saved')):.1%})",
             f"- False merges: {tot('false_merges')}; duplicate employers: {tot('duplicate_employers')}",
             f"- Cost: ${sum((r['run']['cost_usd'] or 0) for r in results):.2f}; time: {sum(r['run']['seconds'] for r in results) // 60} minutes of sessions", "",
             "| Pack | Pass | Recall | Precision | Questions required | Credentials | Official title | Agency | Valid | Notes |",
             "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for r in results:
        s = r["score"]
        notes = "; ".join(filter(None, [", ".join(s.get("unmatched", [])), "; ".join(s.get("violations", [])),
                                        "" if s.get("untouched", True) else "outside edit",
                                        "" if s.get("idempotent", True) else "not idempotent"]))
        lines.append(f"| {r['pack']} | {'yes' if s.get('pass') else 'NO'} | {s.get('recall')} | {s.get('precision')} | "
                     f"{s.get('required_questions_raised')} | {s.get('credentials')} | {s.get('official_titles')} | "
                     f"{s.get('employers_of_record')} | {s.get('valid_graph')} | {notes} |")
    (outdir / "summary.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines[:8]))
    print(f"Results: {outdir}")


if __name__ == "__main__":
    main()
