"""Synthetic sample dataset: 33 users (1 admin, 4 field workers, 20 beneficiaries, 8 family members) and their records.

Ported from the reviewed Postgres sample script (kavach_demo). Differences: reminders and the R2 object key are gone
(SMS/reminders are out of scope, storage is local), and members/nominees, consents, file metadata, claim deadlines and
agent data are added. Everything is fictional (`.invalid` emails, "Demo ..." names). The sample volunteers are meant to be
picked in the login screen, so account_status stays 'disabled' for all sample accounts: the dummy login ignores it.
Run by hand with:  uv run --project backend python -m backend.db.seed  (needs an empty database).
"""
import json
import sqlite3
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path

from backend import config, storage
from backend.db.core import connect, migrate, transaction

TYPES = ["health", "life", "accident", "crop", "livestock", "government"]
SCHEMES = {"health": "PMJAY", "life": "PMJJBY", "accident": "PMSBY", "crop": "PMFBY", "livestock": "LIVESTOCK", "government": "OTHER"}
SUM_INSURED = {"health": 500000, "life": 200000, "accident": 200000, "crop": 120000, "livestock": 50000, "government": 100000}
PREMIUM = {"health": 0, "life": 500, "accident": 100, "crop": 1500, "livestock": 800, "government": 0}
INCIDENT = {"health": "hospitalization", "life": "loss of earning member", "accident": "accident",
            "crop": "crop loss", "livestock": "livestock loss", "government": "scheme support request"}
LANGS = ["en", "te", "hi", "kn"]
STORED_DOCUMENTS = range(1, 7)  # the first six documents carry a real (generated) PDF so previews work

EXPECTED_COUNTS = {
    "users": 33, "beneficiaries": 20, "members": 46, "consents": 20, "family_access": 8, "insurance_providers": 6,
    "insurance_policies": 30, "documents": 50, "claims": 15, "claim_requirements": 60, "claim_documents": 15,
    "ai_interactions": 20, "field_worker_tasks": 10, "audit_logs": 12, "kb_chunks": 5, "agent_events": 2,
}


class SeedValidationError(AssertionError):
    pass


def _worker(beneficiary_id: int) -> int:
    return 2 + (beneficiary_id - 1) % 4


def _pdf(text: str) -> bytes:
    """A one-page PDF that says `text` (no parentheses). Enough for storage and preview tests."""
    stream = f"BT /F1 18 Tf 72 720 Td ({text}) Tj ET".encode()
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = b"%PDF-1.4\n", []
    for i, obj in enumerate(objs, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % i + obj + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1) + b"".join(b"%010d 00000 n \n" % o for o in offsets)
    return out + b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, xref)


def seed_sample(conn: sqlite3.Connection, files_dir: Path, now: datetime | None = None) -> None:
    now = now or datetime.now(UTC)
    today: date = now.date()
    ts = lambda delta: (now - delta).strftime("%Y-%m-%dT%H:%M:%SZ")
    day = lambda n: (today + timedelta(days=n)).isoformat()

    with transaction(conn):
        def names(uid: int) -> str:
            if uid == 1:
                return "Demo Administrator"
            if uid <= 5:
                return f"Demo Field Worker {uid - 1}"
            return f"Demo Beneficiary {uid - 5}" if uid <= 25 else f"Demo Family Member {uid - 25}"

        role = lambda uid: "admin" if uid == 1 else "field_worker" if uid <= 5 else "beneficiary" if uid <= 25 else "family_member"
        conn.executemany("INSERT INTO users (id, full_name, email, role) VALUES (?, ?, ?, ?)",
                         [(u, names(u), f"user{u}@example.invalid", role(u)) for u in range(1, 34)])
        conn.executemany(
            "INSERT INTO beneficiaries (id, user_id, assigned_field_worker_id, village, preferred_language) VALUES (?, ?, ?, ?, ?)",
            [(b, b + 5, _worker(b), f"Demo Village {1 + (b - 1) % 5}", LANGS[(b - 1) % 4]) for b in range(1, 21)])

        members, self_id, spouse_id = [], {}, {}
        for b in range(1, 21):
            members.append((len(members) + 1, b, names(b + 5), "self", 1960 + b))
            self_id[b] = len(members)
            members.append((len(members) + 1, b, f"Demo Spouse {b}", "spouse", 1962 + b))
            spouse_id[b] = len(members)
            if b % 3 == 0:
                members.append((len(members) + 1, b, f"Demo Child {b}", "child", 1990 + b))
        conn.executemany("INSERT INTO members (id, beneficiary_id, full_name, relation, birth_year) VALUES (?, ?, ?, ?, ?)", members)
        conn.executemany(
            "INSERT INTO consents (beneficiary_id, recorded_by, language, purposes, given_at) VALUES (?, ?, ?, ?, ?)",
            [(b, _worker(b), LANGS[(b - 1) % 4], json.dumps(["policy_records", "claim_support"]), ts(timedelta(days=30))) for b in range(1, 21)])

        def access(a: int) -> tuple:
            status = "pending" if a == 7 else "revoked" if a == 8 else "active"
            return (a, a, a + 25, "policy_summary" if a % 2 == 0 else "policies_and_documents", status, ts(timedelta(days=30)),
                    None if a == 7 else ts(timedelta(days=29)), ts(timedelta(days=1)) if a == 8 else None)
        conn.executemany("INSERT INTO family_access (id, beneficiary_id, family_user_id, access_scope, status, requested_at, granted_at, revoked_at) "
                         "VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [access(a) for a in range(1, 9)])
        conn.executemany("INSERT INTO insurance_providers (id, name, contact_email) VALUES (?, ?, ?)",
                         [(p, f"Fictional Provider {p}", f"provider{p}@example.invalid") for p in range(1, 7)])

        policies = []
        for p in range(1, 31):
            kind, b = TYPES[(p - 1) % 6], 1 + (p - 1) % 20
            reviewed = p % 4 != 0
            renewal = -5 if p % 10 == 0 else 15 if p % 3 == 0 else 120
            policies.append((
                p, b, 1 + (p - 1) % 6, self_id[b], spouse_id[b] if kind in ("life", "accident") else None, SCHEMES[kind],
                f"DEMO-POL-{p:04d}", f"Fictional {kind.title()} Policy {p}", kind, SUM_INSURED[kind], PREMIUM[kind],
                day(-400), day(renewal), "Fictional coverage summary; confirm actual terms with the insurer.",
                "Fictional exclusions; actual terms have not been verified.", f"Fictional policy {p}, page 2",
                "reviewed" if reviewed else "unreviewed", _worker(b), _worker(b) if reviewed else None,
                ts(timedelta(days=10)) if reviewed else None))
        conn.executemany(
            "INSERT INTO insurance_policies (id, beneficiary_id, provider_id, insured_member_id, nominee_member_id, scheme_code, "
            "policy_number, policy_name, policy_type, sum_insured_rupees, premium_rupees, starts_on, renewal_date, coverage_summary, "
            "exclusions_summary, source_reference, review_status, entered_by, verified_by, verified_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", policies)

        owner = {p[0]: p[1] for p in policies}
        documents = []
        for d in range(1, 51):
            p = 1 + (d - 1) % 30
            kind = "policy_copy" if d <= 30 else "supporting_record"
            stored = storage.store(files_dir, _pdf(f"Fictional document {d}")) if d in STORED_DOCUMENTS else None
            documents.append((d, owner[p], p, _worker(owner[p]), kind, f"fictional-document-{d}.pdf",
                              "stored" if stored else "metadata_only",
                              stored.sha256 if stored else None, stored.size_bytes if stored else None, stored.mime_type if stored else None))
        conn.executemany("INSERT INTO documents (id, beneficiary_id, policy_id, uploaded_by, document_type, filename, storage_status, "
                         "sha256, size_bytes, mime_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", documents)

        claims = []
        for p in range(1, 16):
            kind, incident = TYPES[(p - 1) % 6], today - timedelta(days=p + 1)
            status = "ready_for_review" if p == 3 else ["draft", "collecting", "needs_follow_up"][(p - 1) % 3]
            deadline = (datetime.combine(incident, time(6, 40), UTC) + timedelta(hours=72)).strftime("%Y-%m-%dT%H:%M:%SZ") if kind == "crop" else None
            claims.append((p, owner[p], p, INCIDENT[kind], incident.isoformat(), deadline, status))
        conn.executemany("INSERT INTO claims (id, beneficiary_id, policy_id, incident_type, incident_date, intimation_deadline_at, "
                         "preparation_status) VALUES (?, ?, ?, ?, ?, ?, ?)", claims)

        conn.executemany(
            "INSERT INTO claim_requirements (id, policy_id, document_type, description, source_reference, verification_status) "
            "VALUES (?, ?, ?, ?, ?, 'unverified')",
            [((p - 1) * 2 + n, p, "policy_copy" if n == 1 else "supporting_record",
              "Fictional example: policy copy." if n == 1 else "Fictional example: supporting incident record.",
              f"Fictional checklist for policy {p}; not authoritative") for p in range(1, 31) for n in (1, 2)])

        links = [(c, (c - 1) * 2 + 1, c, c, owner[c]) for c in range(1, 16) if c != 2] + [(3, 6, 33, 3, owner[3])]
        conn.executemany("INSERT INTO claim_documents (claim_id, requirement_id, document_id, policy_id, beneficiary_id, review_status) "
                         "VALUES (?, ?, ?, ?, ?, 'needs_review')", sorted(links))

        conn.executemany(
            "INSERT INTO ai_interactions (id, user_id, beneficiary_id, policy_id, question, response, source_reference, needs_human_review) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, 1)",
            [(p, owner[p] + 5, owner[p], p,
              "When is my renewal?" if p % 2 == 0 else "What does my policy say?",
              "Please review the recorded renewal date with your field worker." if p % 2 == 0
              else "This is a fictional policy summary. Verify coverage and exclusions with the insurer.",
              f"Fictional policy {p}, page 2") for p in range(1, 21)])

        conn.executemany(
            "INSERT INTO field_worker_tasks (id, beneficiary_id, assigned_to, title, status, due_on) VALUES (?, ?, ?, ?, ?, ?)",
            [(b, b, _worker(b), "Review renewal information" if b % 2 == 0 else "Follow up on missing claim documents",
              ["open", "in_progress", "completed"][(b - 1) % 3], day(b)) for b in range(1, 11)])

        events = [(e, 33 if e == 12 else _worker(owner[8 if e == 12 else e]), "view_policy", "insurance_policy",
                   8 if e == 12 else e, "denied" if e == 12 else "success", ts(timedelta(minutes=13 - e))) for e in range(1, 13)]
        conn.executemany("INSERT INTO audit_logs (id, actor_user_id, action, resource_type, resource_id, outcome, occurred_at) "
                         "VALUES (?, ?, ?, ?, ?, ?, ?)", events)

        conn.executemany("INSERT INTO kb_chunks (source, lang, body) VALUES ('sample-catalogue', ?, ?)", [
            ("en", "Crop insurance (PMFBY) covers drought, flood, hailstorm and pests or disease. It excludes theft and war."),
            ("en", "Health cover (Ayushman Bharat PM-JAY) covers inpatient hospitalisation and cashless care at listed hospitals. It excludes OPD-only visits."),
            ("en", "Buffalo or livestock cover pays for death from illness or accident and needs the ear tag. It excludes sale or theft."),
            ("en", "Life cover (PMJJBY) and accident cover (PMSBY) are bank-linked annual covers. The bank branch or a Trust volunteer confirms status."),
            ("te", "వర్షం, వరద, కరువు వల్ల పంట నష్టం పంట బీమాలో వర్తిస్తుంది"),
        ])
        conn.executemany("INSERT INTO agent_events (beneficiary_id, kind, payload) VALUES (?, ?, ?)", [
            (1, "turn", json.dumps({"lang": "te", "tools": ["set_emotion", "show_ui"], "latency_ms": 820})),
            (None, "guard_trip", json.dumps({"why": "digits"})),
        ])


def validate_sample(conn: sqlite3.Connection, files_dir: Path) -> None:
    """Raise SeedValidationError unless the database holds exactly the sample dataset in a consistent state."""
    one = lambda sql: conn.execute(sql).fetchone()[0]
    for table, expected in EXPECTED_COUNTS.items():
        actual = one(f"SELECT count(*) FROM {table}")  # table names come from the constant above
        if actual != expected:
            raise SeedValidationError(f"{table}: expected {expected} rows, got {actual}")
    roles = dict(conn.execute("SELECT role, count(*) FROM users GROUP BY role").fetchall())
    if roles != {"admin": 1, "field_worker": 4, "beneficiary": 20, "family_member": 8}:
        raise SeedValidationError(f"unexpected user roles: {roles}")
    if conn.execute("PRAGMA foreign_key_check").fetchall():
        raise SeedValidationError("foreign key violations")
    checks = {
        "claim document type does not match its requirement": "SELECT 1 FROM claim_documents cd JOIN documents d ON d.id = cd.document_id "
            "JOIN claim_requirements r ON r.id = cd.requirement_id WHERE d.document_type <> r.document_type",
        "beneficiary or worker has the wrong role": "SELECT 1 FROM beneficiaries b JOIN users a ON a.id = b.user_id JOIN users w ON w.id = "
            "b.assigned_field_worker_id WHERE a.role <> 'beneficiary' OR w.role <> 'field_worker'",
        "family access points at a non-family user": "SELECT 1 FROM family_access f JOIN users u ON u.id = f.family_user_id WHERE u.role <> 'family_member'",
        "life/accident policy without a nominee": "SELECT 1 FROM insurance_policies WHERE policy_type IN ('life', 'accident') AND nominee_member_id IS NULL",
        "claim 2 must have no documents": "SELECT 1 FROM claim_documents WHERE claim_id = 2",
    }
    for message, sql in checks.items():
        if conn.execute(sql).fetchone():
            raise SeedValidationError(message)
    if one("SELECT count(*) FROM claim_documents WHERE claim_id = 3") != 2:
        raise SeedValidationError("claim 3 must have two documents")
    if not one("SELECT count(*) FROM family_access WHERE beneficiary_id = 8 AND status = 'revoked'"):
        raise SeedValidationError("beneficiary 8 must have a revoked family access")
    for row in conn.execute("SELECT sha256, size_bytes FROM documents WHERE storage_status = 'stored'"):
        if len(storage.read(files_dir, row["sha256"])) != row["size_bytes"]:
            raise SeedValidationError("a stored document is missing or has the wrong size on disk")


if __name__ == "__main__":
    config.db_path().parent.mkdir(parents=True, exist_ok=True)
    connection = connect(config.db_path())
    migrate(connection)
    seed_sample(connection, config.files_dir())
    validate_sample(connection, config.files_dir())
    print(f"sample dataset loaded and validated: {config.db_path()}")
