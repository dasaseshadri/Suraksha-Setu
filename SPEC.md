# SurakshaSetu Agent: Technical Specification

| | |
|---|---|
| Status | Draft v0.1 (2026-12-09) |
| Owner | Team Kavach, LTC Hackathon Challenge 3 |
| Scope | The **LangGraph.js agentic layer only** ("Insurance Assistant", Option B in `Designer.png`) |
| Audience | Engineers and coding agents implementing the agent. This file is the source of truth; code that disagrees with it is a bug in one or the other, so fix both. |

---

## 1. Purpose and scope

SurakshaSetu is a multilingual (Telugu, Hindi, Urdu, English) insurance assistant for rural families and the NGO field workers who support them. The agent turns a free-text or transcribed question into a **grounded, checkable answer**: which policy applies, what is covered, which claim documents are needed, which are missing, and what to do next.

### 1.1 In scope

- LangGraph.js `StateGraph`: language detection, intent classification, context resolution, tool nodes, response generation, guardrails.
- Deterministic business tools: Policy, Claims, Documents, Renewal, plus a knowledge-search (RAG) tool.
- The Postgres tables the agent needs (migrations and synthetic seed data) and the Qdrant knowledge index.
- An Express **router module** (`createAgentRouter`) exposing the agent over HTTP/SSE for the React frontend.
- **Document capture:** upload (mobile camera, or file browse of known sample documents in the web demo), local OCR, AI field extraction, user confirmation, and checklist update (section 7A).
- **Listen:** every answer and card can be read aloud in the user's selected language (section 7B).
- A CLI chat runner, an evaluation harness, and an LLM bake-off script.

### 1.2 Out of scope (other workstreams)

React/PWA UI, speech-to-text (Whisper; GroqCloud also hosts Whisper, which the voice workstream may use), Cloudflare R2 storage itself (the agent writes through a `FileStore` interface), the camera/gallery capture screens and the audio player UI, Redis, Frappe/ERPNext integration, the field-worker dashboard UI, authentication and user management (the host app supplies an authenticated principal, see 3.2), and the scheduled job that fires renewal reminders (the agent only exposes the pure function it would call).

### 1.3 Personas

| Persona | Needs |
|---|---|
| **Lakshmi** (rural beneficiary, Telugu speaker, low digital literacy) | Understand her policy, report a crop loss by typing or speaking, get a plain-language document checklist, see renewal dates |
| **Field worker** (NGO/trust staff, manages many families) | Switch between assigned families, see claim readiness and missing documents, support beneficiaries through claim preparation |

### 1.4 Success criteria

1. The crop-loss end-to-end flow in section 14 passes, in Telugu, with correct numbers.
2. No fact in any answer (amount, date, count, percentage, document name, policy status) is invented by the LLM. Verified by guardrail and evals.
3. Tools can never return data outside the caller's authorized families.
4. The same graph runs with any shortlisted open-weight model, on GroqCloud or local Ollama, by changing config only.

---

### 1.5 Hackathon context

Facts below come from the team's planning conversation and the problem statement; **verify them against the official hackathon guidelines document, which is not in this repo**.

- **Team and product:** Team Kavach, SurakshaSetu ("from insurance documents to claim readiness").
- **Problem statement (summary):** a Trust needs a simple, secure and accessible solution that helps rural families understand their insurance coverage, maintain basic policy information, receive renewal reminders and prepare the correct documents for a claim. Families have low awareness of schemes (health, life, accident, crop, livestock, government-supported), poor access to policy documents, difficult terminology, low digital literacy, poor connectivity and dependence on intermediaries. At the time of illness, accident, crop or livestock loss or death, the right policy, claim requirements and documents must be found quickly or claims are delayed or rejected.
- **Constraints:** coding happens on **Day 1 only (about five scheduled coding hours)**; Day 2 begins with submission of artefacts and code. The prescribed stack is React + Vite, Node.js + Express, PostgreSQL and open-source models; the agent uses LangGraph.js (Option B in the architecture diagram). Languages: English, Telugu, Hindi and Urdu (all four are common in Telangana).
- **Consequence:** this SPEC describes the whole application and its roadmap. The hackathon build is a prioritized slice of it, defined in section 13A (Must, Should, Stretch, Cut). The minimal React UI for the demo lives in `web/` in this repo (the UI/agent split in 1.2 describes the longer-term team structure).

### 1.6 Feature catalogue

Priority for the Day-1 build: **MUST** (the demo fails without it), **SHOULD** (build in priority order if time allows), **STRETCH** (only if ahead of schedule), **LATER** (roadmap, not built), **CUT** (deliberately dropped for Day 1; defined in the spec for later).

| ID | Feature | Persona | Priority | Spec |
|---|---|---|---|---|
| F1 | Multilingual chat assistant: type a question in Telugu or English, get a grounded answer | Beneficiary | MUST | 4, 8 |
| F2 | Language selector with localized labels and replies (English, Telugu now; Hindi, Urdu strings best effort) | Both | MUST | 8 |
| F3 | Family policy wallet: my policies, status, validity, coverage and exclusions in plain language | Beneficiary | MUST | 5 |
| F4 | **Report an incident** (for example crop loss), claim checklist, **readiness score** (3/6 = 50%) and next best action; draft incident recorded | Beneficiary | MUST | 4, 5 |
| F5 | **Visible agent steps**: live "checking policies... checking documents..." trace next to the answer | Both | MUST | 9.2 (SSE `status`) |
| F6 | Renewal status with 30/15/7-day reminder buckets | Beneficiary | MUST | 5 |
| F7 | Grounded answers only, with "I don't know, ask your field worker" fallback and no invented numbers | Both | MUST | 4.6, 10 |
| F8 | **Listen**: read answers and checklist aloud in the selected language | Beneficiary | SHOULD (1st) | 7B |
| F9 | **Document upload** by browsing known sample documents (mobile: camera), OCR, AI field extraction, user confirms, checklist updates | Beneficiary | SHOULD (2nd) | 7A |
| F10 | **Field-worker view**: assigned families, who needs action, **claim packet** to share | Field worker | SHOULD (3rd) | 7C |
| F11 | Claim intimation deadline countdown ("report within N days") | Beneficiary | SHOULD | 5, 6 |
| F12 | Thin knowledge search over one or two policy documents with citations (Qdrant + FastEmbed) | Both | STRETCH | 7 |
| F13 | Hindi and Urdu fully reviewed by native speakers; Urdu audio | Both | STRETCH | 8, 7B |
| F14 | Scheme discovery: "which schemes can my family join?" | Beneficiary | LATER | 7 (knowledge) |
| F15 | Voice input (browser speech recognition, later Whisper) | Both | LATER | 8 |
| F16 | Offline-first PWA, queued uploads, SMS/IVR reminders | Both | LATER | 7A.10 |
| F17 | Server-side TTS, OpenAPI generation, LLM bake-off script, Postgres checkpointer interrupts, full eval harness | Engineering | CUT (Day 1) | 7B.3, 9, 11 |

## 2. Technology stack (open source only)

**Hard rule:** every model is **open-weight** and every runtime component is open source and self-hosted, with **one deliberate exception**: LLM inference is served by **GroqCloud** (groq.com, a hosted API that runs open-weight models; the service itself is proprietary). Local Ollama is the fallback provider. No closed-weight model (OpenAI GPT, Claude, Gemini, xAI Grok) in any path, no Ollama `:cloud` tags, no hosted vector DB, no hosted embeddings. Because chat text leaves the machine on the Groq path, see the privacy rules in section 10.

| Layer | Choice | Licence | Notes |
|---|---|---|---|
| Runtime | Node.js 20+ LTS, TypeScript (strict), ESM | MIT / Apache-2.0 | Matches the Node/Express backend in the architecture diagram |
| Agent framework | `@langchain/langgraph` (LangGraph.js) | MIT | `StateGraph`, `interrupt`, Postgres checkpointer |
| LLM client | `@langchain/groq` (primary), `@langchain/ollama` (fallback) | MIT | `ChatGroq` / `ChatOllama` behind one `createChatModel(config)` factory, with structured output |
| LLM provider | **GroqCloud** (hosted, open-weight models); Ollama (local fallback) | service ToS / MIT | `LLM_PROVIDER=groq`, `LLM_FALLBACK=ollama` |
| Chat model | **Chosen by the M0 bake-off** (section 2.1) | varies, verify | Config only: `GROQ_MODEL`, `OLLAMA_CHAT_MODEL` |
| Embeddings | `fastembed` (FastEmbed-js, by Qdrant) running `intfloat/multilingual-e5-large` (1024-d) in-process via ONNX | Apache-2.0 / MIT (model) | Multilingual (te/hi/ur/en), no separate service. GroqCloud offers no embedding models. Model files (~2 GB) download once into `EMBED_CACHE_DIR` |
| Relational DB | PostgreSQL 16 | PostgreSQL Licence | Domain data and conversation checkpoints |
| Checkpointer | `@langchain/langgraph-checkpoint-postgres` | MIT | Replaces Redis for sessions |
| Vector DB | Qdrant server (`@qdrant/js-client-rest`) | Apache-2.0 | Native Windows binary or Docker image, REST on `:6333`. Behind a `VectorStore` interface (swap for pgvector if needed) |
| OCR | `tesseract.js` (`eng+tel+hin+urd`) behind an `OcrEngine` interface | Apache-2.0 | Local OCR for document upload (7A.9) |
| Upload and image handling | `multer`, `sharp`, `pdfjs-dist` | MIT / Apache-2.0 | Multipart parsing, image preprocessing, PDF page rendering |
| Speech output (Listen) | Browser Web Speech API (client); optional server TTS behind `TtsEngine`, candidate Indic Parler-TTS (Python sidecar) | built-in / Apache-2.0 (verify) | See 7B |
| HTTP | Express 5 | MIT | Async errors propagate natively |
| Validation | `zod` | MIT | Every boundary: HTTP, tool args, LLM structured output, env |
| DB client | `pg` | MIT | Plain parameterized SQL |
| Logging | `pino`, `pino-http` | MIT | JSON logs, PII redaction |
| Rate limiting | `express-rate-limit` (memory store) | MIT | |
| Tests | `vitest` | MIT | Unit, integration, evals |
| Local infra | Local PostgreSQL (16+; 18 verified) and the Qdrant binary in `agent/.local/qdrant/`; Docker Compose (`postgres:16`, `qdrant/qdrant`) is an optional alternative | | Ollama is optional: fallback chat only |
| Tracing (optional) | Langfuse self-hosted | MIT | Off by default |

### 2.1 LLM selection

**Decision (2026-12-09): GroqCloud is the primary LLM provider**, local Ollama is the fallback. Researched the same day from the GroqCloud model docs and the Ollama library. Model ids, status and licences change often, so **re-verify against console.groq.com/docs/models and `ollama list` before pinning**.

**Primary: GroqCloud** (OpenAI-compatible hosted API, open-weight models, tool use and structured outputs):

| Candidate | Model id | Status | Notes |
|---|---|---|---|
| gpt-oss-120b | `openai/gpt-oss-120b` | Production, ~500 tok/s | Apache-2.0 weights, reasoning model, tools and structured output. **Provisional default**: production status and a clean licence. Telugu/Urdu quality unverified |
| Qwen3.8-27B | `Qwen/Qwen3.8-27B` | **Preview** | Multilingual family, the best language-coverage candidate on Groq. Preview models can change or disappear without notice, so use it in the final demo only if it graduates to production |
| Llama 3.3 70B | `llama-3.3-70b-versatile` | Production, 131K ctx | Tool use. Meta's official language list includes Hindi but, as far as I know, not Telugu or Urdu (verify). Llama community licence (open weights, not OSI) |
| gpt-oss-20b, Llama 3.1 8B | `openai/gpt-oss-20b`, `llama-3.1-8b-instant` | Production | Fast and cheap, likely too weak for Telugu; included in the bake-off as a floor |

**Fallback chat (optional): local Ollama.** Chat fallback candidates: `qwen3.5:9b` (6.6-7.6 GB, 201 languages, tools), `gemma4:12b` (~8 GB, native function calling; IndicIFEval reports the Gemma family has the smallest gap to English across Indic languages), `qwen3.5:4b` (3.3-4.0 GB, low-end CPU profile). Embeddings do not use Ollama: they are computed in-process with FastEmbed (section 7), always local, because GroqCloud has no embedding models. Provisional fallback: `qwen3.5:9b`. Without Ollama, `LLM_FALLBACK=none` and a Groq outage degrades to templates (4.5).

**Licence note.** "Open-weight" is not the same as OSI open source. gpt-oss, Qwen3 and Qwen4 are Apache-2.0; Llama and Gemma ship under their own community terms; the Ollama pages did not state licences for Qwen3.5 or Gemma 4. If OSI-approved licences are required, filter the shortlist accordingly.

**Selection is empirical.** No public source reports Telugu tool-calling quality, so M0 builds `npm run bench:llm` (section 11.3) and picks the winner on our own golden set, for both the primary and the fallback.

Operational rules for all models and providers:

- Temperature 0.0-0.2 for classification, at most 0.3 for phrasing.
- **Minimize reasoning** for both LLM calls: `reasoning_effort: low` for gpt-oss (reasoning cannot be fully disabled), `think: false` for Qwen on Ollama, Gemma thinking off. Never surface reasoning text, and strip any `<think>...</think>` block before parsing.
- Always request structured output with a zod schema and validate. If a model does not support strict schema mode, use JSON mode plus the same validation. On invalid output, retry once with the validation error appended, then fall back (section 4.5).
- **Rate limits and outages:** Groq returns HTTP 429 with a `retry-after` header. Honour it (bounded wait), then fail over to the Ollama fallback when `LLM_FALLBACK=ollama`, else return 503 (section 4.5). Pin model ids in config; a deprecated or removed id must fail loudly at startup through the `/health` check.
- Re-run the bake-off quarterly or whenever a model id changes.

---

## 3. Architecture

### 3.1 Component view

```mermaid
flowchart LR
  U["User (Beneficiary / Field worker)"] --> FE["React PWA (separate workstream)"]
  FE -- "HTTPS JSON / SSE" --> API["Host Express app"]
  API --> RT["createAgentRouter() (this repo)"]
  RT --> G["LangGraph StateGraph"]
  G --> LLM["LLM: GroqCloud (primary), Ollama (fallback)"]
  G --> EMB["FastEmbed: multilingual-e5-large (in-process)"]
  G --> T["Tools (deterministic)"]
  T --> PG[("PostgreSQL")]
  T --> CH[("Qdrant")]
  G -. checkpoints .-> PG
```

### 3.2 Trust boundaries and principal injection

The host Express app authenticates the caller and sets `req.principal` before the agent router runs:

```ts
type Principal = {
  userId: string;
  role: 'BENEFICIARY' | 'FIELD_WORKER';
  familyIds: string[];          // families this user may access
  preferredLanguage?: 'en' | 'te' | 'hi' | 'ur';
};
```

Rules (these are security invariants, not conventions):

1. **The LLM never supplies identity.** `familyId`, `userId` and `role` are never tool arguments. Tool factories are built per request (`makeTools(principal, activeFamilyId)`) and close over them.
2. Every repository query is scoped by `family_id = ANY($allowedFamilyIds)`. A tool asked for something outside scope returns `NOT_FOUND`, never `FORBIDDEN`, so existence is not leaked.
3. Beneficiaries have exactly one family. Field workers have many; the active family is chosen explicitly (section 4.3).
4. Text from the user, retrieved documents and tool results is **data, never instructions**. System prompts say so, and no tool result is ever appended to the system message.
5. Dev only: when `DEV_AUTH_ENABLED=true` and `NODE_ENV !== 'production'`, the router accepts an `x-dev-user: <userId>` header and loads the principal from the DB. It must refuse to start with `DEV_AUTH_ENABLED=true` in production.

---

## 4. Graph design

### 4.1 Design principle

> **Code decides what happens. The LLM understands and phrases.**
> A deterministic workflow chooses and runs tools. The LLM is used at exactly two points: (1) intent, entity and language extraction as validated structured output; (2) a short conversational wrapper around facts that code has already computed. The only free tool-calling loop is the `COVERAGE_QA` branch, capped at `QA_MAX_TOOL_LOOPS` (3).

Reason: small open models are unreliable at multi-step tool use in Telugu. Deterministic routing removes that failure mode and makes behaviour testable.

### 4.2 State

| Field | Type | Set by | Notes |
|---|---|---|---|
| `messages` | `BaseMessage[]` (reducer: append) | router, generate_response | Conversation history, trimmed to last 10 turns for LLM calls |
| `threadId` | string | router | Bound to `principal.userId` |
| `principal` | `Principal` | router | Immutable inside the graph |
| `activeFamilyId` | string \| null | resolve_context | Must be in `principal.familyIds` |
| `channel` | `'text' \| 'voice'` | router | Voice = transcript from the frontend |
| `uiLanguage` | Lang \| null | router | Explicit UI language selector |
| `language` | `'en' \| 'te' \| 'hi' \| 'ur'` | detect_language / classify_intent | Reply language, see 8 |
| `intent` | Intent | classify_intent | See 4.4 |
| `incidentType` | IncidentType \| null | classify_intent | |
| `entities` | `{ policyHint?, cropOrAnimal?, dateHint?, locationHint? }` | classify_intent | Hints only, never trusted as facts |
| `selectedPolicyId` | string \| null | resolve_context | |
| `toolResults` | typed map keyed by tool name | tool nodes | Source of truth for every fact |
| `readiness` | `{ done, total, percent, missing[] }` | compute_readiness | Pure code |
| `nextAction` | `{ code, params }` | compute_readiness / nodes | Localized from i18n, not LLM |
| `draft` | string | generate_response | Text with `{{placeholders}}` |
| `response` | `FinalPayload` | render / guardrails | See 9.3 |
| `guardrailFlags` | string[] | guardrails | For logs and evals |
| `attempts` | number | generate_response | Retry counter |
| `errors` | `{ node, code }[]` | any node | Never contains raw exception text |

### 4.3 Nodes

| Node | Type | Responsibility |
|---|---|---|
| `detect_language` | code | Resolve language from script: Telugu U+0C00-0C7F, Devanagari U+0900-097F (Hindi), Arabic U+0600-06FF (Urdu). Precedence: `uiLanguage` > dominant script of the message > `principal.preferredLanguage` > `en`. Latin-script text (English, romanized Telugu/Hindi) leaves `language` provisional; `classify_intent` returns the final value |
| `classify_intent` | **LLM** (structured) | Returns `{ intent, incidentType, entities, language, confidence }`. Confidence below 0.5 routes to a clarification question |
| `resolve_context` | code + `interrupt` | Selects `activeFamilyId` (field workers must pick if several) and `selectedPolicyId` (by incident type, `policyHint`, or asks the user when ambiguous). Asks via LangGraph `interrupt`, resumes with the user's answer |
| `policy_node` | tools | `getFamilyPolicies`, then `getPolicyDetails` when a policy is selected |
| `claims_node` | tools | `getPolicyDetails`, `getClaimRequirements` for the policy and incident type |
| `documents_node` | tools | `checkAvailableDocuments` against the requirement list |
| `compute_readiness` | code | `calculateClaimReadiness`, sets `nextAction` |
| `record_incident` | tool (write) | `recordIncident`, only for `REPORT_INCIDENT` |
| `renewal_node` | tools | `getRenewalStatus`, `generateRenewalReminders` |
| `knowledge_search` | tool loop | `searchPolicyKnowledge` (RAG), max 3 iterations |
| `generate_response` | **LLM** | Writes a short wrapper in `language` using `{{placeholders}}` for every fact (see 4.6) |
| `guardrails` | code | Verifies the draft, renders placeholders, builds `FinalPayload`, else retries or falls back (4.5) |
| `template_fallback` | code | Fully templated response from i18n, no LLM |

### 4.4 Intents

`MY_POLICIES`, `POLICY_DETAIL`, `COVERAGE_QA`, `REPORT_INCIDENT`, `CLAIM_CHECKLIST`, `DOCUMENT_STATUS`, `UPLOAD_DOCUMENT`, `RENEWAL_STATUS`, `SMALLTALK`, `OUT_OF_SCOPE`.

Incident types: `CROP_LOSS`, `LIVESTOCK_DEATH`, `HOSPITALIZATION`, `ACCIDENT`, `HOUSE_DAMAGE`, `DEATH`, `OTHER`.

Mapping from incident type to policy type is data, not code: it lives in the `claim_requirement` table (policy_type x incident_type).

### 4.5 Edges, retries and failure policy

```mermaid
flowchart TD
  S([START]) --> D[detect_language]
  D --> C[classify_intent]
  C -->|SMALLTALK / OUT_OF_SCOPE / low confidence| R[generate_response]
  C -->|COVERAGE_QA| K[knowledge_search]
  C -->|other intents| X[resolve_context]
  X -->|needs clarification| I{{"interrupt: ask user"}}
  I --> X
  X -->|MY_POLICIES / POLICY_DETAIL| P[policy_node]
  X -->|CLAIM_CHECKLIST / REPORT_INCIDENT| CL[claims_node]
  X -->|DOCUMENT_STATUS / UPLOAD_DOCUMENT| DO[documents_node]
  X -->|RENEWAL_STATUS| RN[renewal_node]
  CL --> DO
  DO -->|claim intents| CR[compute_readiness]
  DO -->|DOCUMENT_STATUS / UPLOAD_DOCUMENT| R
  CR -->|REPORT_INCIDENT| RI[record_incident]
  CR -->|CLAIM_CHECKLIST| R
  RI --> R
  P --> R
  RN --> R
  K --> R
  R --> G[guardrails]
  G -->|pass| E([END])
  G -->|fail, attempts < 2| R
  G -->|fail| T[template_fallback]
  T --> E
```

Failure policy (a degraded answer is always preferable to a wrong one):

| Failure | Behaviour |
|---|---|
| LLM returns invalid structured output | Retry once with the zod error appended; then default to `intent=OUT_OF_SCOPE`-style clarification ("Could you say that again?") in the detected language |
| Tool throws or times out | Record `errors[]`, skip to `template_fallback` with a localized "I could not fetch this right now, please ask your field worker" |
| Policy not found for incident | Respond that no applicable policy was found and suggest contacting the field worker; never guess a policy |
| Guardrail fails twice | `template_fallback` |
| Groq returns 429 or is unreachable | Wait up to `LLM_MAX_RETRY_WAIT_MS` honouring `retry-after`, then fail over to Ollama (`LLM_FALLBACK=ollama`). Log `llm_failover` |
| No LLM provider reachable | Skip the LLM: `template_fallback` where the intent is known from script/keywords, else HTTP 503 problem+json from the router (section 9) |

Limits: graph recursion limit 25, overall request timeout `AGENT_TIMEOUT_MS` (default 60 000) enforced with `AbortSignal` passed to every LLM and DB call.

### 4.6 Response generation: fact placeholders

To make hallucinated facts impossible for small models, the LLM never writes a fact. It receives (a) the user message, (b) the reply language, (c) a **fact catalogue** of placeholder keys with their already-localized display values, and returns a short wrapper that references facts as `{{key}}`:

```
Fact catalogue (model sees keys and localized values, but must output keys):
  {{policy.name}}  {{policy.status}}  {{policy.validTill}}
  {{readiness.done}}  {{readiness.total}}  {{readiness.percent}}
  {{nextAction.text}}
```

The renderer substitutes placeholders from `toolResults`. The structured cards (policy card, checklist card, renewal card) carry the real data to the UI, so the LLM text only has to be empathetic, brief (max ~3 sentences) and in the right language. Telugu generation load on the model is therefore small.

Guardrail checks, all in code:

1. Every `{{key}}` exists in the catalogue (unknown key = fail).
2. No bare numerals remain after rendering other than those produced by substitution (digits in Latin, Telugu, Devanagari and Arabic-Indic forms are normalized before comparison).
3. Output script matches `language` (e.g. Telugu response contains Telugu characters).
4. No banned patterns: legal/medical advice phrases, promises of claim approval or payout ("you will receive", "guaranteed"), URLs not on the allow-list.
5. Length within bounds.

---

## 5. Tools

All tools are deterministic TypeScript functions with zod input and output schemas, created per request through `makeTools(principal, activeFamilyId, deps)`. None calls an LLM. They are registered both as graph nodes (the main path) and as LangChain tools (used only by the `COVERAGE_QA` loop and the CLI).

| Tool | Input (no identity fields) | Output | Source |
|---|---|---|---|
| `getFamilyPolicies` | `{ status?: 'ACTIVE'\|'EXPIRED'\|'ALL' }` | `{ policies: [{ id, code, type, name, insurer, status, validTill }] }` | `policy` |
| `getPolicyDetails` | `{ policyId }` | `{ id, code, type, status, validFrom, validTill, sumInsured, coverage[], exclusions[], premium, nominee? }` | `policy`, product tables |
| `getClaimRequirements` | `{ policyId, incidentType }` | `{ requirements: [{ docType, mandatory, label: {en,te,hi,ur}, hint? }] }` | `claim_requirement` |
| `checkAvailableDocuments` | `{ policyId, incidentType }` | `{ items: [{ docType, label, mandatory, status: 'AVAILABLE'\|'MISSING'\|'EXPIRED' }] }` | `family_document` x requirements |
| `calculateClaimReadiness` | `{ items }` (from the previous tool) | `{ done, total, percent, missing[] }` | pure function |
| `getRenewalStatus` | `{ policyId? }` | `{ items: [{ policyId, validTill, daysLeft, state: 'OK'\|'DUE_SOON'\|'EXPIRED' }] }` | `policy` |
| `generateRenewalReminders` | `{ asOf?: date }` | `{ reminders: [{ policyId, bucket: 30\|15\|7, dueOn }] }` | pure function over policies; the scheduler is out of scope |
| `searchPolicyKnowledge` | `{ query, policyType?, k? }` | `{ passages: [{ text, source, section, score }] }` | Qdrant |
| `recordIncident` | `{ policyId, incidentType, occurredOn?, summary? }` | `{ incidentId, claimDraftId, created: boolean }` | writes `incident`, `claim_draft` |

Conventions:

- **Readiness maths:** `done` = mandatory requirements with status `AVAILABLE`; `total` = mandatory requirements; `percent = round(100 * done / total)`; `total = 0` yields `percent = 0` and a distinct `NO_REQUIREMENTS` next action. `EXPIRED` documents count as missing. Optional documents are listed but never counted.
- **Write paths are `recordIncident` (a chat tool) and `saveConfirmedDocument` (called only by the document confirm endpoint after explicit user confirmation, never by the LLM; see 7A.5).** Both are idempotent and family-scoped. `recordIncident`: the key is `sha256(familyId + policyId + incidentType + localDate)`, repeated calls return the existing rows with `created: false`. It creates a `DRAFT` claim; it never submits anything to an insurer.
- **Claim deadline (F11):** `claimDeadline = incident.occurred_on + product.claim_intimation_days`, computed in code in `compute_readiness`; the response shows `dueOn` and `daysLeft` (zero or negative means "deadline passed, contact your field worker now"). Seed values are synthetic.
- Dates are `YYYY-MM-DD` in `Asia/Kolkata`. Money is integer paise internally and formatted by the i18n layer.
- Tool errors use stable codes: `NOT_FOUND`, `INVALID_INPUT`, `UPSTREAM_UNAVAILABLE`.

### 5.1 Mapping to the architecture diagram

| Diagram tool group | Functions |
|---|---|
| Policy Tool | `getFamilyPolicies`, `getPolicyDetails` |
| Claims Tool | policy identification (`resolve_context`), `getClaimRequirements`, `calculateClaimReadiness`, `recordIncident` |
| Documents Tool | `checkAvailableDocuments` (and missing-document tracking via `readiness.missing`) |
| Renewal Tool | `getRenewalStatus`, `generateRenewalReminders` |

---

## 6. Data model (PostgreSQL)

The agent owns the schema below via plain SQL migrations in `agent/db/migrations/` (applied by `npm run db:migrate`). If the backend team already owns some tables, adapt through the repository layer (`agent/src/data/`), not by editing tool code. **Schema changes are made only through migrations.** LangGraph checkpoint tables are created by the checkpointer's own `setup()`.

| Table | Key columns |
|---|---|
| `app_user` | `id`, `role` (`BENEFICIARY`/`FIELD_WORKER`), `name`, `preferred_language`, `auto_listen` (bool), `speech_rate` (0.75-1.25), `phone` (nullable, never logged) |
| `family` | `id`, `head_name`, `village`, `district`, `state` |
| `beneficiary` | `id`, `family_id`, `user_id` (nullable), `name`, `relation`, `dob` |
| `field_worker_assignment` | `user_id`, `family_id` (PK on both) |
| `policy_product` | `id`, `type` (`CROP`/`LIVESTOCK`/`HEALTH`/`ACCIDENT`/`LIFE`), `name`, `insurer`, `coverage` (jsonb), `exclusions` (jsonb), `claim_intimation_days`, `names_i18n` (jsonb) |
| `policy` | `id`, `code` (e.g. `POL001`), `family_id`, `product_id`, `status`, `valid_from`, `valid_till`, `sum_insured_paise`, `premium_paise`, `nominee` |
| `claim_requirement` | `policy_type`, `incident_type`, `doc_type`, `mandatory`, `label_i18n` (jsonb en/te/hi/ur), `hint_i18n`, `sort_order` |
| `family_document` | `id`, `family_id`, `doc_type`, `status` (`AVAILABLE`/`MISSING`/`EXPIRED`), `upload_id` (nullable), `extracted` (jsonb, confirmed fields, masked identifiers only), `extraction_confidence`, `source` (`camera`/`file`/`demo-cache`/`seed`), `storage_key` (R2 or `FileStore` key only), `expires_on`, `verified_at`, `confirmed_by` |
| `document_upload` | `id`, `family_id`, `uploaded_by`, `sha256`, `mime`, `size_bytes`, `storage_key`, `source`, `doc_type_guess`, `ocr_lang`, `quality` (jsonb), `status` (`QUALITY_REJECTED`/`NEEDS_REVIEW`/`CONFIRMED`/`REJECTED`), `checks` (jsonb), `created_at`, `purge_after` (no OCR text stored) |
| `incident` | `id`, `family_id`, `policy_id`, `incident_type`, `occurred_on`, `summary`, `reported_by`, `idempotency_key` (unique), `created_at` |
| `claim_draft` | `id`, `incident_id`, `readiness_done`, `readiness_total`, `status` (`DRAFT`), `created_at` |
| `renewal_reminder` | `id`, `policy_id`, `bucket`, `due_on`, `state` |
| `agent_thread` | `thread_id`, `user_id`, `family_id`, `language`, `created_at` (enforces thread ownership) |

Seed data (`npm run db:seed`) is **synthetic** and must be labelled as such. It includes: the family of Lakshmi (Telugu speaker) with crop policy `POL001`, status `ACTIVE`, valid till 2027-03-31, and 3 of 6 required crop-loss documents available (matching the diagram's 3/6 = 50% sample); additional families covering livestock, health and accident policies; a policy within 30 days of expiry; one field worker assigned to several families; and `claim_requirement` rows for every policy type and incident type with te/hi/ur/en labels.

Indexes: `policy(family_id)`, `family_document(family_id, doc_type)`, `incident(idempotency_key)` unique, `field_worker_assignment(user_id)`.

---

## 7. Knowledge and RAG (`COVERAGE_QA`)

Purpose: answer free-form coverage questions ("does my policy cover flood?") from policy documents and scheme FAQs, with citations.

- **Store:** Qdrant collection `policy_knowledge` (1024-d, cosine) behind `VectorStore { upsert, query, health }`. Payload carries the metadata below and is indexed on `policy_type` and `lang` for filtered search.
- **Embeddings:** FastEmbed-js with `multilingual-e5-large`. E5 models are trained with `query:` / `passage:` prefixes, so always embed stored text with `passageEmbed` and user questions with `queryEmbed` (never the other way round). Cross-lingual retrieval lets a Telugu question hit an English passage. Context limit is 512 tokens, so chunks stay at or under ~400 tokens. The embedder is created once at startup and reused (model load takes seconds).
- **Ingestion:** `npm run ingest` reads Markdown/PDF-extracted text from `agent/knowledge/`, chunks at ~400 tokens with 60 overlap along section boundaries, and stores metadata `{ policy_type, lang, section, source, product_id? }`. Idempotent (deterministic chunk ids).
- **Retrieval:** top `RAG_TOP_K` (4), filtered by the selected policy's `policy_type` when known, discarding hits below `RAG_MIN_SCORE`.
- **No hit above threshold:** respond "I don't have a reliable answer, please ask your field worker" in the reply language. Never answer from model memory.
- **Answer rules:** the response cites `source` and `section` in `sources[]`; the wrapper may paraphrase passages but numbers still go through the placeholder/guardrail path (quoted passage numbers are added to the allowed-number set).
- **Policy-specific facts** (validity, sum insured, status) always come from SQL tools, never from RAG.
- Retrieved text is untrusted data (see 3.2, rule 4).

---

## 7A. Document upload, OCR and AI extraction

Beneficiaries (and field workers on their behalf) get documents into the system by **photographing or uploading them**. The system reads the document with OCR, AI extracts the relevant fields into structured data, the user reviews and confirms, and the claim-checklist item turns `AVAILABLE` so readiness updates (for example 3/6 becomes 4/6).

### 7A.1 Channels

| | Mobile app | Web demo (this build) |
|---|---|---|
| Input | Camera capture (guide frame, auto-crop, retake) or gallery pick | **File browse** (`<input type="file">`) of a **known set of sample documents**; the camera is not opened |
| `source` sent to the API | `camera` | `file` |
| Client work (frontend workstream) | On-device quality hints, crop, resize to <= 1600 px long edge (JPEG, ~q80), multi-page capture, offline queue in the PWA that uploads when back online | Plain file picker |
| Server pipeline | Identical for both: the API never trusts client-side processing and re-validates everything | Same |

**Known demo document set.** `agent/demo-docs/` holds **synthetic, clearly fake** documents for the seeded families (for example Lakshmi's Aadhaar-style ID, bank passbook page, crop policy copy, loss-assessment report, field photos, claim form) in Telugu, Hindi and English, including one low-quality photo and one document belonging to a different person (negative case). A `manifest.json` records the expected `docType` and field values of each file; it is the ground truth for demos and evals (section 11). The demo operator browses to these files in the web UI.

**Optional demo cache.** With `DEMO_DOC_CACHE=true` (default `false`), a file whose SHA-256 matches a manifest entry returns the precomputed pipeline result instantly, and the response carries `source: "demo-cache"` so the UI can label it as a demo result. Every other file always runs the real pipeline. The cache exists only to make a live demo fast and predictable; it must never be presented as live OCR.

### 7A.2 Pipeline

```mermaid
flowchart LR
  U["Upload: camera or file"] --> V["validate: type, size, magic bytes, pages"]
  V --> Q["quality gate: blur, brightness, resolution"]
  Q -->|too poor| RT["retake / re-upload tip (localized)"]
  Q --> P["preprocess: orient, deskew, grayscale, denoise"]
  P --> O["OCR: Tesseract eng+tel+hin+urd"]
  O --> C["classify doc type"]
  C --> E["extract fields"]
  E --> X["validate and cross-check against family/policy data"]
  X --> R["review payload to UI"]
  R -->|user confirms or edits| S["saveConfirmedDocument"]
  S --> K["family_document AVAILABLE, readiness recomputed"]
```

It is implemented as a second LangGraph `StateGraph` (`document_graph`, same Postgres checkpointer, keyed by `uploadId`) with an `interrupt` at the review step, so a user can leave and resume. Principal injection and family scoping (3.2) apply exactly as for chat.

| Stage | Type | What happens |
|---|---|---|
| validate | code | Allow `image/jpeg`, `image/png`, `image/webp`, `application/pdf` (first `DOC_MAX_PAGES`, default 3). Check magic bytes, not the extension or client MIME type. Reject SVG, HTML, archives and anything above `DOC_MAX_MB` (default 10). Strip EXIF (including GPS) after reading the capture date |
| quality gate | code | Resolution, blur (variance of Laplacian), brightness, glare. If unusable, return a localized actionable tip ("hold the phone steady", "move to a brighter place") and no OCR |
| preprocess | code | Auto-orient, deskew, grayscale, contrast and denoise (`sharp`), page splitting for PDFs |
| OCR | code | `OcrEngine` interface; default Tesseract (`tesseract.js`) with `eng+tel+hin+urd`; returns text, per-word confidence and detected script |
| classify | code, then LLM | Keyword and layout rules over the OCR text first (e.g. IFSC pattern + "passbook"). Only if ambiguous, an LLM structured-output call on **redacted** text (7A.6). `docTypeHint` from the UI is used as a prior, never as truth |
| extract | code, then LLM | Regex and parsers for identifiers, dates, amounts and IFSC codes, run on the original text. An LLM structured-output call on redacted text fills the remaining free-text fields (names, crop, cause). Output validated against a per-type zod schema; every field gets a confidence |
| validate and cross-check | code | See 7A.5 |
| review | interrupt | Returns the `DocumentReview` payload (7A.7) and waits for confirm, edit or reject |
| save | code (write) | `saveConfirmedDocument`: stores the confirmed fields, sets status, recomputes readiness |

### 7A.3 Document types and extraction schemas

Aligned with the claim checklist in `claim_requirement.doc_type` (SPEC 6). Fields are minimal on purpose (data minimization).

| `doc_type` | Typical document | Extracted fields |
|---|---|---|
| `ID_PROOF` | Aadhaar-style card, voter ID | holder name, ID type, **ID last 4 digits only**, year of birth |
| `BANK_DETAILS` | Passbook first page, cancelled cheque | account holder, bank name, IFSC, **account number last 4 only** |
| `POLICY_DOCUMENT` | Insurance policy copy or certificate | policy number, insurer, product name, insured name, sum insured, valid from, valid till |
| `LOSS_ASSESSMENT` | Village/agri officer report, hospital discharge summary | date of loss or admission, cause/diagnosis category, crop or animal or patient name, issuing officer or facility, reference number |
| `SUPPORTING_PHOTOS` | Field, animal or damage photos | No OCR extraction: validates image quality and capture date (read from EXIF before stripping); counts toward the checklist |
| `CLAIM_FORM` | Filled claim form | claimant name, policy number, date of loss, claimed amount |

Schemas live in `agent/src/documents/schemas/` (one zod schema per type) and are the single source for the review UI fields, validation and tests.

### 7A.4 Why the extraction is mostly deterministic

Numbers, dates, IFSC codes and policy numbers are parsed by code (robust even when script OCR is noisy, and testable). The LLM is limited to classification of ambiguous documents and filling free-text fields, on redacted text, and its output is validated against the schema. This mirrors the chat design principle (4.1): code owns facts, the LLM helps with language.

### 7A.5 Validation, cross-checks and trust

| Check | Result |
|---|---|
| Name vs the beneficiary on file (token-level fuzzy match; if the document script differs from the stored name, flag instead of reject) | `NAME_MATCH` pass / warn |
| Policy number vs `policy.code` for the family | `POLICY_MATCH` pass / fail |
| Dates plausible (not in the future, loss date within policy validity, document not expired) | `DATE_VALID` pass / warn / fail |
| IFSC format and checksum-style pattern, ID last-4 shape | `FORMAT_VALID` pass / fail |
| Duplicate (same SHA-256, or same doc type and key fields already confirmed) | `DUPLICATE` warn |
| Document belongs to this family and requirement (docType matches an open requirement) | `REQUIREMENT_MATCH` pass / warn |
| OCR confidence below `OCR_MIN_CONFIDENCE` | field flagged `LOW_CONFIDENCE`, highlighted for review |

Rules: **nothing becomes `AVAILABLE` without explicit confirmation** from the user (or a field worker acting for the family). Failed checks block confirmation unless a `FIELD_WORKER` supplies an `overrideReason`, which is audited. A document the system could not read never counts toward readiness.

### 7A.6 Privacy and storage

- **Images and raw OCR text never leave the machine.** OCR runs locally. Any LLM call (including GroqCloud) receives only **redacted text**: ID numbers, account numbers, phone numbers, email and addresses are replaced with tokens (`[ID_1]`, `[ACCT_1]`) by code, and the tokens are mapped back after the call. Set `LLM_PROVIDER=ollama` for fully local extraction.
- **Store masked values only** (last 4 of ID and account numbers). Full Aadhaar or account numbers are never persisted, logged or returned.
- Logs never contain OCR text, extracted values or file names; only upload id, doc type, stage timings and check codes.
- Files are written through a `FileStore` interface (dev: `DOC_STORAGE_DIR`, default `./.local/uploads`; production: the R2 adapter from the storage workstream), under random keys, never served from the app directory. Only the `storage_key` is kept in the database.
- Retention: raw files are deleted after `DOC_RETENTION_DAYS` (default 30) unless the family opts to keep them; extracted confirmed fields persist.
- Uploads are family-scoped, rate limited, and size capped; a UI notice explains that documents are processed to help with claims.

### 7A.7 API (extends section 9)

| Method and path | Purpose |
|---|---|
| `POST /api/v1/agent/documents` | `multipart/form-data`: `file` (required), `source` (`camera` or `file`), `docTypeHint?`, `familyId?` (field workers), `threadId?`, `language?`. Runs the pipeline up to review and returns a `DocumentReview` (SSE `status` events optional with `Accept: text/event-stream`) |
| `GET /api/v1/agent/documents/:uploadId` | Current state of an upload (resume after leaving the screen) |
| `POST /api/v1/agent/documents/:uploadId/confirm` | Body `{ fields, overrideReason? }`: validates edits against the schema, runs `saveConfirmedDocument`, returns the saved document with updated `readiness` and checklist card |
| `POST /api/v1/agent/documents/:uploadId/reject` | Discards the upload and its stored file |
| `GET /api/v1/agent/documents?familyId=` | Documents on file for the family with status (no extracted values beyond masked ones) |

`DocumentReview` (what the UI renders as an editable form, in the user's language):

```jsonc
{
  "uploadId": "…",
  "familyId": "…",
  "status": "NEEDS_REVIEW",            // QUALITY_REJECTED | NEEDS_REVIEW | CONFIRMED | REJECTED
  "source": "file",                    // camera | file | demo-cache
  "docType": "BANK_DETAILS",
  "docTypeConfidence": 0.93,
  "requirement": { "policyId": "…", "docType": "BANK_DETAILS", "label": "…localized…" },
  "language": "te",
  "quality": { "ok": true, "tips": [] },
  "fields": [
    { "key": "accountHolder", "label": "…localized…", "value": "…", "confidence": 0.88, "editable": true },
    { "key": "ifsc", "label": "…", "value": "SBIN0001234", "confidence": 0.97, "editable": true },
    { "key": "accountLast4", "label": "…", "value": "4821", "confidence": 0.95, "editable": true }
  ],
  "checks": [ { "code": "NAME_MATCH", "status": "warn", "message": "…localized…" } ],
  "requestId": "…"
}
```

Same router best practices as 9.3 (zod validation, problem+json, request id, rate limit, ownership checks). `multer` (memory storage, hard size limit) parses uploads; the file buffer never touches disk before validation passes.

### 7A.8 Chat integration

- New intent `UPLOAD_DOCUMENT` ("I want to upload my bank passbook", "my photos are ready"). The agent resolves the missing requirement, lists what is still needed, and returns `needsInput: { kind: "upload_document", docType, label }`. The **UI** decides how to capture: camera on mobile, file picker on the web demo.
- After `confirm`, the UI may call `POST /chat` with `event: { type: "document_confirmed", uploadId }`. The agent answers deterministically from tool results ("4 of 6 documents ready, next: loss assessment") through the normal fact-placeholder path (4.6) in the user's language.
- `checkAvailableDocuments` (section 5) treats `AVAILABLE` documents as before; only confirmed uploads change readiness.

### 7A.9 OCR engine choice and quality risks

Default `tesseract.js` (Apache-2.0) with `tel`, `hin`, `urd` and `eng` language data, behind `OcrEngine`. Expect good results on clean printed text, weaker on phone photos in poor light, handwriting, stamps, and Urdu Nastaliq. Mitigations: preprocessing, quality gate, regex-based extraction for numerals and codes, confidence highlighting, mandatory human confirmation. In M3b, benchmark Tesseract against the demo set (and, if accuracy is short of target, a local PaddleOCR sidecar or a local vision-language model through Ollama) and record the result in section 15.4. The decision rule: ship the simplest engine that meets the document targets in 11.2.

### 7A.10 Mobile app requirements (for the frontend team)

Camera screen with a guide frame, edge detection and auto-crop, glare and blur hints, retake, multi-page capture (up to `DOC_MAX_PAGES`), JPEG compression before upload, upload progress with resume, offline queue in the PWA, icon-first labels in the user's language, large touch targets, and an editable review form that shows the extracted fields next to the document image. The server pipeline stays the same, so the web demo's file picker exercises the same code path end to end.

---

## 7B. Listen: read answers aloud in the selected language

Many users have low literacy or low vision, so every agent answer, checklist and extracted-document review can be **listened to** with a Listen button, in the **language the user selected** (the same selector that drives the reply language and, in the voice workstream, speech input).

### 7B.1 Behaviour

- Language: the UI language selector (`en`, `te`, `hi`, `ur`) sets the reply language (section 8) and the speech language. The speech language is always the language of the text being spoken, so the audio can never disagree with the screen.
- Scope: the answer text, each card (policy, checklist item by item, renewal), the next best action, and the document review fields (7A). One Listen button per message and one per card, plus "Listen to everything".
- Controls (UI): play, pause, stop, speed (0.75x, 1x, 1.25x), an auto-listen toggle that remembers the choice per user, and word or line highlighting where the engine supports boundary events.
- Failure: if no voice exists for the language on the device and no server TTS is configured, hide the button and show a short localized notice instead of speaking in the wrong language.

### 7B.2 What the agent provides

The agent never produces audio by default. It returns a **speech-ready version** of each answer in the `final` payload (see 9.2) so the client can speak it with any engine:

```jsonc
"speech": {
  "lang": "te-IN",                 // BCP-47: en-IN, te-IN, hi-IN, ur-IN (ur-PK as a client fallback)
  "text": "…plain spoken text for the whole answer…",
  "segments": [                    // one per card/line so the UI can play and highlight parts
    { "id": "answer",    "text": "…" },
    { "id": "checklist:ID_PROOF", "text": "…" },
    { "id": "nextAction", "text": "…" }
  ]
}
```

Rules for building `speech` (all in code, from the same facts as the written answer, after the guardrails pass):

1. **No new facts.** `speech.text` is rendered from the same fact placeholders (4.6), so it cannot differ from the screen. It goes through the same numeral and script guardrails.
2. **Spoken form, not display form.** No markdown, URLs, emoji, table characters or placeholders. Dates are spoken as day, month name and year using the i18n month names; money as rupees with spoken grouping; "3/6" as "3 of 6" in the language; percentages as "50 percent"; codes such as `POL001` are spelled character by character.
3. **Short.** At most `SPEECH_MAX_CHARS` (default 600) per segment; long content is split into segments.
4. **Language tag only from our language code**, never guessed from the text.

### 7B.3 Speech output engines (behind a `TtsEngine` interface)

| Mode (`TTS_MODE`) | How | Notes |
|---|---|---|
| `browser` (**default, used for the web demo**) | The client calls the Web Speech API (`speechSynthesis`) with `speech.lang` and `speech.text`. No server work, no extra service | Free and instant. Voice availability depends on the device: Telugu, Hindi and English are widely available on Android and Chrome; **Urdu voices are often missing**. Some browser voices are network voices that send text to the browser vendor (see 7B.4) |
| `server` (optional) | `POST /api/v1/agent/speech` returns audio for a segment, generated by a local open-source model behind `TtsEngine`; candidate: **Indic Parler-TTS** (AI4Bharat, covers Telugu, Hindi, Urdu and English; Python sidecar, GPU preferred) | Consistent voice and works where the device lacks a voice. Needs a sidecar and compute; confirm the licence (believed Apache-2.0) and measure latency in the M4 spike. AI4Bharat IndicF5 covers Telugu and Hindi but not Urdu |
| `off` | Listen hidden | For deployments without audio |

GroqCloud's hosted text-to-speech is not used: the models it lists are English and Arabic only, and it would also send answer text to a third party.

### 7B.4 Privacy and quality

- Prefer **local** browser voices (`SpeechSynthesisVoice.localService === true`). The UI should pick a local voice for the language when one exists and tell the user (one line, localized) when only a network voice is available, because that text is sent to the browser vendor. Speech text contains only the already-shown answer and never raw OCR text, ID numbers or other documents' contents; masked values (last 4) may be spoken.
- Server TTS keeps everything on our infrastructure.
- Pronunciation quality for Telugu and Urdu varies by voice. The `i18n-checker` subagent flags speech strings that rely on digits or abbreviations a voice may mispronounce; a native-speaker listening review is part of M5.
- Playback never auto-starts without the user's opt-in (browser autoplay rules also enforce a user gesture).

### 7B.5 Voice in and voice out are separate

Speech **input** ("Speak your question", Whisper) stays in the voice workstream and arrives as a transcript with `channel: "voice"` (section 8). Speech **output** is this section. If the last turn came from voice and the user has auto-listen on, the UI may speak the reply automatically.

---

## 7C. Field-worker view and claim packet

NGO and trust field workers support many families and are the safety net the agent defers to ("ask your field worker"). This view is deterministic (no LLM) and reuses the same repositories, scoping and i18n as chat.

**Family list (`GET /api/v1/field/families`)** returns only families in `principal.familyIds`, each with flags computed in code:

| Flag | Rule |
|---|---|
| `RENEWAL_DUE` | any policy with `daysLeft <= 30` (bucket 30, 15 or 7) |
| `CLAIM_IN_PROGRESS` | an open `incident` with a `DRAFT` claim |
| `DOCS_MISSING` | readiness below 100% on an open claim, with the missing document labels |
| `DEADLINE_NEAR` | claim intimation deadline within 3 days (F11) |

Sorted by urgency (deadline near, then renewal due, then docs missing). Each row shows family name, village, flags and readiness.

**Claim packet (`GET /api/v1/field/families/:familyId/claim-packet?lang=`)** returns one structured document the worker can show, print (browser print) or share as plain text (for example by WhatsApp): family and village, the applicable policy (code, insurer, validity, sum insured), incident type and date, **checklist with status per document**, readiness (3/6 = 50%), **missing documents**, claim intimation deadline, next action, and the field worker's contact. It is rendered from tool results and the i18n templates in the requested language (the worker's language, which may differ from the family's), with no free-form LLM text, so every figure is exactly what the database holds. Access is audited (`reported_by`, `viewed_by`).

Authorization: `FIELD_WORKER` only, family must be assigned; beneficiaries receive `NOT_FOUND`.

---

## 8. Multilingual behaviour

- Supported reply languages: `en`, `te`, `hi`, `ur`. Reply language precedence: UI language selector > detected script of the latest message > user's `preferredLanguage` > `en`. The language can change mid-conversation.
- Labels for documents, policy types, statuses, incident types and next actions come from the database (`*_i18n` columns) and `agent/src/i18n/{en,te,hi,ur}.json`. **The LLM never translates domain terms.**
- Numbers and dates are formatted by code (Western digits by default; locale digits are a UI concern). Currency: rupees with Indian digit grouping.
- Urdu is right-to-left; the agent returns `language` and the UI sets direction.
- Voice input arrives as a transcript with `channel: 'voice'`; transcripts may contain mis-recognitions, so low classifier confidence leads to a short confirmation question instead of an action.
- Translations in the i18n files are reviewed by a Telugu/Hindi/Urdu speaker before demo; the `i18n-checker` subagent flags missing keys and untranslated strings.

---

## 9. API contract (Express router module)

### 9.1 Packaging

```ts
// agent/src/router/index.ts
export function createAgentRouter(deps: {
  db: Pool;                 // pg
  graph: CompiledGraph;     // built by buildAgentGraph(deps)
  logger: Logger;           // pino
  config: AgentConfig;      // validated by zod at startup
}): express.Router;
```

The host app owns CORS, TLS, body-size limit, authentication (sets `req.principal`), and mounts the router at `/api/v1/agent`. For development and demos, `agent/src/server.ts` is a thin host with the dev auth shim (3.2 rule 5).

### 9.2 Endpoints

| Method and path | Purpose |
|---|---|
| `POST /api/v1/agent/chat` | Send a message. JSON response by default; `Accept: text/event-stream` switches to SSE |
| `GET /api/v1/agent/threads/:threadId` | Conversation history (messages and last structured payload). 404 if the thread belongs to another user |
| `DELETE /api/v1/agent/threads/:threadId` | Delete the caller's thread and checkpoints |
| `POST /api/v1/agent/documents` and related `GET`/`confirm`/`reject` routes | Document upload, OCR and extraction review (section 7A.7) |
| `POST /api/v1/agent/speech` | Only when `TTS_MODE=server`: body `{ segmentText, lang }`, returns audio for a segment (section 7B.3). In the default `browser` mode the client speaks `final.speech` itself |
| `GET /api/v1/field/families`, `GET /api/v1/field/families/:familyId/claim-packet?lang=` | Field-worker family list with action flags and the shareable claim packet (section 7C); `FIELD_WORKER` only, deterministic, no LLM |
| `GET /api/v1/agent/health` | Dependency health: Postgres, Qdrant, the embedder (model loaded), configured LLM provider and that the pinned model id exists (plus Ollama when it is the fallback) |

**Request** (`POST /chat`):

```jsonc
{
  "threadId": "optional uuid, server creates one if absent",
  "message": "వర్షం వల్ల నా పంట నష్టపోయింది. ఏం చేయాలి?",
  "language": "te",          // optional UI language
  "channel": "text",         // "text" | "voice"
  "familyId": "optional, field workers only, must be in principal.familyIds"
}
```

**Response / SSE `final` event** (`FinalPayload`), designed so the UI renders cards and never parses prose:

```jsonc
{
  "threadId": "…",
  "language": "te",
  "intent": "REPORT_INCIDENT",
  "incidentType": "CROP_LOSS",
  "answer": "…short localized wrapper with facts already substituted…",
  "cards": [
    { "type": "policy",    "policyId": "…", "code": "POL001", "name": "…", "status": "ACTIVE", "validTill": "2027-03-31" },
    { "type": "checklist", "items": [{ "docType": "ID_PROOF", "label": "…", "mandatory": true, "status": "AVAILABLE" }] },
    { "type": "renewal",   "policyId": "…", "daysLeft": 112, "state": "OK" }
  ],
  "readiness": { "done": 3, "total": 6, "percent": 50 },
  "nextAction": { "code": "COLLECT_MISSING_DOCS", "text": "…localized…" },
  "needsInput": null,            // or { "kind": "choose_policy" | "choose_family", "options": [...] } when the graph is interrupted
  "sources": [],
  "speech": { "lang": "te-IN", "text": "…", "segments": [ { "id": "answer", "text": "…" } ] },   // see 7B
  "incident": { "incidentId": "…", "created": true },
  "requestId": "…"
}
```

When `needsInput` is set, the next `POST /chat` with the same `threadId` resumes the interrupted graph with the user's answer.

**SSE events:** `status` (`{ node, phase }` for progress such as "checking documents"), `final` (the payload above), `error` (problem+json). Heartbeat comment every 15 s. Closing the client connection aborts the graph through `AbortSignal`. Token streaming is **off by default** (`AGENT_STREAM_TOKENS=false`) because the guardrail may rewrite the draft; if enabled, tokens are drafts and `final.answer` always replaces them.

### 9.3 Router best practices (required)

- Versioned path (`/api/v1`), dependency injection through the factory, no globals or singletons.
- Validate every request with zod middleware; reject unknown fields; cap `message` at 2 000 characters.
- Errors as **RFC 9457 `application/problem+json`** with stable `type` codes; one central error handler; never leak stack traces or raw model output.
- Request ID (`x-request-id`, generated if absent) in logs and in the payload.
- `express-rate-limit` per `userId`, `RATE_LIMIT_PER_MIN` (default 30); concurrency guard so one slow LLM call cannot starve the process or exhaust the Groq rate limit (`MAX_CONCURRENT_RUNS`).
- `pino-http` request logs; message text and phone numbers are **redacted by default** (`LOG_MESSAGES=false`).
- Thread ownership enforced through `agent_thread` on every thread-scoped call.
- OpenAPI 3.1 document generated from the zod schemas into `agent/openapi.json` (`npm run openapi`) so the frontend can generate types.
- Idempotent writes (`recordIncident`), so retries after network failures are safe.
- Graceful shutdown: stop accepting, abort in-flight runs, close pool.

---

## 10. Guardrails and safety

- Grounded-only: every factual statement comes from a tool result or a cited passage; the placeholder and numeral checks in 4.6 enforce it.
- No legal, medical, or financial advice; no claim-outcome promises; escalate to the field worker for disputes, complaints and anything outside insurance support.
- OUT_OF_SCOPE and low-confidence turns get a polite localized redirect.
- Distress: if the message suggests an emergency (injury, death, self-harm), the response leads with a localized "contact emergency services / your field worker" line before any insurance guidance. Keyword and classifier driven, with i18n-owned text.
- Privacy: PII redaction in logs, data minimization in prompts (send only the facts needed, no phone numbers or addresses), no PII in Qdrant, family-scoped access (3.2).
- **Third-party inference (GroqCloud):** the user's message text and the fact catalogue leave the machine on the Groq path. Therefore: (a) prompts contain no database PII (the fact catalogue holds policy names, labels and statuses, never names, phone numbers or documents); (b) the UI must show a short localized notice that questions are processed by an external AI service; (c) before any real-user pilot, review Groq's data-retention and training terms and enable any zero-retention setting available; (d) `GROQ_API_KEY` lives only in `.env` (never committed, never logged); (e) `LLM_PROVIDER=ollama` keeps everything on the machine for sensitive or offline deployments.
- Prompt-injection stance: user text and retrieved passages are data; tools take typed arguments only; the model cannot reach any tool that is not allowed by the current node; identity is never an argument.
- Consent: field workers act on families assigned to them; the audit trail records `reported_by`.
- **Documents:** images and raw OCR text stay on the machine; LLM calls receive redacted text only; only masked identifiers are stored or logged (7A.6). Uploads are validated by magic bytes, size-capped, EXIF-stripped and stored under random keys.
- **Listen:** `speech` is derived from the already-guarded answer, so audio cannot contain new facts; prefer local browser voices and disclose network voices (7B.4).

---

## 11. Observability, evaluation and benchmarking

### 11.1 Observability

`pino` logs with `requestId`, `threadId`, node timings, tool names and durations, guardrail flags (never message text by default). Optional self-hosted Langfuse tracing behind `LANGFUSE_ENABLED`.

### 11.2 Golden evaluation set

`agent/evals/cases/*.yaml`, about 30 cases at minimum, spread across te/hi/ur/en and every intent. Each case declares: principal, seed fixtures, user turns, expected intent/incident type, expected tool sequence, expected `readiness`, expected language, required/forbidden strings. `npm run eval` runs them against the configured LLM provider (`LLM_PROVIDER`) plus the real DB.

| Metric | Target |
|---|---|
| Intent accuracy | at least 90% |
| Incident-type accuracy (claim intents) | at least 90% |
| Tool-sequence correctness (deterministic path) | 100% |
| Readiness values | 100% |
| Reply language match | at least 95% |
| Invented numbers reaching the user | 0 |
| Document type classification on the demo set | at least 95% |
| Key field accuracy on the demo set (exact match after normalization) | at least 90% |
| Wrong-person or low-quality demo documents blocked or flagged | 100% |
| Full ID or account numbers in logs, prompts or database | 0 |
| `speech.text` equals the guarded answer facts (same numerals, correct `lang`, no markdown or URLs) | 100% |
| Cross-family data leakage | 0 |
| p95 latency (demo laptop, final payload) | to be set from M0 measurements |

Deterministic parts (tools, readiness, scoping, guardrails) also have plain unit and integration tests that need no LLM.

### 11.3 LLM bake-off

`npm run bench:llm -- --models groq:openai/gpt-oss-120b,groq:Qwen/Qwen3.8-27B,groq:llama-3.3-70b-versatile,ollama:qwen3.5:9b,ollama:gemma4:12b` (format `provider:model`) runs about 40 prompts (10 per language) through `classify_intent` and `generate_response` for each model and reports: structured-output validity rate, intent and incident accuracy, language-match rate, placeholder-compliance rate, numeral-guardrail failure rate, latency (first token and total), and, for Groq, rate-limit hits. Output is a Markdown table in `agent/evals/reports/`. The selected model and its scores are recorded in section 15.

---

## 12. Project structure and configuration

```
Suraksha-Setu/
  SPEC.md  README.md  CLAUDE.md  docker-compose.yml  .claude/
  web/                               # minimal React + Vite UI for the demo (13A); chat, cards, Listen, upload, field-worker view
  agent/
    package.json  tsconfig.json  .env.example  openapi.json
    db/migrations/   db/seed/
    knowledge/                       # source documents for RAG
    evals/cases/  evals/reports/
    scripts/                         # migrate, seed, ingest, bench-llm, chat-cli
    src/
      config/        # zod env schema
      graph/         # state.ts, build.ts, edges.ts
      nodes/         # one file per node
      tools/         # one file per tool + makeTools.ts
      data/          # repositories (SQL), principal scoping
      rag/           # VectorStore interface, qdrant adapter, FastEmbed embedder, ingest
      llm/           # createChatModel (ChatGroq / ChatOllama + failover), structured-output helpers, prompts/
      i18n/          # en.json te.json hi.json ur.json, formatters (incl. spoken-form dates, money, numbers)
      documents/     # document_graph, ocr/ (OcrEngine, tesseract), schemas/ (zod per doc type), redact, checks, FileStore
      speech/        # buildSpeech (spoken-form text and segments), TtsEngine interface, optional server adapter
      router/        # createAgentRouter, middleware, schemas, problem+json
      server.ts      # dev host with dev auth shim
      index.ts       # public exports
    test/            # unit + integration
```

### 12.1 Environment variables (`agent/.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | |
| `PORT` | `8081` | Dev server port |
| `DATABASE_URL` | `postgres://suraksha:suraksha@localhost:5432/suraksha` | Postgres |
| `QDRANT_URL` | `http://127.0.0.1:6333` | Qdrant server |
| `QDRANT_API_KEY` | (none) | Only if the server enforces one; secret |
| `QDRANT_COLLECTION` | `policy_knowledge` | |
| `LLM_PROVIDER` | `groq` | `groq` or `ollama` |
| `LLM_FALLBACK` | `ollama` | `ollama` or `none` |
| `GROQ_API_KEY` | (none) | Secret; `.env` only, never logged |
| `GROQ_MODEL` | `openai/gpt-oss-120b` (provisional) | Set from the M0 bake-off |
| `LLM_MAX_RETRY_WAIT_MS` | `3000` | Max wait on a Groq 429 before failover |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Optional: fallback chat only |
| `OLLAMA_CHAT_MODEL` | `qwen3.5:9b` (provisional) | Fallback chat model, set from the bake-off |
| `EMBED_MODEL` | `fast-multilingual-e5-large` | FastEmbed model id |
| `EMBED_CACHE_DIR` | `./.local/models` | Downloaded ONNX model files (gitignored) |
| `LLM_TEMPERATURE` | `0.1` | |
| `LLM_TIMEOUT_MS` | `45000` | Per LLM call |
| `AGENT_TIMEOUT_MS` | `60000` | Per request |
| `AGENT_RECURSION_LIMIT` | `25` | |
| `QA_MAX_TOOL_LOOPS` | `3` | RAG branch cap |
| `AGENT_STREAM_TOKENS` | `false` | |
| `RAG_TOP_K` | `4` | |
| `RAG_MIN_SCORE` | `0.82` (provisional) | E5 cosine scores sit in a compressed band (a smoke test gave 0.79-0.89 for both relevant and unrelated passages), so a low threshold filters nothing. Calibrate in M3 on real policy text and eval questions that must return "no answer" |
| `RATE_LIMIT_PER_MIN` | `30` | |
| `MAX_CONCURRENT_RUNS` | `2` | |
| `DEV_AUTH_ENABLED` | `true` | Refused when `NODE_ENV=production` |
| `LOG_LEVEL` | `info` | |
| `LOG_MESSAGES` | `false` | Message text redaction |
| `DOC_MAX_MB` | `10` | Upload size cap |
| `DOC_MAX_PAGES` | `3` | PDF pages / multi-page captures processed |
| `DOC_STORAGE_DIR` | `./.local/uploads` | Dev `FileStore` location (gitignored); production uses the R2 adapter |
| `DOC_RETENTION_DAYS` | `30` | Raw file purge delay |
| `OCR_ENGINE` | `tesseract` | `OcrEngine` implementation |
| `OCR_LANGS` | `eng+tel+hin+urd` | Tesseract language data |
| `OCR_MIN_CONFIDENCE` | `60` | Below this a field is flagged for review |
| `DEMO_DOC_CACHE` | `false` | Return precomputed results for known demo files, labelled `demo-cache` |
| `TTS_MODE` | `browser` | `browser`, `server` or `off` |
| `TTS_SERVER_URL` | (none) | Sidecar URL when `TTS_MODE=server` |
| `SPEECH_MAX_CHARS` | `600` | Max characters per speech segment |
| `LANGFUSE_ENABLED` | `false` | Optional tracing |

Scripts (`agent/package.json`): `dev`, `build`, `start`, `typecheck`, `lint`, `test`, `eval`, `bench:llm`, `db:migrate`, `db:seed`, `ingest`, `chat:cli`, `openapi`.

---

## 13. Milestones

_This is the full roadmap. The hackathon build is the prioritized Day-1 slice in section 13A._

| M | Deliverable | Exit criteria |
|---|---|---|
| **M0** | Scaffold, local Postgres + Qdrant running (optional `docker-compose.yml`), config, `createChatModel` (Groq, optional Ollama), `bench:llm`, first 40 prompts, embedding retrieval check on te/hi/ur/en | Groq key works, Qdrant reachable, embedder loads and retrieves cross-lingually; bake-off report committed; primary and fallback models recorded in section 15. **Go/no-go on Telugu quality** |
| **M1** | Migrations, seed, repositories, all deterministic tools with unit tests | Tools return correct data for the seeded families; scoping tests pass; readiness tests pass |
| **M2** | Graph end-to-end for `REPORT_INCIDENT` / `CLAIM_CHECKLIST` (crop loss) | Section 14 acceptance flow passes in te and en via CLI |
| **M3** | Remaining intents, `resolve_context` interrupts, RAG ingestion and `COVERAGE_QA` | All intents covered by eval cases; RAG cites sources; no-hit path works |
| **M3b** | Document pipeline (7A): demo document set and manifest, `OcrEngine` (Tesseract), redaction, per-type extraction, checks, `document_graph` with review interrupt, `saveConfirmedDocument`, OCR benchmark on the demo set | Classification and key-field targets in 11.2 met on the demo set; wrong-person and poor-quality files handled; no full IDs in logs, prompts or DB |
| **M4** | Express router, SSE, thread ownership, rate limiting, OpenAPI, health, document routes, `speech` payload (7B) and the optional `/speech` server-TTS spike | Contract tests pass; React team can integrate from `openapi.json` |
| **M5** | Full eval run, guardrail tuning, i18n review, demo script, docs | Targets in 11.2 met; demo dry-run in Telugu and Hindi |

---

## 13A. Day-1 hackathon plan (the MVP slice)

The milestones M0-M5 above are the full roadmap. The hackathon has **about five coding hours on Day 1** and submission on Day 2, so the build follows this slice. Confirm the real schedule, pre-work rules (is boilerplate or prepared infrastructure allowed?) and judging criteria in the official guidelines.

### 13A.1 What the demo must prove

One complete, reliable journey: **Lakshmi reports a crop loss in Telugu**, the agent finds her policy, shows the claim checklist and readiness (3/6 = 50%) with a deadline, reads the next step aloud, she adds a missing document by browsing to a sample file (4/6), and the field worker sees the family flagged with a shareable claim packet. This is the standout: the system moves a family from **"I have an insurance document" to "I am claim-ready"**, in their language, with visible agent steps and answers that never invent a fact.

### 13A.2 Scope by priority

| Priority | Features (see 1.6) | Day-1 simplifications allowed |
|---|---|---|
| **MUST** | F1, F2, F3, F4, F5, F6, F7 | English + Telugu complete; seed data for 2-3 families; dev auth shim (`x-dev-user`); `resolve_context` asks a plain text question instead of a LangGraph `interrupt`; in-memory graph state (`MemorySaver`), no Postgres checkpointer; no OpenAPI generation |
| **SHOULD** (in this order) | F8 Listen, F9 Document upload (2-3 known sample documents, `DEMO_DOC_CACHE=true` for speed, real OCR path kept working), F10 Field-worker view, F11 Deadline countdown | Browser TTS only; Tesseract for English/Telugu printed text; claim packet as an HTML page plus copy-as-text |
| **STRETCH** | F12 knowledge search over one or two documents, F13 Hindi/Urdu review | Hindi and Urdu UI strings may ship as best effort, flagged "needs review" |
| **LATER** | F14, F15, F16 | Mentioned in the closing roadmap only |
| **CUT** | F17 | Not built on Day 1 |

**Rule:** feature freeze at hour 4. Anything unfinished is cut, not rushed. Never ship a half-working Should feature on the demo path.

### 13A.3 Build order (about five hours)

| Time | Work | Done when |
|---|---|---|
| 0:00-0:45 | Foundations: Postgres schema + seed (Lakshmi, `POL001`, claim requirements with te/en labels), config, `createChatModel` (Groq), 15-minute Telugu smoke test of the chosen model (go/no-go) | Seeded DB; model classifies 5 Telugu and English sample sentences correctly |
| 0:45-1:45 | Deterministic tools and readiness maths with unit tests (`getFamilyPolicies`, `getPolicyDetails`, `getClaimRequirements`, `checkAvailableDocuments`, `calculateClaimReadiness`, `getRenewalStatus`, `recordIncident`) | Tests green; Lakshmi returns 3/6 = 50% |
| 1:45-3:00 | Graph on the golden path: detect language, classify, resolve context, tool nodes, fact-placeholder response, guardrails, template fallback; SSE `status` events; `/chat` route | Telugu crop-loss message returns the full structured payload, with status events |
| 3:00-4:00 | React UI (`web/`): chat, cards (policy, checklist, readiness, deadline, renewal), language selector, live step trace, Listen button (F8) | Golden path works in the browser in Telugu and English |
| 4:00-4:40 | F9 Document upload, else F10 Field-worker view (whichever is nearer completion; the other is dropped) | Feature works on the demo path or is removed from it |
| 4:40-5:00 | Freeze, two full rehearsals, record a backup demo video, tag and push, finalize README and SPEC | Backup video exists; repo builds from a clean clone |

### 13A.4 Demo safety

- Fixed seed data and a one-command reset.
- Groq outage or rate limit: template fallback keeps the demo moving (4.5); optional Ollama fallback only if time allows.
- `DEMO_DOC_CACHE=true` for instant, predictable document results (always labelled as demo, 7A.1).
- Do not depend on venue Wi-Fi for anything except Groq; keep the backup video.
- Confirm with the hackathon SMEs **before Day 1** that hosted GroqCloud inference of open-weight models is permitted. If it is not, run the same open-weight model locally through Ollama (`LLM_PROVIDER=ollama`; slower, so shorten prompts).

### 13A.5 Demo script (about five minutes)

1. **Problem** (30 s): paper policies, difficult terms, missed deadlines, dependence on intermediaries.
2. **Lakshmi opens SurakshaSetu** and picks Telugu. She types that rain damaged her crop.
3. **Agent at work:** live steps ("checking your policies... checking documents..."), then the policy card, a checklist with three missing documents, **readiness 3/6**, the deadline countdown, and the next step. She taps **Listen** and the answer is read in Telugu.
4. **Document in seconds:** she browses to the sample loss assessment report (`agent/demo-docs/loss_assessment_lakshmi.png`), OCR reads it, the extracted fields and checks appear for confirmation, and readiness moves to **4/6**. Optionally show the blurry photo (retake tip) and Ravi's passbook (blocked: name does not match).
5. **Safety:** she asks something outside her policy, and the agent says it does not know and points to her field worker.
6. **Field worker view:** the family is flagged with missing documents and a near deadline, and the **claim packet** is opened and shared as text.
7. **Close** (30 s): open-source stack, agentic with deterministic tools, no invented facts, privacy-first documents, and the roadmap (Hindi/Urdu review, voice input, offline PWA, scheme discovery).

### 13A.6 Day-2 submission checklist

Code pushed and runnable from a clean clone; README with setup, demo steps and screenshots; SPEC.md (this file); architecture diagram; backup demo video; synthetic-data and licence notes (open-weight models, hosted inference exception D10); list of known limitations (13A.2 LATER and CUT items).

---

### 13A.7 As built (Day-1 implementation notes)

- **Code:** `agent/` (LangGraph.js agent, Express router, document pipeline, 28 unit tests) and `web/` (React + Vite + Tailwind PWA, mobile-first, four languages with Urdu right-to-left).
- **Runs without an LLM key:** with no `GROQ_API_KEY`, `classify_intent` uses the four-language keyword rules and replies are fully templated (4.5). With a key, the LLM classifies and writes only a one-sentence opening that must pass the no-numbers guardrail.
- **Simplifications taken (13A.2):** `MemorySaver` instead of the Postgres checkpointer; clarifications are plain questions with `needsInput` options instead of `interrupt()`; tools live in `src/tools/makeTools.ts` with pure rules in `src/tools/pure.ts`; nodes in `src/graph/nodes.ts`.
- **Documents:** images only (JPEG, PNG, WebP; PDF later). Extraction is regex-first with no LLM call, so nothing leaves the machine. OCR runs an English pass for identifiers and the Indic pass only to classify, because the mixed English+Telugu model misread `POL001` as Telugu digits. The type the user picks is a prior only: every upload is OCR-read, so a passbook chosen as "photos" is still caught. Blur threshold is calibrated on the demo set (clean scans 700+, blurred 206).
- **Extra endpoint:** `GET /api/v1/agent/me` returns the signed-in user, role and families for the UI.

---

## 14. Acceptance criteria

### 14.1 End-to-end: crop loss (from the architecture diagram)

Principal: Lakshmi (BENEFICIARY, family F1). Seed: policy `POL001` crop insurance, ACTIVE, valid till 2027-03-31, requirements 6 mandatory, 3 documents available.

| # | Step | Expected |
|---|---|---|
| 1 | User sends (te): "వర్షం వల్ల నా పంట నష్టపోయింది. ఏం చేయాలి?" | Router creates a thread bound to Lakshmi |
| 2 | `detect_language` and `classify_intent` | `language=te`, `intent=REPORT_INCIDENT`, `incidentType=CROP_LOSS` |
| 3 | Tool calls | `getFamilyPolicies` -> `getPolicyDetails(POL001)` -> `getClaimRequirements(POL001, CROP_LOSS)` -> `checkAvailableDocuments` -> `calculateClaimReadiness` -> `recordIncident` |
| 4 | Response in Telugu | Cards: policy POL001 (ACTIVE, valid till 2027-03-31); checklist of 6 items with 3 AVAILABLE and 3 MISSING (labels from DB, in Telugu); `readiness = 3/6 = 50%`; next action "collect missing documents and share with your field worker" |
| 5 | Side effects | `incident` and `claim_draft` rows exist; repeating the same message the same day returns `created: false` and does not duplicate rows |
| 6 | Guardrails | No number in `answer` other than rendered placeholders; text is in Telugu script |

### 14.2 Other required behaviours

- Field worker with several families is asked which family (`needsInput.kind=choose_family`) and cannot query a family outside assignment (returns not-found behaviour, no data).
- Two matching policies: the agent asks which one rather than guessing.
- `RENEWAL_STATUS` for a policy 20 days from expiry reports `DUE_SOON` with the 30-day reminder bucket; 5 days reports the 7-day bucket.
- `COVERAGE_QA` with an unanswerable question returns the "ask your field worker" response, with no invented coverage.
- Mid-conversation language switch (te to hi) is honoured on the next turn.
- Out-of-scope request (for example loan advice) receives a polite localized redirect.
- **Document upload (web demo):** browsing to the demo loss assessment report returns a `NEEDS_REVIEW` payload with `docType=LOSS_ASSESSMENT` and the expected fields (policy number, name, date of loss, crop, cause, reference number); confirming it flips the checklist item to `AVAILABLE` and readiness goes from 3/6 to 4/6. A bank passbook returns IFSC and only the last 4 account digits, never the full number. A blurred photo returns a localized retake tip with no extraction. The wrong-person demo document raises `NAME_MATCH`/`POLICY_MATCH` and cannot be confirmed by a beneficiary. With `DEMO_DOC_CACHE=true` a known file answers instantly and is labelled `demo-cache`; an unknown file still runs the real pipeline.
- **Claim deadline (F11):** for a crop-loss incident dated today on a product with `claim_intimation_days = 7`, the answer and the claim packet show `daysLeft = 7`; an incident older than the window shows the "deadline passed, contact your field worker now" message.
- **Field-worker view (F10):** a field worker sees only assigned families, sorted by urgency with the correct flags; the claim packet in Telugu lists every checklist item with its status, matches the chat readiness exactly (3/6 = 50%), and a beneficiary requesting the same URL gets `NOT_FOUND`.
- **Visible steps (F5):** the SSE stream emits `status` events for each node in order before the `final` event.
- **Mobile camera upload:** the same endpoint accepts `source=camera` images; client-side crop is optional and server validation is unchanged.
- **Listen:** for the crop-loss answer in Telugu, `speech.lang` is `te-IN` and `speech.segments` contain the answer, each checklist item and the next action, all with identical numerals to the screen. Switching the UI language to Hindi gives `hi-IN` speech for the next reply. When the device has no Urdu voice and `TTS_MODE=browser`, the UI hides Listen with a localized notice instead of speaking in another language.
- Tool failure (Postgres down) yields a localized degraded message, not a stack trace or a hallucinated answer; the router returns problem+json when the failure is infrastructure-wide.
- With `LLM_PROVIDER=ollama` the whole agent, `eval` and `bench:llm` run with no network access. With `LLM_PROVIDER=groq` the only external call is to GroqCloud. Unit and integration tests of tools, readiness, scoping and guardrails need no LLM at all.
- Simulated Groq 429/timeout triggers failover to Ollama and the response still passes the guardrails.

---

## 15. Decisions, risks and open questions

### 15.1 Decisions (and where they challenge the original brief)

| # | Decision | Rationale |
|---|---|---|
| D1 | Qdrant is the vector DB and FastEmbed (Qdrant's embedding library) computes embeddings in-process with `multilingual-e5-large`, behind a `VectorStore` interface | Team decision 2026-12-09 (replaced Chroma + Ollama `bge-m3`). Qdrant has a native Windows binary, good payload filtering, and FastEmbed removes the need for an embedding service. Trade-off: the JS FastEmbed offers fewer models than Python (no `bge-m3`, 512-token limit). A pgvector alternative would remove a service and keep data transactional; the interface keeps that switch cheap |
| D2 | Deterministic workflow, LLM only for classification and phrasing; ReAct only in RAG branch, capped at 3 | Small open models are unreliable at multi-step tool use in Telugu; determinism makes behaviour testable |
| D3 | Fact placeholders for all numbers, dates, names | Eliminates hallucinated facts for small models; guardrail verifies |
| D4 | GroqCloud is the primary LLM provider (large open-weight models, fast); local Ollama is the fallback. Replaces the diagram's local 4B-by-default. Model picked by bake-off | Team decision 2026-12-09. Large hosted models give better Telugu/Hindi/Urdu quality and latency than a 4B on a laptop; Ollama keeps offline operation and covers outages and rate limits |
| D5 | No Redis for the agent: Postgres checkpointer for sessions, in-memory rate limiting | One fewer service; Redis can be added for multi-instance deployments |
| D6 | Principal injected by the host; identity never a tool argument | Prevents cross-family leakage through prompt manipulation |
| D7 | Voice is out of scope: transcripts in, text out | Whisper lives in another workstream |
| D8 | Reasoning minimized for both LLM calls (`reasoning_effort: low` / thinking off) | Latency and noise; structured output is more reliable without long reasoning |
| D10 | GroqCloud is a documented exception to "self-hosted only": hosted inference, open-weight models only, no closed-weight models | Speed and quality for the demo. Mitigated by the privacy rules in section 10 and the Ollama fallback |
| D9 | Token streaming off by default | The guardrail may rewrite the draft after generation |
| D11 | Document capture: same pipeline for mobile camera and web file browse; the web demo uses a known synthetic document set; deterministic extraction first, LLM on redacted text second; nothing becomes `AVAILABLE` without user confirmation | Team requirement 2026-12-09. Keeps IDs and images off third-party services, makes results testable against a manifest, and lets the demo run reliably. `DEMO_DOC_CACHE` is optional and always labelled |
| D12 | "Listen" uses the browser Web Speech API by default, with a speech-ready payload from the agent; optional local server TTS (Indic Parler-TTS) behind `TtsEngine` | Team requirement 2026-12-09. Zero infrastructure for the demo and facts stay identical to the screen. Server TTS fixes missing Urdu voices later; GroqCloud TTS is excluded (English/Arabic only and third-party) |

### 15.2 Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Telugu/Urdu quality of the chosen model | Poor intent accuracy or awkward phrasing | M0 go/no-go; placeholders keep generated text short; full template fallback |
| Licence status of Gemma 4, Qwen3.5 and Llama is not OSI open source or unclear | "Open source" claim could be wrong | Verify in M0; prefer Apache-2.0 models (gpt-oss, Qwen3/Qwen4) as the default |
| GroqCloud rate limits (429), outage, or a preview/deprecated model id | Failed or slow answers during the demo | Bounded retry on `retry-after`, failover to Ollama, production-status default model, `/health` model check, paid/developer tier for the demo |
| OCR accuracy on phone photos, handwriting and Urdu | Wrong or missing fields | Quality gate, preprocessing, regex-first extraction, confidence highlighting, mandatory confirmation, OCR benchmark in M3b with a fallback engine plan (7A.9) |
| Sensitive identity documents handled by the system | Privacy breach, legal exposure (Aadhaar storage rules) | Masked storage only, redacted LLM input, local OCR, retention purge, no OCR text in logs; legal review before a real pilot |
| Missing Telugu/Urdu voices or poor pronunciation in browser TTS; network voices send text to the browser vendor | Listen unusable or less private for some users | Local-voice preference and disclosure, hide-with-notice fallback, optional server TTS, native-speaker review in M5 |
| User text sent to a third party | Privacy and trust, especially for rural families | No DB PII in prompts, UI notice, review Groq retention terms, `LLM_PROVIDER=ollama` option |
| Poor rural connectivity | Cloud LLM unreachable | Ollama fallback, short payloads, `status` SSE events |
| Shared Postgres schema ownership with the backend team | Migration conflicts | Repository layer isolates SQL; agree table ownership early |
| Synthetic data and policy knowledge accuracy | Misleading users if real | Label as synthetic; do not present as legal policy text |
| Prompt injection via retrieved text | Wrong behaviour | Data-not-instructions rule, typed tools, no tool reachable from RAG output |
| Model tags and licences change quickly | Stale choice | Config-only model; quarterly re-bench |

### 15.3 Open questions

1. Which real or fictional schemes and insurers should seed data, RAG documents and the synthetic demo document set mirror?
2. For documents: is storing masked identifiers (last 4 digits) acceptable for the demo and pilot, and who approves the legal position on Aadhaar-style IDs?
3. For Listen: is browser TTS enough for the demo, or must Urdu audio work on every demo device (which would pull the server-TTS sidecar into scope)?
2. Is `DRAFT` claim creation by the agent acceptable without an explicit user confirmation step, or should the UI confirm first?
3. Who owns the shared Postgres schema (this package or the backend team)?
4. Which GroqCloud plan will the demo use (free-tier limits are low for concurrent users), and does the demo machine also need to run the Ollama fallback (RAM/GPU)?
5. Should the field-worker dashboard consume `incident` rows directly or through a backend API?

### 15.4 Bake-off result (fill in at M0)

| Model | Intent acc | Lang match | Placeholder compliance | p95 latency | Decision |
|---|---|---|---|---|---|
| _pending_ | | | | | |

### 15.5 OCR and Listen results (fill at M3b and M4)

| Item | Candidate | Metric | Result | Decision |
|---|---|---|---|---|
| OCR engine | Tesseract (`eng+tel+hin+urd`) | Doc-type accuracy, key-field accuracy, per language, on the demo set | _pending_ | |
| OCR fallback | PaddleOCR sidecar / local vision-language model | Same | _pending_ | |
| Listen | Browser voices on target devices (Telugu, Hindi, Urdu, English); Indic Parler-TTS (server) | Voice available, pronunciation review, latency | _pending_ | |

---

## Appendix A: Sources for the LLM research (2026-12-09)

- GroqCloud supported models and rate limits: console.groq.com/docs/models, console.groq.com/docs/rate-limits
- Ollama library listings for Gemma 4, Qwen3.5, Qwen4: ollama.com/library
- IndicIFEval (instruction following across 14 Indic languages): arxiv.org/abs/2602.22125
- HinTel-AlignBench (Hindi-Telugu): arxiv.org/abs/2511.15183
