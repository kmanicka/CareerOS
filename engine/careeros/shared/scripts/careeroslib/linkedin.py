"""Read a LinkedIn data export by script and propose a change set.

Only the allowed files are ever saved (store.LINKEDIN_ALLOWED): no connections,
no messages. Values are quoted verbatim from the CSV cells, so the gateway can
ground every claim. A value that disagrees with one already recorded is not
written over it: it becomes a competing claim and an open question.
"""
from __future__ import annotations

import calendar
import csv
import datetime
import re
from pathlib import Path

from rdflib.namespace import RDF, RDFS

from .render import norm_label
from .store import slug
from .terms import COS
from .workspace import Workspace, WorkspaceError, today

MONTHS = {m.lower(): i for i, m in enumerate(calendar.month_abbr) if m}


def parse_date(cell: str, end: bool = False):
    """'Jun 2020' -> (2020-06-01, Month); '2019' -> (2019-01-01, Year); end dates take the last day."""
    cell = (cell or "").strip()
    m = re.match(r"^([A-Za-z]{3})[a-z]*\.? (\d{4})$", cell)
    if m and m.group(1).lower() in MONTHS:
        y, mo = int(m.group(2)), MONTHS[m.group(1).lower()]
        d = calendar.monthrange(y, mo)[1] if end else 1
        return datetime.date(y, mo, d), "Month"
    m = re.match(r"^(\d{1,2})/(\d{4})$", cell)
    if m:
        y, mo = int(m.group(2)), int(m.group(1))
        return datetime.date(y, mo, calendar.monthrange(y, mo)[1] if end else 1), "Month"
    m = re.match(r"^(\d{4})$", cell)
    if m:
        y = int(m.group(1))
        return (datetime.date(y, 12, 31) if end else datetime.date(y, 1, 1)), "Year"
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", cell)
    if m:
        return datetime.date.fromisoformat(cell), "Day"
    return None, None


def read_csv(path: Path) -> list[dict]:
    if not path.exists():
        return []
    text = path.read_text(encoding="utf-8-sig", errors="replace")
    lines = text.splitlines()
    # LinkedIn sometimes prefixes a notes paragraph before the header row
    start = next((i for i, ln in enumerate(lines) if "," in ln and not ln.lower().startswith("notes")), 0)
    return list(csv.DictReader(lines[start:]))


def change_set(ws: Workspace, source: str) -> dict:
    g = ws.union(with_ontology=False)
    src = ws.iri(source)
    copy = g.value(src, COS.savedCopy)
    if copy is None or not (ws.root / str(copy)).is_dir():
        raise WorkspaceError(f"{source} is not a saved LinkedIn export folder")
    folder = ws.root / str(copy)
    ops, questions = [], []
    existing_orgs = {norm_label(str(g.value(o, RDFS.label))): ws.local(o) for o in g.subjects(RDF.type, COS.Organization)}
    existing_skills = {}
    for s in g.subjects(RDF.type, COS.Skill):
        for n in list(g.objects(s, RDFS.label)) + list(g.objects(s, URIRefSKOS.altLabel)):
            existing_skills[norm_label(str(n))] = ws.local(s)
    held = {ws.local(g.value(sp, COS.ofSkill)) for sp in g.subjects(COS.proficiencyOf, ws.owner)}
    used_ids = {ws.local(s) for s in g.subjects()}

    def new_id(base: str) -> str:
        i, cand = 1, base
        while cand in used_ids:
            i += 1
            cand = f"{base}-{i}"
        used_ids.add(cand)
        return cand

    def org_id(name: str, org_type: str = "Company") -> str:
        key = norm_label(name)
        if key in existing_orgs:
            return existing_orgs[key]
        oid = new_id(f"org-{slug(name)}")
        ops.append({"op": "create", "id": oid, "type": "Organization",
                    "fields": {"label": name.strip(), "organizationType": f"cos:OrganizationType_{org_type}"}})
        existing_orgs[key] = oid
        return oid

    # Profile
    for row in read_csv(folder / "Profile.csv")[:1]:
        if row.get("Headline") and g.value(ws.owner, COS.headline) is None:
            ops.append({"op": "update", "id": "me", "set": {"headline": row["Headline"].strip()}})

    # Positions
    positions = {(norm_label(str(g.value(g.value(p, COS.atOrganization), RDFS.label))),
                  norm_label(str(g.value(p, COS.jobTitle) or ""))): p for p in g.subjects(COS.heldBy, ws.owner)}
    for row in read_csv(folder / "Positions.csv"):
        company, title = (row.get("Company Name") or "").strip(), (row.get("Title") or "").strip()
        if not company or not title:
            continue
        start, sp = parse_date(row.get("Started On", ""))
        end, ep = parse_date(row.get("Finished On", ""), end=True)
        key = (norm_label(company), norm_label(title))
        if key in positions:
            pos = positions[key]
            for field, val, prec, cell in (("startDate", start, sp, row.get("Started On")),
                                           ("endDate", end, ep, row.get("Finished On"))):
                current = g.value(pos, COS[field])
                if val is None or current is None:
                    continue
                cur = current.toPython()
                same = (cur == val) or (prec == "Month" and (cur.year, cur.month) == (val.year, val.month)) \
                    or (prec == "Year" and cur.year == val.year)
                if same:
                    continue
                rejected = any((c, COS.reviewState, COS.ReviewState_Rejected) in g
                               and g.value(c, COS.claimProperty) == COS[field]
                               and g.value(c, COS.claimedValue) is not None
                               and g.value(c, COS.claimedValue).toPython() == val
                               for c in g.subjects(COS.claimAbout, pos))
                if rejected:
                    continue
                cid = new_id(f"claim-{ws.local(pos)}-{field.lower()}-linkedin")
                ops.append({"op": "create", "id": cid, "type": "Claim", "fields": {
                    "claimAbout": ws.local(pos), "claimProperty": f"cos:{field}", "claimedValue": val.isoformat(),
                    "derivedFrom": source, "quotedText": cell.strip(), "locator": f"Positions.csv, {company}",
                    "claimOrigin": "cos:ClaimOrigin_OwnDocument", "reviewState": "cos:ReviewState_Unreviewed"}})
                live = [c for c in g.subjects(COS.claimAbout, pos) if g.value(c, COS.claimProperty) == COS[field]
                        and (c, COS.reviewState, COS.ReviewState_Rejected) not in g]
                qid = new_id(f"q-{ws.local(pos)}-{field.lower()}")
                ops.append({"op": "create", "id": qid, "type": "OpenQuestion", "fields": {
                    "questionOf": "me", "occurredOn": today().isoformat(),
                    "questionText": f"Your records say {title} at {company} {'started' if field == 'startDate' else 'ended'} "
                                    f"on {cur.isoformat()}; LinkedIn says {cell.strip()}. Which is right?",
                    "aboutClaim": [ws.local(c) for c in live] + [cid], "affects": ws.local(pos),
                    "questionStatus": "cos:QuestionStatus_Open"}})
                questions.append(qid)
            continue
        oid = org_id(company)
        pid = new_id(f"pos-{slug(company)[:20]}-{slug(title)[:24]}")
        fields = {"heldBy": "me", "atOrganization": oid, "jobTitle": title}
        evidence = {"jobTitle": {"quote": title, "locator": f"Positions.csv, {company}"},
                    "atOrganization": {"quote": company, "locator": "Positions.csv"}}
        if start:
            fields["startDate"] = {"value": start.isoformat(), "precision": sp}
            evidence["startDate"] = {"quote": row["Started On"].strip(), "locator": f"Positions.csv, {company}"}
        if end:
            fields["endDate"] = {"value": end.isoformat(), "precision": ep}
            evidence["endDate"] = {"quote": row["Finished On"].strip(), "locator": f"Positions.csv, {company}"}
        if row.get("Description"):
            fields["description"] = row["Description"].strip()
        ops.append({"op": "create", "id": pid, "type": "Position", "fields": fields, "evidence": evidence})
        positions[key] = pid

    # Education: a degree only when the export names one; otherwise it was attended, not awarded.
    for row in read_csv(folder / "Education.csv"):
        school, degree = (row.get("School Name") or "").strip(), (row.get("Degree Name") or "").strip()
        if not school:
            continue
        sid = org_id(school, "EducationalInstitution")
        if not degree:
            lid = new_id(f"la-{slug(school)}")
            ops.append({"op": "create", "id": lid, "type": "LearningActivity", "fields": {
                "label": f"Studies at {school}", "undertakenBy": "me", "providedBy": sid,
                "progressStatus": "cos:ProgressStatus_Completed"}})
            continue
        qid = new_id(f"q-{slug(degree)}")
        ops.append({"op": "create", "id": qid, "type": "AcademicDegree", "fields": {"label": degree, "providedBy": sid}})
        cid = new_id(f"cred-{slug(degree)}")
        fields = {"awardedTo": "me", "ofQualification": qid, "issuedBy": sid}
        evidence = {"ofQualification": {"quote": degree, "locator": "Education.csv"}}
        issued, prec = parse_date(row.get("End Date", ""))
        if issued:
            fields["issuedOn"] = {"value": issued.isoformat(), "precision": prec}
            evidence["issuedOn"] = {"quote": row["End Date"].strip(), "locator": f"Education.csv, {school}"}
        ops.append({"op": "create", "id": cid, "type": "Credential", "fields": fields, "evidence": evidence})

    # Certifications
    for row in read_csv(folder / "Certifications.csv"):
        name = (row.get("Name") or "").strip()
        if not name:
            continue
        qid = new_id(f"q-{slug(name)}")
        qfields = {"label": name}
        if row.get("Authority"):
            qfields["providedBy"] = org_id(row["Authority"].strip(), "CertificationBody")
        ops.append({"op": "create", "id": qid, "type": "Certification", "fields": qfields})
        fields = {"awardedTo": "me", "ofQualification": qid}
        evidence = {"ofQualification": {"quote": name, "locator": "Certifications.csv"}}
        issued, prec = parse_date(row.get("Started On", ""))
        if issued:
            fields["issuedOn"] = {"value": issued.isoformat(), "precision": prec}
            evidence["issuedOn"] = {"quote": row["Started On"].strip(), "locator": f"Certifications.csv, {name}"}
        expires, _ = parse_date(row.get("Finished On", ""), end=True)
        if expires:
            fields["expiresOn"] = expires.isoformat()
        if row.get("License Number"):
            fields["credentialId"] = row["License Number"].strip()
        ops.append({"op": "create", "id": new_id(f"cred-{slug(name)}"), "type": "Credential", "fields": fields,
                    "evidence": evidence})

    # Skills and languages: held, level not stated.
    def add_skill(name: str, category: str | None = None):
        key = norm_label(name)
        sk = existing_skills.get(key)
        if sk is None:
            sk = new_id(f"sk-{slug(name)}")
            f = {"label": name}
            if category:
                f["skillCategory"] = f"cos:SkillCategory_{category}"
            ops.append({"op": "create", "id": sk, "type": "Skill", "fields": f})
            existing_skills[key] = sk
        if sk not in held:
            ops.append({"op": "create", "id": new_id(f"sp-{slug(name)}"), "type": "SkillProficiency", "fields": {
                "proficiencyOf": "me", "ofSkill": sk, "assessmentSource": "cos:AssessmentSource_Self",
                "assessedOn": today().isoformat()}})
            held.add(sk)

    for row in read_csv(folder / "Skills.csv"):
        if (row.get("Name") or "").strip():
            add_skill(row["Name"].strip())
    for row in read_csv(folder / "Languages.csv"):
        if (row.get("Name") or "").strip():
            add_skill(row["Name"].strip(), "Language")

    return {"ok": True, "change_set": {"skill": "profile-builder", "source": source,
                                       "summary": f"LinkedIn export {copy}", "operations": ops},
            "operations": len(ops), "questions_raised": questions,
            "next": "Show the person a digest, then apply this change set as it is (their own document saves "
                    "automatically). Conflicts are already questions, not overwrites."}


from rdflib.namespace import SKOS as URIRefSKOS  # noqa: E402
