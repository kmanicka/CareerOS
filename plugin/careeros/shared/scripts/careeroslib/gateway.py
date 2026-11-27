"""The gateway: the only code that writes a CareerOS graph.

A skill hands over a change set (JSON). The gateway

  1. refuses anything the ontology does not declare, anything outside the
     skill's write scope, a stale base, a duplicate id or a dangling reference
  2. applies the save policy (rule 6): what saves automatically, what needs
     the person's approval, and the claim each checkable value must carry,
     with its quote checked against the saved source
  3. applies the change to a copy, validates the copy with SHACL, and only
     then replaces the files, atomically, under a lock
  4. writes one journal entry with the triples added and removed, so the
     whole change can be undone

Change set:
  {
    "skill": "profile-builder",
    "base": "<graph hash from `status`>",      optional, recommended
    "source": "src-resume",                     default derivedFrom and evidence source
    "approved": false,                          true only after the person agreed
    "summary": "Read resume.pdf",
    "operations": [
      {"op": "create", "id": "pos-acme", "type": "Position",
       "fields": {"heldBy": "me", "atOrganization": "org-acme",
                  "startDate": {"value": "2020-06-01", "precision": "Month"},
                  "jobTitle": "Associate Product Manager"},
       "evidence": {"startDate": {"quote": "Jun 2020 - Dec 2021", "locator": "page 1"},
                    "jobTitle": {"quote": "Associate Product Manager"},
                    "atOrganization": {"quote": "Acme Analytics"}}},
      {"op": "update", "id": "pos-acme", "set": {...}, "add": {...}, "remove": {...}, "evidence": {...}},
      {"op": "delete", "id": "old-record"},
      {"op": "review", "claim": "claim-pos-acme-startDate", "state": "Confirmed"}
    ]
  }

Field values: a JSON string, number or boolean for data properties (typed by
the property's range); {"value": ..., "precision": "Month"} for a date known
only to the month or year; for object properties a local id ("org-acme",
"me") or a controlled value ("cos:EmploymentType_FullTime"). A list gives
several values.
"""
from __future__ import annotations

import datetime
import json
import re
from decimal import Decimal, InvalidOperation

from rdflib import Graph, Literal, URIRef
from rdflib.namespace import RDF, RDFS, XSD

from . import scopes
from .terms import (CHECKABLE, COS, DERIVED_CLASSES, METRIC_CHECKABLE, OWNER_PROPERTIES, PRECISION_OF,
                    SOURCED_CLASSES, local, ontology_graph, shapes_graph, terms)
from .textio import UnreadableSource, extract_text, grounded
from .workspace import GRAPH_FILES, Workspace, WorkspaceError, atomic_write, today

ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,80}$")


class Rejected(Exception):
    def __init__(self, problems: list[str]):
        super().__init__("; ".join(problems))
        self.problems = problems


def nt(t) -> str:
    return " ".join(x.n3() for x in t) + " ."


def parse_nt(lines: list[str]) -> Graph:
    g = Graph()
    if lines:
        g.parse(data="\n".join(lines), format="nt")
    return g


CHANGE_KEYS = {"skill", "source", "approved", "summary", "operations", "base"}


class Gateway:
    def __init__(self, ws: Workspace):
        self.ws = ws
        self.t = terms()

    # ------------------------------------------------------------------ entry
    def apply(self, change: dict, dry_run: bool = False) -> dict:
        skill = change.get("skill")
        if skill not in scopes.WRITE_SCOPE:
            raise Rejected([f"unknown skill {skill!r}: one of {sorted(scopes.WRITE_SCOPE)}"])
        with self.ws.lock():
            self.ws.check_untouched()
            unknown = sorted(set(change) - CHANGE_KEYS)
            if unknown:
                raise Rejected([f"unknown change-set keys {unknown}: use {sorted(CHANGE_KEYS)}"])
            if not change.get("operations"):
                raise Rejected(["the change set has no operations: nothing to apply"])
            base = change.get("base")
            if base and base != self.ws.graph_hash():
                raise Rejected(["stale base: the graph changed since this change set was computed; "
                                "read the graph again and recompute"])
            profile, derived = self.ws.load_all()
            before = {"profile.ttl": set(profile), "derived.ttl": set(derived)}
            self.files = {"profile.ttl": profile, "derived.ttl": derived}
            self.problems: list[str] = []
            self.needs_approval: list[str] = []
            self.claims_made: list[str] = []
            self.skill = skill
            self.change = change
            self.default_source = change.get("source")
            self._created_ids: set[str] = {op.get("id") for op in change.get("operations", []) if op.get("op") == "create"}
            if self.default_source:
                self._require_existing_or_created(self.default_source, "source")
            for i, op in enumerate(change.get("operations", [])):
                try:
                    self._apply_op(i, op)
                except Rejected as r:
                    self.problems.extend(r.problems)
            if self.needs_approval and not change.get("approved"):
                self.problems.append("these changes need the person's approval first (set \"approved\": true only "
                                     "after they agreed): " + "; ".join(self.needs_approval))
            if self.problems:
                raise Rejected(self.problems)
            violations, warnings = validate(self.files["profile.ttl"], self.files["derived.ttl"])
            if violations:
                raise Rejected(["the result would not be valid: " + v for v in violations])
            added = {n: sorted(nt(x) for x in set(self.files[n]) - before[n]) for n in GRAPH_FILES}
            removed = {n: sorted(nt(x) for x in before[n] - set(self.files[n])) for n in GRAPH_FILES}
            result = {
                "ok": True, "dry_run": dry_run, "warnings": warnings,
                "added": sum(len(v) for v in added.values()), "removed": sum(len(v) for v in removed.values()),
                "claims_created": self.claims_made,
            }
            if dry_run:
                return result
            before_hash = self.ws.graph_hash()
            for name in GRAPH_FILES:
                if added[name] or removed[name]:
                    atomic_write(self.ws.path(name), self.files[name].serialize(format="turtle").encode())
            entry = self.ws.append_journal({
                "skill": skill, "summary": change.get("summary", ""), "source": self.default_source,
                "approved": bool(change.get("approved")), "before_hash": before_hash,
                "after_hash": self.ws.graph_hash(), "added": added, "removed": removed,
            })
            self.ws.record_hash()
            result.update({"txn": entry["n"], "graph_hash": entry["after_hash"]})
            return result

    # ------------------------------------------------------------------ ops
    def _apply_op(self, i: int, op: dict) -> None:
        kind = op.get("op")
        where = f"operation {i + 1} ({kind} {op.get('id') or op.get('claim') or ''})".rstrip()
        if kind == "create":
            self._create(where, op)
        elif kind == "update":
            self._update(where, op)
        elif kind == "delete":
            self._delete(where, op)
        elif kind == "review":
            self._review(where, op)
        else:
            raise Rejected([f"{where}: unknown op {kind!r}; use create, update, delete or review"])

    def _graph_with(self, s) -> Graph | None:
        for g in self.files.values():
            if (s, None, None) in g:
                return g
        return None

    def _union(self) -> Graph:
        u = Graph()
        for g in self.files.values():
            for t in g:
                u.add(t)
        return u

    def _type_of(self, s) -> URIRef | None:
        for g in self.files.values():
            for c in g.objects(s, RDF.type):
                if c in self.t.classes:
                    return c
        return None

    def _check_scope(self, where: str, cls: URIRef, subject) -> None:
        allowed = scopes.WRITE_SCOPE[self.skill]
        if not any(self.t.is_a(cls, name) for name in allowed):
            raise Rejected([f"{where}: {self.skill} may not write {local(cls)} records"])
        if self.skill in scopes.OUTSIDE_READERS and subject == self.ws.owner:
            raise Rejected([f"{where}: {self.skill} reads outside content and may not change the career owner's record"])
        if self.skill in scopes.OUTSIDE_READERS and any(
                (subject, COS[p], self.ws.owner) in self._union() for p in OWNER_PROPERTIES
                if p not in ("interactionOf", "questionOf")):
            raise Rejected([f"{where}: {self.skill} may not change records about the career owner"])

    def _require_existing_or_created(self, local_id: str, what: str) -> URIRef:
        iri = self.ws.iri(local_id)
        if self._graph_with(iri) is None and local_id not in getattr(self, "_created_ids", set()):
            raise Rejected([f"{what} {local_id!r} does not exist"])
        return iri

    def _create(self, where: str, op: dict) -> None:
        rid, tname = op.get("id", ""), op.get("type", "")
        if not ID_RE.match(rid):
            raise Rejected([f"{where}: id {rid!r} must be lower-case letters, digits and hyphens"])
        s = self.ws.iri(rid)
        if self._graph_with(s) is not None:
            if op.get("if_absent"):
                return
            raise Rejected([f"{where}: a record with id {rid!r} already exists; use update, or another id"])
        cls = COS[tname]
        if cls not in self.t.classes or cls in self.t.controlled_classes and tname not in ("Industry", "WorkValue",
                                                                                           "JobFunction", "SkillCategory"):
            raise Rejected([f"{where}: {tname!r} is not a record type the ontology declares"])
        self._check_scope(where, cls, s)
        target = self.files["derived.ttl"] if any(self.t.is_a(cls, n) for n in DERIVED_CLASSES) else self.files["profile.ttl"]
        target.add((s, RDF.type, cls))
        fields = dict(op.get("fields", {}))
        if any(self.t.is_a(cls, n) for n in scopes.ASK_FIRST_CLASSES):
            self.needs_approval.append(f"create {tname} {rid}")
        self._set_fields(where, s, cls, target, fields, replace=False)
        if cls == COS.Claim:
            self._ground_explicit_claim(where, s, target)
        needs_source = any(self.t.is_a(cls, n) for n in SOURCED_CLASSES) or any(k in OWNER_PROPERTIES for k in fields)
        if needs_source and (s, COS.derivedFrom, None) not in target:
            if not self.default_source:
                raise Rejected([f"{where}: name the source this record was read from (change set \"source\")"])
            target.add((s, COS.derivedFrom, self.ws.iri(self.default_source)))
        self._claims_for(where, s, cls, fields, op.get("evidence", {}))

    def _update(self, where: str, op: dict) -> None:
        s = self._require_existing_or_created(op.get("id", ""), "record")
        cls = self._type_of(s)
        if cls is None:
            raise Rejected([f"{where}: record has no CareerOS type"])
        self._check_scope(where, cls, s)
        target = self._graph_with(s)
        for key in ("remove",):
            for k, v in (op.get(key) or {}).items():
                p = self._prop_for(where, cls, k)
                vals = v if isinstance(v, list) else [v]
                for val in vals:
                    target.remove((s, p, self._value(where, p, val)))
                self.needs_approval.append(f"remove {k} from {op['id']}")
        sets = op.get("set") or {}
        for k, v in sets.items():
            p = self._prop_for(where, cls, k)
            existing = set(target.objects(s, p))
            new = {self._value(where, p, x) for x in (v if isinstance(v, list) else [v])}
            if existing and existing != new:
                self.needs_approval.append(f"overwrite {k} of {op['id']}")
        self._set_fields(where, s, cls, target, sets, replace=True)
        self._set_fields(where, s, cls, target, op.get("add") or {}, replace=False)
        self._claims_for(where, s, cls, {**(op.get("add") or {}), **sets}, op.get("evidence", {}))

    def _delete(self, where: str, op: dict) -> None:
        s = self._require_existing_or_created(op.get("id", ""), "record")
        cls = self._type_of(s)
        if cls is None:
            raise Rejected([f"{where}: record has no CareerOS type"])
        self._check_scope(where, cls, s)
        if s == self.ws.owner:
            raise Rejected([f"{where}: the career owner cannot be deleted; use `forget` to remove the whole workspace"])
        for g in self.files.values():
            for t in list(g.triples((s, None, None))) + list(g.triples((None, None, s))):
                g.remove(t)
        self.needs_approval.append(f"delete {op['id']}")

    def _review(self, where: str, op: dict) -> None:
        c = self._require_existing_or_created(op.get("claim", ""), "claim")
        if self._type_of(c) != COS.Claim:
            raise Rejected([f"{where}: {op.get('claim')} is not a claim"])
        if not any(self.t.is_a(COS.Claim, n) for n in scopes.WRITE_SCOPE[self.skill]):
            raise Rejected([f"{where}: {self.skill} may not review claims"])
        state = op.get("state")
        if state not in ("Confirmed", "Rejected", "Unreviewed"):
            raise Rejected([f"{where}: state must be Confirmed, Rejected or Unreviewed"])
        g = self._graph_with(c)
        g.set((c, COS.reviewState, COS[f"ReviewState_{state}"]))
        if state == "Confirmed":
            g.set((c, COS.confirmedOn, Literal(today().isoformat(), datatype=XSD.date)))
        else:
            g.remove((c, COS.confirmedOn, None))
        self.needs_approval.append(f"mark {op['claim']} {state}")
        if state == "Rejected":
            rec, prop = g.value(c, COS.claimAbout), g.value(c, COS.claimProperty)
            val = g.value(c, COS.claimedValue) or g.value(c, COS.claimedResource)
            if rec is not None and (rec, prop, val) in self._union():
                others = [x for x in g.subjects(COS.claimAbout, rec) if x != c
                          and g.value(x, COS.claimProperty) == prop
                          and (g.value(x, COS.claimedValue) or g.value(x, COS.claimedResource)) == val
                          and (x, COS.reviewState, COS.ReviewState_Rejected) not in g]
                if not others:
                    self.problems.append(f"{where}: rejecting the only claim for the value {val} on {self.ws.local(rec)} "
                                         f"would leave it unsupported; set the field to the accepted value in the same change set")

    # ------------------------------------------------------------------ fields
    def _is_prop(self, k: str) -> bool:
        try:
            self.t.prop(k)
            return True
        except KeyError:
            return k == "label"

    def _prop_for(self, where: str, cls: URIRef, k: str) -> URIRef:
        if k == "label":
            return RDFS.label
        try:
            p = self.t.prop(k)
        except KeyError:
            raise Rejected([f"{where}: {k!r} is not a property the ontology declares"])
        if p in self.t.derived_props:
            raise Rejected([f"{where}: {k!r} is derived by inference and is never written"])
        if p not in self.t.allowed(cls):
            raise Rejected([f"{where}: {k!r} is not allowed on a {local(cls)}"])
        return p

    def _value(self, where: str, p: URIRef, v):
        if p == RDFS.label:
            return Literal(str(v))
        if isinstance(v, dict) and "value" in v:
            v = v["value"]
        if self.t.is_object(p):
            if not isinstance(v, str):
                raise Rejected([f"{where}: {local(p)} takes a record id or a cos: value, not {v!r}"])
            if v.startswith("cos:"):
                iri = COS[v[4:]]
                if p == COS.claimProperty:
                    try:
                        return self.t.prop(v)
                    except KeyError:
                        raise Rejected([f"{where}: {v} is not a declared property"])
                if iri not in self.t.values and iri not in self.t.classes:
                    raise Rejected([f"{where}: {v} is not a declared controlled value"])
                rng = self.t.range_type(p)
                if rng is not None and rng in self.t.controlled_classes and (iri, RDF.type, rng) not in ontology_graph():
                    raise Rejected([f"{where}: {v} is not a {local(rng)}"])
                return iri
            return self._require_existing_or_created(v, f"{local(p)} target")
        rng = self.t.range_type(p)
        try:
            if rng == XSD.date:
                return Literal(datetime.date.fromisoformat(str(v)).isoformat(), datatype=XSD.date)
            if rng == XSD.dateTime:
                return Literal(str(v), datatype=XSD.dateTime)
            if rng == XSD.integer:
                if isinstance(v, bool) or int(v) != Decimal(str(v)):
                    raise ValueError
                return Literal(int(v), datatype=XSD.integer)
            if rng == XSD.decimal:
                return Literal(Decimal(str(v)), datatype=XSD.decimal)
            if rng == XSD.boolean:
                if not isinstance(v, bool):
                    raise ValueError
                return Literal(v)
            if rng == XSD.anyURI:
                return Literal(str(v), datatype=XSD.anyURI)
        except (ValueError, InvalidOperation):
            raise Rejected([f"{where}: {local(p)} needs a {local(rng)}, not {v!r}"])
        if p == COS.claimedValue:
            return self._typed_guess(v)
        if isinstance(v, (dict, list)):
            raise Rejected([f"{where}: {local(p)} takes text, not {v!r}"])
        return Literal(str(v))

    @staticmethod
    def _typed_guess(v):
        if isinstance(v, bool):
            return Literal(v)
        if isinstance(v, (int, float)):
            return Literal(Decimal(str(v)), datatype=XSD.decimal)
        s = str(v)
        if re.match(r"^\d{4}-\d{2}-\d{2}$", s):
            return Literal(s, datatype=XSD.date)
        return Literal(s)

    def _set_fields(self, where: str, s, cls, g: Graph, fields: dict, replace: bool) -> None:
        for k, v in fields.items():
            p = self._prop_for(where, cls, k)
            vals = v if isinstance(v, list) else [v]
            literals = [self._value(where, p, x) for x in vals]
            if replace:
                g.remove((s, p, None))
            for lit in literals:
                self._refuse_rejected(where, s, p, lit)
                g.add((s, p, lit))
            if p in self.t.functional and len(set(g.objects(s, p))) > 1:
                raise Rejected([f"{where}: {k} holds one value; use \"set\" to replace it"])
            for x in vals:
                if isinstance(x, dict) and x.get("precision"):
                    prec = PRECISION_OF.get(k)
                    if prec is None:
                        raise Rejected([f"{where}: {k} has no precision marker"])
                    if x["precision"] not in ("Day", "Month", "Year"):
                        raise Rejected([f"{where}: precision must be Day, Month or Year"])
                    g.set((s, COS[prec], COS[f"DatePrecision_{x['precision']}"]))

    def _refuse_rejected(self, where: str, s, p, value) -> None:
        for g in self.files.values():
            for c in g.subjects(COS.claimAbout, s):
                if (c, COS.claimProperty, p) in g and (c, COS.reviewState, COS.ReviewState_Rejected) in g:
                    stated = g.value(c, COS.claimedValue) or g.value(c, COS.claimedResource)
                    if stated == value or (isinstance(stated, Literal) and isinstance(value, Literal)
                                           and stated.toPython() == value.toPython()):
                        raise Rejected([f"{where}: the person already rejected {local(p)} = {value} for "
                                        f"{self.ws.local(s)}; it is not proposed again"])

    # ------------------------------------------------------------------ claims
    def _owner_record(self, s, cls) -> bool:
        u = self._union()
        if (s, COS.heldBy, self.ws.owner) in u or (s, COS.awardedTo, self.ws.owner) in u:
            return True
        if cls == COS.Metric:
            for holder in u.subjects(COS.hasMetric, s):
                if (holder, COS.achievedBy, self.ws.owner) in u or (holder, COS.heldBy, self.ws.owner) in u:
                    return True
        return False

    def _claims_for(self, where: str, s, cls, fields: dict, evidence: dict) -> None:
        if not self._owner_record(s, cls) and cls != COS.Metric:
            return
        if cls == COS.Metric and not self._owner_record(s, cls):
            return
        checkable = METRIC_CHECKABLE if cls == COS.Metric else CHECKABLE
        g = self._graph_with(s)
        for k in fields:
            if k not in checkable:
                continue
            p = COS[k]
            ev = evidence.get(k)
            for value in g.objects(s, p):
                if self._has_live_claim(s, p, value):
                    continue
                if not ev or not ev.get("quote"):
                    raise Rejected([f"{where}: {k} is a value an employer can check; give the words it was read "
                                    f"from in \"evidence\": {{\"{k}\": {{\"quote\": ...}}}}"])
                self._make_claim(where, s, p, value, ev)

    def _ground_explicit_claim(self, where: str, c, g: Graph) -> None:
        """A claim written directly (a competing value) must quote its source like any other."""
        quote, src = g.value(c, COS.quotedText), g.value(c, COS.derivedFrom)
        origin = g.value(c, COS.claimOrigin)
        if origin == COS.ClaimOrigin_Assistant:
            return
        if quote is None or src is None:
            raise Rejected([f"{where}: a claim must quote the words it was read from and name its source"])
        copy = self._union().value(src, COS.savedCopy)
        if copy is None:
            raise Rejected([f"{where}: the claim's source has no saved copy to check the quote against"])
        try:
            text = extract_text(self.ws.root / str(copy))
        except (OSError, UnreadableSource) as exc:
            raise Rejected([f"{where}: cannot read {copy}: {exc}"])
        if not grounded(str(quote), text):
            raise Rejected([f"{where}: the quote {str(quote)!r} is not in {copy}"])

    def _has_live_claim(self, s, p, value) -> bool:
        for g in self.files.values():
            for c in g.subjects(COS.claimAbout, s):
                if (c, COS.claimProperty, p) not in g or (c, COS.reviewState, COS.ReviewState_Rejected) in g:
                    continue
                stated = g.value(c, COS.claimedValue) or g.value(c, COS.claimedResource)
                if stated == value or (isinstance(stated, Literal) and isinstance(value, Literal)
                                       and stated.toPython() == value.toPython()):
                    return True
        return False

    def _make_claim(self, where: str, s, p, value, ev: dict) -> None:
        src_id = ev.get("source") or self.default_source
        if not src_id:
            raise Rejected([f"{where}: evidence for {local(p)} must name its source"])
        src = self._require_existing_or_created(src_id, "source")
        u = self._union()
        stype = u.value(src, COS.sourceType)
        copy = u.value(src, COS.savedCopy)
        if copy is None:
            raise Rejected([f"{where}: source {src_id} has no saved copy, so the quote for {local(p)} cannot be "
                            f"checked; save the source first (`add-source`)"])
        try:
            text = extract_text(self.ws.root / str(copy))
        except (OSError, UnreadableSource) as exc:
            raise Rejected([f"{where}: cannot read {copy} to check the quote: {exc}"])
        if not grounded(ev["quote"], text):
            raise Rejected([f"{where}: the quote for {local(p)} ({ev['quote']!r}) is not in {copy}"])
        origin = {"Conversation": "OwnStatement", "ThirdPartyPage": "ThirdParty", "Legacy": "Legacy"}.get(
            local(stype).split("_")[-1] if stype else "", "OwnDocument")
        if origin == "ThirdParty":
            self.needs_approval.append(f"use a third-party page for {local(p)} of {self.ws.local(s)}")
        base = f"claim-{self.ws.local(s)}-{local(p)}"
        cid, n = self.ws.iri(base), 1
        while self._graph_with(cid) is not None:
            n += 1
            cid = self.ws.iri(f"{base}-{n}")
        g = self.files["profile.ttl"]
        g.add((cid, RDF.type, COS.Claim))
        g.add((cid, COS.claimAbout, s))
        g.add((cid, COS.claimProperty, p))
        g.add((cid, COS.claimedResource if isinstance(value, URIRef) else COS.claimedValue, value))
        g.add((cid, COS.derivedFrom, src))
        g.add((cid, COS.quotedText, Literal(ev["quote"])))
        if ev.get("locator"):
            g.add((cid, COS.locator, Literal(ev["locator"])))
        g.add((cid, COS.claimOrigin, COS[f"ClaimOrigin_{origin}"]))
        g.add((cid, COS.reviewState, COS.ReviewState_Unreviewed))
        self.claims_made.append(self.ws.local(cid))


# ---------------------------------------------------------------------- validation
def validate(profile: Graph, derived: Graph) -> tuple[list[str], list[str]]:
    from pyshacl import validate as shacl
    data = Graph()
    for part in (profile, derived, ontology_graph()):
        for t in part:
            data.add(t)
    conforms, report, text = shacl(data, shacl_graph=shapes_graph(), inference="none",
                                   advanced=True, allow_warnings=True)
    if not isinstance(report, Graph):
        raise WorkspaceError(f"validation could not run: {text}")
    SH = URIRef("http://www.w3.org/ns/shacl#")
    violations, warnings = [], []
    for r in report.subjects(RDF.type, URIRef(str(SH) + "ValidationResult")):
        sev = report.value(r, URIRef(str(SH) + "resultSeverity"))
        focus = report.value(r, URIRef(str(SH) + "focusNode"))
        path = report.value(r, URIRef(str(SH) + "resultPath"))
        msg = str(report.value(r, URIRef(str(SH) + "resultMessage")) or "")
        line = f"{local(focus)}{' / ' + local(path) if path is not None else ''}: {msg}"
        (warnings if str(sev).endswith("Warning") else violations).append(line)
    return sorted(set(violations)), sorted(set(warnings))
