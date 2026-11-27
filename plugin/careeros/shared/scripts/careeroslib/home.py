"""Career Home helpers: the status brief and the shared question queue."""
from __future__ import annotations

import datetime

from rdflib.namespace import RDF, RDFS

from . import queries
from .terms import COS, local
from .workspace import Workspace, today


def _rows(ws, name, **params):
    return queries.run(ws, name, "career-home", params, limit=200)["rows"]


def brief(ws: Workspace) -> dict:
    g = ws.union(with_ontology=False)
    now = today()
    since14 = now - datetime.timedelta(days=14)

    def recent(pred, days=14):
        cutoff = now - datetime.timedelta(days=days)
        n = 0
        for s, _, d in g.triples((None, pred, None)):
            try:
                if d.toPython() >= cutoff:
                    n += 1
            except (AttributeError, TypeError):
                pass
        return n

    apps = list(g.subjects(COS.submittedBy, ws.owner))
    activity = {
        "applications_total": len(apps),
        "applications_last_14_days": sum(1 for a in apps if g.value(a, COS.submittedOn) is not None
                                         and g.value(a, COS.submittedOn).toPython() >= since14),
        "conversations_last_14_days": sum(1 for i in g.subjects(COS.interactionOf, ws.owner)
                                          if g.value(i, COS.occurredOn) is not None
                                          and g.value(i, COS.occurredOn).toPython() >= since14),
        "pipeline": _rows(ws, "pipeline"),
    }
    targets = []
    for r in _rows(ws, "fit"):
        targets.append(r)
    for t in targets:
        pass
    latest = {}
    for a in g.subjects(RDF.type, COS.GapAssessment):
        tgt, d = g.value(a, COS.assessesTarget), g.value(a, COS.occurredOn)
        if tgt is None or d is None:
            continue
        if tgt not in latest or d.toPython() > latest[tgt][0]:
            rec = g.value(a, COS.routeRecommendation)
            latest[tgt] = (d.toPython(), str(local(rec)).split("_")[-1] if rec is not None else None)
    assessed = [{"target": str(g.value(t, RDFS.label) or ws.local(t)), "assessed_on": v[0].isoformat(),
                 "recommendation": v[1]} for t, v in latest.items()]
    journal = ws.journal_entries()
    last_activity = journal[-1]["at"][:10] if journal else None
    stalled_days = (now - datetime.date.fromisoformat(last_activity)).days if last_activity else None
    completeness = {
        "positions": len(list(g.subjects(COS.heldBy, ws.owner))),
        "positions_without_scope": sum(1 for r in _rows(ws, "scope") if r["scopeMissing"]),
        "achievements": len(list(g.subjects(COS.achievedBy, ws.owner))),
        "achievements_not_interview_ready": len(_rows(ws, "not-interview-ready")),
        "unreviewed_facts": len(_rows(ws, "unreviewed", document="none")),
        "open_questions": len(_rows(ws, "open-questions")),
    }
    return {
        "ok": True, "as_of": now.isoformat(), "activity": activity, "targets": targets,
        "assessments": assessed, "next_actions": _rows(ws, "next-actions")[:3],
        "questions": questions(ws, limit=3)["questions"], "days_since_last_change": stalled_days,
        "completeness": completeness,
        "order": "Lead with the person's own activity, then targets and their recommendations, the next three "
                 "actions and questions; profile completeness last.",
    }


def questions(ws: Workspace, limit: int = 5, minutes: int | None = None) -> dict:
    """The shared queue, ordered by whether the answer changes something about to be sent or decided."""
    g = ws.union(with_ontology=False)
    if minutes:
        limit = max(1, min(limit, minutes // 2))
    out = []
    for q in g.subjects(COS.questionOf, ws.owner):
        status = g.value(q, COS.questionStatus)
        if status not in (COS.QuestionStatus_Open, COS.QuestionStatus_Skipped):
            continue
        affects = list(g.objects(q, COS.affects))
        priority = 3
        for a in affects:
            if (a, RDF.type, COS.CareerDocument) in g or str(g.value(a, COS.isOpen)) == "true":
                priority = 1
            elif (a, COS.heldBy, ws.owner) in g or (a, COS.proficiencyOf, ws.owner) in g:
                priority = min(priority, 2)
        if status == COS.QuestionStatus_Skipped:
            priority += 3
        raised = g.value(q, COS.occurredOn)
        out.append({"id": ws.local(q), "question": str(g.value(q, COS.questionText)),
                    "status": local(status).split("_")[-1], "priority": priority,
                    "raised": raised.toPython().isoformat() if raised is not None else None,
                    "affects": [str(g.value(a, RDFS.label) or g.value(a, COS.jobTitle) or ws.local(a)) for a in affects]})
    out.sort(key=lambda x: (x["priority"], x["raised"] or ""))
    return {"ok": True, "questions": out[:limit], "waiting": len(out),
            "rule": "Ask these in order; stop at the person's time limit. They may skip, say 'do not ask again' or "
                    "'prefer not to say' (questionStatus Skipped, DoNotAskAgain, PreferNotToSay)."}
