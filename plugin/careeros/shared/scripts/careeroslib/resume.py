"""Resume Builder: plan, check, evidence, render, confirm-list, linkedin-diff, save, prefs, and the application sheet.

The resume is built in five steps so that nothing is invented or inflated:
  1. `resume plan` fills what must be exact from the graph: employers, titles,
     dates at their precision, locations, scope facts, education, credentials
  2. Claude words only the summary, highlights and bullets, in a draft JSON
     where every line lists the records it rests on
  3. `resume check` tests each line against its own records: numbers, dates,
     units and rounding, comparators, skill terms, ownership verbs, posting
     overlap, confidential records
  4. a fresh-context reviewer (agent line-auditor) reads `resume evidence`
     and lists claims the records do not support
  5. `resume render` writes the files from the checked draft and reads the
     text back out of the Word and PDF files
Draft:
  {"target": "opp-x" | null,
   "summary": [{"text": ..., "restsOn": ["stmt-x", "pos-y"]}],
   "highlights": [{"text": ..., "restsOn": [...]}],          at most three
   "positions": {"pos-id": [{"text": ..., "restsOn": [...], "reframed": false}]},
   "skills": ["SQL", ...]}
"""
from __future__ import annotations

import datetime
import json
import re
from decimal import Decimal
from pathlib import Path

from rdflib import Literal, URIRef
from rdflib.namespace import RDF, RDFS, SKOS

from . import docgen
from .gateway import Gateway
from .terms import CONFIDENTIAL_CLASSES, COS, local, terms
from .textio import extract_text, normalize
from .workspace import Workspace, WorkspaceError, atomic_write, today

MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
STRONG_VERBS = {"led", "lead", "leading", "owned", "own", "drove", "drive", "directed", "headed", "ran", "run",
                "spearheaded", "managed", "oversaw", "championed", "founded", "architected"}
STOCK_VERBS = {"spearheaded", "leveraged", "utilized", "synergized", "orchestrated", "revolutionized",
               "results-driven", "dynamic", "passionate", "rockstar", "ninja"}
NUMBER_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9,
                "ten": 10, "eleven": 11, "twelve": 12, "dozen": 12, "twenty": 20, "hundred": 100,
                "doubled": "x2", "tripled": "x3", "halved": "x0.5", "quadrupled": "x4"}
COMPARATORS = ["more than", "less than", "nearly", "almost", "about", "around", "over", "under", "up to",
               "approximately", "roughly", "at least"]
SCALE = {"k": 1_000, "thousand": 1_000, "m": 1_000_000, "million": 1_000_000, "b": 1_000_000_000, "billion": 1_000_000_000}
NUM_RE = re.compile(
    r"(?P<cmp>(?:more than|less than|nearly|almost|about|around|over|under|up to|approximately|roughly|at least)\s+)?"
    r"(?P<cur>[$€£])?(?P<num>\d(?:[\d,]*\d)?(?:\.\d+)?)\s*(?P<scale>k|m|b|million|billion|thousand)?\b\s*(?P<pct>%|percent)?",
    re.I)
WORD_RE = re.compile(r"(?P<cmp>(?:" + "|".join(COMPARATORS) + r")\s+)?\b(?P<word>" + "|".join(NUMBER_WORDS) + r")\b", re.I)


# ------------------------------------------------------------------ numbers
RECORD_ONLY_WORDS = re.compile(r"\b(both|a pair of)\b", re.I)  # in a record these state 2; in a draft they claim nothing new


def numbers_in(text: str, record: bool = False) -> list[tuple[str | None, object]]:
    out = []
    if record:
        out.extend((None, Decimal(2)) for _ in RECORD_ONLY_WORDS.finditer(text))
    for m in NUM_RE.finditer(text):
        raw = m.group("num").replace(",", "")
        try:
            v = Decimal(raw)
        except Exception:
            continue
        if m.group("scale"):
            v *= SCALE[m.group("scale").lower()]
        if 1900 <= v <= 2100 and v == v.to_integral_value() and not m.group("cur") and not m.group("pct") and "," not in m.group("num"):
            out.append(("year", int(v)))
            continue
        cmp = (m.group("cmp") or "").strip().lower() or None
        if cmp in ("over", "under") and not (m.group("cur") or m.group("pct") or m.group("scale")):
            cmp = None  # "over 14 experiments": a preposition, not a hedge on the figure
        out.append((cmp, v.normalize()))
    for m in WORD_RE.finditer(text):
        w = NUMBER_WORDS[m.group("word").lower()]
        out.append(((m.group("cmp") or "").strip().lower() or None, w if isinstance(w, str) else Decimal(w)))
    return out


# ------------------------------------------------------------------ graph helpers
class View:
    def __init__(self, ws: Workspace):
        self.ws = ws
        self.g = ws.union()
        self.t = terms()

    def label(self, s) -> str:
        return str(self.g.value(s, RDFS.label) or self.g.value(s, COS.jobTitle) or self.g.value(s, COS.measures) or self.ws.local(s))

    def date_text(self, s, prop: str) -> str | None:
        v = self.g.value(s, COS[prop])
        if v is None:
            return None
        d = v.toPython()
        prec_prop = {"startDate": COS.startDatePrecision, "endDate": COS.endDatePrecision,
                     "issuedOn": COS.issuedOnPrecision}.get(prop)
        prec = self.g.value(s, prec_prop) if prec_prop else None
        if prec == COS.DatePrecision_Year:
            return str(d.year)
        return f"{MONTHS[d.month - 1]} {d.year}"

    def confidential(self, s) -> bool:
        if str(self.g.value(s, COS.isConfidential)) == "true":
            return True
        return any(self.t.is_a(c, n) for c in self.g.objects(s, RDF.type) if c in self.t.classes for n in CONFIDENTIAL_CLASSES)

    def held_skills(self) -> dict:
        out = {}
        for sp in self.g.subjects(COS.proficiencyOf, self.ws.owner):
            s = self.g.value(sp, COS.ofSkill)
            names = [str(x) for x in self.g.objects(s, RDFS.label)] + [str(x) for x in self.g.objects(s, SKOS.altLabel)]
            out[s] = names
        return out

    def all_skill_names(self) -> dict:
        out = {}
        for s in self.g.subjects(RDF.type, COS.Skill):
            for n in list(self.g.objects(s, RDFS.label)) + list(self.g.objects(s, SKOS.altLabel)):
                out[str(n)] = s
        return out

    def literal_texts(self, s) -> list[str]:
        out = []
        for p, o in self.g.predicate_objects(s):
            if isinstance(o, Literal) and isinstance(o.toPython(), str) and p != COS.notes:
                out.append(str(o))
        return out

    def related_records(self, s) -> set:
        """A cited record plus what it hangs on: metrics, position, project, organization."""
        out = {s}
        for p in (COS.hasMetric, COS.duringPosition, COS.withinProject, COS.atOrganization, COS.employerOfRecord,
                  COS.ofQualification, COS.issuedBy, COS.regarding):
            for o in self.g.objects(s, p):
                out.add(o)
                for p2 in (COS.atOrganization, COS.hasMetric):
                    out |= set(self.g.objects(o, p2))
        for holder in self.g.subjects(COS.hasMetric, s):
            out.add(holder)
            out |= set(self.g.objects(holder, COS.duringPosition))
        return out

    def owner_positions(self):
        ps = list(self.g.subjects(COS.heldBy, self.ws.owner))
        return sorted(ps, key=lambda p: (self.g.value(p, COS.startDate).toPython() if self.g.value(p, COS.startDate) is not None
                                         else datetime.date(1900, 1, 1)), reverse=True)


def prefs(ws: Workspace) -> dict:
    return {"years_in_detail": 10, "show_graduation_years": True, "length_pages": 2, "regional": "US",
            **ws.manifest.get("preferences", {}).get("resume", {})}


# ------------------------------------------------------------------ plan
def plan(ws: Workspace, target: str | None) -> dict:
    v = View(ws)
    g, me = v.g, ws.owner
    tgt = ws.iri(target) if target else None
    p = prefs(ws)
    cutoff = today().replace(year=today().year - int(p["years_in_detail"]))
    held = v.held_skills()
    target_reqs = list(g.objects(tgt, COS.hasSkillRequirement)) if tgt is not None else []
    core_skills = {g.value(r, COS.ofSkill) for r in target_reqs
                   if g.value(r, COS.requirementTier) in (COS.RequirementTier_Core, None)
                   and g.value(r, COS.requirementTier) != COS.RequirementTier_Boilerplate}

    def ach_info(a):
        skills = set(g.objects(a, COS.demonstratesSkill))
        fam = set()
        for s in skills:
            cur = s
            while cur is not None:
                fam.add(cur)
                cur = g.value(cur, COS.broaderSkill)
        return {"id": ws.local(a), "label": v.label(a), "impact": str(g.value(a, COS.impactStatement) or ""),
                "ownRole": local(g.value(a, COS.ownRole)).split("_")[-1] if g.value(a, COS.ownRole) is not None else None,
                "ownWords": str(g.value(a, COS.ownWords) or ""),
                "metrics": [{"id": ws.local(m), "measures": str(g.value(m, COS.measures)),
                             "baseline": str(g.value(m, COS.baselineValue)), "result": str(g.value(m, COS.resultValue)),
                             "unit": str(g.value(m, COS.unit)), "disclosable": str(g.value(m, COS.disclosableForm) or "")}
                            for m in g.objects(a, COS.hasMetric)],
                "skills": sorted(v.label(s) for s in skills),
                "matches_core": sorted(v.label(s) for s in fam & core_skills),
                "interview_ready": g.value(a, COS.ownRole) is not None and any(True for _ in g.objects(a, COS.hasMetric))}

    positions, earlier = [], []
    for pos in v.owner_positions():
        end = g.value(pos, COS.endDate)
        official, working = g.value(pos, COS.officialJobTitle), g.value(pos, COS.jobTitle)
        title = str(official or working or "Position")
        if official and working and str(official) != str(working):
            title = f"{official} ({working})"
        org = g.value(pos, COS.atOrganization)
        city = g.value(g.value(pos, COS.locatedIn), COS.city) if g.value(pos, COS.locatedIn) is not None else None
        etype = g.value(pos, COS.employmentType)
        basis = None if etype in (None, COS.EmploymentType_FullTime) else v.t.label(etype)
        scope = []
        for prop, fmt in (("teamSize", "Team of {}"), ("directReports", "{} direct reports"),
                          ("scaleServed", "{}")):
            val = g.value(pos, COS[prop])
            if val is not None and str(val) not in ("0",):
                scope.append(fmt.format(val))
        budget = g.value(pos, COS.budgetOwned)
        if budget is not None:
            scope.append(f"Budget {g.value(pos, COS.currency) or ''} {int(Decimal(str(budget))):,}".replace("  ", " "))
        entry = {"id": ws.local(pos), "title": title, "employer": v.label(org) if org is not None else None,
                 "employer_of_record": v.label(g.value(pos, COS.employerOfRecord)) if g.value(pos, COS.employerOfRecord) is not None else None,
                 "city": str(city) if city else None, "start": v.date_text(pos, "startDate"),
                 "end": v.date_text(pos, "endDate") or "Present", "basis": basis, "scope": scope,
                 "achievements": [ach_info(a) for a in g.subjects(COS.duringPosition, pos)
                                  if (a, COS.achievedBy, me) in g and not v.confidential(a)],
                 "responsibilities": [str(x) for x in g.objects(pos, COS.responsibility)]}
        if end is not None and end.toPython() < cutoff:
            earlier.append(entry)
        else:
            positions.append(entry)
    for e in positions + earlier:
        e["achievements"].sort(key=lambda a: (-len(a["matches_core"]), not a["interview_ready"], a["label"]))
    statements = {}
    for st in g.subjects(COS.statementOf, me):
        kind = local(g.value(st, COS.statementKind)).split("_")[-1]
        if kind == "Positioning" and (tgt is None or (st, COS.regarding, tgt) not in g):
            continue
        statements.setdefault(kind, []).append({"id": ws.local(st), "text": str(g.value(st, COS.statementText))})
    education = []
    for c in g.subjects(COS.awardedTo, me):
        q = g.value(c, COS.ofQualification)
        education.append({"id": ws.local(c), "qualification": v.label(q),
                          "kind": "degree" if (q, RDF.type, COS.AcademicDegree) in g else "certification",
                          "issuer": " and ".join(sorted(v.label(o) for o in g.objects(c, COS.issuedBy))) or None,
                          "year": (v.date_text(c, "issuedOn") or "")[-4:] or None})
    breaks = []
    for ev in g.subjects(COS.eventFor, me):
        if (ev, RDF.type, COS.CareerBreak) in g:
            wording = next((str(g.value(st, COS.statementText)) for st in g.subjects(COS.regarding, ev)
                            if g.value(st, COS.statementKind) == COS.StatementKind_BreakWording), None)
            breaks.append({"id": ws.local(ev), "start": v.date_text(ev, "startDate"), "end": v.date_text(ev, "endDate"),
                           "wording": wording})
    target_info = None
    if tgt is not None:
        target_info = {"id": target, "label": v.label(tgt),
                       "skills_held": sorted({v.label(g.value(r, COS.ofSkill)) for r in target_reqs if g.value(r, COS.ofSkill) in held}),
                       "skills_not_held": sorted({v.label(g.value(r, COS.ofSkill)) for r in target_reqs if g.value(r, COS.ofSkill) not in held}),
                       "core": sorted(v.label(s) for s in core_skills if s is not None)}
    person = {"name": v.label(me), "headline": str(g.value(me, COS.headline) or ""),
              "summary": str(g.value(me, COS.summary) or ""), "phone": str(g.value(me, COS.phone) or ""),
              "email": str(g.value(me, COS.email) or ""),
              "location": v.label(g.value(me, COS.locatedIn)) if g.value(me, COS.locatedIn) is not None else "",
              "links": [str(g.value(d, COS.url)) for d in g.subjects(COS.createdBy, me)
                        if g.value(d, COS.artifactType) == COS.ArtifactType_OnlineProfile and g.value(d, COS.url) is not None]}
    return {"ok": True, "person": person, "target": target_info, "statements": statements, "positions": positions,
            "earlier": earlier, "breaks": breaks, "education": education,
            "skills": sorted(n[0] for n in held.values() if n), "preferences": p,
            "rules": ["Word only summary, highlights and bullets; titles, employers and dates come from this plan.",
                      "Every line lists restsOn record ids.", "Start from ownWords; vary line shapes.",
                      "Name a transferable skill as what it was; mark reframed lines.",
                      "Use a posting term only where the person holds that same skill (target.skills_held).",
                      "Lead with achievements that match core requirements; at most three highlights."]}


# ------------------------------------------------------------------ check
def _lines(draft: dict):
    for i, ln in enumerate(draft.get("summary", [])):
        yield f"summary {i + 1}", ln, None
    for i, ln in enumerate(draft.get("highlights", [])):
        yield f"highlight {i + 1}", ln, None
    for pos, lines in (draft.get("positions") or {}).items():
        for i, ln in enumerate(lines):
            yield f"{pos} bullet {i + 1}", ln, pos


def _posting_text(v: View, target) -> str:
    if target is None:
        return ""
    parts = []
    for src in v.g.objects(target, COS.derivedFrom):
        copy = v.g.value(src, COS.savedCopy)
        if copy is not None:
            try:
                parts.append(extract_text(v.ws.root / str(copy)))
            except Exception:
                pass
    for r in list(v.g.objects(target, COS.hasSkillRequirement)) + list(v.g.objects(target, COS.hasRequirement)):
        parts += [str(x) for x in v.g.objects(r, COS.originalPhrase)]
    parts += [str(x) for x in v.g.objects(target, COS.responsibility)]
    return "\n".join(parts)


def _ngrams(words, n):
    return {tuple(words[i:i + n]) for i in range(len(words) - n + 1)}


def check(ws: Workspace, draft: dict) -> dict:
    v = View(ws)
    g, me = v.g, ws.owner
    target = ws.iri(draft["target"]) if draft.get("target") else None
    held = v.held_skills()
    held_names = {normalize(n) for names in held.values() for n in names}
    skill_names = {normalize(n): s for n, s in v.all_skill_names().items()}
    orgs = {normalize(v.label(o)): o for o in g.subjects(RDF.type, COS.Organization)}
    posting = normalize(_posting_text(v, target))
    posting_words = re.findall(r"[a-z0-9$%]+", posting)
    results, failed = [], 0
    all_words = []
    if len(draft.get("highlights", [])) > 3:
        results.append({"line": "highlights", "ok": False, "problems": ["at most three highlights"]})
        failed += 1
    for where, ln, pos in _lines(draft):
        text = ln.get("text", "")
        problems, warnings = [], []
        rests = [ws.iri(r) for r in ln.get("restsOn", [])]
        if not rests:
            problems.append("names no records it rests on")
        missing = [ws.local(r) for r in rests if (r, None, None) not in g]
        if missing:
            problems.append(f"rests on records that do not exist: {missing}")
        context = set()
        for r in rests:
            context |= v.related_records(r)
            if v.confidential(r):
                problems.append(f"rests on a confidential record ({ws.local(r)})")
        if pos:
            context |= v.related_records(ws.iri(pos))
        # numbers, comparators and years
        allowed, allowed_pairs, years = set(), set(), set()
        for r in context:
            for p, o in g.predicate_objects(r):
                if isinstance(o, Literal):
                    val = o.toPython()
                    if isinstance(val, (int, Decimal)) and not isinstance(val, bool):
                        allowed.add(Decimal(val).normalize())
                    elif isinstance(val, (datetime.date, datetime.datetime)):
                        years.add(val.year)
                    elif isinstance(val, str):
                        for c, n in numbers_in(val, record=True):
                            if c == "year":
                                years.add(n)
                            else:
                                allowed.add(n)
                                allowed_pairs.add((c, n))
            if (r, RDF.type, COS.Metric) in g and g.value(r, COS.baselineValue) is not None:
                b, e = Decimal(str(g.value(r, COS.baselineValue))), Decimal(str(g.value(r, COS.resultValue)))
                allowed.add((e - b).normalize())
                if b:
                    allowed.add(((e - b) / b * 100).quantize(Decimal(1)).normalize())
                    if e / b == int(e / b):
                        allowed.add("x%d" % int(e / b))
        for c, n in numbers_in(text):
            if c == "year":
                if n not in years:
                    problems.append(f"the year {n} is not a date of the records cited")
                continue
            if n not in allowed:
                problems.append(f"the number {n} is not in the records cited (rounded or invented figures fail)")
            elif c and (c, n) not in allowed_pairs:
                problems.append(f"'{c} {n}' changes the certainty of a recorded figure")
        # employers
        ntext = normalize(text)
        for name, o in orgs.items():
            if len(name) > 2 and re.search(r"\b" + re.escape(name) + r"\b", ntext) and o not in context:
                problems.append(f"names {v.label(o)}, which the cited records do not involve")
        # skills
        for name, s in skill_names.items():
            if len(name) > 1 and re.search(r"(?<![a-z0-9])" + re.escape(name) + r"(?![a-z0-9])", ntext):
                if s not in held:
                    problems.append(f"names the skill '{name}', which the person does not hold")
        # ownership
        words = re.findall(r"[a-z]+", ntext)
        strong = [w for w in words if w in STRONG_VERBS]
        if strong:
            achs = [r for r in context if (r, COS.achievedBy, me) in g]
            roles = {g.value(a, COS.ownRole) for a in achs}
            texts = " ".join(normalize(t) for r in rests for t in v.literal_texts(r))
            if not ({COS.ContributionRole_Led, COS.ContributionRole_SoleOwner} & roles) and not any(
                    re.search(r"\b" + w + r"\b", texts) or (w in ("led", "lead") and re.search(r"\blead|\bled\b", texts))
                    for w in strong):
                problems.append(f"'{strong[0]}' claims ownership the records do not show "
                                f"(own role recorded: {', '.join(sorted(local(r).split('_')[-1] for r in roles if r is not None)) or 'none'})")
        stock = [w for w in words if w in STOCK_VERBS]
        if stock:
            warnings.append(f"stock wording: {', '.join(sorted(set(stock)))}")
        # posting overlap
        lw = re.findall(r"[a-z0-9$%]+", ntext)
        all_words += lw
        if posting_words and _ngrams(lw, 6) & _ngrams(posting_words, 6):
            problems.append("repeats six or more words of the posting verbatim")
        if ln.get("reframed"):
            warnings.append("reframed: show the person and confirm they can talk about it")
        if len(text) > 240:
            warnings.append("long: keep a line to two printed lines")
        ok = not problems
        failed += 0 if ok else 1
        results.append({"line": where, "text": text, "ok": ok, "problems": problems, "warnings": warnings})
    # skills list
    for name in draft.get("skills", []):
        n = normalize(name)
        if n not in held_names:
            results.append({"line": f"skills: {name}", "ok": False, "problems": ["not a skill the person holds"]})
            failed += 1
    overlap = 0.0
    if posting_words and all_words:
        a, b = _ngrams(all_words, 4), _ngrams(posting_words, 4)
        overlap = round(len(a & b) / max(1, len(a)), 3)
        if overlap > 0.15:
            results.append({"line": "whole resume", "ok": False,
                            "problems": [f"{overlap:.0%} of its four-word phrases come from the posting (limit 15%)"]})
            failed += 1
    return {"ok": failed == 0, "lines_checked": len(results), "failed": failed, "posting_overlap": overlap,
            "results": results,
            "exact": "numbers, dates, employers, skill terms, ownership verbs and posting overlap are checked by "
                     "script; whether each line's meaning is supported is judged by the line-auditor agent"}


# ------------------------------------------------------------------ evidence for the second pass
def evidence(ws: Workspace, draft: dict) -> dict:
    v = View(ws)
    out = []
    for where, ln, pos in _lines(draft):
        recs = []
        for rid in ln.get("restsOn", []):
            r = ws.iri(rid)
            facts = {}
            for p, o in v.g.predicate_objects(r):
                if p in (COS.notes,) or (isinstance(o, URIRef) and str(o).startswith(str(COS))) and p == RDF.type:
                    continue
                key = local(p)
                val = v.label(o) if isinstance(o, URIRef) else str(o)
                facts.setdefault(key, []).append(val)
            recs.append({"id": rid, "facts": facts})
        out.append({"line": where, "text": ln.get("text", ""), "records": recs})
    return {"ok": True, "lines": out,
            "instruction": "For each line, list every claim in the text that the records do not support, including "
                           "scope, causality ('because of', 'resulting in'), ownership and comparisons. Reply as JSON: "
                           "{\"line\": ..., \"unsupported\": [...]} per line."}


# ------------------------------------------------------------------ render
def blocks_for(ws: Workspace, draft: dict) -> tuple[list[tuple[str, str]], list[dict]]:
    pl = plan(ws, draft.get("target"))
    person = pl["person"]
    blocks = [("h1", person["name"])]
    contact = " · ".join(x for x in [person["location"], person["phone"], person["email"], *person["links"]] if x)
    if contact:
        blocks.append(("meta", contact))
    if draft.get("summary"):
        blocks.append(("h2", "Summary"))
        blocks += [("p", ln["text"]) for ln in draft["summary"]]
    if draft.get("highlights"):
        blocks.append(("h2", "Highlights"))
        blocks += [("bullet", ln["text"]) for ln in draft["highlights"]]
    blocks.append(("h2", "Experience"))
    printed = []
    bullets = draft.get("positions") or {}
    for e in pl["positions"]:
        if e["id"] not in bullets and e["achievements"] == [] and not e["responsibilities"]:
            pass
        head = f"{e['employer']}" + (f", {e['city']}" if e["city"] else "")
        if e["employer_of_record"]:
            head += f" (via {e['employer_of_record']})"
        dates = f"{e['start'] or ''} – {e['end']}".strip(" –")
        line = f"{e['title']} | {dates}" + (f" | {e['basis']}" if e["basis"] else "")
        blocks += [("role", head), ("p", line)]
        printed.append({"title": e["title"], "employer": e["employer"], "dates": dates})
        if e["scope"]:
            blocks.append(("meta", " · ".join(e["scope"])))
        blocks += [("bullet", b["text"]) for b in bullets.get(e["id"], [])]
    for b in pl["breaks"]:
        if b["wording"]:
            blocks.append(("p", f"{b['start']} – {b['end']}: {b['wording']}"))
    if pl["earlier"]:
        blocks.append(("h2", "Earlier experience"))
        for e in pl["earlier"]:
            dates = f"{e['start'] or ''} – {e['end']}".strip(" –")
            blocks.append(("p", f"{e['title']}, {e['employer']} | {dates}"))
            printed.append({"title": e["title"], "employer": e["employer"], "dates": dates})
    degrees = [x for x in pl["education"] if x["kind"] == "degree"]
    certs = [x for x in pl["education"] if x["kind"] != "degree"]
    show_years = pl["preferences"].get("show_graduation_years", True)
    if degrees:
        blocks.append(("h2", "Education"))
        blocks += [("p", ", ".join(x for x in [d["qualification"], d["issuer"], d["year"] if show_years else None] if x))
                   for d in degrees]
    if certs:
        blocks.append(("h2", "Certifications"))
        blocks += [("p", ", ".join(x for x in [c["qualification"], c["issuer"], c["year"]] if x)) for c in certs]
    if draft.get("skills"):
        blocks += [("h2", "Skills"), ("p", ", ".join(draft["skills"]))]
    return blocks, printed


def render(ws: Workspace, draft: dict, formats: list[str], name: str | None = None) -> dict:
    result = check(ws, draft)
    if not result["ok"]:
        return {"ok": False, "error": "the draft fails the fact check; fix it before rendering", "check": result}
    blocks, printed = blocks_for(ws, draft)
    stem = name or f"resume-{(draft.get('target') or 'master')}-{today().isoformat()}"
    outdir = ws.root / "outputs"
    outdir.mkdir(exist_ok=True)
    files, parse_back = {}, {}
    text = "\n".join(("- " if k == "bullet" else "") + t for k, t in blocks)
    md = "\n".join({"h1": "# ", "h2": "\n## ", "role": "\n**", "bullet": "- "}.get(k, "") + t + ("**" if k == "role" else "")
                   for k, t in blocks)
    for fmt in formats:
        path = outdir / f"{stem}.{ {'txt': 'txt', 'md': 'md', 'docx': 'docx', 'pdf': 'pdf'}[fmt] }"
        if fmt == "txt":
            atomic_write(path, text.encode())
        elif fmt == "md":
            atomic_write(path, md.encode())
        elif fmt == "docx":
            docgen.write_docx(blocks, str(path))
        elif fmt == "pdf":
            docgen.write_pdf(blocks, str(path))
        files[fmt] = str(path.relative_to(ws.root))
        if fmt in ("docx", "pdf"):
            back = normalize(extract_text(path))
            missing, last = [], 0
            for p in printed:
                found = []
                for piece in (p["employer"], p["title"], p["dates"]):
                    if not piece:
                        continue
                    i = back.find(normalize(piece), last)
                    if i < 0:
                        missing.append(piece)
                    else:
                        found.append(i)
                if found:
                    last = max(found)
            parse_back[fmt] = {"ok": not missing, "missing_or_out_of_order": missing}
    ok = all(x["ok"] for x in parse_back.values())
    return {"ok": ok, "files": files, "parse_back": parse_back, "check": {"ok": True, "lines": result["lines_checked"]}}


# ------------------------------------------------------------------ before it goes out
def confirm_list(ws: Workspace, draft: dict) -> dict:
    v = View(ws)
    g = v.g
    pl = plan(ws, draft.get("target"))
    records = {ws.iri(p["id"]) for p in pl["positions"] + pl["earlier"]} | {ws.iri(e["id"]) for e in pl["education"]}
    cited = {ws.iri(r) for _, ln, _ in _lines(draft) for r in ln.get("restsOn", [])}
    for c in list(cited):
        records |= {m for m in g.objects(c, COS.hasMetric)}
        if (c, RDF.type, COS.Metric) in g:
            records.add(c)
    items = []
    for r in sorted(records, key=str):
        for c in g.subjects(COS.claimAbout, r):
            if (c, COS.reviewState, COS.ReviewState_Unreviewed) in g:
                val = g.value(c, COS.claimedValue) or g.value(c, COS.claimedResource)
                items.append({"claim": ws.local(c), "record": v.label(r), "field": local(g.value(c, COS.claimProperty)),
                              "value": v.label(val) if isinstance(val, URIRef) else str(val),
                              "from": str(g.value(g.value(c, COS.derivedFrom), COS.savedCopy) or "")})
    ownership = []
    for _, ln, _ in _lines(draft):
        words = set(re.findall(r"[a-z]+", normalize(ln.get("text", ""))))
        if words & STRONG_VERBS:
            for rid in ln.get("restsOn", []):
                a = ws.iri(rid)
                if (a, COS.achievedBy, ws.owner) in g:
                    confirmed = any((c, COS.claimProperty, COS.ownRole) in g and
                                    (c, COS.reviewState, COS.ReviewState_Confirmed) in g for c in g.subjects(COS.claimAbout, a))
                    if not confirmed:
                        role = g.value(a, COS.ownRole)
                        ownership.append({"achievement": rid, "label": v.label(a),
                                          "own_role": local(role).split("_")[-1] if role is not None else None})
    reframed = [ln["text"] for _, ln, _ in _lines(draft) if ln.get("reframed")]
    return {"ok": True, "facts_to_confirm": items, "ownership_to_confirm": ownership, "reframed_lines": reframed,
            "ready_to_send": not items and not ownership,
            "how": "Show the person one list. For each fact they confirm, apply {\"op\": \"review\", \"claim\": id, "
                   "\"state\": \"Confirmed\"} with approved true. For ownership, create a Claim about the achievement "
                   "with claimProperty cos:ownRole, the recorded role as claimedResource, derivedFrom the session "
                   "source, reviewState Confirmed. Reframed lines need their explicit yes."}


def linkedin_diff(ws: Workspace) -> dict:
    v = View(ws)
    g = v.g
    li = [s for s in g.subjects(COS.sourceType, None)
          if g.value(s, COS.sourceType) in (COS.SourceType_LinkedInExport, COS.SourceType_LinkedInProfile)]
    if not li:
        return {"ok": True, "differences": [], "note": "No LinkedIn source saved; nothing to compare."}
    diffs = []
    for c in g.subjects(RDF.type, COS.Claim):
        if g.value(c, COS.derivedFrom) not in li:
            continue
        rec, prop = g.value(c, COS.claimAbout), g.value(c, COS.claimProperty)
        stated = g.value(c, COS.claimedValue) or g.value(c, COS.claimedResource)
        current = g.value(rec, prop)
        if current is not None and stated is not None and current != stated:
            diffs.append({"record": v.label(rec), "field": local(prop), "linkedin_says": v.label(stated) if isinstance(stated, URIRef) else str(stated),
                          "profile_says": v.label(current) if isinstance(current, URIRef) else str(current)})
    covered = {g.value(c, COS.claimAbout) for c in g.subjects(RDF.type, COS.Claim) if g.value(c, COS.derivedFrom) in li}
    covered |= {s for s in g.subjects(COS.derivedFrom, None) if g.value(s, COS.derivedFrom) in li}
    missing = [v.label(p) for p in g.subjects(COS.heldBy, ws.owner)
               if p not in covered and not any(o in li for o in g.objects(p, COS.derivedFrom))]
    return {"ok": True, "differences": diffs, "missing_on_linkedin": missing,
            "note": "Facts only: tailored wording is expected to differ. Fix these on LinkedIn before sending."}


def save(ws: Workspace, draft: dict, source: str | None, files: dict | None = None) -> dict:
    result = check(ws, draft)
    target = draft.get("target")
    did = f"resume-{target or 'master'}-{today().isoformat()}"
    g = ws.union(with_ontology=False)
    n = 1
    while (ws.iri(did if n == 1 else f"{did}-{n}"), None, None) in g:
        n += 1
    did = did if n == 1 else f"{did}-{n}"
    formats = {"txt": "PlainText", "md": "Markdown", "docx": "Word", "pdf": "PDF"}
    fields = {"label": f"Resume — {g.value(ws.iri(target), RDFS.label) if target else 'master'}", "createdBy": "me",
              "artifactType": "cos:ArtifactType_Resume", "version": today().isoformat(),
              "generatedOn": today().isoformat(),
              "checkStatus": "cos:CheckStatus_Checked" if result["ok"] else "cos:CheckStatus_Unchecked",
              "documentFormat": [f"cos:DocumentFormat_{formats[f]}" for f in (files or {"txt": 1})]}
    if target:
        fields["tailoredFor"] = target
    ops = [{"op": "create", "id": did, "type": "CareerDocument", "fields": fields}]
    order = 0
    line_ids = []
    for _, ln, _ in _lines(draft):
        order += 1
        lid = f"{did}-line-{order}"
        line_ids.append(lid)
        ops.append({"op": "create", "id": lid, "type": "ResumeLine",
                    "fields": {"lineText": ln["text"], "lineOrder": order, "restsOn": ln.get("restsOn", []),
                               "isReframed": bool(ln.get("reframed"))}})
    ops[0]["fields"]["hasLine"] = line_ids
    res = Gateway(ws).apply({"skill": "resume-builder", "source": source or "src-setup",
                             "summary": f"saved resume {did}", "operations": ops})
    return {"ok": True, "document": did, "txn": res["txn"], "check_status": fields["checkStatus"]}


# ------------------------------------------------------------------ application sheet
def application_sheet(ws: Workspace, target: str | None) -> dict:
    v = View(ws)
    g, me = v.g, ws.owner
    pl = plan(ws, target)
    lines = [f"# Application sheet — {pl['person']['name']}", "",
             f"_For filling in application forms{' for ' + pl['target']['label'] if pl['target'] else ''}. "
             f"Generated from the same graph as the resume on {today().isoformat()}._", "", "## Positions", ""]
    for p in pl["positions"] + pl["earlier"]:
        pos = ws.iri(p["id"])
        lines += [f"### {p['employer']}",
                  f"- Title (as the employer records it): {g.value(pos, COS.officialJobTitle) or g.value(pos, COS.jobTitle)}",
                  f"- Employer of record: {p['employer_of_record'] or p['employer']}",
                  f"- City: {p['city'] or 'not recorded'}",
                  f"- Start: {p['start'] or 'not recorded'}", f"- End: {p['end']}",
                  f"- Basis: {v.t.label(g.value(pos, COS.employmentType)) if g.value(pos, COS.employmentType) is not None else 'not recorded'}", ""]
    lines += ["## Education and certifications", ""]
    lines += [f"- {e['qualification']}, {e['issuer'] or ''}, {e['year'] or ''}".rstrip(", ") for e in pl["education"]] + [""]
    if target:
        lines += ["## Years of experience per required skill", "",
                  "_Computed from the dates of positions that used the skill or achievements that show it._", ""]
        for req in g.objects(ws.iri(target), COS.hasSkillRequirement):
            s = g.value(req, COS.ofSkill)
            spans = []
            for p in g.subjects(COS.heldBy, me):
                uses = s in set(g.objects(p, COS.usedSkill)) or any(
                    s in set(g.objects(a, COS.demonstratesSkill)) for a in g.subjects(COS.duringPosition, p))
                st = g.value(p, COS.startDate)
                if uses and st is not None:
                    en = g.value(p, COS.endDate)
                    spans.append((st.toPython(), en.toPython() if en is not None else today()))
            spans.sort()
            total, cur = 0, None
            for a, b in spans:
                if cur and a <= cur[1]:
                    cur = (cur[0], max(cur[1], b))
                else:
                    if cur:
                        total += (cur[1] - cur[0]).days
                    cur = (a, b)
            if cur:
                total += (cur[1] - cur[0]).days
            lines.append(f"- {v.label(s)}: {total / 365.25:.1f} years")
        lines.append("")
    lines += ["## Screening answers", ""]
    for a in g.subjects(COS.authorizationOf, me):
        lines.append(f"- Authorized to work in {g.value(a, COS.authorizedCountry)}: "
                     f"{'yes' if str(g.value(a, COS.authorizedToWork)) == 'true' else 'no'}; "
                     f"sponsorship needed now: {'yes' if str(g.value(a, COS.needsSponsorship)) == 'true' else 'no'}; "
                     f"later: {'yes' if str(g.value(a, COS.needsFutureSponsorship)) == 'true' else 'no'}")
    for s in g.subjects(COS.screeningOf, me):
        for prop, label in (("noticePeriodDays", "Notice period (days)"), ("earliestStartDate", "Earliest start"),
                            ("maxOnSiteDaysPerWeek", "On-site days a week, at most"), ("maxTravelPercent", "Travel, at most (%)")):
            if g.value(s, COS[prop]) is not None:
                lines.append(f"- {label}: {g.value(s, COS[prop])}")
    for pref in g.subjects(COS.preferencesOf, me):
        reloc = g.value(pref, COS.openToRelocation)
        if reloc is not None:
            lines.append(f"- Open to relocation: {'yes' if str(reloc) == 'true' else 'no'}")
        pkg = g.value(pref, COS.statedPayRange)
        if pkg is not None:
            for comp in g.objects(pkg, COS.hasComponent):
                lo, hi = g.value(comp, COS.minAmount), g.value(comp, COS.maxAmount)
                per = v.t.label(g.value(comp, COS.payPeriod)).lower()
                kind = [v.t.label(c) for c in g.objects(comp, RDF.type) if c in v.t.classes][0]
                lines.append(f"- Pay expectation to state ({kind.lower()}, {per}): "
                             f"{g.value(pkg, COS.currency)} {int(Decimal(str(lo))):,}–{int(Decimal(str(hi))):,}")
    lines += ["", "_Voluntary demographic questions are the person's to answer; CareerOS never stores them._"]
    text = "\n".join(lines)
    path = ws.root / "outputs" / f"application-sheet-{target or 'general'}-{today().isoformat()}.md"
    path.parent.mkdir(exist_ok=True)
    atomic_write(path, text.encode())
    return {"ok": True, "file": str(path.relative_to(ws.root)), "text": text}


# ------------------------------------------------------------------ CLI
def dispatch(ws: Workspace, args) -> dict:
    sub = args.sub or "plan"
    if sub == "plan":
        return plan(ws, args.target)
    if sub == "prefs":
        p = ws.manifest.setdefault("preferences", {}).setdefault("resume", {})
        for kv in args.param:
            k, val = kv.split("=", 1)
            p[k] = json.loads(val) if val in ("true", "false") or val.isdigit() else val
        from .workspace import atomic_write as aw
        aw(ws.manifest_path, json.dumps(ws.manifest, indent=2).encode())
        return {"ok": True, "preferences": prefs(ws)}
    if sub == "linkedin-diff":
        return linkedin_diff(ws)
    if not args.draft:
        raise WorkspaceError(f"resume {sub} needs --draft FILE")
    draft = json.loads(Path(args.draft).read_text())
    if args.target and not draft.get("target"):
        draft["target"] = args.target
    if sub == "check":
        return check(ws, draft)
    if sub == "evidence":
        return evidence(ws, draft)
    if sub == "render":
        return render(ws, draft, args.formats.split(","), args.name)
    if sub == "confirm-list":
        return confirm_list(ws, draft)
    if sub == "save":
        return save(ws, draft, args.source)
    raise WorkspaceError(f"unknown resume subcommand {sub!r}")
