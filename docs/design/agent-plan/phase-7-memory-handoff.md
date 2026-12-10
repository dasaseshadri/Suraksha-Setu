# Phase 7: Memory, escalation and handoff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Give the agent a memory that carries non-personal "what this family still needs" notes between sessions, one shared rule set for when to hand a family to a human, and a deterministic bilingual handoff brief for the volunteer.

**Architecture:** Escalation is one pure function used by lookups, the loop and the context. Memory is written after a session closes by one cheap model call whose output is validated and scrubbed by code; reading it is a plain query. The handoff brief is built from verified rows with templates (no model) and shown as a card.

**Tech Stack:** Python 3.11+, Pydantic, SQLite, the chat model chosen in Phase 5. No new dependency.

**Spec:** `docs/design/agent-nodes-spec.md` §2 (node 6), §4, §6; `README.md` changes 5 and 10. Overview: `README.md`.

## Global Constraints

README's list applies. Phase-specific: a memory bullet is 1-200 characters, at most 3 per session, contains no digit run, no ₹, no `@`, no `http`, and no part (3+ letters) of any household member's or the volunteer's name; summarizing happens once per session (idempotent); a model failure writes nothing and raises nothing; family sessions read only `family`-scope bullets, volunteers read both scopes for the active family; the handoff brief never shows amounts or dates of an `unreviewed` policy; the brief needs no model call; transcripts posted by the browser are validated (at most 60 turns, 500 characters each).

## Review Focus

- Personal data surviving into memory (a name, a phone number, an amount) → `test_scrub_drops_names_numbers_phones`.
- A volunteer's private note appearing in a family's context → `test_family_never_reads_volunteer_scope`.
- The same session summarised twice (double close, idle sweep plus close) → `test_double_close_one_llm_call`.
- Memory growing without limit → `test_memory_pruned_to_50`.
- A brief that presents unverified OCR numbers as fact → `test_brief_unreviewed_policy_has_no_amounts`.
- A hostile or huge transcript posted on close → `test_close_body_validation`.

## Preconditions

Phases 1-6 merged. No dashboard asks.

---

### Task 1: Escalation rules (Tier 1)

**Files:**
- Create: `agent/escalation.py`
- Modify: `agent/lookup.py`, `agent/passage.py` (their ad-hoc `escalate` booleans call the new function), `agent/loop.py` (limit exits), `agent/context.py` (one context line)
- Test: `backend/test_agent_escalation.py`

**Interfaces:**
- Produces:
  - `Reason = Literal['no_data','lapsed','not_verified','deadline_soon','asked_for_human']`
  - `@dataclass(frozen=True) class Hint: reasons: tuple[Reason, ...]; suggest: Literal['request_volunteer_help']`
  - `def escalation_hint(db, sess: AgentSession, *, no_data: bool = False, not_verified: bool = False, now: datetime | None = None) -> Hint | None`
  - Rules (beneficiary sessions only; volunteers always get `None`): `lapsed` when any policy's `domain.policy_status` is `lapsed`; `deadline_soon` when an open claim's `intimation_deadline_at` is within 24 hours of `now`, its `stage` is `not_started`, and no open `beneficiary_request` task exists for that policy; `no_data` and `not_verified` come from the caller's flags; `asked_for_human` is set by `request_volunteer_help` itself. Returns `None` when no reason applies or when an open request already exists for every reason.
  - The existing `escalate: bool` in tool responses becomes `hint is not None` so earlier tests keep passing; `AgentContext` gains `escalation: list[str]` rendered as one English line.

- [ ] **Step 1: Write the failing tests:** `test_each_rule_alone` (table-driven, one case per reason), `test_volunteer_never_gets_a_hint`, `test_open_request_suppresses_hint`, `test_deadline_soon_boundaries` (23 h 59 m yes, 24 h 01 m no, stage `submitted` no), `test_hint_deterministic_with_injected_now`, `test_lookup_escalate_flag_matches_hint`, `test_loop_limit_exit_suggests_help_for_beneficiary_only`, `test_context_line_lists_reasons_without_digits`. Update the golden string in `test_agent_context.py` for the new context line and say so in the hand-back.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_escalation.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement and rewire the callers.
- [ ] **Step 4:** Run the full suite. Expected: PASS (Phases 2-6 tests still green).

Checkpoint.

---

### Task 2: Memory write and read (Tier 1)

**Files:**
- Create: `agent/memory.py`
- Modify: `agent/context.py` (read through `read_memory`), `agent/registry.py` only if a type is needed
- Test: `backend/test_agent_memory.py`

**Interfaces:**
- Consumes: `agent_memory`, `agent_events`, `agent/jobs.submit`, `llm.complete` and the chosen provider/model, `violations`, `calllog.log_llm_call`.
- Produces:
  - `class Turn(BaseModel)`: `role: Literal['user','assistant']`, `text: str` (≤ 500)
  - `class SummaryOut(BaseModel)`: `bullets: list[constr(min_length=1, max_length=200)]` with at most 3 items
  - `def read_memory(db, sess: AgentSession, limit: int = 5) -> list[str]`: newest first; scopes as in the constraints.
  - `def scrub(bullets: list[str], banned_parts: set[str]) -> tuple[list[str], list[str]]`: returns `(kept, reasons)`; `banned_parts` are lower-cased name parts of 3+ letters.
  - `def banned_name_parts(db, sess) -> set[str]`: household members' and the family user's names, plus the volunteer's.
  - `def summarize_session(db, sess: AgentSession, turns: list[Turn], *, complete: CompleteFn, provider: str, model: str) -> int`: no model call when there are no user turns or under 20 characters of user text; one model call with a fixed system prompt that asks for at most 3 bullets about what the user asked and still needs, no names, numbers, dates, amounts or contact details, and `{"bullets": []}` if nothing is worth keeping; JSON parsed and validated with `SummaryOut`; scrub; on any reason retry once with the reasons (not the text); still failing → drop the bad bullets. Inserts with `INSERT OR IGNORE`; scope `family` for a beneficiary session, `volunteer` for a volunteer session (with `beneficiary_id` = the active family, may be none); prunes to the newest 50 per `(scope, user_id, beneficiary_id)`. A marker row (`agent_events`, kind `turn`, payload `{"summary_for": <session_id>, "bullets": n}`) is written on success or on a validated empty result; its presence stops a second run. A provider failure writes nothing, no marker, and raises nothing. Returns the number of bullets stored. The call is logged with component `memory_summary`.
  - `def sweep_idle(db, now: float, idle_s: float = 60.0) -> int`: summarises chat sessions idle longer than `idle_s` that have no marker; called at the start of each `/api/agent/chat` request.

- [ ] **Step 1: Write the failing tests** (fake `complete` returning scripted JSON):
  - `test_scrub_drops_names_numbers_phones`: bullets with a member's first name, `50000`, `₹`, `98765`, an email, a URL are all dropped; a clean bullet is kept.
  - `test_summary_schema_enforced`: more than 3 bullets, a 201-character bullet and non-JSON are rejected or truncated per the schema; no exception escapes.
  - `test_retry_feeds_reasons_not_text`.
  - `test_empty_transcript_makes_no_llm_call`.
  - `test_double_close_one_llm_call`.
  - `test_provider_failure_writes_nothing_and_no_marker`.
  - `test_validated_empty_result_sets_marker`.
  - `test_memory_pruned_to_50`.
  - `test_family_never_reads_volunteer_scope`.
  - `test_volunteer_reads_both_scopes_for_active_family_only`.
  - `test_memory_appears_in_next_context`: after a stored bullet, `load_context` for a new family session lists it.
  - `test_summary_call_logged`.
  - `test_sweep_idle_summarises_once`.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_memory.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite. Expected: PASS.

Checkpoint.

---

### Task 3: Deterministic handoff brief (Tier 2; Telugu templates Tier 3)

**Files:**
- Create: `agent/handoff.py`, `agent/handoff_templates.json`
- Modify: `agent/registry.py` (register `generate_handoff_summary`, volunteer chat, no arguments), `agent/resolve.py` (`⟦card:handoff.<family_id>⟧` payload)
- Test: `backend/test_agent_handoff.py`

**Interfaces:**
- Produces:
  - `def build_handoff(db, sess: AgentSession) -> dict`: `{family_first_name, policies: [{scheme, status, reviewed, sumText?, renewalText?, policyNumber?}], claims: [{incident, stage, deadlineText?, missing: [name], ready_not_uploaded: [name]}], lines: {en: [str], te: [str]}}`. For a reviewed policy include the expanded amount, renewal date and policy number (the card is read by people, not a model). For an unreviewed policy include only scheme and "pending verification". `missing` = the open claim's requirements with no `claim_documents` row; `ready_not_uploaded` = missing ones that the family ticked as `have`. `lines` are produced from `handoff_templates.json` (Telugu marked `MACHINE DRAFT: needs native review`), same number of lines in both languages.
  - Tool `generate_handoff_summary()` → `{brief: '⟦card:handoff.<family_id>⟧'}` (issued) for the active family; `no_data` with `reason: 'no_active_family'` otherwise. Synchronous, no model call.

- [ ] **Step 1: Write the failing tests:**
  - `test_brief_unreviewed_policy_has_no_amounts` (policy 4 in the sample is unreviewed: its entry has no `sumText`, `renewalText` or `policyNumber`, and the lines say pending verification).
  - `test_missing_documents_match_data`: claim 2 (no linked document in the sample) lists its requirement as missing; claim 1 does not.
  - `test_ready_not_uploaded_uses_checklist`.
  - `test_amounts_equal_database_values`.
  - `test_lines_same_length_both_languages`.
  - `test_brief_scope`: a volunteer without an active family gets `no_data`; another volunteer's family never builds.
  - `test_no_model_call`: monkeypatch `llm.complete` to raise; building and the tool still succeed.
  - `test_model_sees_only_token`: the tool response has no digit run once tokens are stripped.
  - `test_card_endpoint_owner_only`.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_handoff.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite. Expected: PASS.

Checkpoint.

---

### Task 4: Session close and the voice transcript (Tier 2)

**Files:**
- Modify: `backend/agent_routes.py` (close route), `frontend/src/live/session.ts` (collect turns, post on close), `frontend/src/live/api.ts` (`closeSession`)
- Test: `backend/test_agent_close.py`, `frontend/tests/closeBody.test.mjs`

**Interfaces:**
- Produces:
  - `POST /api/agent/session/{sessionId}/close` body `{turns: [{role: 'user'|'assistant', text: str}]}` (voice; chat ignores the body and uses the session's own history): validates (at most 60 turns, each 1-500 characters, roles closed), returns 202 immediately, submits `summarize_session` to `jobs`. 404 for an unknown or foreign session; calling twice is harmless.
  - `buildCloseBody(turns: {role: string; text: string}[]): {turns: {role: 'user'|'assistant'; text: string}[]}` in `frontend/src/live/api.ts`: maps `heard` to `user` and `said` to `assistant`, caps at 60 turns and 500 characters.
  - `session.ts` accumulates caption/heard text per turn and posts once when the session reaches `closed` or `error` (use `fetch` with `keepalive: true`; failure is ignored).

- [ ] **Step 1: Write the failing tests:** backend: `test_close_requires_actor`, `test_close_body_validation` (61 turns, 501 characters, bad role → 422), `test_close_returns_202_and_summarises_once`, `test_close_foreign_session_404`, `test_chat_close_uses_server_history`; frontend: `test_buildCloseBody_caps_and_maps`.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_close.py -q` and `cd frontend && node --test tests/closeBody.test.mjs`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `cd backend && uv run python -m pytest -q` and `cd frontend && npx tsc -b && node --test tests/*.test.mjs && npx vite build`. Expected: all pass.

Checkpoint.

---

## Phase acceptance

1. Full backend and frontend suites pass (commands above).
2. `cd backend && uv run python -m pytest test_agent_escalation.py test_agent_memory.py test_agent_handoff.py test_agent_close.py -v`: paste the output.
3. A scripted demonstration (a short test or script run with the fake provider): two sessions for one family, the first leaves a bullet, the second's context shows it; paste the rendered context line.
4. `git diff --stat -- backend/families.py backend/documents.py backend/auth.py frontend/src/screens/volunteer`: empty.
5. `grep -rn "while True" agent`: no match. `wc -l` on new files: under 400.

## Hand-back

README's list, plus: the exact summary system prompt, the rendered handoff `lines` for one reviewed and one unreviewed family (both languages), and the Telugu templates listed for native review.

## Review gate (reviewer runs)

- Re-run acceptance. Read `scrub` and `banned_name_parts` against real sample names; try to smuggle a name into a bullet in a different case or inside a longer word.
- Confirm `summarize_session` cannot raise into the close route and writes no marker on provider failure.
- Confirm the brief's unreviewed branch cannot be reached with amounts, and that no model import exists in `handoff.py`.
- `agent-pipeline-tester` on `memory.py` (validation at the boundary, retry once, failure behaviour, logging).
