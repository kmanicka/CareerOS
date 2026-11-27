"""Skill Gap's computed results.

Every result except the two transferable ones is assigned here, by rule, so
the same graph always gives the same counts. Claude adds only judgments:
bridges for skills not held, the three gaps to act on, and the recommendation.
"""
from __future__ import annotations

import datetime

from rdflib import URIRef
from rdflib.namespace import RDF, RDFS

from .terms import COS, local, terms
from .workspace import Workspace, WorkspaceError, today

LABEL = {
    "Met": "Met", "MetNoEvidence": "Held, needs an example", "BelowLevel": "Below level",
    "NotRecent": "Not recent", "Missing": "New to you", "GatePassed": "Passes",
    "GateFailed": "Does not pass", "GateNotStated": "Not stated",
}


def _d(v) -> datetime.date | None:
    return v.toPython() if v is not None else None


class Person:
    def __init__(self, g, owner, as_of: datetime.date):
        self.g, self.owner, self.as_of = g, owner, as_of
        self.prof = {}
        for sp in g.subjects(COS.proficiencyOf, owner):
            s = g.value(sp, COS.ofSkill)
            lvl = g.value(sp, COS.atLevel)
            self.prof[s] = {"sp": sp, "rank": int(g.value(lvl, COS.rank)) if lvl is not None else None,
                            "level": str(g.value(lvl, RDFS.label)) if lvl is not None else None,
                            "lastUsedOn": _d(g.value(sp, COS.lastUsedOn))}
        self.achievements = list(g.subjects(COS.achievedBy, owner))
        self.positions = list(g.subjects(COS.heldBy, owner))

    def narrower_or_self(self, skill) -> set:
        found, todo = {skill}, [skill]
        while todo:
            for n in self.g.subjects(COS.broaderSkill, todo.pop()):
                if n not in found:
                    found.add(n)
                    todo.append(n)
        return found

    def evidence(self, skill) -> list:
        family = self.narrower_or_self(skill)
        return sorted({a for a in self.achievements for d in self.g.objects(a, COS.demonstratesSkill) if d in family},
                      key=str)

    def last_used(self, skill):
        family = self.narrower_or_self(skill)
        dates = []
        if skill in self.prof and self.prof[skill]["lastUsedOn"]:
            dates.append(self.prof[skill]["lastUsedOn"])
        for a in self.evidence(skill):
            if self.g.value(a, COS.occurredOn) is not None:
                dates.append(_d(self.g.value(a, COS.occurredOn)))
        for p in self.positions:
            if any(u in family for u in self.g.objects(p, COS.usedSkill)):
                end = self.g.value(p, COS.endDate)
                dates.append(_d(end) if end is not None else self.as_of)
        return max(dates) if dates else None

    def current_role(self):
        live = [p for p in self.positions if self.g.value(p, COS.endDate) is None and self.g.value(p, COS.startDate) is not None]
        live.sort(key=lambda p: self.g.value(p, COS.startDate).toPython(), reverse=True)
        return self.g.value(live[0], COS.inRole) if live else None

    def years_worked(self) -> float:
        spans = []
        for p in self.positions:
            s, e = self.g.value(p, COS.startDate), self.g.value(p, COS.endDate)
            if s is None:
                continue
            spans.append((_d(s), _d(e) if e is not None else self.as_of))
        spans.sort()
        total, cur = 0, None
        for s, e in spans:
            if cur and s <= cur[1]:
                cur = (cur[0], max(cur[1], e))
            else:
                if cur:
                    total += (cur[1] - cur[0]).days
                cur = (s, e)
        if cur:
            total += (cur[1] - cur[0]).days
        return round(total / 365.25, 1)


def compute(ws: Workspace, target: str, recent_years: float = 3.0) -> dict:
    if not target:
        raise WorkspaceError("gap needs --target <opportunity or role id>")
    g = ws.union()
    t = terms()
    tgt = ws.iri(target)
    if (tgt, None, None) not in g:
        raise WorkspaceError(f"No target {target}.")
    as_of = today()
    me = Person(g, ws.owner, as_of)
    cutoff = as_of.replace(year=as_of.year - int(recent_years))
    items = []

    def tier_of(req):
        v = g.value(req, COS.requirementTier)
        return local(v).split("_")[-1] if v is not None else "Listed"

    def imp_of(req):
        v = g.value(req, COS.importance)
        return local(v).split("_")[-1] if v is not None else "Not stated"

    for req in g.objects(tgt, COS.hasSkillRequirement):
        s = g.value(req, COS.ofSkill)
        need = g.value(req, COS.atLevel)
        need_rank = int(g.value(need, COS.rank)) if need is not None else None
        p = me.prof.get(s)
        ev = me.evidence(s)
        note = None
        if p is None:
            result = "Missing"
            related = sorted({str(g.value(r, RDFS.label)) for r in set(g.objects(s, COS.relatedSkill)) | set(g.subjects(COS.relatedSkill, s))
                              if r in me.prof})
            if related:
                note = "related skills held: " + ", ".join(related) + " (a bridge needs an achievement; judge it)"
        elif need_rank is not None and p["rank"] is None:
            result, note = "MetNoEvidence", "the level held is not recorded: ask before relying on it"
        elif need_rank is not None and p["rank"] < need_rank:
            result = "BelowLevel"
        elif not ev:
            result = "MetNoEvidence"
        else:
            last = me.last_used(s)
            result = "NotRecent" if last is not None and last < cutoff else "Met"
        items.append({
            "requirement": ws.local(req), "kind": "skill", "skill": str(g.value(s, RDFS.label)),
            "phrase": str(g.value(req, COS.originalPhrase) or ""), "tier": tier_of(req), "importance": imp_of(req),
            "level_asked": str(g.value(need, RDFS.label)) if need is not None else None,
            "level_held": p["level"] if p else None, "levelWasAsked": need is not None,
            "levelWasHeld": bool(p and p["rank"] is not None),
            "result": result, "result_label": LABEL[result], "evidence": [ws.local(a) for a in ev], "note": note,
        })

    screen = next(iter(g.subjects(COS.screeningOf, ws.owner)), None)
    country = next(iter(g.objects(next(iter(g.objects(tgt, COS.locatedIn)), URIRef("urn:none")), COS.countryCode)), None)
    for req in g.objects(tgt, COS.hasRequirement):
        kinds = set(g.objects(req, RDF.type))
        base = {"requirement": ws.local(req), "phrase": str(g.value(req, COS.originalPhrase) or ""),
                "tier": tier_of(req), "importance": imp_of(req), "evidence": [], "note": None}
        if COS.EligibilityRequirement in kinds:
            k = local(g.value(req, COS.eligibilityKind)).split("_")[-1]
            outcome = "GateNotStated"
            if k == "Sponsorship":
                if g.value(req, COS.sponsorshipAvailable) is None or g.value(req, COS.sponsorshipAvailable).toPython():
                    outcome = "GatePassed"
                else:
                    auths = [a for a in g.subjects(COS.authorizationOf, ws.owner)
                             if country is None or str(g.value(a, COS.authorizedCountry)) == str(country)]
                    if auths:
                        a = auths[0]
                        ok = g.value(a, COS.authorizedToWork).toPython() and not (
                            g.value(a, COS.needsSponsorship) is not None and g.value(a, COS.needsSponsorship).toPython())
                        outcome = "GatePassed" if ok else "GateFailed"
            elif k == "OnSiteDays":
                need, have = g.value(req, COS.onSiteDaysPerWeek), screen is not None and g.value(screen, COS.maxOnSiteDaysPerWeek)
                if need is not None and have is not None and have is not False:
                    outcome = "GatePassed" if int(need) <= int(have) else "GateFailed"
            elif k == "Travel":
                need, have = g.value(req, COS.travelPercent), screen is not None and g.value(screen, COS.maxTravelPercent)
                if need is not None and have is not None and have is not False:
                    outcome = "GatePassed" if int(need) <= int(have) else "GateFailed"
            elif k == "Location":
                loc = g.value(req, COS.locatedIn)
                if loc is not None:
                    lives = (ws.owner, COS.locatedIn, loc) in g
                    moves = any(str(g.value(pp, COS.openToRelocation)) == "true" for pp in g.subjects(COS.preferencesOf, ws.owner))
                    outcome = "GatePassed" if lives or moves else "GateFailed"
            elif k in ("Clearance", "Citizenship"):
                q = g.value(req, COS.requiredQualification)
                if q is not None:
                    held = any(g.value(c, COS.ofQualification) == q for c in g.subjects(COS.awardedTo, ws.owner))
                    outcome = "GatePassed" if held else "GateFailed"
            items.append({**base, "kind": "eligibility", "skill": t.label(g.value(req, COS.eligibilityKind)),
                          "result": outcome, "result_label": LABEL[outcome], "tier": "Gate"})
        elif COS.ExperienceRequirement in kinds:
            years, need = me.years_worked(), float(g.value(req, COS.minYears))
            res = "Met" if years >= need else "BelowLevel"
            items.append({**base, "kind": "experience", "skill": f"{need:g}+ years in {g.value(req, COS.experienceIn) or 'the field'}",
                          "result": res, "result_label": LABEL[res],
                          "note": f"{years} years of work in total; whether they count as '{g.value(req, COS.experienceIn)}' is a judgment"})
        elif COS.QualificationRequirement in kinds:
            q = g.value(req, COS.requiredQualification)
            held = any(g.value(c, COS.ofQualification) == q for c in g.subjects(COS.awardedTo, ws.owner))
            res = "Met" if held else "Missing"
            items.append({**base, "kind": "qualification", "skill": str(g.value(q, RDFS.label)),
                          "result": res, "result_label": LABEL[res]})

    order = {"Gate": 0, "Core": 1, "Listed": 2, "Boilerplate": 3}
    items.sort(key=lambda i: (order.get(i["tier"], 2), i["result"] in ("Met", "GatePassed"), i["skill"]))
    counted = [i for i in items if i["tier"] != "Boilerplate"]
    counts: dict = {}
    for i in counted:
        counts[i["result_label"]] = counts.get(i["result_label"], 0) + 1
    core = [i for i in counted if i["tier"] == "Core"]

    role = tgt if (tgt, RDF.type, COS.Role) in g else g.value(tgt, COS.forRole)
    cur = me.current_role()
    level = None
    if role is not None and cur is not None:
        a, b = g.value(cur, COS.seniorityLevel), g.value(role, COS.seniorityLevel)
        ta, tb = g.value(cur, COS.careerTrack), g.value(role, COS.careerTrack)
        if a is not None and b is not None:
            ra, rb = int(g.value(a, COS.rank)), int(g.value(b, COS.rank))
            level = "StepUp" if rb > ra else "StepDown" if rb < ra else "SameLevel"
        if ta is not None and tb is not None and ta != tb:
            level = "TrackChange" if level in (None, "SameLevel") else level
    return {
        "ok": True, "target": target, "target_label": str(g.value(tgt, RDFS.label) or target), "as_of": as_of.isoformat(),
        "recent_years": recent_years, "level_comparison": level,
        "gates_failed": [i["skill"] for i in items if i["result"] == "GateFailed"],
        "counts": counts, "core": {"met": sum(i["result"] == "Met" for i in core), "total": len(core)},
        "items": items,
        "next": "Report in this order: gates, what the person brings (Met items with evidence), level and scope, "
                "at most three gaps with a response, a recommendation labelled as judgment, the full table on request. "
                "Judge bridges only for 'New to you' items with related skills. Save with skill-gap after approval.",
    }
