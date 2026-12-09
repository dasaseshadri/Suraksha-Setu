"""Volunteer family API: list order, record, edits with audit, and document upload/download, all scoped per volunteer.

Sample data facts these tests lean on (backend/db/seed.py): volunteer 2 has families 1, 5, 9, 13, 17; volunteer 3 has 2, 6, ...
Family 1 has policies 1 and 21 (21 renews in 15 days), one open visit task, and members 1 (self) and 2 (spouse).
"""
import json
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path

import pytest
from backend import app as app_module
from backend import auth, domain, families, ops, storage
from backend.db.core import init_db, open_db
from backend.db.seed import _pdf
from fastapi.testclient import TestClient


@pytest.fixture
def client():
    auth._login_hits.clear()
    return TestClient(app_module.app)


def sign_in(client: TestClient, volunteer_id: int = 2) -> TestClient:
    assert client.post("/api/auth/login", json={"volunteer_id": volunteer_id}).status_code == 200
    return client


@pytest.fixture
def v2(client):
    return sign_in(client, 2)


def audit_rows(action: str) -> list[dict]:
    return [dict(r) for r in open_db().execute("SELECT * FROM audit_logs WHERE action = ? ORDER BY id", (action,))]


# ---- list ------------------------------------------------------------------------------------------------------------


def test_list_needs_authentication(client):
    assert client.get("/api/families").status_code == 401


def test_policy_status_boundaries():
    on = date(2026, 12, 9)
    day = lambda n: (on + timedelta(days=n)).isoformat()
    assert [families.policy_status(day(n), on) for n in (-1, 0, 30, 31)] == ["lapsed", "renewal_due", "renewal_due", "active"]


def test_list_puts_families_needing_action_first_with_reasons(v2):
    rows = v2.get("/api/families").json()["families"]
    assert [r["id"] for r in rows] == [1, 9, 5, 13, 17]  # renewal_due (2 reasons), renewal_due, visit_task, then the rest
    by_id = {r["id"]: r for r in rows}
    assert [x["code"] for x in by_id[1]["reasons"]] == ["renewal_due", "visit_task"]
    assert [x["code"] for x in by_id[5]["reasons"]] == ["visit_task"]
    assert by_id[13]["reasons"] == [] and by_id[13]["needs_action"] is False
    assert {"id", "name", "village", "language", "policies"} <= set(rows[0])


def test_list_only_contains_the_volunteers_own_families(client):
    ids = [r["id"] for r in sign_in(client, 3).get("/api/families").json()["families"]]
    assert sorted(ids) == [2, 6, 10, 14, 18]


# ---- record ----------------------------------------------------------------------------------------------------------


def test_family_record_has_members_policies_documents_tasks(v2):
    body = v2.get("/api/families/1").json()
    assert [r["code"] for r in body["reasons"]] == ["renewal_due", "visit_task"]  # same reasons the table shows
    assert body["name"] == "Demo Beneficiary 1" and body["language"] == "en"
    assert [m["relation"] for m in body["members"]] == ["self", "spouse"]
    assert [(p["id"], p["status"]) for p in body["policies"]] == [(21, "renewal_due"), (1, "active")]
    assert {d["policy_id"] for d in body["documents"]} == {1, 21}
    assert any(d["stored"] for d in body["documents"]) and any(not d["stored"] for d in body["documents"])
    assert [t["status"] for t in body["tasks"]] == ["open"]


def test_another_volunteers_family_is_a_404_and_audited(v2):
    assert v2.get("/api/families/2").status_code == 404
    assert [(r["actor_user_id"], r["resource_id"]) for r in audit_rows("view_family")] == [(2, 2)]


# ---- edits -----------------------------------------------------------------------------------------------------------


def test_edit_family_changes_fields_and_audits_the_diff(v2):
    r = v2.patch("/api/families/1", json={"village": "Demo Village 9", "preferred_language": "ta"})
    assert r.status_code == 200 and r.json()["changed"] == ["preferred_language", "village"]
    row = open_db().execute("SELECT village, preferred_language FROM beneficiaries WHERE id = 1").fetchone()
    assert tuple(row) == ("Demo Village 9", "ta")
    assert audit_rows("edit_family")[0]["detail"] == '{"changed": {"village": ["Demo Village 1", "Demo Village 9"], "preferred_language": ["en", "ta"]}}'


@pytest.mark.parametrize("body", [{}, {"preferred_language": "xx"}, {"village": ""}, {"unknown": 1}])
def test_edit_family_refuses_bad_bodies(v2, body):
    assert v2.patch("/api/families/1", json=body).status_code == 422


def test_editing_a_policy_resets_review_and_records_who(v2):
    assert open_db().execute("SELECT review_status FROM insurance_policies WHERE id = 1").fetchone()[0] == "reviewed"
    r = v2.patch("/api/families/1/policies/1", json={"nominee_member_id": 2, "renewal_date": "2030-01-01", "sum_insured_rupees": 123456})
    assert r.status_code == 200 and r.json()["review_status"] == "unreviewed"
    row = open_db().execute("SELECT nominee_member_id, renewal_date, sum_insured_rupees, review_status, verified_by, entered_by "
                            "FROM insurance_policies WHERE id = 1").fetchone()
    assert tuple(row) == (2, "2030-01-01", 123456, "unreviewed", None, 2)
    assert audit_rows("edit_policy")[0]["resource_id"] == 1


def test_a_nominee_must_belong_to_the_family(v2):
    assert v2.patch("/api/families/1/policies/1", json={"nominee_member_id": 3}).status_code == 404  # member 3 is family 2's


def test_a_policy_cannot_renew_before_it_starts(v2):
    assert v2.patch("/api/families/1/policies/1", json={"renewal_date": "2000-01-01"}).status_code == 422


def test_nominee_can_be_cleared(v2):
    v2.patch("/api/families/1/policies/1", json={"nominee_member_id": 2})
    assert v2.patch("/api/families/1/policies/1", json={"nominee_member_id": None}).status_code == 200
    assert open_db().execute("SELECT nominee_member_id FROM insurance_policies WHERE id = 1").fetchone()[0] is None


def test_verifying_marks_the_policy_reviewed_by_the_volunteer(v2):
    v2.patch("/api/families/1/policies/1", json={"sum_insured_rupees": 1})
    r = v2.post("/api/families/1/policies/1/verify")
    assert r.json() == {"review_status": "reviewed", "verified_by": "Demo Field Worker 1"}
    row = open_db().execute("SELECT review_status, verified_by FROM insurance_policies WHERE id = 1").fetchone()
    assert tuple(row) == ("reviewed", 2)
    assert audit_rows("verify_policy")[0]["resource_id"] == 1


def test_another_volunteers_policy_cannot_be_edited(client):
    sign_in(client, 3)
    assert client.patch("/api/families/1/policies/1", json={"sum_insured_rupees": 1}).status_code == 404
    assert client.post("/api/families/1/policies/1/verify").status_code == 404


def test_members_can_be_added_and_edited_but_not_as_self(v2):
    assert v2.post("/api/families/1/members", json={"full_name": "Demo Child", "relation": "child", "birth_year": 2015}).status_code == 201
    assert v2.post("/api/families/1/members", json={"full_name": "X", "relation": "self"}).status_code == 422
    new_id = v2.get("/api/families/1").json()["members"][-1]["id"]
    assert v2.patch(f"/api/families/1/members/{new_id}", json={"birth_year": None, "full_name": "Renamed"}).status_code == 200
    assert v2.patch("/api/families/1/members/3", json={"full_name": "Not yours"}).status_code == 404  # member 3 is family 2's


def test_finishing_a_visit_task_removes_the_reason(v2):
    assert v2.patch("/api/families/1/tasks/1", json={"status": "completed"}).status_code == 200
    first = {r["id"]: r for r in v2.get("/api/families").json()["families"]}[1]
    assert [x["code"] for x in first["reasons"]] == ["renewal_due"]


# ---- documents -------------------------------------------------------------------------------------------------------

UPLOAD = "/api/families/1/documents"


def upload(client, data: bytes, filename="scan.pdf", policy_id=1, document_type="policy_copy"):
    return client.post(UPLOAD, params={"policy_id": policy_id, "document_type": document_type, "filename": filename}, content=data)


def test_upload_then_download_returns_the_same_bytes(v2):
    pdf = _pdf("uploaded in a test")
    r = upload(v2, pdf)
    assert r.status_code == 201 and r.json()["mime_type"] == "application/pdf"
    got = v2.get(f"{UPLOAD}/{r.json()['id']}/file")
    assert got.content == pdf and got.headers["content-type"] == "application/pdf"
    assert got.headers["x-content-type-options"] == "nosniff" and "scan.pdf" in got.headers["content-disposition"]
    assert any(d["id"] == r.json()["id"] and d["stored"] for d in v2.get("/api/families/1").json()["documents"])
    assert audit_rows("upload_document") and audit_rows("view_document")


@pytest.mark.parametrize(("data", "status"), [(b"just text", 415), (b"GIF89a\x00\x00", 415), (b"", 400)], ids=["text", "gif", "empty"])
def test_upload_refuses_unsupported_files(v2, data, status):
    assert upload(v2, data).status_code == status


def test_upload_refuses_oversize_files(v2):
    assert upload(v2, b"%PDF-" + b"0" * storage.MAX_BYTES).status_code == 413


def test_upload_needs_a_policy_of_this_family_and_a_known_type(v2):
    assert upload(v2, _pdf("x"), policy_id=2).status_code == 404  # policy 2 belongs to family 2
    assert upload(v2, _pdf("x"), document_type="selfie").status_code == 422


def test_upload_name_is_sanitised_and_telugu_names_download(v2):
    traversal = upload(v2, _pdf("a"), filename="../../etc/x.pdf").json()["id"]
    telugu = upload(v2, _pdf("b"), filename="పాలసీ.pdf").json()["id"]
    names = {d["id"]: d["filename"] for d in v2.get("/api/families/1").json()["documents"]}
    assert names[traversal] == "x.pdf" and names[telugu] == "పాలసీ.pdf"
    got = v2.get(f"{UPLOAD}/{telugu}/file")
    assert got.status_code == 200 and "filename*=UTF-8''" in got.headers["content-disposition"]


def test_a_record_without_a_file_has_no_download_until_one_is_attached(v2):
    assert v2.get(f"{UPLOAD}/31/file").status_code == 404  # document 31: policy 1, metadata only
    assert v2.put(f"{UPLOAD}/31/file", content=_pdf("attached")).status_code == 200
    assert v2.get(f"{UPLOAD}/31/file").content == _pdf("attached")


def test_another_volunteer_cannot_download_or_attach(client):
    sign_in(client, 3)
    assert client.get(f"{UPLOAD}/1/file").status_code == 404
    assert client.put(f"{UPLOAD}/31/file", content=_pdf("x")).status_code == 404
    assert upload(client, _pdf("x")).status_code == 404


def test_documents_need_authentication(client):
    assert client.get(f"{UPLOAD}/1/file").status_code == 401
    assert upload(client, _pdf("x")).status_code == 401


# ---- the table: totals, filters, sort, paging ------------------------------------------------------------------------


def ids(client, **params) -> list[int]:
    return [f["id"] for f in client.get("/api/families", params=params).json()["families"]]


def test_totals_and_facets_cover_all_families_whatever_the_filter(v2):
    body = v2.get("/api/families", params={"reason": "lapsed"}).json()
    assert body["matching"] == 0 and body["families"] == []
    assert body["totals"] == {"beneficiaries": 5, "needing_action": 3, "lapsed_policies": 0, "renewals_due": 2}
    assert body["facets"] == {"villages": [f"Demo Village {n}" for n in range(1, 6)], "languages": ["en"],
                              "policy_types": ["accident", "health", "livestock"]}


def test_rows_carry_policy_types_and_the_next_renewal(v2):
    row = v2.get("/api/families").json()["families"][0]
    assert row["id"] == 1 and row["policy_types"] == ["accident", "health"] and row["next_renewal"] is not None


def test_reason_filter(v2):
    assert ids(v2, reason="needs_action") == [1, 9, 5]
    assert ids(v2, reason="none") == [13, 17]
    assert ids(v2, reason="renewal_due") == [1, 9]
    assert ids(v2, reason="visit_task") == [1, 5]


def test_village_language_policy_type_and_search_filters(v2):
    assert ids(v2, village="Demo Village 4") == [9]
    assert ids(v2, language="te") == []
    assert sorted(ids(v2, policy_type="accident")) == [1, 9]
    assert ids(v2, q="BENEFICIARY 13") == [13]
    assert ids(v2, reason="needs_action", policy_type="accident") == [1, 9]


def test_sorting_and_paging(v2):
    assert ids(v2, sort="name") == [1, 13, 17, 5, 9]
    assert ids(v2, sort="name", descending="true") == [9, 5, 17, 13, 1]
    assert ids(v2, sort="next_renewal", descending="true") == [17, 13, 5, 9, 1]
    page = v2.get("/api/families", params={"limit": 2, "offset": 2}).json()
    assert [f["id"] for f in page["families"]] == [5, 13] and page["matching"] == 5 and page["totals"]["beneficiaries"] == 5


@pytest.mark.parametrize("params", [{"reason": "nope"}, {"limit": 0}, {"limit": 500}, {"sort": "id"}, {"language": "xx"}])
def test_list_refuses_bad_parameters(v2, params):
    assert v2.get("/api/families", params=params).status_code == 422


# ---- plain functions (the agent calls the same ones) -----------------------------------------------------------------


@pytest.fixture
def conn():
    init_db()
    c = open_db()
    yield c
    c.close()


def test_acting_through_the_agent_is_marked_in_the_audit_detail(conn):
    ops.set_task_status(conn, 2, 1, 1, "completed", via="agent")
    detail = json.loads(conn.execute("SELECT detail FROM audit_logs WHERE action = 'edit_task' ORDER BY id DESC LIMIT 1").fetchone()[0])
    assert detail == {"changed": {"status": ["open", "completed"]}, "via": "agent"}


def test_the_functions_enforce_scope_themselves(conn):
    with pytest.raises(ops.OpError) as err:
        ops.set_task_status(conn, 3, 1, 1, "completed")  # volunteer 3 does not have family 1
    assert (err.value.code, err.value.status) == ("not_found", 404)
    assert conn.execute("SELECT count(*) FROM audit_logs WHERE outcome = 'denied' AND actor_user_id = 3 AND resource_id = 1").fetchone()[0] == 1
    assert conn.execute("SELECT status FROM field_worker_tasks WHERE id = 1").fetchone()[0] == "open"


@pytest.mark.parametrize("call", [
    lambda c: ops.edit_policy(c, 2, 1, 1, {"policy_number": "X"}),       # not an editable field
    lambda c: ops.edit_policy(c, 2, 1, 1, {}),
    lambda c: ops.edit_family(c, 2, 1, {"village": "   "}),
    lambda c: ops.edit_family(c, 2, 1, {"preferred_language": "xx"}),
    lambda c: ops.add_member(c, 2, 1, "Someone", "self"),
    lambda c: ops.set_task_status(c, 2, 1, 1, "archived"),
    lambda c: ops.add_document(c, Path("."), 2, 1, 1, "selfie", "x.pdf", b"%PDF-1"),
], ids=["unknown-field", "empty", "blank-village", "bad-language", "self-member", "bad-status", "bad-doc-type"])
def test_the_functions_refuse_invalid_changes(conn, call):
    with pytest.raises(ops.OpError) as err:
        call(conn)
    assert err.value.code == "invalid_values"


def test_domain_module_is_pure():
    root = str(Path(__file__).resolve().parent.parent)
    code = "import sys, backend.domain; sys.exit(1 if any(m in sys.modules for m in ('fastapi', 'sqlite3')) else 0)"
    assert subprocess.run([sys.executable, "-c", code], cwd=root, env={"PYTHONPATH": root, "SYSTEMROOT": "C:/Windows"}, check=False).returncode == 0
    assert domain.REASONS[0] == "deadline_running" and domain.RENEWAL_WINDOW_DAYS == 30
