# Phase 6: Chat surface and volunteer tools Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Expose the chat loop as a streaming endpoint for both roles, give the family a text chat, give the volunteer chat its tools, and prove the headline requirement: family and volunteer work on the same rows.

**Architecture:** `POST /api/agent/chat` authenticates the actor, runs `run_turn` on a worker thread and streams its events as server-sent events. `frontend/src/chat/` holds the event parser, types and a `useChat` hook that both the family chat (this phase) and the volunteer dock (dashboard session) use. Volunteer tools call the dashboard's own functions, so a change made by the agent is the same change a dashboard click would make.

**Tech Stack:** FastAPI `StreamingResponse`, Python threads and queues, React/TypeScript, `node --test`.

**Spec:** `docs/design/agent-nodes-spec.md` §4, §6, §9 (chat event stream). Overview: `README.md`.

## Global Constraints

README's list applies. Phase-specific: the chat route is a plain `def` that streams from a worker thread; one turn at a time per session (409 otherwise); 20 turns a minute per session (429); user text 1-1 000 characters; events are exactly `session`, `text.delta`, `card`, `tool.status`, `done`, `error`; an `error` event carries a kind and never message text; the volunteer's active family is stored in `agent_sessions` and every family-touching tool goes through `scoped_family`; volunteer tools never take a bare family or claim id, only tokens issued in the session (or a name for `select_family`); the dashboard-owned files are not edited; UI follows `impeccable` and the house design floor.

## Review Focus

- A volunteer reaching a family that is not theirs by token, name or guess → `test_select_family_foreign_denied_and_audited`, `test_name_never_matches_outside_assigned_families`.
- Agent and dashboard disagreeing on who needs action first → `test_list_pending_cases_matches_dashboard_order`.
- A stage change by the agent that skips the dashboard's validation or audit → `test_update_case_status_uses_dashboard_function_and_audits_via_agent`.
- A stream that hangs, double-runs a turn, or leaks provider text on failure → `test_provider_error_event_and_stream_closes`, `test_concurrent_turn_409`.
- A client that disconnects mid-turn leaving the loop running → `test_loop_stops_when_cancelled`.
- Chat UI with no family chosen, a 401, a slow reply, an empty history or a very long answer → manual checks in Task 2.

## Preconditions

- Phases 1-5 merged (the chat model is chosen; `agent/llm.py` has one provider).
- **Tasks 1-2 need nothing from the dashboard session.** **Task 3 needs** `families_needing_action(db, volunteer_id)` (ask 9) and the extracted `set_claim_stage(db, actor_id, beneficiary_id, claim_id, stage, note, via='dashboard')` and `set_task_status(...)` (asks 2 and 10). Check by importing them in the worktree. If missing: finish Tasks 1-2, then **stop and report**; do not reimplement them.

---

### Task 1: Chat endpoint (Tier 1)

**Files:**
- Create: `backend/agent_chat.py`
- Modify: `backend/app.py` (one `include_router` line), `agent/loop.py` (add a `should_stop: Callable[[], bool] = lambda: False` argument checked before each step)
- Test: `backend/test_agent_chat.py`

**Interfaces:**
- Consumes: `CurrentActor`, `create_session`, `get_session`, `run_turn`, `llm.complete` and the chosen provider/model constants.
- Produces:
  - `POST /api/agent/chat` body `{sessionId: str | None, text: str, lang: 'te' | 'en' | None}`; creates a chat session when `sessionId` is null (lang defaults to the actor's); first event `session {sessionId}`; then the loop's events; always ends with `done` or `error`.
  - Response `text/event-stream`, `Cache-Control: no-cache`, frames `event: <name>\ndata: <json>\n\n`.
  - 401 JSON before streaming when there is no actor; 404 for an unknown or foreign session; 409 `{error:'turn_in_progress'}`; 429 with `Retry-After`; 422 for bad text.
  - Module-level `_complete = llm.complete` that tests replace; a disconnected client sets a flag that `should_stop` reads.

- [ ] **Step 1: Write the failing tests** (a helper parses the stream into `(event, data)` pairs; the fake `_complete` is scripted):
  - `test_requires_actor_401_json`.
  - `test_stream_event_order`: first `session`, last `done`, `text.delta` events between, all frames valid JSON.
  - `test_empty_and_oversized_text_422`.
  - `test_foreign_session_404`.
  - `test_session_reuse_keeps_history`: the second turn's messages passed to `_complete` include the first turn.
  - `test_cards_in_stream`: a scripted tool call plus a reply with a card token produces a `card` event whose payload `kind` is `policy`.
  - `test_provider_error_event_and_stream_closes`: the fake raises with secret text → an `error` event of kind `upstream`, no secret anywhere in the body or logs, stream ends.
  - `test_concurrent_turn_409`: start a slow turn in a thread, post another on the same session.
  - `test_rate_limit_429`.
  - `test_loop_stops_when_cancelled`: call `run_turn` with `should_stop` returning True after the first step → status `limit` and no further `complete` calls.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_chat.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement. Approach: a `queue.Queue` fed by the worker thread running `run_turn`; the response generator drains it; a `finally` sets the stop flag.
- [ ] **Step 4:** Run, then the full suite. Expected: PASS.

Checkpoint.

---

### Task 2: Chat client library and family chat UI (Tier 2; components Tier 3)

**Files:**
- Create: `frontend/src/chat/sse.ts`, `frontend/src/chat/types.ts`, `frontend/src/chat/useChat.ts`, `frontend/src/screens/chat/FamilyChat.tsx`, `frontend/tests/sse.test.mjs`
- Modify: `frontend/src/screens/Agent.tsx` (a toggle to open the chat; nothing else), `frontend/src/i18n/lang.tsx` (labels)
- Not touched: `frontend/src/screens/volunteer/`, `frontend/vite.config.ts`

**Interfaces:**
- Produces:
  - `types.ts`: `ChatEvent = {event:'session', data:{sessionId:string}} | {event:'text.delta', data:{text:string}} | {event:'card', data:{token:string, payload:CardPayload}} | {event:'tool.status', data:{name:string, state:'running'|'ok'|'error'}} | {event:'done', data:{status:string, usage:{in:number,out:number}, suggest?:string}} | {event:'error', data:{kind:string}}`
  - `sse.ts`: `export function createSseParser(onEvent: (e: ChatEvent) => void): { push(chunk: string): void; end(): void }` (handles frames split across chunks, CRLF, comment lines, several frames per chunk; a frame with invalid JSON or an unknown event name is dropped and reported through `onEvent({event:'error', data:{kind:'bad_frame'}})`; a trailing partial frame at `end()` is discarded).
  - `useChat.ts`: `useChat({ lang }): { messages: Msg[]; status: 'idle'|'sending'|'error'; errorKind: string | null; send(text: string): Promise<void>; reset(): void }` where `Msg = {id, role:'user'|'assistant', text, cards: {token, payload}[], tools: {name, state}[]}`. Uses `fetch` with a streamed body; 401 sets `errorKind 'unauthenticated'`.
  - `FamilyChat.tsx`: message list, input, send button, cards via `DbCard` (Phase 3). States: no family chosen / unauthenticated, empty ("what would you like to know?"), sending (assistant bubble with progress), error with retry, long answers (scroll, no layout break). Keyboard: Enter sends, Shift+Enter newline, visible focus, `aria-live="polite"` on the message list. Telugu labels are machine draft.
  - The volunteer dock (dashboard session) imports `sse.ts`, `types.ts` and `useChat.ts` unchanged; keep them free of family-specific UI.

- [ ] **Step 1: Write the failing tests** `frontend/tests/sse.test.mjs`: `test_frame_split_across_chunks`, `test_crlf_frames`, `test_multiple_frames_one_chunk`, `test_comment_lines_ignored`, `test_invalid_json_frame_reports_bad_frame`, `test_unknown_event_reports_bad_frame`, `test_trailing_partial_discarded`.
- [ ] **Step 2:** Run `cd frontend && node --test tests/sse.test.mjs`. Expected: FAIL.
- [ ] **Step 3:** Implement `sse.ts`, `types.ts`, `useChat.ts`, then the component and the `Agent.tsx` toggle (invoke `impeccable`; read `~/.claude/references/house-design-floor.md` first; use existing tokens, not new hex values).
- [ ] **Step 4:** Run `cd frontend && npx tsc -b && node --test tests/*.test.mjs && npx vite build`. Expected: all pass.
- [ ] **Step 5 (browser):** with `SURAKSHA_DEV=1`, run against the real chat model when keys exist; otherwise create `agent/evals/fake_chat_server.py`, a dev-only script that mounts the app with a scripted `_complete` (no switch in shipped code), and verify: no family chosen state, empty state, a streamed reply with a card, the error state with retry, a 3 000-character reply, keyboard-only use, focus rings, console clean. Report screenshot file paths.

Checkpoint.

---

### Task 3: Volunteer tools (Tier 1) — needs asks 2, 9, 10

**Files:**
- Create: `agent/volunteer_tools.py`
- Modify: `agent/registry.py` (register), `agent/resolve.py` (`family` and `claim` tokens), `agent/lookup.py` (`get_claim_checklist` returns `claim: '⟦claim:<id>⟧' | None`, issued)
- Test: `backend/test_agent_volunteer.py`

**Interfaces:**
- Consumes: dashboard functions `families_needing_action(db, volunteer_id)` and `set_claim_stage(db, actor_id, beneficiary_id, claim_id, stage, note, via)`; `scoped_family`; `ToolCtx`.
- Produces (volunteer chat only):
  - `list_pending_cases(filter: Literal['all','lapsed','renewal_due','help_requested','claim_in_progress'] = 'all')` → at most 10 `{family: '⟦family:<id>⟧', first_name, village, reasons: [...]}` in the dashboard's own order, each family token issued; `help_requested` = open `beneficiary_request` tasks; `claim_in_progress` = a claim with `stage` not in (`not_started`, `closed`). No counts, no digits.
  - `select_family(family: str | None = None, name: str | None = None)`: exactly one given. A `family` token must be issued; `name` (≤ 40 characters) is matched case-insensitively against first names within the volunteer's assigned families only. One match selects; several return `{candidates: [{family, first_name, village}]}` and select nothing; none → `no_data`. Selection goes through `scoped_family` (404 → `no_data` plus the `denied` audit row), writes an `audit` row `select_family` with `via: agent`, stores `sess.active_beneficiary_id` and the `agent_sessions` column, and issues the family's snapshot tokens.
  - `update_case_status(claim: str, stage: Literal['not_started','docs_ready','bank_visit','submitted','closed'], note: str | None = None)`: `claim` must be an issued `⟦claim:<id>⟧` of the active family; calls `set_claim_stage(..., via='agent')`; returns `{stage}` (a label). `note` ≤ 300 characters, control characters stripped.
  - `get_family_policies`, `get_claim_checklist`, `get_policy_passage` already work for a volunteer through the active family (Phases 2 and 4).

- [ ] **Step 1: Write the failing tests:**
  - `test_list_pending_cases_matches_dashboard_order`: the family ids in the tool result (via the token map) equal the ids from `GET /api/families` for the same volunteer, in the same order.
  - `test_list_pending_cases_filters`: `help_requested` after a family help request contains that family and no one else without one.
  - `test_select_family_own_family`: selects, sets the active family, and the next `get_family_policies` returns that family's policies.
  - `test_select_family_foreign_denied_and_audited`: another volunteer's family token (forced into the book) → `no_data`, one `denied` audit row, active family unchanged.
  - `test_name_never_matches_outside_assigned_families`: a name that exists only in another volunteer's family → `no_data`.
  - `test_name_ambiguity_returns_candidates`: two families of one volunteer renamed to share a first name → `candidates`, nothing selected.
  - `test_select_requires_exactly_one_argument`.
  - `test_active_family_persists_in_agent_sessions`.
  - `test_update_case_status_uses_dashboard_function_and_audits_via_agent`: the stage changes, an audit row exists with `via: agent`, and the dashboard function was the writer (spy).
  - `test_update_case_status_requires_issued_claim_of_active_family`: a claim token of another family or an unissued one → rejected, nothing changes.
  - `test_update_case_status_invalid_stage_rejected`.
  - `test_note_sanitized`.
  - `test_beneficiary_cannot_call_volunteer_tools` (role matrix over the executor).
  - `test_volunteer_tool_results_have_no_digit_runs`: scan results for all sample volunteers.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_volunteer.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run, then the full suite. Expected: PASS.

Checkpoint.

---

### Task 4: The connected-data test (Tier 1)

**Files:**
- Test: `backend/test_agent_connected.py`

- [ ] **Step 1: Write the test** `test_family_and_volunteer_share_one_dataset`, driving real HTTP routes and executor calls (no model needed; chat calls use a scripted provider only where the loop is exercised):
  1. Pick a family whose open claim is crop-loss (found by SQL). As that family (dev switch), voice session: `get_family_policies`, then `request_volunteer_help(reason='claim_help', policy=<token>)` → `sent`.
  2. As the family's volunteer: `GET /api/families` shows the family with one more open task; a chat session's `list_pending_cases('help_requested')` contains the family; `select_family` it; `get_claim_checklist('crop_loss')` returns a `claim` token.
  3. `update_case_status(claim, 'docs_ready', note)` → `claims.stage == 'docs_ready'` in SQL.
  4. New family session: `recall_my_progress` mentions the stage label for documents-ready.
  5. As a different volunteer: `select_family` for that family → `no_data`, plus a `denied` audit row. As a different family: a toggle with the first family's item token → nothing written.
  6. Through the dashboard's task route, mark the task completed → the family's `recall_my_progress` shows no open help.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_connected.py -q`. Expected: FAIL before Task 3 is complete, PASS after.
- [ ] **Step 3:** Fix any wiring gap found (record each in the hand-back).
- [ ] **Step 4:** Run the full suite. Expected: PASS.

Checkpoint.

---

## Phase acceptance

1. `cd backend && uv run python -m pytest -q` and `cd frontend && npx tsc -b && node --test tests/*.test.mjs && npx vite build`: all pass.
2. `cd backend && uv run python -m pytest test_agent_connected.py -v`: paste the full output.
3. `git diff --stat -- backend/families.py backend/documents.py backend/auth.py frontend/src/screens/volunteer frontend/vite.config.ts`: empty.
4. `git diff -- backend/app.py`: the import and one `include_router` line (plus Phase 5's `get_key` delegation).
5. `grep -rn "while True" agent backend/agent_chat.py`: no match. `wc -l` on new files: under 400.

## Hand-back

README's list, plus: the exported API of `useChat` for the dashboard session (paste the type signatures), the verified event list, screenshots paths from Task 2, and each wiring gap fixed in Task 4.

## Review gate (reviewer runs)

- Re-run acceptance, then replay `test_family_and_volunteer_share_one_dataset` by hand in the browser: family asks for help, volunteer sees it on the dashboard and in chat, updates the stage, family sees the new stage.
- `browser-reviewer` on the family chat (console, keyboard, focus, long content, error and 401 states). `agent-pipeline-tester` on `backend/agent_chat.py` and `agent/volunteer_tools.py`.
- Read `volunteer_tools.py`: every family access through `scoped_family`; no bare ids accepted; dashboard functions called, not re-implemented.
