"""Record changes as plain functions: validate, write, audit. The HTTP routes and the agent tools call these same functions,
so the two sides can never differ. Each function checks that `actor_id` is the volunteer assigned to `beneficiary_id`
(another volunteer's family is `not_found`, plus a 'denied' audit row), so scoping does not depend on the caller.

Errors are `OpError(code, status)`; routes turn them into HTTP errors, the agent into a tool error. `via` marks who acted
('agent' for the voice/chat layer) and is written into the audit detail.
"""
import sqlite3
from pathlib import Path

from backend import storage
from backend.db.core import audit, transaction
from backend.domain import now_iso

FAMILY_FIELDS = {"village", "preferred_language"}
MEMBER_FIELDS = {"full_name", "birth_year"}
POLICY_FIELDS = {"nominee_member_id", "renewal_date", "sum_insured_rupees", "premium_rupees"}
NEW_MEMBER_RELATIONS = ("spouse", "child", "parent", "other")
DOCUMENT_TYPES = ("policy_copy", "supporting_record", "other")


class OpError(Exception):
    def __init__(self, code: str, status: int = 422):
        super().__init__(code)
        self.code, self.status = code, status


def _detail(via: str | None, **rest) -> dict | None:
    detail = {**rest, **({"via": via} if via else {})}
    return detail or None


def beneficiary(db: sqlite3.Connection, actor_id: int, beneficiary_id: int) -> sqlite3.Row:
    row = db.execute("SELECT * FROM beneficiaries WHERE id = ? AND assigned_field_worker_id = ?", (beneficiary_id, actor_id)).fetchone()
    if row is None:
        if db.execute("SELECT 1 FROM beneficiaries WHERE id = ?", (beneficiary_id,)).fetchone():
            audit(db, actor_id, "view_family", "beneficiary", beneficiary_id, "denied")
        raise OpError("not_found", 404)
    return row


def _owned(db: sqlite3.Connection, table: str, row_id: int, beneficiary_id: int) -> sqlite3.Row:
    row = db.execute(f"SELECT * FROM {table} WHERE id = ? AND beneficiary_id = ?", (row_id, beneficiary_id)).fetchone()  # table: fixed by the callers below
    if row is None:
        raise OpError("not_found", 404)
    return row


def _update(db: sqlite3.Connection, table: str, row: sqlite3.Row, changes: dict, allowed: set[str], extra: dict | None = None) -> dict:
    """UPDATE `table` for `changes` (keys must be in `allowed`) plus `extra`; returns {field: [old, new]} for what actually changed."""
    if not changes or not set(changes) <= allowed:
        raise OpError("invalid_values")
    diff = {k: [row[k], v] for k, v in changes.items() if row[k] != v}
    sets = {**changes, **(extra or {})}
    try:
        db.execute(f"UPDATE {table} SET {', '.join(f'{k} = ?' for k in sets)} WHERE id = ?", (*sets.values(), row["id"]))
    except sqlite3.IntegrityError as exc:
        raise OpError("invalid_values") from exc
    return diff


def edit_family(db: sqlite3.Connection, actor_id: int, beneficiary_id: int, changes: dict, *, via: str | None = None) -> dict:
    row = beneficiary(db, actor_id, beneficiary_id)
    if "village" in changes:
        village = str(changes["village"]).strip()
        if not 1 <= len(village) <= 80:
            raise OpError("invalid_values")
        changes = {**changes, "village": village}
    with transaction(db):
        diff = _update(db, "beneficiaries", row, changes, FAMILY_FIELDS)
        audit(db, actor_id, "edit_family", "beneficiary", beneficiary_id, detail=_detail(via, changed=diff))
    return diff


def add_member(db: sqlite3.Connection, actor_id: int, beneficiary_id: int, full_name: str, relation: str,
               birth_year: int | None = None, *, via: str | None = None) -> int:
    beneficiary(db, actor_id, beneficiary_id)
    if relation not in NEW_MEMBER_RELATIONS:
        raise OpError("invalid_values")
    try:
        with transaction(db):
            cur = db.execute("INSERT INTO members (beneficiary_id, full_name, relation, birth_year) VALUES (?, ?, ?, ?)",
                             (beneficiary_id, full_name.strip(), relation, birth_year))
            audit(db, actor_id, "add_member", "member", cur.lastrowid, detail=_detail(via, beneficiary_id=beneficiary_id))
    except sqlite3.IntegrityError as exc:
        raise OpError("invalid_values") from exc
    return cur.lastrowid


def edit_member(db: sqlite3.Connection, actor_id: int, beneficiary_id: int, member_id: int, changes: dict, *, via: str | None = None) -> dict:
    beneficiary(db, actor_id, beneficiary_id)
    row = _owned(db, "members", member_id, beneficiary_id)
    with transaction(db):
        diff = _update(db, "members", row, changes, MEMBER_FIELDS)
        audit(db, actor_id, "edit_member", "member", member_id, detail=_detail(via, changed=diff))
    return diff


def edit_policy(db: sqlite3.Connection, actor_id: int, beneficiary_id: int, policy_id: int, changes: dict, *, via: str | None = None) -> dict:
    """Edit a policy. It becomes `unreviewed` again (someone must verify the corrected record) and `entered_by` is the editor."""
    beneficiary(db, actor_id, beneficiary_id)
    row = _owned(db, "insurance_policies", policy_id, beneficiary_id)
    if changes.get("nominee_member_id") is not None:
        _owned(db, "members", changes["nominee_member_id"], beneficiary_id)  # the nominee must be a member of this family
    with transaction(db):
        diff = _update(db, "insurance_policies", row, changes, POLICY_FIELDS,
                       {"review_status": "unreviewed", "verified_by": None, "verified_at": None, "entered_by": actor_id})
        audit(db, actor_id, "edit_policy", "policy", policy_id, detail=_detail(via, changed=diff))
    return diff


def verify_policy(db: sqlite3.Connection, actor_id: int, beneficiary_id: int, policy_id: int, *, via: str | None = None) -> dict:
    beneficiary(db, actor_id, beneficiary_id)
    _owned(db, "insurance_policies", policy_id, beneficiary_id)
    with transaction(db):
        db.execute("UPDATE insurance_policies SET review_status = 'reviewed', verified_by = ?, verified_at = ? WHERE id = ?",
                   (actor_id, now_iso(), policy_id))
        audit(db, actor_id, "verify_policy", "policy", policy_id, detail=_detail(via))
    name = db.execute("SELECT full_name FROM users WHERE id = ?", (actor_id,)).fetchone()[0]
    return {"review_status": "reviewed", "verified_by": name}


def set_task_status(db: sqlite3.Connection, actor_id: int, beneficiary_id: int, task_id: int, status: str, *, via: str | None = None) -> dict:
    beneficiary(db, actor_id, beneficiary_id)
    row = _owned(db, "field_worker_tasks", task_id, beneficiary_id)
    with transaction(db):
        diff = _update(db, "field_worker_tasks", row, {"status": status}, {"status"})
        audit(db, actor_id, "edit_task", "task", task_id, detail=_detail(via, changed=diff))
    return diff


# ---- documents -------------------------------------------------------------------------------------------------------


def _store(files_dir: Path, data: bytes) -> storage.StoredFile:
    try:
        return storage.store(files_dir, data)
    except storage.StorageError as exc:
        unsupported = "accepted" in str(exc)
        raise OpError("unsupported_type" if unsupported else "empty_file", 415 if unsupported else 400) from exc


def add_document(db: sqlite3.Connection, files_dir: Path, actor_id: int, beneficiary_id: int, policy_id: int,
                 document_type: str, filename: str, data: bytes, *, via: str | None = None) -> dict:
    beneficiary(db, actor_id, beneficiary_id)
    if document_type not in DOCUMENT_TYPES:
        raise OpError("invalid_values")
    _owned(db, "insurance_policies", policy_id, beneficiary_id)
    stored = _store(files_dir, data)
    with transaction(db):
        cur = db.execute(
            "INSERT INTO documents (beneficiary_id, policy_id, uploaded_by, document_type, filename, storage_status, sha256, size_bytes, mime_type) "
            "VALUES (?, ?, ?, ?, ?, 'stored', ?, ?, ?)",
            (beneficiary_id, policy_id, actor_id, document_type, storage.safe_filename(filename), stored.sha256, stored.size_bytes, stored.mime_type))
        audit(db, actor_id, "upload_document", "document", cur.lastrowid, detail=_detail(via, policy_id=policy_id, sha256=stored.sha256))
    return {"id": cur.lastrowid, "policy_id": policy_id, "mime_type": stored.mime_type, "size_bytes": stored.size_bytes}


def attach_file(db: sqlite3.Connection, files_dir: Path, actor_id: int, beneficiary_id: int, document_id: int, data: bytes,
                *, via: str | None = None) -> dict:
    """Attach (or replace) the file of an existing document record."""
    beneficiary(db, actor_id, beneficiary_id)
    row = _owned(db, "documents", document_id, beneficiary_id)
    stored = _store(files_dir, data)
    with transaction(db):
        db.execute("UPDATE documents SET storage_status = 'stored', sha256 = ?, size_bytes = ?, mime_type = ?, uploaded_by = ? WHERE id = ?",
                   (stored.sha256, stored.size_bytes, stored.mime_type, actor_id, document_id))
        audit(db, actor_id, "attach_document", "document", document_id, detail=_detail(via, sha256=stored.sha256))
    return {"id": document_id, "policy_id": row["policy_id"], "mime_type": stored.mime_type, "size_bytes": stored.size_bytes}


def read_document(db: sqlite3.Connection, files_dir: Path, actor_id: int, beneficiary_id: int, document_id: int, *, via: str | None = None) -> tuple[bytes, sqlite3.Row]:
    beneficiary(db, actor_id, beneficiary_id)
    row = _owned(db, "documents", document_id, beneficiary_id)
    if row["storage_status"] != "stored":
        raise OpError("no_file", 404)
    try:
        data = storage.read(files_dir, row["sha256"])
    except FileNotFoundError as exc:
        raise OpError("file_missing", 404) from exc
    audit(db, actor_id, "view_document", "document", document_id, detail=_detail(via))
    return data, row
