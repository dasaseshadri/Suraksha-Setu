# Phase 1: Foundation (data and identity) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Create the agent's database additions, an `Actor` that says who is calling and for which family, a dev switch for the family role, and a non-blocking call-log writer. No model and no network.

**Architecture:** One additive migration (`0002_agent.sql`) gives retrieval, checklist, help-request, claim-stage, memory, session and LLM-log storage. `backend/actor.py` turns the existing signed volunteer cookie, or a dev-only cookie, into an `Actor`. `agent/calllog.py` drains log rows on one writer thread so logging never blocks a reply or fights the dashboard's writes.

**Tech Stack:** Python 3.11+, SQLite (WAL, STRICT, FTS5), FastAPI, pytest. No new dependency.

**Spec:** `docs/design/agent-nodes-spec.md` §6 (data connection, schema gaps), §5.7 (SQLite and the writer thread). Overview: `README.md` in this folder.

## Global Constraints

README's list applies. Phase-specific: roles are `Literal['beneficiary', 'volunteer']`; the dev switch exists only when `SURAKSHA_DEV=1`; `auth.py` is not edited; `kb_chunks` is rebuilt (agent-owned, 5 sample rows), but `field_worker_tasks` and `claims` get `ADD COLUMN` only.

## Review Focus

- A dev switch left on or reachable when `SURAKSHA_DEV` is unset → pinned by `test_dev_switch_disabled_by_default`.
- A help-request task pointing at another family's policy → pinned by `test_task_policy_must_belong_to_family` (database level, not just code).
- Applying `0002` to a database that already holds rows (the real situation) → `test_0002_applies_on_existing_db`.
- Log writer blocked by a long dashboard write, or a full queue → `test_writer_survives_db_busy`, `test_queue_bounded`.
- A tampered or expired dev cookie being accepted → `test_dev_cookie_tampered_rejected`.

## Preconditions

None. Do Task 0 first.

---

### Task 0: Worktree and baseline

**Files:** none changed.

- [ ] **Step 1:** From the main checkout run `git worktree add ../sample-agent -b feat/agent-core e6849b2` (commit `e6849b2` holds the committed data layer). Work only in `../sample-agent` from now on.
- [ ] **Step 2:** In the worktree, set `SURAKSHA_ENV_FILE` to the **absolute path of the main checkout's `.env`** for any run that needs keys (later phases). Do not copy the file.
- [ ] **Step 3:** Run `cd backend && uv run python -m pytest -q`. Record the exact `N passed` line: it is the baseline every later phase must still meet.
- [ ] **Step 4:** List `backend/db/migrations/`. If `0002_*` exists, note the next free number.

Checkpoint: baseline recorded in the hand-back.

---

### Task 1: Migration `0002_agent.sql` (Tier 1)

**Files:**
- Create: `backend/db/migrations/0002_agent.sql`
- Test: `backend/test_agent_schema.py`

**Interfaces:**
- Consumes: `backend.db.core` (`connect`, `migrate`, `init_db`, `open_db`) and the fixtures style in `backend/test_data_layer.py` (read it for the foreign-key-index helper and reuse that check).
- Produces (tables and columns later phases rely on):
  - `kb_chunks` rebuilt with `beneficiary_id` (null = public catalogue), `policy_id`, `document_id`, `page`, `topic` (`CHECK` in `coverage, exclusions, claim_documents, deadline, contact`, or null), `char_start`, `char_end`, `bbox` (JSON or null); composite foreign key `(policy_id, beneficiary_id)` to policies; the old five sample rows copied with null scope; `kb_chunks_fts` replaced by a **trigram** FTS table over `body` with insert/update/delete triggers.
  - `field_worker_tasks` + `source` (`volunteer` default, `beneficiary_request`, `system`), `policy_id` (nullable), `note` (nullable, `length <= 300`).
  - `claims` + `stage` (`not_started` default, `docs_ready`, `bank_visit`, `submitted`, `closed`).
  - `checklist_items(id, beneficiary_id, policy_id, requirement_id, state, updated_via, updated_at)`: `state` in `have, missing, unsure`; `updated_via` in `voice, chat, ui, volunteer`; composite foreign keys `(policy_id, beneficiary_id)` and `(requirement_id, policy_id)`; `UNIQUE (beneficiary_id, requirement_id)`.
  - `agent_memory(id, scope, user_id, beneficiary_id, bullet, session_id, created_at)`: `scope` in `family, volunteer`; `bullet` length 1-200; `UNIQUE (session_id, bullet)`.
  - `agent_sessions(session_id TEXT PRIMARY KEY, user_id, channel, active_beneficiary_id, tool_calls, started_at, last_seen)`: `channel` in `voice, chat`.
  - `llm_calls(id, session_id, component, model, in_tokens, out_tokens, latency_ms, ok, created_at)`.
  - A trigger rejecting a `field_worker_tasks` row whose `policy_id` belongs to a different beneficiary (SQLite cannot add a composite foreign key by `ALTER`).

- [ ] **Step 1: Write the failing tests** in `backend/test_agent_schema.py`:
  - `test_0002_applies_on_existing_db`: init a sample-seeded db, migrate; `schema_version` max is 2 (or the number you used); counts unchanged for `claims` (15), `field_worker_tasks` (10), `kb_chunks` (5); every old task has `source == 'volunteer'` and every claim `stage == 'not_started'`.
  - `test_kb_chunks_rejects_bad_topic`: inserting `topic='bogus'` raises `IntegrityError`.
  - `test_kb_chunks_scope_must_match_policy_owner`: a chunk with `policy_id=1` and the wrong `beneficiary_id` raises.
  - `test_trigram_finds_telugu_inflection_and_tracks_updates`: insert a chunk `వర్షం, వరద, కరువు వల్ల పంట నష్టం కవర్ అవుతుంది` for beneficiary 1; trigram `MATCH '"పంట"'` returns it; after `UPDATE` to different text it no longer matches; after `DELETE` the FTS count is 0.
  - `test_task_policy_must_belong_to_family`: inserting a task for beneficiary 1 with the policy of beneficiary 2 raises; with its own policy succeeds and `source='beneficiary_request'` is accepted; `source='bogus'` raises.
  - `test_claim_stage_check`: `stage='bogus'` raises.
  - `test_checklist_composite_fk_and_unique`: a row for a requirement of another policy raises; the same `(beneficiary_id, requirement_id)` twice raises.
  - `test_memory_bullet_length`: 201 characters raises; 200 succeeds.
  - `test_all_foreign_keys_indexed`: reuse the existing check from `test_data_layer.py` over the migrated database (all tables, including the new ones).
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_schema.py -q`. Expected: all FAIL (no such column / table).
- [ ] **Step 3:** Write `0002_agent.sql`. Approach: rebuild `kb_chunks` (create new, copy, drop old, rename, recreate triggers and the trigram FTS) inside the migration's transaction; `ALTER TABLE ... ADD COLUMN` with `DEFAULT` and `CHECK` for tasks and claims; the cross-family trigger on tasks uses `RAISE(ABORT, ...)`.
- [ ] **Step 4:** Run the same command. Expected: all PASS. Then run the full suite: expected baseline plus the new tests, 0 failed (`test_data_layer.py`'s sample-count checks must still pass).

Checkpoint.

---

### Task 2: `Actor`, dev switch, scoped family (Tier 1)

**Files:**
- Create: `backend/actor.py`, `backend/agent_routes.py`
- Modify: `backend/app.py` (one line: `app.include_router(agent_routes.router)` and its import)
- Test: `backend/test_actor.py`

**Interfaces:**
- Consumes: `backend.auth` (`COOKIE`, `Db`, `verify`, `_secret`, `scoped_beneficiary` semantics: read only, do not modify), `backend.db.core.audit`.
- Produces:
  - `Role = Literal['beneficiary', 'volunteer']`
  - `@dataclass(frozen=True) class Actor: user_id: int; role: Role; beneficiary_id: int | None; lang: Literal['te', 'en']`
  - `def current_actor(request: Request, db: Db) -> Actor`: volunteer cookie first (role `volunteer`, `beneficiary_id None`, `lang 'te'`); else the dev cookie `suraksha_dev_actor` (only when `os.environ.get('SURAKSHA_DEV') == '1'`) giving role `beneficiary`, `user_id` = the beneficiary's `user_id`, `beneficiary_id`, `lang` = `preferred_language` if in (`te`, `en`) else `'te'`; otherwise `HTTPException(401, 'unauthenticated')`.
  - `CurrentActor = Annotated[Actor, Depends(current_actor)]`
  - `def scoped_family(actor: Actor, family_id: int | None, db) -> sqlite3.Row`: for a `beneficiary` it returns its own family row and **raises 404 + a `denied` audit row if `family_id` is given and differs**; for a `volunteer` it requires `family_id` and applies the same rule as `auth.scoped_beneficiary` (404, `denied` audit).
  - Routes (in `agent_routes.py`, router prefix `/api/agent`): `POST /dev/actor {beneficiary_id}` sets the signed dev cookie (404 unless `SURAKSHA_DEV=1`); `GET /dev/families` lists `{id, first_name, language}` for the picker (same gate); `GET /me` returns `{role, beneficiaryId, lang}`.
  - Dev cookie signing: HMAC-SHA256 with `auth._secret()`, body `{"bid": <int>, "exp": <ts>}`, TTL 12 h, constant-time compare, different cookie name from the volunteer cookie.

- [ ] **Step 1: Write the failing tests** in `backend/test_actor.py` (use a `TestClient` over `backend.app.app`; set `SURAKSHA_DEV` with `monkeypatch`):
  - `test_no_cookie_401`: `GET /api/agent/me` → 401.
  - `test_volunteer_actor_from_cookie`: log in as volunteer 2 via `/api/auth/login`; `/api/agent/me` → `role == 'volunteer'`, `beneficiaryId is None`.
  - `test_dev_switch_disabled_by_default`: with `SURAKSHA_DEV` unset, `POST /api/agent/dev/actor` → 404 and a hand-crafted dev cookie still gives 401.
  - `test_dev_switch_beneficiary`: with `SURAKSHA_DEV=1`, switch to beneficiary 3 → `/me` has `role 'beneficiary'`, `beneficiaryId 3`; `lang` equals that family's preferred language when `te`/`en`.
  - `test_dev_cookie_tampered_rejected` and `test_dev_cookie_expired_rejected`: flipped byte and `exp` in the past → 401.
  - `test_beneficiary_scope_own_and_foreign`: `scoped_family(actor3, None)` returns row id 3; `scoped_family(actor3, 4)` raises 404 and writes one `denied` row to `audit_logs`.
  - `test_volunteer_scope_matches_dashboard_rule`: parametrise over every sample volunteer and all 20 families: allowed exactly when `assigned_field_worker_id` equals the volunteer id; otherwise 404 + `denied` row (cross-check against SQL, not a hard-coded table).
  - `test_volunteer_cookie_wins_over_dev_cookie`: both cookies present → role is `volunteer`.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_actor.py -q`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement as specified. Approach: compose existing helpers; keep the dev code in a clearly marked block so it can be deleted when real login arrives.
- [ ] **Step 4:** Run the same command, then the full suite. Expected: all PASS, 0 failed.

Checkpoint.

---

### Task 3: Call-log writer (Tier 2)

**Files:**
- Create: `agent/calllog.py`
- Test: `backend/test_calllog.py`

**Interfaces:**
- Consumes: `backend.db.core` (`open_db`).
- Produces:
  - `def log_llm_call(*, session_id: str | None, component: str, model: str, in_tokens: int | None, out_tokens: int | None, latency_ms: int, ok: bool) -> None` (never blocks, never raises)
  - `def log_event(kind: Literal['turn', 'tool_call', 'guard_trip', 'ui_panel'], beneficiary_id: int | None, payload: dict) -> None` (writes `agent_events`)
  - `def flush(timeout: float = 2.0) -> bool` (True when the queue drained)
  - `def shutdown() -> None`
  - One daemon writer thread started lazily; bounded queue of 10 000 items, drop-oldest with a `dropped` counter exposed as `calllog.dropped() -> int`; each write is its own tiny transaction on its own connection.

- [ ] **Step 1: Write the failing tests:**
  - `test_enqueue_is_fast`: 1 000 calls to `log_llm_call` finish in under 50 ms total.
  - `test_flush_persists_rows`: after `flush()`, `llm_calls` and `agent_events` hold the rows with the fields given.
  - `test_writer_survives_db_busy`: a second connection holds `BEGIN IMMEDIATE` for 200 ms; calls made meanwhile raise nothing and the rows are present after `flush(timeout=3)`.
  - `test_queue_bounded`: with the writer paused, enqueue 10 050 items; `dropped() == 50` and enqueue time stays small.
  - `test_never_raises_on_bad_payload`: a payload that is not JSON-serialisable is dropped and counted, with no exception.
  - `test_no_secret_in_rows`: a payload containing the string `AIza...` is stored as given (the writer does not scrub) **but** `log_llm_call` has no field that can carry a prompt or key (assert by signature: `inspect.signature` has no `prompt`, `text` or `key` parameter).
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_calllog.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement with `queue.Queue(maxsize=...)`-like behaviour (drop-oldest via `collections.deque` plus a `threading.Condition`), standard library only.
- [ ] **Step 4:** Run the same command, then the full suite. Expected: PASS.

Checkpoint.

---

## Phase acceptance

Run and paste:
1. `cd backend && uv run python -m pytest -q`: baseline count plus the new tests, `0 failed`.
2. `cd backend && uv run python -m pytest test_agent_schema.py test_actor.py test_calllog.py -q`: all pass.
3. `git diff --stat -- backend/auth.py backend/families.py backend/documents.py`: **empty**.
4. `wc -l agent/calllog.py backend/actor.py backend/agent_routes.py backend/test_*.py`: every file under 400 lines.
5. `grep -rn "SURAKSHA_DEV" backend agent`: the only code reads are in `backend/actor.py` and `backend/agent_routes.py`.

## Hand-back

As listed in `README.md`, plus: the migration number used; the baseline test line; how the cross-family trigger was done.

## Review gate (reviewer runs)

- Re-run the three acceptance commands; try `SURAKSHA_DEV` unset and set against a running server (`/api/agent/dev/actor`).
- Read `0002_agent.sql`: additive only for tasks and claims; `kb_chunks` rebuild keeps the five rows; every FK indexed; `STRICT` everywhere.
- Confirm `auth.py` untouched and `app.py` changed by one import and one `include_router` line.
- Confirm no function in `calllog.py` can raise into a caller and none accepts prompt text.
