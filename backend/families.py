"""Volunteer-facing family API: the beneficiaries table (totals, filters, sort, paging), one family's record, and the edits.

Reads live here; every write is a plain function in backend/ops.py (the agent tools call the same ones), and the routes below
are thin wrappers. The list is filtered to the signed-in volunteer; every {beneficiary_id} route depends on
`scoped_beneficiary` (another volunteer's family is a 404 plus a 'denied' audit row).
"""
import sqlite3
from contextlib import contextmanager
from datetime import date
from typing import Annotated, Literal

from backend import ops
from backend.auth import CurrentVolunteer, Db, ScopedBeneficiary
from backend.domain import REASONS, RENEWAL_WINDOW_DAYS, now_iso, policy_status, today  # noqa: F401  (re-exported for callers and tests)
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, model_validator

router = APIRouter(prefix="/api/families", tags=["families"])

_STATUS_ORDER = {"lapsed": 0, "renewal_due": 1, "active": 2}
Language = Literal["en", "te", "hi", "kn", "ta"]
PolicyType = Literal["health", "life", "accident", "crop", "livestock", "government"]
ReasonFilter = Literal["needs_action", "none", "deadline_running", "lapsed", "renewal_due", "visit_task", "unreviewed"]
SortKey = Literal["priority", "name", "village", "policies", "next_renewal"]


@contextmanager
def http_errors():
    """Turn an ops.OpError into the matching HTTP error."""
    try:
        yield
    except ops.OpError as exc:
        raise HTTPException(exc.status, exc.code) from exc


# ---- list ------------------------------------------------------------------------------------------------------------


def family_summaries(db: sqlite3.Connection, volunteer_id: int, on: date | None = None, only: int | None = None) -> list[dict]:
    """One row per family assigned to the volunteer: what the table shows, and why the family needs action (most urgent first)."""
    on = on or today()
    narrow = " AND id = ?" if only else ""
    mine = f"(SELECT id FROM beneficiaries WHERE assigned_field_worker_id = ?{narrow})"
    args = (volunteer_id, only) if only else (volunteer_id,)
    families = db.execute(
        "SELECT b.id, u.full_name AS name, b.village, b.preferred_language AS language FROM beneficiaries b "
        "JOIN users u ON u.id = b.user_id WHERE b.assigned_field_worker_id = ?" + narrow.replace("id", "b.id") + " ORDER BY b.id", args).fetchall()
    counts = {f["id"]: dict.fromkeys(REASONS, 0) for f in families}
    types: dict[int, set[str]] = {f["id"]: set() for f in families}
    policy_total = dict.fromkeys(counts, 0)
    renewals: dict[int, list[str]] = {f["id"]: [] for f in families}

    for p in db.execute(f"SELECT beneficiary_id AS b, policy_type, renewal_date, review_status FROM insurance_policies WHERE beneficiary_id IN {mine}", args):
        policy_total[p["b"]] += 1
        types[p["b"]].add(p["policy_type"])
        status = policy_status(p["renewal_date"], on)
        if status != "active":
            counts[p["b"]][status] += 1
        if status != "lapsed":
            renewals[p["b"]].append(p["renewal_date"])
        if p["review_status"] == "unreviewed":
            counts[p["b"]]["unreviewed"] += 1
    for t in db.execute(f"SELECT beneficiary_id AS b FROM field_worker_tasks WHERE beneficiary_id IN {mine} AND status <> 'completed'", args):
        counts[t["b"]]["visit_task"] += 1
    for c in db.execute(f"SELECT beneficiary_id AS b FROM claims WHERE beneficiary_id IN {mine} AND intimation_deadline_at > ?", (*args, now_iso())):
        counts[c["b"]]["deadline_running"] += 1

    out = []
    for f in families:
        reasons = [{"code": code, "count": n} for code in REASONS if (n := counts[f["id"]][code])]
        out.append({**dict(f), "policies": policy_total[f["id"]], "policy_types": sorted(types[f["id"]]),
                    "next_renewal": min(renewals[f["id"]], default=None), "reasons": reasons, "needs_action": bool(reasons)})
    return out


def _totals(rows: list[dict]) -> dict:
    count = lambda code: sum(r["count"] for f in rows for r in f["reasons"] if r["code"] == code)
    return {"beneficiaries": len(rows), "needing_action": sum(f["needs_action"] for f in rows),
            "lapsed_policies": count("lapsed"), "renewals_due": count("renewal_due")}


def _matches(f: dict, q: str, reason: str | None, village: str | None, language: str | None, policy_type: str | None) -> bool:
    if q and q not in f"{f['name']} {f['village']}".lower():
        return False
    if reason == "needs_action" and not f["needs_action"] or reason == "none" and f["needs_action"]:
        return False
    if reason in REASONS and not any(r["code"] == reason for r in f["reasons"]):
        return False
    return not (village and f["village"] != village or language and f["language"] != language or policy_type and policy_type not in f["policy_types"])


def _sorted(rows: list[dict], key: str, descending: bool) -> list[dict]:
    rank = {code: i for i, code in enumerate(REASONS)}
    by = {
        "priority": lambda f: (not f["needs_action"], rank[f["reasons"][0]["code"]] if f["reasons"] else 0, -len(f["reasons"]), f["id"]),
        "name": lambda f: (f["name"].lower(), f["id"]), "village": lambda f: (f["village"].lower(), f["name"].lower()),
        "policies": lambda f: (f["policies"], f["name"].lower()), "next_renewal": lambda f: (f["next_renewal"] or "", f["id"]),
    }[key]
    if key == "next_renewal":  # families with no upcoming renewal go last in either direction
        dated = sorted((f for f in rows if f["next_renewal"]), key=by, reverse=descending)
        return dated + [f for f in rows if not f["next_renewal"]]
    return sorted(rows, key=by, reverse=descending)


@router.get("")
def list_families(volunteer: CurrentVolunteer, db: Db, q: Annotated[str, Query(max_length=80)] = "", reason: ReasonFilter | None = None,
                  village: Annotated[str | None, Query(max_length=80)] = None, language: Language | None = None,
                  policy_type: PolicyType | None = None, sort: SortKey = "priority", descending: bool = False,
                  limit: Annotated[int, Query(ge=1, le=200)] = 25, offset: Annotated[int, Query(ge=0)] = 0):
    """Totals and filter choices cover ALL of the volunteer's families; `families` is the filtered, sorted page."""
    rows = family_summaries(db, volunteer["id"])
    facets = {"villages": sorted({f["village"] for f in rows}), "languages": sorted({f["language"] for f in rows}),
              "policy_types": sorted({t for f in rows for t in f["policy_types"]})}
    shown = _sorted([f for f in rows if _matches(f, q.strip().lower(), reason, village, language, policy_type)], sort, descending)
    return {"totals": _totals(rows), "facets": facets, "matching": len(shown), "limit": limit, "offset": offset, "families": shown[offset:offset + limit]}


# ---- detail ----------------------------------------------------------------------------------------------------------


@router.get("/{beneficiary_id}")
def family_detail(family: ScopedBeneficiary, db: Db):
    bid, on = family["id"], today()
    head = db.execute("SELECT u.full_name AS name FROM users u WHERE u.id = ?", (family["user_id"],)).fetchone()
    members = [dict(r) for r in db.execute(
        "SELECT id, full_name AS name, relation, birth_year FROM members WHERE beneficiary_id = ? ORDER BY id", (bid,))]
    policies = []
    for r in db.execute(
        "SELECT p.id, p.policy_number, p.policy_name AS name, p.policy_type AS type, p.scheme_code, p.sum_insured_rupees, "
        "p.premium_rupees, p.starts_on, p.renewal_date, p.insured_member_id, p.nominee_member_id, p.coverage_summary, "
        "p.exclusions_summary, p.source_reference, p.review_status, p.verified_at, p.entered_by, v.full_name AS verified_by, "
        "e.full_name AS entered_by_name, pr.name AS provider FROM insurance_policies p "
        "JOIN insurance_providers pr ON pr.id = p.provider_id JOIN users e ON e.id = p.entered_by "
        "LEFT JOIN users v ON v.id = p.verified_by WHERE p.beneficiary_id = ?", (bid,)):
        policies.append({**dict(r), "status": policy_status(r["renewal_date"], on)})
    policies.sort(key=lambda p: (_STATUS_ORDER[p["status"]], p["renewal_date"], p["id"]))
    documents = [dict(r) | {"stored": r["storage_status"] == "stored"} for r in db.execute(
        "SELECT id, policy_id, document_type, filename, storage_status, mime_type, size_bytes, created_at "
        "FROM documents WHERE beneficiary_id = ? ORDER BY policy_id, id", (bid,))]
    tasks = [dict(r) for r in db.execute(
        "SELECT id, title, status, due_on FROM field_worker_tasks WHERE beneficiary_id = ? ORDER BY due_on, id", (bid,))]
    claims = [dict(r) for r in db.execute(
        "SELECT id, policy_id, incident_type, incident_date, intimation_deadline_at AS deadline_at, preparation_status AS status "
        "FROM claims WHERE beneficiary_id = ? ORDER BY incident_date DESC", (bid,))]
    consent = db.execute("SELECT given_at, language FROM consents WHERE beneficiary_id = ? ORDER BY id DESC LIMIT 1", (bid,)).fetchone()
    reasons = family_summaries(db, family["assigned_field_worker_id"], on, only=bid)[0]["reasons"]
    return {"id": bid, "name": head["name"], "village": family["village"], "language": family["preferred_language"], "reasons": reasons,
            "members": members, "policies": policies, "documents": documents, "tasks": tasks, "claims": claims,
            "consent": dict(consent) if consent else None}


# ---- edits: thin wrappers over backend/ops.py ------------------------------------------------------------------------


class Edit(BaseModel):
    """Edits name exactly the fields they change; unknown fields are refused and at least one field is required."""
    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="after")
    def _not_empty(self):
        if not self.model_fields_set:
            raise ValueError("no fields to change")
        return self

    def changes(self) -> dict:
        return {k: (v.isoformat() if isinstance(v, date) else v) for k, v in self.model_dump(include=self.model_fields_set).items()}


Name = Annotated[str, Field(min_length=1, max_length=120)]
Year = Annotated[int, Field(ge=1900, le=2100)]
Rupees = Annotated[int, Field(ge=0, le=100_000_000)]


class FamilyEdit(Edit):
    village: Annotated[str, Field(min_length=1, max_length=80)] = ""
    preferred_language: Language = "te"


class MemberNew(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: Name
    relation: Literal["spouse", "child", "parent", "other"]
    birth_year: Year | None = None


class MemberEdit(Edit):
    full_name: Name = ""
    birth_year: Year | None = None


class PolicyEdit(Edit):
    nominee_member_id: int | None = None
    renewal_date: date = date.min
    sum_insured_rupees: Rupees = 0
    premium_rupees: Rupees | None = None


class TaskEdit(Edit):
    status: Literal["open", "in_progress", "completed"] = "open"


@router.patch("/{beneficiary_id}")
def edit_family(edit: FamilyEdit, family: ScopedBeneficiary, volunteer: CurrentVolunteer, db: Db):
    with http_errors():
        return {"changed": sorted(ops.edit_family(db, volunteer["id"], family["id"], edit.changes()))}


@router.post("/{beneficiary_id}/members", status_code=201)
def add_member(member: MemberNew, family: ScopedBeneficiary, volunteer: CurrentVolunteer, db: Db):
    with http_errors():
        return {"id": ops.add_member(db, volunteer["id"], family["id"], member.full_name, member.relation, member.birth_year)}


@router.patch("/{beneficiary_id}/members/{member_id}")
def edit_member(member_id: int, edit: MemberEdit, family: ScopedBeneficiary, volunteer: CurrentVolunteer, db: Db):
    with http_errors():
        return {"changed": sorted(ops.edit_member(db, volunteer["id"], family["id"], member_id, edit.changes()))}


@router.patch("/{beneficiary_id}/policies/{policy_id}")
def edit_policy(policy_id: int, edit: PolicyEdit, family: ScopedBeneficiary, volunteer: CurrentVolunteer, db: Db):
    with http_errors():
        return {"changed": sorted(ops.edit_policy(db, volunteer["id"], family["id"], policy_id, edit.changes())), "review_status": "unreviewed"}


@router.post("/{beneficiary_id}/policies/{policy_id}/verify")
def verify_policy(policy_id: int, family: ScopedBeneficiary, volunteer: CurrentVolunteer, db: Db):
    with http_errors():
        return ops.verify_policy(db, volunteer["id"], family["id"], policy_id)


@router.patch("/{beneficiary_id}/tasks/{task_id}")
def edit_task(task_id: int, edit: TaskEdit, family: ScopedBeneficiary, volunteer: CurrentVolunteer, db: Db):
    with http_errors():
        return {"changed": sorted(ops.set_task_status(db, volunteer["id"], family["id"], task_id, edit.status))}
