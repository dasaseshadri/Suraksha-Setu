# Agent build plan: overview

Plans for building the agent layer in `docs/design/agent-nodes-spec.md`. Each phase is done by **one fresh session**; the
reviewer session (the one that wrote these) reviews it when the user says "review phase N". A fresh session has not seen
the conversation: it reads this file, its phase file and the spec, and nothing else is assumed.

## Phases

| # | File | Delivers | Needs from the dashboard session |
|---|---|---|---|
| 1 | `phase-1-foundation.md` | Worktree, migration `0002`, `Actor` and dev switch, call-log writer | nothing |
| 2 | `phase-2-deterministic-core.md` | Number-token layer, guard (Python), tool registry + role gate, executor, read tools, LoadContext | `backend/domain.py` (ask 3) for the last two tasks |
| 3 | `phase-3-voice-wiring.md` | Family write tools, role-locked Live token with snapshot, browser tools forwarded to the server, cards from the database, guard parity, A2UI hardening | asks 2, 3 |
| 4 | `phase-4-policy-rag.md` | Chunking, topics, family-scoped index, `get_policy_passage`, verbatim cards | ask 5 and 6 only for real OCR input; sample text works without |
| 5 | `phase-5-chat-loop.md` | Model bake-off, bounded tool loop, text number guard, prompts | nothing |
| 6 | `phase-6-chat-surface.md` | Volunteer tools, `POST /api/agent/chat` (SSE), family chat UI, the end-to-end "connected data" test | asks 2, 4, 7, 9, 10 |
| 7 | `phase-7-memory-handoff.md` | Memory write/read with PII scrub, escalation rules, deterministic handoff brief, session close | nothing |
| 8 | `phase-8-hardening.md` | Offline eval runner, latency measurement, injection and failure suites, cleanup | nothing |

Order is fixed except 4, which can swap with 5.

## Global constraints (every task in every phase)

- **Run tests with** `cd backend && uv run python -m pytest -q`. Frontend: `cd frontend && npx tsc -b && node --test tests/*.test.mjs`. Test files live flat in `backend/` as `test_agent_*.py`; the `agent/` package imports `backend` and vice versa (pythonpath is the repo root).
- **Money is whole rupees (`int`), dates are ISO text, no floats.** SQLite tables are `STRICT`, closed sets use `CHECK`, every foreign key is indexed (a test enforces it).
- **Migrations are additive.** Never edit `0001`. The agent owns `0002_agent.sql`. The dashboard session uses `0003+`. Before creating `0002`, list `backend/db/migrations/`; if `0002` already exists, take the next free number and say so in the hand-back.
- **Numbers never pass through a model.** Models read and write tokens only (`⟦card:…⟧`, `⟦val:…⟧`, `⟦item:…⟧`, `⟦family:…⟧`, `⟦claim:…⟧`); code expands them from the database.
- **Scope:** a foreign family is **404** (never 403) plus a `denied` audit row. A family actor has no family-id parameter anywhere.
- **Routes that touch SQLite are plain `def`**, never `async def` (the blocking call would stall the event loop).
- **Caps.** Voice: 12 min per session, 40 tool calls per session, 6 per turn. Chat: `max_steps = 6`, 15 s per LLM call, 25 s per turn, token budget per turn. D0 tool hard timeout 300 ms.
- **Log every LLM call** (component, model, tokens, latency) through `agent/calllog.py` from Phase 1 on.
- **No secrets.** Never log, echo, return or write a key. Do not write `.env`. No new dependency without a one-line justification in the hand-back; prefer the standard library and the SDKs already in `backend/pyproject.toml`.
- **Files stay under 400 lines.** No commented-out code. No unrequested refactors outside the phase's file list.
- **Telugu text written by a model is a machine draft.** Mark it `MACHINE DRAFT: needs native review` where it lives.
- **UI work** (Phases 3, 6): invoke the `impeccable` skill and read `~/.claude/references/house-design-floor.md` before editing; handle loading, empty, error and long content; keyboard access and visible focus; verify in a real browser.
- **Tests first.** Each task writes its failing tests, runs them to see them fail, then implements.

## Files the agent session must not edit (dashboard-owned)

`backend/families.py`, `backend/documents.py`, `backend/auth.py`, `frontend/src/screens/volunteer/`, `frontend/src/styles/volunteer.css`.
`backend/app.py` takes one `include_router` line from this side; keep that edit to the single line.
If a task seems to need one of those files changed, **stop and report it** instead of editing.

## Asks to the dashboard session

Asks 1-8 were sent already (see the spec's §9 and the conversation). Two more, needed by Phase 6:

```text
9. Expose a plain function for the volunteer's "who needs action" list, e.g. families_needing_action(db, volunteer_id) -> list[dict]
   with the same fields and ordering GET /api/families returns (id, name, village, language, reasons, counts). The route becomes a
   thin wrapper. The agent's list_pending_cases calls it, so the dashboard and the agent can never disagree on who is first.
```

```text
10. The extracted write functions (set_claim_stage, set_task_status, ...) take a keyword `via: str = "dashboard"` and record it in the
    audit row's detail JSON. The agent passes via="agent", so the activity trail shows who acted.
```

If an ask is not met when a phase needs it, the phase file says what to do: usually "do the tasks that do not need it, then stop and report."

## Changes to the spec made while planning

1. Family side has **voice and chat**. Tool sets by channel: beneficiary voice 10, beneficiary chat 6, volunteer chat 7.
2. Roles are named `beneficiary` and `volunteer`.
3. Token kinds: `card`, `val`, `item`, `family`, `claim`. Ids the model passes back are always tokens, never bare numbers.
4. **No quote-span citation.** The chunk is the citation unit; the card highlights the chunk's range.
5. **Handoff summary is deterministic (D0) and synchronous**, not an LLM job. It is a bilingual card built from verified rows.
6. `set_emotion`, `open_page` and `show_card` run in the browser (no network hop); everything else goes to the server executor.
7. `claims.stage` is a new column (decided).
8. The chat model is chosen by the Phase 5 eval, cheapest that passes; no new dependency unless it wins by a stated margin.
9. The context block the model reads is English for both languages; only the reply language changes.
10. Policy text is retrievable by a family only when `review_status = 'reviewed'`.

## How a phase session runs

Paste this to the new session (fill in N):

```text
Read docs/design/agent-plan/README.md, docs/design/agent-plan/phase-N-*.md and docs/design/agent-nodes-spec.md. Then use
superpowers:executing-plans to implement Phase N task by task in the worktree for feat/agent-core (create it in Phase 1; reuse it
after). Follow the global constraints, never edit the dashboard-owned files, and do not commit or push until I say so. Stop and
report if a precondition is unmet. When done, write the hand-back report exactly as the phase file lists it.
```

**Commits.** The user's rule is to commit only when asked. A phase ends with a "checkpoint" (full suite green, nothing committed). When the user says so, commit with Conventional Commits on `feat/agent-core`, one commit per task, never to `main`, never a force-push.

**Model tiers** (per task, suggestion): Tier 1 Opus for security-critical or design-defining code (tokens, guard, role gate, executor, loop, PII scrub); Tier 2 Sonnet for integration and the rest; Tier 3 Antigravity (`agy-delegate`) for trivial self-contained pieces (JSON extraction, prompts' boilerplate, small UI parts).

## Hand-back report (every phase)

The implementing session pastes, verbatim and not summarized:
1. `git status --short` and `git diff --stat` for the phase.
2. The full output of `cd backend && uv run python -m pytest -q` (and the frontend commands if the phase touched `frontend/`).
3. The phase's own acceptance commands and their output.
4. A list of deviations from the plan, each with the reason. "None" if none.
5. Any dependency added, with its one-line justification.
6. Anything that failed, skipped or was left, and why.

## Review protocol (the reviewer, after "review phase N")

1. Re-run the full suite and the phase's acceptance commands myself; compare with the hand-back.
2. Read the diff against the plan: every task's files, signatures and named tests exist; no extra files or abstractions.
3. Check the phase's **Review gate** list and the global constraints (secrets, file size, forbidden files, scope rule, caps).
4. Run `bloat-preventer` on the diff; run `agent-pipeline-tester` on Phases 5, 6 and 8; run `browser-reviewer` on Phases 3 and 6.
5. Report findings ranked, each with the file and line, failures verbatim. Verdict: accept, accept with listed fixes, or redo.
The reviewer does not make the fixes; the phase session does.
