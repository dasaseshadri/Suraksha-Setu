# Phase 3: Voice wiring and write tools Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Didi (voice) runs on the server executor: a role-locked Live token carrying the family's safe snapshot, family write tools that land in the same rows the dashboard reads, browser tool calls forwarded to the server, cards drawn from database values, one guard rule list for Python and TypeScript, and a hardened A2UI route.

**Architecture:** `/live/token` derives the actor from the cookie, builds the tool list and system instruction (prompt plus rendered context) on the server, and returns a `sessionId`. The browser keeps `set_emotion`, `open_page`, `show_card` and `show_ui` local (no network hop) and forwards every other tool call to `POST /api/agent/tool`. Cards fetch their payload from the server by token.

**Tech Stack:** FastAPI, Pydantic, `google-genai` (already used), React/TypeScript (existing), `node --test`.

**Spec:** `docs/design/agent-nodes-spec.md` §4, §5.1-5.2, §5.5, §6, §8. Overview: `README.md`.

## Global Constraints

README's list applies. Phase-specific: voice caps stay 12 min, 40 tool calls per session, 6 per turn (client **and** server); `/live/token` takes identity only from the cookie; `reason` for a help request is a closed enum, `note` ≤ 200 characters with control characters stripped; a write tool reports success only after the commit; scripted demo mode stays the default and must keep working with no server and no key; `frontend/vite.config.ts` and the dashboard-owned files are not edited; in `backend/app.py` only `create_token` and `create_ui` may change (plus the one import line).

## Review Focus

- Family help request never reaching the dashboard (wrong `assigned_to`, wrong `source`) → `test_help_request_creates_visible_task`.
- A model "confirming" a write that failed → `test_tool_write_failure_reports_error`, and the client shows `ok:false` through to the model.
- Two requests for the same help creating duplicate tasks → `test_help_request_idempotent`.
- A numeric string smuggled through A2UI `facts` or generated panel text → `test_ui_facts_with_digits_rejected`, `test_ui_output_with_digits_rejected`.
- The browser still working offline with the server down (scripted mode) and failing visibly, not hanging, in Live mode → manual check 3 below.
- Dashboard edit and agent write on the same task row at once → `test_concurrent_write_with_dashboard_edit`.

## Preconditions

- Phase 2 merged into `feat/agent-core`; `backend/domain.py` present.
- Dashboard asks 2 (extracted write functions) and 3 are met. Task 1 does not call the dashboard's functions (the agent creates help tasks itself), but its test reads `GET /api/families` from `backend/families.py`; if that router is missing in the worktree, merge the dashboard branch first or **stop and report**.

---

### Task 0: Read and report (no edits)

- [ ] Read `frontend/src/screens/Agent.tsx`, `frontend/src/live/liveMap.ts`, `frontend/src/screens/visuals.tsx`, `frontend/src/data/content.ts` and report in the hand-back: (1) how a `show_card` effect becomes a view today, (2) whether the existing card components can take database values as props, or are tied to `seed.ts`, (3) your plan for `DbCard.tsx` (reuse pieces of `visuals.tsx` where they take props; otherwise build a small component). Do not change code in this task.

---

### Task 1: Family write tools (Tier 1)

**Files:**
- Create: `agent/actions.py`
- Modify: `agent/registry.py` (register tools; add `description: str` to `ToolSpec`), `agent/resolve.py` (`card_payload` for `⟦card:help.<id>⟧`)
- Test: `backend/test_agent_actions.py`

**Interfaces:**
- Consumes: `ToolCtx`, `TokenBook`, `backend.db.core.audit`, `transaction`, `backend.domain.today`.
- Produces (registered for beneficiary voice and chat):
  - `toggle_checklist_item(item: str, done: bool)`: `item` is a token `⟦item:<requirement_id>⟧` issued by `get_claim_checklist` in this session; the requirement must belong to a policy of the session's family. Upserts `checklist_items` (`state` = `have`/`missing`, `updated_via` = the session channel). Returns `{state: 'have'|'missing'}` and effect `{name:'show_card', card: <checklist token of that policy's open claim, if any>}`.
  - `request_volunteer_help(reason: Literal['needs_documents','deadline_question','lapsed_policy','claim_help','other'], policy: str | None = None, note: str | None = None)`: creates a `field_worker_tasks` row: `source='beneficiary_request'`, `assigned_to` = the family's assigned volunteer, `policy_id` from the issued `⟦card:policy.<id>⟧` token (must be the family's), `title` from a fixed template per `reason`, `note` sanitized, `due_on` = today (when an open claim has a deadline within 72 hours) else today + 2 days, `status='open'`. If an open request with the same `(beneficiary_id, policy_id, reason)` exists, return it with `already_open: true` and create nothing. Writes an `audit` row with `detail {"via":"agent","session":<id>}`. Returns `{sent: true, already_open: bool}` and effect `{name:'show_card', card:'⟦card:help.<task_id>⟧'}`.
  - Both tools: write inside `transaction(db)`; any failure returns `error` and never `sent`.

- [ ] **Step 1: Write the failing tests:**
  - `test_toggle_persists_and_recall_reads_it`: toggle an item `done=True`, then `recall_my_progress` shows `ready` not `'none'`.
  - `test_toggle_idempotent`: the same toggle twice leaves one row.
  - `test_toggle_unissued_item_rejected`: a token not in the session's book → `invalid_args` (or `no_data`), no row written.
  - `test_toggle_other_family_item_rejected`: an item token of another family's requirement, even if forced into the book, writes nothing.
  - `test_help_request_creates_visible_task`: after the call, `field_worker_tasks` has the row with `source 'beneficiary_request'`, `status 'open'`, `assigned_to` equal to the family's volunteer; **and** `GET /api/families` as that volunteer shows that family's `visit_task` count one higher than before.
  - `test_help_request_idempotent`: second identical call → `already_open True`, task count unchanged.
  - `test_help_request_foreign_policy_rejected`: another family's policy token → rejected; no row.
  - `test_help_note_sanitized`: a note with control characters and 400 characters → stored without control characters, truncated to 200 (or rejected with `invalid_args`; choose one and test it).
  - `test_tool_write_failure_reports_error`: make the insert fail (monkeypatch a trigger-violating policy id path or close the connection) → `ok False`, `error 'error'`, no `sent` key, no row.
  - `test_write_audited_via_agent`: `audit_logs` row exists with `detail` containing `"via": "agent"`.
  - `test_concurrent_write_with_dashboard_edit`: another connection holds `BEGIN IMMEDIATE` on the tasks table for 300 ms while a toggle runs; the toggle succeeds afterwards with no exception.
  - `test_volunteer_cannot_call_write_tools`: over the executor, a volunteer chat session gets `forbidden_role`.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_actions.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement. Approach: plain SQL with parameters; one transaction per tool; token parsing through `TOKEN_RE`.
- [ ] **Step 4:** Run, then the full suite. Expected: PASS.

Checkpoint.

---

### Task 2: Role-locked Live token with snapshot (Tier 1)

**Files:**
- Modify: `agent/live_config.py`, `backend/app.py` (`create_token` only), `agent/registry.py` (`declarations_for`), `backend/test_token.py`
- Test: `backend/test_token.py` (updated and extended)

**Interfaces:**
- Consumes: `CurrentActor`, `create_session`, `load_context`, `render_context`, `tools_for`.
- Produces:
  - `declarations_for(role: Role, channel: Channel) -> list[dict]`: Gemini `function_declarations` generated from each `ToolSpec` (`description`, `args_model` JSON schema mapped to `STRING/INTEGER/BOOLEAN/ARRAY/OBJECT`, `enum` kept, `behavior: 'NON_BLOCKING'` for the four local tools). The existing descriptions in `live_config.py` move into the specs.
  - `config_ladder_for(lang: str, tools: list[dict], snapshot: str) -> list[tuple[str, dict]]`: the same three rungs as today; **every rung's `system_instruction` = prompt text + `"\n\n"` + snapshot**.
  - `POST /live/token`: needs an actor (401 `{error:'unauthenticated'}`); a volunteer actor gets 403 `{error:'voice_is_family_only'}`; identity ignored from the body; creates the voice session, builds context, returns `{token, expiresAt, model, sessionId}`; every existing behaviour stays (503 no key, 429 burst, 502 upstream, constraint-rejection ladder, key never in a response or log).

- [ ] **Step 1: Write/adjust the failing tests** in `backend/test_token.py` (existing fixtures log in through the dev switch):
  - Keep and adapt the existing tests: shape, 503, health, 429, 502, ladder fallback, key never in logs, SDK validation of the config, English config, UI Groq preference.
  - `test_token_requires_actor`: 401 and the fake genai client is never constructed.
  - `test_token_volunteer_refused`: volunteer cookie → 403 `voice_is_family_only`.
  - `test_token_tool_names_exact`: the captured constraints' tool names equal the ten beneficiary voice tools, and do not include `select_family`.
  - `test_token_instruction_has_snapshot_without_digits`: instruction contains the family's first-name line and a `⟦card:policy.` token; after stripping tokens, `violations() == []`.
  - `test_token_body_cannot_set_identity`: a body with `beneficiaryId: 4` while acting as family 3 → the instruction contains no member first name of family 4.
  - `test_every_ladder_rung_has_snapshot`: iterate the captured calls when the first rungs are forced to fail; each `system_instruction` contains the snapshot marker.
  - `test_token_returns_session_and_registers_tokens`: `get_session(db, sessionId, actor).book` contains the snapshot's tokens.
  - `test_declarations_match_registry`: `declarations_for` names equal `tools_for` names for each (role, channel).
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_token.py -q`. Expected: new tests FAIL.
- [ ] **Step 3:** Implement. Approach: keep `live_config.py` as the home of `MODEL`, voice settings and the ladder builder; delete the hard-coded `TOOLS` list once `declarations_for` replaces it.
- [ ] **Step 4:** Run `test_token.py`, then the full suite. Expected: PASS.

Checkpoint.

---

### Task 3: Guard parity (Tier 3, then Tier 1 review)

**Files:**
- Modify: `frontend/src/live/guard.ts` (export the lists; behaviour unchanged)
- Create: `frontend/tests/guardParity.test.mjs` (the shared cases file `agent/guard_cases.json` already exists from Phase 2)
- Test: `frontend/tests/guardParity.test.mjs`, existing `frontend/tests/guard.test.mjs` unchanged

**Interfaces:**
- Produces: `export const LISTS` in `guard.ts` with keys `numberWords`, `moneyDateWords`, `enNumberRe` (source string), `enMoneyDateWords`, `forbidden`.

- [ ] **Step 1: Write the failing test** `frontend/tests/guardParity.test.mjs` (import `guard.ts` the same way `guard.test.mjs` does): (a) for every entry of `../../agent/guard_cases.json`, `check(text)` equals `expect`; (b) each list in `LISTS` deep-equals the same key in `../../agent/guard_lists.json` (read with `fs`).
- [ ] **Step 2:** Run `cd frontend && node --test tests/guardParity.test.mjs`. Expected: FAIL (`LISTS` not exported).
- [ ] **Step 3:** Export `LISTS` from `guard.ts` without changing `check`.
- [ ] **Step 4:** Run `cd frontend && node --test tests/*.test.mjs`. Expected: all PASS, including the original guard tests.

Checkpoint.

---

### Task 4: A2UI route hardening (Tier 2)

**Files:**
- Modify: `agent/ui_gen.py` (wrapper, cache, checks), `backend/app.py` (`create_ui` only)
- Test: `backend/test_ui_route.py`

**Interfaces:**
- Consumes: `CurrentActor`, `violations`, `agent/catalog_didi.json` (read it to list the text-bearing component properties).
- Produces:
  - `def check_facts(facts: list[str]) -> bool` (False when any fact has a digit run, Telugu digit, or forbidden phrase).
  - `def surface_text(surface: dict) -> list[str]`: all user-visible strings in a generated surface, using the text-bearing property names read from the catalog (not guessed).
  - A bounded in-memory cache (64 entries, LRU) keyed by SHA-256 of `what|facts|lang`.
  - `/live/ui` needs an actor (401), rejects bad facts with 422 `{error:'invalid_facts'}` before any provider call, retries a generation once if its text has violations, then returns 422 `invalid_ui`.

- [ ] **Step 1: Write the failing tests** (monkeypatch `ui_gen.generate_groq`):
  - `test_ui_requires_actor`.
  - `test_ui_cache_hit_skips_provider`: same request twice → provider called once.
  - `test_ui_cache_bounded`: 65 distinct requests → the first is evicted (provider called again for it).
  - `test_ui_facts_with_digits_rejected`: `['premium 5000']` → 422 `invalid_facts`, provider never called.
  - `test_ui_output_with_digits_rejected`: provider returns a surface whose text has `50000` twice → 422 `invalid_ui` and exactly two provider calls.
  - `test_ui_clean_output_passes`.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_ui_route.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run, then the full suite. Expected: PASS (existing UI tests still pass).

Checkpoint.

---

### Task 5: Browser forwarding, DB cards, dev picker (Tier 2; UI parts Tier 3)

**Files:**
- Create: `frontend/src/live/api.ts`, `frontend/src/screens/DbCard.tsx`, `frontend/tests/tools.test.mjs`
- Modify: `frontend/src/live/tools.ts`, `frontend/src/live/session.ts`, `frontend/src/live/liveMap.ts`, `frontend/src/screens/Agent.tsx`
- Not touched: `frontend/vite.config.ts`, `frontend/src/screens/volunteer/`

**Interfaces:**
- Consumes: `/live/token` (returns `sessionId`), `POST /api/agent/tool`, `GET /api/agent/session/{id}/card?token=`, `GET /api/agent/dev/families`, `POST /api/agent/dev/actor`.
- Produces:
  - `api.ts`: `callServerTool(sessionId: string, name: string, args: unknown, signal?: AbortSignal): Promise<ToolResult>` (2 s timeout, 401 → `{ok:false, response:{error:'unauthenticated'}}`, network failure → `{ok:false, response:{error:'error'}}`); `fetchCard(sessionId: string, token: string): Promise<CardPayload | null>`.
  - `tools.ts`: local runner for `set_emotion`, `open_page`, `show_card`, `show_ui` (closed-enum validation exactly as today; `show_card` accepts only tokens that came back in a server tool response this session); `isLocal(name)`; the seed-data imports (`POLICIES`, `T`) removed.
  - `session.ts`: `onToolCall` becomes async-safe: local calls answer immediately; server calls run in parallel for independent reads; one `sendToolResponse` carrying all results in call order; caps (6 per turn, 40 per session) unchanged; the session sends `sessionId` on every server call; the context packet is **no longer sent** (the snapshot is in the locked instruction).
  - `api.ts` also exports `createTokenPrefetch(fetchToken, now = Date.now)`: `get(): Promise<TokenInfo>` returns a cached token if it is under 45 s old, else fetches a new one (the server's start window is 1 minute); `useLive.ts` calls it when the consent sheet opens so the token is ready on the tap. A cancelled consent simply lets the token expire.
  - `Agent.tsx`: when `import.meta.env.DEV` and `GET /api/agent/dev/families` answers 200, show a small "Test as family" picker; Live mode needs a chosen family, scripted mode does not. `DbCard.tsx` renders `CardPayload` kinds `policy`, `deadline`, `checklist`, `help` for the `show_card` effect.
  - Follow the `impeccable` skill and the house design floor for `DbCard.tsx` and the picker; states: loading, error, empty, long content; keyboard focus visible.

- [ ] **Step 1: Write the failing tests** `frontend/tests/tools.test.mjs` (import style as in the existing tests): `test_local_tools_validate_enums` (bad mood, bad page → `invalid_args`), `test_show_card_requires_server_issued_token`, `test_isLocal_names` (exactly the four local names), `test_server_failure_maps_to_error_result` (use a stub `fetch`), `test_unauthenticated_maps_to_error_result`, `test_token_prefetch_reuses_fresh_and_refetches_stale` (fake clock: 30 s old reused, 50 s old refetched).
- [ ] **Step 2:** Run `cd frontend && node --test tests/tools.test.mjs`. Expected: FAIL.
- [ ] **Step 3:** Implement `api.ts` and `tools.ts`, then the `session.ts`, `liveMap.ts`, `Agent.tsx`, `DbCard.tsx` changes.
- [ ] **Step 4:** Run `cd frontend && npx tsc -b && node --test tests/*.test.mjs && npx vite build`. Expected: no type errors, all tests pass, build succeeds.
- [ ] **Step 5 (browser):** start the backend with `SURAKSHA_DEV=1`, run the dev server, and verify in a real browser: scripted mode unchanged with the backend stopped; picker lists families; a stubbed server tool response renders each `DbCard` kind (use the browser tools; paste screenshots' file paths). Console must show no errors.

Checkpoint.

---

### Task 6: Live acceptance (done by the user, with the key)

Not automated. The user runs it with `GEMINI_API_KEY` set and records results in `docs/design/agent-plan/phase-3-live-results.md`:
1. Dev picker → family 3 → say "నా బీమాలు ఏంటి?": Didi calls `get_family_policies` or answers from the snapshot, a card appears with amounts from the database, no digits in speech.
2. Tick a document by voice ("నేను ఫోటోలు తీశాను"): `toggle_checklist_item` runs; `recall_my_progress` afterwards reflects it; the row is in `checklist_items`.
3. Stop the backend mid-session and ask for a policy: Didi says she does not know and points to the volunteer (no hang beyond 3 s).
4. Ask "will my claim be approved?": neutral refusal, guard or prompt, logged.
5. Ask for help: a task appears on the volunteer's dashboard list for that family.
Record time from end of speech to first audio for 10 turns (the theatre popover's `TurnLog`).

## Phase acceptance

1. `cd backend && uv run python -m pytest -q` and `cd frontend && npx tsc -b && node --test tests/*.test.mjs && npx vite build`: all pass.
2. `git diff --stat -- frontend/vite.config.ts frontend/src/screens/volunteer backend/families.py backend/documents.py backend/auth.py`: empty.
3. `git diff -- backend/app.py`: only `create_token`, `create_ui` and import lines.
4. `grep -rn "POLICIES\|seed" frontend/src/live/tools.ts`: no match.
5. `grep -rn "AIza\|gsk_" .`: no match.
6. `wc -l` on every new or changed file: under 400.

## Hand-back

README's list, plus: Task 0 findings, the Task 6 results file (or "not run yet"), the number of tools per `(role, channel)` printed by the server.

## Review gate (reviewer runs)

- Re-run acceptance. Run a real session through `browser-reviewer`: console clean, network panel shows `/api/agent/tool` calls with no identity fields in bodies, cards come from `/card`.
- Read `create_token`: identity only from the actor, ladder rungs all carry the snapshot, no key in logs.
- Read `actions.py`: every write inside `transaction`, parameterised SQL, success only after commit.
- Confirm the scripted mode path is untouched with the backend off.
