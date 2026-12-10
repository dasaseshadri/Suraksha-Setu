# Phase 4: Policy RAG Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Let Didi (voice or chat) answer "where does it say that?" from the family's own verified policy text, with a card that shows the verbatim clause, using a topic lookup first and a trigram keyword search as fallback.

**Architecture:** When a policy is verified, a background job splits its pages into chunks, tags each with a closed topic, and stores them in `kb_chunks` scoped to the family and policy. `get_policy_passage` looks up by `(policy, topic)` and falls back to a scoped trigram search above a score threshold. The model receives the clause with digits masked; the card fetched by token carries the verbatim text, page and highlight range.

**Tech Stack:** SQLite FTS5 (trigram), Python standard library, Pydantic. No new dependency.

**Spec:** `docs/design/agent-nodes-spec.md` §7 (and `README.md` change 4: no quote-span citation, 10: reviewed policies only). Overview: `README.md`.

## Global Constraints

README's list applies. Phase-specific: a family sees only chunks whose `beneficiary_id` equals its own **and** whose policy is `reviewed`; chunks with null `beneficiary_id` (public catalogue) are never returned by this tool; model-visible text has no digit run; the chunk is the citation unit; a missed answer is preferred to a wrong clause; Telugu fixture text is machine draft; query length ≤ 80 characters.

## Review Focus

- A search leaking another family's text → `test_cross_family_never_returned`, `test_public_catalogue_never_returned`.
- Search syntax in the query breaking or widening the match (`"`, `OR`, `*`, `NEAR(`) → `test_fts_operator_injection_is_inert`.
- An unreviewed (possibly mis-OCR'd) policy being quoted → `test_unreviewed_policy_not_verified`.
- A clause's numbers ("72 hours") reaching the model → `test_model_text_masks_numbers_card_keeps_them`.
- A weak keyword match presented as an answer → `test_junk_query_returns_no_passage`.
- Re-indexing doubling the chunks → `test_index_is_idempotent`.

## Preconditions

- Phases 1-3 merged. Dashboard asks 5 (call `agent.indexing.enqueue_index(policy_id)` after verify and upload) and 6 (OCR output format) are **not required**: this phase indexes from the sample's own text and from fixtures, and defines the interface for real pages. If ask 6 is already answered, implement `load_pages` for it (Task 3); if not, leave `load_pages` returning `[]` and say so in the hand-back.

---

### Task 1: Chunking (Tier 2)

**Files:**
- Create: `agent/chunking.py`
- Test: `backend/test_agent_chunking.py`

**Interfaces:**
- Produces:
  - `class Word(BaseModel)`: `text: str`, `bbox: tuple[float, float, float, float]`
  - `class Page(BaseModel)`: `page: int`, `text: str`, `lang: Literal['te','en']`, `words: list[Word] | None = None`
  - `class Chunk(BaseModel)`: `page: int`, `text: str`, `char_start: int`, `char_end: int`, `lang: str`, `bbox: list[tuple[float,float,float,float]] | None`
  - `def chunk_pages(pages: list[Page], max_chars: int = 600) -> list[Chunk]`: splits on blank lines, then sentence ends (`.`, `?`, `!`, `।`, newline), never inside a word, never starting a chunk with a combining mark; offsets satisfy `page.text[char_start:char_end] == text`. `bbox` is filled from `words` when present, else `None`.

- [ ] **Step 1: Write the failing tests:**
  - `test_offsets_round_trip`: for English and Telugu fixture pages, every chunk's text equals the slice of its page.
  - `test_no_chunk_starts_with_combining_mark`: `unicodedata.category(chunk.text[0])` is not `Mn`/`Mc` for any Telugu chunk.
  - `test_respects_max_chars_except_single_long_sentence`.
  - `test_empty_and_whitespace_pages_yield_nothing`.
  - `test_bbox_collected_from_words`: words inside the chunk's range contribute boxes; none outside.
  - `test_chunks_cover_text_without_overlap`: concatenating chunk ranges never overlaps and loses no non-whitespace character.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_chunking.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement. Approach: scan sentence boundaries with a regex over the page text, then pack sentences up to `max_chars`.
- [ ] **Step 4:** Run. Expected: PASS.

Checkpoint.

---

### Task 2: Topic tagging (Tier 2; word lists Tier 3)

**Files:**
- Create: `agent/topics.py`, `agent/topic_keywords.json`
- Test: `backend/test_agent_topics.py`

**Interfaces:**
- Produces: `TOPICS = ('coverage','exclusions','claim_documents','deadline','contact')`; `def tag_chunk(text: str, lang: str) -> str | None` using keyword lists per topic and language from `topic_keywords.json` (mark the Telugu lists `MACHINE DRAFT: needs native review`); `None` when no topic scores, or when the top two tie.
- Eval fixture: `agent/evals/topic_cases.json` with at least 12 labelled sentences (6 English, 6 Telugu), covering every topic and two ambiguous ones that must return `None`.

- [ ] **Step 1: Write the failing tests:** `test_topic_accuracy_on_labelled_cases` (prints the accuracy; asserts `>= 0.8`), `test_ambiguous_returns_none`, `test_unknown_language_returns_none`, `test_only_closed_topics_returned`.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_topics.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement: lower-case, substring count per topic (Telugu is agglutinative, so substrings, not whole words).
- [ ] **Step 4:** Run. Expected: PASS; paste the printed accuracy.

Checkpoint.

---

### Task 3: Family-scoped indexing and the job runner (Tier 1)

**Files:**
- Create: `agent/indexing.py`, `agent/jobs.py`
- Test: `backend/test_agent_indexing.py`

**Interfaces:**
- Consumes: `chunk_pages`, `tag_chunk`, `backend.db.core` (`open_db`, `transaction`).
- Produces:
  - `agent/jobs.py`: `submit(fn: Callable[..., None], *args) -> None` (single worker thread, never raises into the caller), `drain(timeout: float = 5.0) -> bool`.
  - `def index_pages(db, policy_id: int, document_id: int | None, pages: list[Page]) -> int`: in one transaction deletes the chunks for `(policy_id, document_id)` and inserts the new ones with the policy owner's `beneficiary_id`, `source = f'policy:{policy_id}'`, `topic` from `tag_chunk`; returns the chunk count.
  - `def index_sample_text(db, policy_id: int) -> int`: builds pages from the sample's own columns (`coverage_summary` → English page 1, `exclusions_summary`, each `claim_requirements.description`) and calls `index_pages`.
  - `def load_pages(db, policy_id: int) -> list[Page]`: reads real OCR output when its format is known; returns `[]` otherwise.
  - `def enqueue_index(policy_id: int) -> None`: `jobs.submit` of: open a connection, `pages = load_pages(...)`, then `index_pages` (or `index_sample_text` when `pages` is empty). Returns immediately; a stub-safe no-op if the policy does not exist.
  - CLI: `python -m agent.indexing --sample` indexes every sample policy.

- [ ] **Step 1: Write the failing tests:**
  - `test_index_is_idempotent`: indexing the same policy twice leaves the same row count.
  - `test_chunks_scoped_to_policy_owner`: every inserted row has the owner's `beneficiary_id` and the policy id.
  - `test_reindex_replaces_old_text`: after changing the pages, old text is gone and the trigram index no longer matches it.
  - `test_enqueue_returns_immediately_and_indexes`: `enqueue_index(1)` returns in under 20 ms; after `jobs.drain()` rows exist.
  - `test_enqueue_unknown_policy_is_noop`.
  - `test_job_exception_is_swallowed`: a failing job does not stop the worker; the next job runs.
  - `test_index_sample_text_tags_topics`: coverage and exclusions chunks carry their topics.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_indexing.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement with `concurrent.futures.ThreadPoolExecutor(max_workers=1)` in `jobs.py`.
- [ ] **Step 4:** Run, then the full suite. Expected: PASS.

Checkpoint.

---

### Task 4: The passage tool and verbatim cards (Tier 1)

**Files:**
- Create: `agent/passage.py`, `agent/evals/rag_cases.json`
- Modify: `agent/registry.py` (register tool), `agent/resolve.py` (`card_payload` kind `passage`; `val:passage.<id>.page`), `agent/tokens.py` (`mask_numbers`, `format_page`)
- Test: `backend/test_agent_passage.py`

**Interfaces:**
- Produces:
  - `def mask_numbers(text: str) -> str`: replaces every ASCII or Telugu digit run with `[number]`.
  - `def format_page(n: int, lang: str) -> str`.
  - Tool `get_policy_passage(policy: str, topic: Literal['coverage','exclusions','claim_documents','deadline','contact'] | None = None, query: str | None = None)`, registered for beneficiary voice, beneficiary chat, volunteer chat; at least one of `topic`/`query` is required (`invalid_args` otherwise); `policy` is an issued `⟦card:policy.<id>⟧` token.
  - Success: `{passages: [{ref: '⟦card:passage.<chunk_id>⟧', text: <masked>, page: '⟦val:passage.<chunk_id>.page⟧'}]}` (at most 3, ordered by page then offset for topic lookups, by rank for search). Each `ref` is issued into the book.
  - Failure: `no_data` with `reason: 'no_passage' | 'not_verified'` and `escalate: true`.
  - Search: if `topic` is given and finds chunks, use them; otherwise (or when only `query`) run the trigram search scoped by `beneficiary_id` and `policy_id`: each term of at least 3 characters quoted with inner quotes doubled, joined with `AND`, then `OR` if empty; keep rows whose bm25 score passes `MIN_SCORE` (a module constant you calibrate in Step 3 and report).
  - `card_payload(⟦card:passage.<id>⟧)` → `{kind:'passage', text: <verbatim>, page, docId, charStart, charEnd, bbox, lang, scheme}` under the same issued-and-scoped rule.
  - `agent/evals/rag_cases.json`: two families, three policies, about 14 chunks (English and machine-draft Telugu), and at least 20 queries: `{family, policy, topic, query, expect_chunk | null}` where `null` means "must return no passage" (include English-query-against-Telugu-only-chunk, junk, and operator-injection queries).

- [ ] **Step 1: Write the failing tests** (fixtures load `rag_cases.json` into a temporary database through `index_pages`):
  - `test_topic_lookup_returns_only_that_policy`.
  - `test_trigram_finds_telugu_inflection`: the query `పంటకు` finds a chunk containing `పంట`.
  - `test_english_query_does_not_find_telugu_only_chunk`: expected `no_passage` (documents the known limit).
  - `test_junk_query_returns_no_passage`: `xyzzy qwerty` → `no_data`, `reason 'no_passage'`, `escalate True`.
  - `test_cross_family_never_returned`: family 1's token for family 2's policy is not in the book → no data; even forcing the token into the book returns nothing.
  - `test_public_catalogue_never_returned`: a query matching the five `sample-catalogue` rows returns none of them.
  - `test_unreviewed_policy_not_verified`: `reason 'not_verified'`, `escalate True`.
  - `test_model_text_masks_numbers_card_keeps_them`: a clause containing `72` and `5,00,000`: the tool response has `violations(...) == []`, while `card_payload.text` equals the stored chunk body exactly (string equality).
  - `test_fts_operator_injection_is_inert`: queries `"`, `a OR b`, `*`, `NEAR(a b)` raise nothing and return results only for real term matches.
  - `test_recall_on_labelled_queries`: prints recall over the cases with an expected chunk and asserts every `null` case returns nothing; asserts recall `>= 0.8` on the topic-path cases.
  - `test_passage_latency`: p95 of 200 queries over a 500-chunk database is under 30 ms (print the figure).
  - `test_requires_topic_or_query`.
- [ ] **Step 2:** Run `cd backend && uv run python -m pytest test_agent_passage.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement; calibrate `MIN_SCORE` so that every `null` case misses and recall is highest; report the constant and the trade-off.
- [ ] **Step 4:** Run, then the full suite. Expected: PASS.

Checkpoint.

---

### Task 5: End-to-end through the executor (Tier 2)

**Files:**
- Test: `backend/test_agent_passage_e2e.py`
- Modify: none (this task only proves the wiring)

- [ ] **Step 1: Write the failing test:** `test_family_gets_passage_card_end_to_end`: dev-switch to a family with a reviewed policy; run `python -m agent.indexing --sample` logic in the fixture; create a session; call `get_family_policies`, then `get_policy_passage` with the returned `cover` token and `topic='exclusions'`; fetch the card from `GET /api/agent/session/{id}/card?token=...` and assert its text equals the stored chunk body. Add `test_volunteer_chat_gets_passage_only_for_active_family`.
- [ ] **Step 2:** Run it; expected FAIL until wiring is complete.
- [ ] **Step 3:** Fix any wiring gap (registry, session book, card route). No new files.
- [ ] **Step 4:** Run, then the full suite. Expected: PASS.

Checkpoint.

---

## Phase acceptance

1. `cd backend && uv run python -m pytest -q`: all pass.
2. Paste the printed topic accuracy, RAG recall, `MIN_SCORE` and p95 latency lines.
3. With `SURAKSHA_DATA_DIR` pointing at a temporary folder: `cd backend && uv run python -m agent.indexing --sample` runs without error, and `uv run python -c "from backend.db.core import open_db; print(open_db().execute('SELECT count(*) FROM kb_chunks WHERE beneficiary_id IS NOT NULL').fetchone()[0])"` prints a number greater than 0.
4. `git diff --stat -- backend/families.py backend/documents.py backend/auth.py`: empty.
5. `wc -l` on new files: under 400.

## Hand-back

README's list, plus: the calibrated `MIN_SCORE` and the misses at that setting; whether `load_pages` is implemented or returns `[]`; the Telugu fixture sentences listed for native review.

## Review gate (reviewer runs)

- Re-run acceptance; run the passage tool by hand for an English and an inflected Telugu query.
- Read `passage.py`: the query builder quotes and escapes every term; scope clauses on `beneficiary_id`, `policy_id` and `review_status`; no string-formatted SQL.
- Confirm the card payload text is read from the database, not from the model, and masked text never reaches `card_payload`.
- Check `rag_cases.json` includes must-miss cases and that the Telugu is marked as machine draft.
