# Agent nodes (spec)

Status: plan, nothing built (phase plans in `agent-plan/`). Written 2026-12-09. Owner of this file: the agent session. The volunteer-dashboard session owns
`backend/families.py`, `backend/documents.py`, `backend/auth.py` and `frontend/src/screens/volunteer/`; §9 lists what the agent
needs from them.

## 1. Assumptions (change these and the plan changes)

- **Two front ends, one core.** The family talks to Didi by voice (Gemini Live, as built). The volunteer works in a **text chat**
  (a normal chat model with tools and memory, no voice). Both call the **same server-side tool executor**, the same
  deterministic number layer and the same memory.
- **Volunteer and family data are one dataset.** Same SQLite database, same rows. Nothing is copied into an agent store.
  A request the family makes by voice appears on the volunteer's dashboard because it is a row in `field_worker_tasks`.
- **Numbers never pass through a model.** Models see and write tokens; code turns tokens into rupees and dates (§3).
- **OCR ingest and policy confirmation are dashboard endpoints**, not agent tools.
- Until a beneficiary login exists, the family's `actor_role` comes from a dev switch (§6).

## 2. The six nodes after decomposition

None of the nodes is a D3 agent loop. The only loop is the volunteer chat's tool loop, which is D2 (bounded).

| # | Node | Depth | Runs as |
|---|---|---|---|
| 1 | LoadContext | D0 | Server code. Voice: builds the locked system instruction at token mint. Chat: runs at the start of each turn. |
| 2a | Role gate | D0 | Tool list locked into the token per role (voice); per-request allow-list (chat). The executor re-checks both. |
| 2b | Intent routing | D1, inside the model | The model's own tool choice. No separate router call. |
| 2c | Forbidden asks | D0 | Prompt, then guard (voice: `guard.ts` stream watcher; chat: server-side text check before sending), then a cached neutral line. |
| 3a | VerifiedLookup | D0 | SQL through the shared domain functions. Returns tokens. |
| 3b | PolicyRAG | D0 retrieval, D1 paraphrase | Section 7. |
| 3c | Ops (volunteer) | D0 | Plain functions shared with the dashboard routes (§6). |
| 4 | Speak / Reply | D1 (the model) + D0 (guard) | Voice: Gemini Live. Chat: a streamed chat model. |
| 5 | PresentUI | D0 cards, D1 for A2UI | `show_card`, or `ui_gen.py` (Groq, validated, falls back to a fixed card). |
| 6 | Persist & Summarize | D0 write, D1 summary | Write-behind log queue; one cheap summary call after the session; regex PII scrub on its output. |

Escalation is not a node. It is the `request_volunteer_help` tool plus D0 triggers: lookup returns `escalate: true` on `no_data`
or a lapsed policy.

Loop limits already exist for voice (12 min, 40 tool calls per session, 6 per turn). The chat loop gets: `max_steps = 6`,
a per-LLM-call timeout of 15 s, a turn deadline of 25 s, and a token budget per turn. A run that hits a limit returns what it
has and offers `request_volunteer_help` / the dashboard. No plan or reflect call is added: if evals show the loop stalls,
add them then.

## 3. Deterministic number layer

- Tools return **tokens**, never values: `⟦card:policy.<id>⟧` (exists) and `⟦val:policy.<id>.sum⟧`, `⟦val:policy.<id>.renewal⟧`,
  `⟦val:claim.<id>.deadline⟧`, `⟦val:policy.<id>.premium⟧` (new).
- A token is valid only if a tool issued it **in this session** (the `issued` set already used by `show_card`).
- **Expansion happens in code**, after the model finishes a sentence: `⟦val:…⟧` becomes `₹5,00,000` or `12 Jan 2027` from the database.
- **Check before sending (chat):** any digit run outside a token, or an unissued token, fails the sentence. Retry once with the
  violation fed back, then replace the sentence with a neutral line and log a `guard_trip`. Streaming note: buffer from `⟦`
  to `⟧` so a token split across chunks is never shown raw.
- **Voice** keeps `guard.ts` as the backstop and the card for the number, as built.
- Policy clauses contain numbers ("72 hours"). The model gets the clause with digits masked (`⟦n1⟧`); the UI card shows the
  verbatim clause. See §7.

## 4. Tool catalog: sync or async, and the wait budget

Rule: **a call is synchronous when the model's next sentence depends on its result, or when it must not claim success before
the commit.** Everything else is asynchronous. D0 database work is milliseconds, so blocking costs one model round trip, not
tool time. That is why writes are blocking: the commit is about 2 ms and the confirmation is honest by construction.

| Tool | Front end | Class | Budget |
|---|---|---|---|
| `set_emotion`, `show_card`, `open_page` | voice | **Async**: NON_BLOCKING, UI effect only | answer `{ok}` at once |
| `show_ui` | voice | **Async**: skeleton card now, A2UI when ready | Groq 1-3 s; 6 s timeout then fixed card; cached by `(what, facts, lang)` |
| `get_family_policies`, `get_claim_checklist`, `recall_my_progress` | voice | **Sync read** | p95 20 ms |
| `get_policy_passage` | voice + chat | **Sync read** | p95 30 ms (FTS5) |
| `toggle_checklist_item`, `request_volunteer_help` | voice | **Sync write**: commit, then the effect card | p95 20 ms |
| `select_family`, `list_pending_cases` | chat | **Sync read** | p95 50 ms |
| `update_case_status` | chat | **Sync write** + audit row | p95 30 ms |
| `generate_handoff_summary` | chat | **Async job**: returns a job id, the summary streams into a card | LLM 2-6 s |
| OCR extraction | dashboard | **Async job**, polled by the dashboard | seconds to a minute |
| Index a policy's chunks | background | **Async**, triggered after verify / upload | not user-visible |
| Pre-generate A2UI panels per claim event | background | **Async**, after index | warms the cache |
| Turn / tool / llm-call logs | all | **Write-behind queue**, one writer thread | never blocks a reply |
| Memory summary | background | **Async**, on session close or 60 s idle, keyed by session id so it is idempotent | not user-visible |

Tool sets stay small because the role lock is in the token: family = 10 tools, volunteer chat = 7 (`get_family_policies`,
`get_claim_checklist`, `get_policy_passage`, `select_family`, `list_pending_cases`, `update_case_status`,
`generate_handoff_summary`). Volunteers do not get `ingest_policy_document` or `confirm_policy_record`.

## 5. Wait-time optimisation

Targets, not measurements (nothing is timed yet; the first run in §10 measures them): voice first audio p50 ≤ 1.2 s, p95 ≤ 2.5 s
(model-dominated); chat first token ≤ 1.5 s, a three-tool turn ≤ 6 s; tool side p95 ≤ 50 ms.

1. **Put the safe snapshot in the locked system instruction at token mint** (policy kinds, statuses, card tokens, open claims,
   memory bullets). The model rarely needs `get_family_policies`, which removes a model-to-tool round trip, the biggest
   avoidable wait. It also cannot be tampered with, and replaces the client-sent context packet. Tokens in the snapshot are
   pre-registered in the session's `issued` set.
2. **Mint the token while the consent sheet is open**, not after the tap (token window is 1 minute; rate limit is 6 a minute).
3. **Keep tool outputs tiny** (under 1 KB): fewer input tokens, faster time to first audio.
4. **Parallel independent reads** in one model turn (thread pool). Writes run in order.
5. **A2UI**: skeleton immediately, cache by key, and pre-generate panels for the four claim events after a policy is verified.
6. **Prompt caching (chat)**: static prefix first (system prompt, tool schemas), volatile context after. Cuts first-token time and cost.
7. **SQLite**: routes that touch it are plain `def` (FastAPI threadpool), never `async def` blocking the loop. Keep write
   transactions tiny; one writer thread drains the log queue so logging never fights the dashboard's edits (WAL lets readers continue).
8. **Filler only when needed**: the existing `thinking` pose at 1 s; a cached "one moment" clip only if a blocking tool passes 800 ms (should not happen).
9. **Timeouts everywhere**: D0 tool 300 ms hard cap, LLM call 15 s, turn 25 s, retry reads once, never retry writes.

## 6. How the data is connected (one dataset, two actors)

**One write function per action, two callers.** The dashboard's route and the agent's tool call the same plain function, so
validation, the `claims`/`tasks` change and the audit row are identical. Today the edit logic sits inside route handlers in
`families.py`; the dashboard session extracts it (§9).

- **Actor.** New `backend/actor.py` (agent-owned) adds `current_actor` → `Actor{user_id, role, beneficiary_id|None, lang}` and
  `scoped_family(actor, family_id)`. A volunteer's actor comes from the existing signed cookie, unchanged. A family's actor
  comes, **only when `SURAKSHA_DEV=1`**, from a dev switch (`?as=beneficiary:<id>` stored in a cookie). `auth.py` is not edited.
- **Scope.** Family actor: its own `beneficiary_id`, no parameter, so no cross-family call is expressible. Volunteer actor:
  `select_family(id)` goes through the existing `scoped_beneficiary` rule (404 plus a `denied` audit row) and is stored as the
  session's active family.
- **Shared derived facts.** `policy_status` (`lapsed` / `renewal_due` / `active`) is computed in `families.py` from
  `renewal_date`. The agent must import the same function, never reimplement it. Move it, `today()` and the constants to
  `backend/domain.py` so both sides depend on a neutral module.
- **Audit.** Agent writes call `audit(...)` with `detail = {"via": "agent", "session": …}`.

### Gaps in the 0001 schema (agent-owned migration `0002_agent.sql`, additive only)

| Need | Gap | 0002 change |
|---|---|---|
| Family-scoped retrieval | `kb_chunks` has no family, policy, document or page, so a search would **leak across families** | add `beneficiary_id`, `policy_id`, `document_id`, `page`, `topic` (closed `CHECK`), `char_start`, `char_end`, `bbox` (JSON, null). `NULL` family = public scheme catalogue. Add a trigram FTS table. |
| Checklist ticks ("I took the photos") | `claim_documents` needs an uploaded document | new `checklist_items(beneficiary_id, policy_id, requirement_id, state, updated_via, updated_at)`, composite foreign keys like the other tables, `UNIQUE (beneficiary_id, requirement_id)` |
| Help request → volunteer inbox | `field_worker_tasks` has no source, policy or note | add `source` (`volunteer` / `beneficiary_request` / `system`), `policy_id`, `note` |
| Filing progress | `claims.preparation_status` is document prep, not filing | add `claims.stage`: `not_started`, `docs_ready`, `bank_visit`, `submitted`, `closed` (decision in §11) |
| Memory | `agent_events.kind` is a closed `CHECK` and cannot gain a value | new `agent_memory(scope, user_id, beneficiary_id, bullet ≤ 200 chars, session_id)` |
| Volunteer's active family and per-session caps | no session state | new `agent_sessions(session_id, user_id, active_beneficiary_id, tool_calls, started_at, last_seen)` |
| LLM call log (tokens, latency) | none | new `llm_calls(component, model, in_tokens, out_tokens, latency_ms, ok, session_id)` |

## 7. PolicyRAG

Goal: "where does it say that?" returns `{doc_id, page, quote_span}` so the UI highlights the real paper, and the quote is
verbatim.

**Design (cheapest that is safe):**
1. **Topic first.** `get_policy_passage(policy_id, topic)`: `topic` is a closed enum (`coverage`, `exclusions`, `claim_documents`,
   `deadline`, `contact`). The model maps the family's Telugu or English question to the enum (the LLM's strength). Code looks
   up chunks by `(policy_id, topic)`. No language problem and no ranking.
2. **Tag at ingest, not at query time.** When a policy is verified, a background job splits each page into chunks and tags a
   topic. A volunteer confirms the policy anyway, so the tags are reviewed along with it.
3. **Keyword fallback** for free-text questions: FTS5 with the **trigram** tokenizer, scoped to the family, top 3, and only
   returned above a score threshold. Below the threshold: `no_passage`, and Didi says she does not know and names the
   volunteer. Prefer a missed answer to a wrong clause.
4. **Verbatim by construction.** The tool returns stored chunk text. The model never writes the quote. If it cites a span, code
   checks the span is a substring of the chunk, otherwise the whole chunk is shown.
5. **Embeddings deferred.** They would fix cross-language matching but add a dependency and send policy text to a service,
   against the "nothing leaves this machine" rule in the data-layer spec.

**Risks and evidence.** Measured 2026-12-09 with SQLite 3.50.4 on six short sentences I wrote (Telugu is machine-written, not
native-reviewed). This shows the mechanism, not recall on real papers.
- **Default tokenizer breaks Telugu words into consonant fragments.** The index held terms such as `ప`, `గ`, `టక`, `టల`. The
  query `పంట` (crop) matched only the exact word; it missed `పంటకు` and `పంటలో` until a prefix query (`పంట*`) was used.
  **Trigram** matched all three forms with no prefix and with no false match on a look-alike word (`పటం`, map). Use trigram.
- **No cross-language matching.** `crop` found only the English sentence; the Telugu sentences about crops were invisible. This is
  why the topic enum comes first.
- **Scanned papers.** If the page is a photo, highlighting needs OCR word boxes (`bbox`), not character offsets. Text PDFs
  can use offsets. Unknown until the extraction output format is fixed (§9).
- **OCR errors in Telugu** break exact keyword matches.
- **Numbers in clauses** break the "numbers never through a model" rule unless masked (§3).
- **Wrong clause is worse than no clause.** Hence top-3, a threshold, and `no_passage` as a first-class answer.

Type A evals: the quote is a verbatim substring; a family never sees another family's chunk (cross-family query returns
nothing); about 20 labelled Telugu and English queries give a recall figure; no digit run reaches the model.

## 8. Node 2a and the locked token

`/live/token` stops trusting the request body for identity. It builds the config from the `Actor`:
tools = role's declaration list; system instruction = prompt + snapshot (§5.1). The tool executor (`POST /api/agent/tool`,
cookie-authenticated, new `backend/agent_routes.py`) checks `tool ∈ role_tools(actor.role)` again and validates arguments with
Pydantic (it crosses a trust boundary). Distinct returns: `forbidden_role`, `invalid_args`, `unknown_tool`, `no_data`, `error`.

## 9. What the dashboard session must provide

See the message in the conversation that produced this file. Summary: extract write functions from the route handlers;
`backend/domain.py`; render `source = 'beneficiary_request'` tasks and `claims.stage`; call `agent.indexing.enqueue_index(policy_id)`
after verify / upload; the OCR extraction endpoint (async job, draft only, per-page text out); a chat dock that consumes the
agent's server-sent events; migration numbers `0003+`.

**Chat event stream** (`POST /api/agent/chat`, server-sent events): `text.delta {text}`, `card {token, payload}`,
`a2ui {surface}`, `tool.status {name, state}`, `done {usage}`, `error {kind}`.

## 10. Node 1: LoadContext, in detail

`agent/context.py`: `load_context(db, actor, lang) -> AgentContext`. Pure D0, no network, no model.

- **Input:** `Actor` (from the signed cookie or the dev switch), `lang`. No family id from the client.
- **Output (Pydantic):** `actor{role, first_name}`; `lang`; for a family: `members` (first names), `policies[{id, kind, scheme,
  status, review_status, cover_token}]`, `open_claims[{id, incident, prep_status, deadline_token|None}]`,
  `checklist_progress` counts, `open_help_requests` count; for a volunteer: assigned-family count, the active family or `None`,
  and the top reasons families need action (reuses the dashboard's `REASONS`); `memory` (≤ 5 bullets); `issued_tokens`.
- **Never in it:** sums, dates, premiums, policy numbers, phone numbers, surnames, raw ids outside tokens.
- **Failure:** no family → `no_family`, the session still opens and routes the user to the volunteer. Missing memory → empty list.
- **Rendering:** a fixed template to a short text block; the same data always renders the same text (golden-testable).

Type A evals, written before the code:
1. Scan the rendered text with the digit-run rule after removing tokens: no match. (Check scheme names for digits on the sample data.)
2. A family actor's context never contains any other family's data (parametrised over all 20 sample families).
3. Role matrix: family context lists no volunteer-only fields; volunteer context without an active family has no policy data.
4. Golden snapshot per role, per language.
5. p95 under 20 ms on the sample database.
6. Memory bullets pass the PII scrub.

## 11. Build order and open decisions

Order: (1) `actor.py`, `domain.py` move, `0002_agent.sql`, node 1 + 2a + executor; (2) lookup, checklist, help tools and their
wiring; (3) PolicyRAG, after the extraction output format is agreed; (4) chat loop and memory; (5) summarize job, handoff summary.

Open:
All three decided on 2026-12-09, see §12.

## 12. Decisions after review (2026-12-09)

The build is split into eight phases: `docs/design/agent-plan/README.md`. Where this section and an earlier one differ, this section wins.

1. **Family side has voice and chat.** Tool sets by channel: beneficiary voice 10, beneficiary chat 6, volunteer chat 7 (§4's counts were for voice and the volunteer).
2. **`claims.stage`** is a new column (`not_started`, `docs_ready`, `bank_visit`, `submitted`, `closed`); `preparation_status` stays as document preparation.
3. **Chat model** is chosen by an objective bake-off (Phase 5): cheapest that passes, no new dependency unless it wins by a stated margin.
4. **Roles** are named `beneficiary` and `volunteer`.
5. **Token kinds** are `card`, `val`, `item`, `family`, `claim`; ids the model passes back are always tokens.
6. **No quote-span citation (§7.4):** the chunk is the citation unit and the card highlights its range.
7. **Handoff brief is deterministic and synchronous (§4 row `generate_handoff_summary`):** built from verified rows with templates, no model call.
8. **`set_emotion`, `open_page`, `show_card`, `show_ui` run in the browser;** every other tool goes through the server executor.
9. **The context block is English** for both reply languages.
10. **Family retrieval requires `review_status = 'reviewed'`.**
