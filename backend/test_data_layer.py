"""Local data layer: schema, sample seed, file store, config, dummy sign-in and per-volunteer scoping."""
import hashlib
import sqlite3
from pathlib import Path

import pytest
from backend import auth, config, storage
from backend.db import seed
from backend.db.core import connect, init_db, migrate, open_db
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient

# ---- fixtures ------------------------------------------------------------------------------------------------------


@pytest.fixture
def db():
    init_db()
    conn = open_db()
    yield conn
    conn.close()


@pytest.fixture
def client():
    auth._login_hits.clear()
    probe = APIRouter()

    @probe.get("/probe/{beneficiary_id}")
    def probe_family(family: auth.ScopedBeneficiary):
        return {"id": family["id"]}

    app = FastAPI()
    app.include_router(auth.router)
    app.include_router(probe)
    return TestClient(app)


def fresh() -> sqlite3.Connection:
    conn = connect(":memory:")
    migrate(conn)
    return conn


# ---- schema and migrations -----------------------------------------------------------------------------------------


def test_migrate_is_idempotent():
    conn = connect(":memory:")
    assert migrate(conn) == ["0001_init"]
    assert migrate(conn) == []
    assert conn.execute("SELECT count(*) FROM schema_version").fetchone()[0] == 1


def test_foreign_keys_are_enforced():
    with pytest.raises(sqlite3.IntegrityError):
        fresh().execute("INSERT INTO beneficiaries (id, user_id, assigned_field_worker_id, village, preferred_language) "
                        "VALUES (1, 99, 98, 'v', 'en')")


def test_every_foreign_key_has_a_covering_index():
    conn = fresh()
    tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")
              if not r[0].startswith(("sqlite_", "kb_chunks_fts"))]
    uncovered = []
    for table in tables:
        fks: dict[int, set[str]] = {}
        for row in conn.execute(f"PRAGMA foreign_key_list({table})"):
            fks.setdefault(row["id"], set()).add(row["from"])
        indexes = [[c["name"] for c in conn.execute(f"PRAGMA index_info({ix['name']})").fetchall()]
                   for ix in conn.execute(f"PRAGMA index_list({table})")]
        for cols in fks.values():
            if not any(set(ix[:len(cols)]) == cols for ix in indexes):
                uncovered.append((table, sorted(cols)))
    assert uncovered == []


def test_composite_keys_block_a_document_on_another_familys_policy(db):
    # policy 1 belongs to beneficiary 1; pointing a document at it from beneficiary 2 must fail
    with pytest.raises(sqlite3.IntegrityError):
        db.execute("INSERT INTO documents (beneficiary_id, policy_id, uploaded_by, document_type, filename, storage_status) "
                   "VALUES (2, 1, 3, 'policy_copy', 'x.pdf', 'metadata_only')")


def test_a_stored_document_needs_its_hash(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.execute("INSERT INTO documents (beneficiary_id, policy_id, uploaded_by, document_type, filename, storage_status) "
                   "VALUES (1, 1, 2, 'policy_copy', 'x.pdf', 'stored')")


def test_audit_detail_must_be_json(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.execute("INSERT INTO audit_logs (actor_user_id, action, resource_type, resource_id, outcome, detail) "
                   "VALUES (2, 'edit', 'policy', 1, 'success', 'not json')")


# ---- sample dataset -----------------------------------------------------------------------------------------------


def test_sample_dataset_loads_and_validates(db):
    seed.validate_sample(db, config.files_dir())


def test_all_33_sample_users_exist_and_volunteers_have_five_families_each(db):
    assert db.execute("SELECT count(*) FROM users").fetchone()[0] == 33
    per_worker = db.execute("SELECT count(*) FROM beneficiaries GROUP BY assigned_field_worker_id").fetchall()
    assert [r[0] for r in per_worker] == [5, 5, 5, 5]


def test_stored_sample_documents_are_real_pdfs_on_disk(db):
    rows = db.execute("SELECT sha256, mime_type FROM documents WHERE storage_status = 'stored'").fetchall()
    assert len(rows) == len(seed.STORED_DOCUMENTS)
    for row in rows:
        data = storage.read(config.files_dir(), row["sha256"])
        assert data.startswith(b"%PDF-") and hashlib.sha256(data).hexdigest() == row["sha256"]
        assert row["mime_type"] == "application/pdf"


def test_sample_seed_can_be_switched_off(monkeypatch):
    monkeypatch.setenv("SURAKSHA_SEED_SAMPLE", "0")
    init_db()
    assert open_db().execute("SELECT count(*) FROM users").fetchone()[0] == 0


def test_agent_search_matches_telugu_and_english_and_follows_deletes(db):
    def hits(term: str) -> int:
        return len(db.execute("SELECT rowid FROM kb_chunks_fts WHERE kb_chunks_fts MATCH ?", (f'"{term}"',)).fetchall())

    assert hits("drought") == 1
    assert hits("బీమా") >= 1 and hits("నష్టం") == 1
    db.execute("DELETE FROM kb_chunks WHERE body LIKE '%drought%'")
    assert hits("drought") == 0


# ---- file store ---------------------------------------------------------------------------------------------------

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 16


def test_store_hashes_and_dedupes(tmp_path):
    pdf = seed._pdf("hello")
    first, second = storage.store(tmp_path, pdf), storage.store(tmp_path, pdf)
    assert first == second and first.sha256 == hashlib.sha256(pdf).hexdigest()
    assert first.mime_type == "application/pdf" and first.size_bytes == len(pdf)
    assert [p for p in tmp_path.rglob("*") if p.is_file()] == [storage.path_for(tmp_path, first.sha256)]
    assert storage.read(tmp_path, first.sha256) == pdf


@pytest.mark.parametrize(("data", "mime"), [(PNG, "image/png"), (JPEG, "image/jpeg")])
def test_store_accepts_images(tmp_path, data, mime):
    assert storage.store(tmp_path, data).mime_type == mime


@pytest.mark.parametrize("data", [b"", b"just text named .pdf", b"GIF89a" + b"\x00" * 8, b"%PDF-" + b"0" * storage.MAX_BYTES],
                         ids=["empty", "fake-pdf", "gif", "oversize"])
def test_store_refuses_and_writes_nothing(tmp_path, data):
    with pytest.raises(storage.StorageError):
        storage.store(tmp_path, data)
    assert not any(p.is_file() for p in tmp_path.rglob("*"))


@pytest.mark.parametrize("bad", ["", "../x", "a" * 63, "A" * 64, "g" * 64, "../" + "a" * 61])
def test_path_for_rejects_anything_but_a_lowercase_sha256(tmp_path, bad):
    with pytest.raises(ValueError, match="invalid sha256"):
        storage.path_for(tmp_path, bad)


@pytest.mark.parametrize(("raw", "expected"), [
    ("report.pdf", "report.pdf"), ("../../etc/passwd", "passwd"), ("C:\\Users\\x\\scan.pdf", "scan.pdf"),
    ('bad<>:"|?*name.pdf', "bad_name.pdf"), ("a\x00b.pdf", "a_b.pdf"), ("..", "document"), ("", "document"), (None, "document"),
])
def test_safe_filename(raw, expected):
    assert storage.safe_filename(raw) == expected


def test_safe_filename_caps_length():
    assert len(storage.safe_filename("x" * 300 + ".pdf")) == 120


# ---- config -------------------------------------------------------------------------------------------------------


def test_default_data_dir_is_outside_the_repo(monkeypatch):
    monkeypatch.delenv("SURAKSHA_DATA_DIR")
    repo = Path(__file__).resolve().parent.parent
    assert repo not in config.data_dir().parents


def test_env_overrides_the_data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("SURAKSHA_DATA_DIR", str(tmp_path / "elsewhere"))
    assert config.data_dir() == (tmp_path / "elsewhere").resolve()


@pytest.mark.parametrize(("path", "expected"), [
    ("C:/Users/x/OneDrive/Desktop/sample", True), ("C:/Users/x/OneDrive - Org/data", True), ("C:/Users/x/AppData/Local/S", False),
])
def test_in_onedrive(path, expected):
    assert config.in_onedrive(Path(path)) is expected


# ---- dummy sign-in and scoping ------------------------------------------------------------------------------------


def test_picker_lists_the_four_sample_volunteers(client):
    body = client.get("/api/auth/volunteers").json()
    assert [(v["id"], v["families"]) for v in body] == [(2, 5), (3, 5), (4, 5), (5, 5)]


def test_login_sets_a_cookie_and_me_returns_the_volunteer(client):
    r = client.post("/api/auth/login", json={"volunteer_id": 2})
    assert r.status_code == 200 and r.json() == {"id": 2, "name": "Demo Field Worker 1"}
    assert "httponly" in r.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").json() == {"id": 2, "name": "Demo Field Worker 1"}


def test_logout_signs_out(client):
    client.post("/api/auth/login", json={"volunteer_id": 2})
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401


@pytest.mark.parametrize("volunteer_id", [6, 1, 999])
def test_only_field_workers_can_sign_in(client, volunteer_id):
    assert client.post("/api/auth/login", json={"volunteer_id": volunteer_id}).status_code == 404


def test_login_body_is_validated(client):
    assert client.post("/api/auth/login", json={"volunteer_id": "abc"}).status_code == 422


@pytest.mark.parametrize("token", [
    None, "garbage", auth.sign(2)[:-2] + "xx", auth.sign(2, ttl=-10), auth.sign(6), auth.sign(999),
], ids=["none", "garbage", "tampered", "expired", "beneficiary-user", "unknown-user"])
def test_me_rejects_missing_forged_expired_or_non_volunteer_cookies(client, token):
    if token:
        client.cookies.set(auth.COOKIE, token)
    assert client.get("/api/auth/me").status_code == 401


def test_a_volunteer_only_reaches_their_own_families_and_denials_are_audited(client):
    assert client.get("/probe/1").status_code == 401  # not signed in

    client.post("/api/auth/login", json={"volunteer_id": 2})  # beneficiary 1 is volunteer 2's, beneficiary 2 is volunteer 3's
    assert client.get("/probe/1").json() == {"id": 1}
    assert client.get("/probe/2").status_code == 404
    assert client.get("/probe/999").status_code == 404

    audit_db = open_db()
    denied = audit_db.execute("SELECT actor_user_id, resource_id FROM audit_logs WHERE outcome = 'denied' "
                              "AND action = 'view_family' ORDER BY id").fetchall()
    assert [tuple(r) for r in denied] == [(2, 2)]  # the unknown id 999 leaves no row

    client.post("/api/auth/login", json={"volunteer_id": 3})
    assert client.get("/probe/2").json() == {"id": 2}
    assert client.get("/probe/1").status_code == 404


def test_login_is_rate_limited(client):
    codes = [client.post("/api/auth/login", json={"volunteer_id": 2}).status_code for _ in range(auth.LOGINS_PER_MINUTE + 1)]
    assert codes[:-1] == [200] * auth.LOGINS_PER_MINUTE and codes[-1] == 429
