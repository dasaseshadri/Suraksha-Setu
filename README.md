# Suraksha-Setu
Team Kavach LTC Hackathon Challenge 3 - Smart Insurance Platform for Rural Benefeciaries

**SurakshaSetu** is a multilingual (Telugu, Hindi, Urdu, English), agentic insurance assistant for rural families and the NGO field workers who support them: understand coverage, report an incident, get a claim-document checklist and readiness score, and see renewal alerts.

This part of the repo is the **LangGraph.js agent** (the "Insurance Assistant" layer in the architecture diagram). The React frontend, voice input, document storage and field-worker dashboard are separate workstreams that talk to the agent over a versioned HTTP/SSE API.

- Full design: [SPEC.md](SPEC.md) (source of truth)
- Guidance for coding agents: [CLAUDE.md](CLAUDE.md)

## Key features

- Multilingual chat (Telugu, Hindi, Urdu, English) with grounded, checkable answers.
- **Document capture:** the mobile app photographs documents with the camera; the web demo browses to a known set of sample documents. Local OCR plus AI extraction fills in the fields, the user confirms, and the claim checklist and readiness update (SPEC 7A).
- **Listen:** every answer can be read aloud in the selected language (SPEC 7B).
- Claim readiness, renewal alerts, and a field-worker view of missing documents.

## How it works

```mermaid
flowchart LR
  FE["React PWA"] -- "JSON / SSE" --> R["Express router: /api/v1/agent"]
  R --> G["LangGraph agent"]
  G --> L["LLM: GroqCloud (primary) / Ollama (fallback)"]
  G --> T["Deterministic tools: Policy, Claims, Documents, Renewal, Knowledge"]
  T --> PG[("PostgreSQL")]
  T --> CH[("Qdrant")]
```

Code decides which tools run; the LLM only understands the question (intent, incident type, language) and writes a short reply wrapper. Every number, date and document name comes from a tool result, and a guardrail verifies it before anything is returned.

Example (crop loss, Telugu): the user types "వర్షం వల్ల నా పంట నష్టపోయింది. ఏం చేయాలి?" and the agent finds the crop policy, lists the six required claim documents with the three that are missing, reports readiness 3/6 (50%), records a draft incident and suggests the next step, all in Telugu.

## Tech stack (open-weight models, self-hosted infrastructure)

Node.js 20+, TypeScript, LangGraph.js, Express 5, zod, PostgreSQL, Qdrant, FastEmbed (`multilingual-e5-large` embeddings, in-process), optional Ollama (fallback chat), **GroqCloud** for hosted inference of open-weight models (the one documented exception to self-hosting; see SPEC 2 and 10 for the privacy implications).

## Prerequisites

- Node.js 20+
- PostgreSQL 16+ running locally, with a role and database named `suraksha` (password `suraksha`)
- Optional: a GroqCloud API key. Without it the agent runs on four-language keyword rules and templates, which is enough for the full demo.
- Optional (stretch features): [Qdrant](https://github.com/qdrant/qdrant/releases) for knowledge search, [Ollama](https://ollama.com) for a local fallback chat model

## Quickstart

```bash
# 1. Agent API (http://localhost:8081)
cd agent
cp .env.example .env                  # optionally set GROQ_API_KEY
npm install
npm run db:reset                      # migrate + synthetic demo data (Lakshmi, POL001, 3/6 documents)
npm run dev

# 2. Web app (http://localhost:5173, proxies /api to the agent)
cd ../web
npm install
npm run dev
```

Open http://localhost:5173 on a phone-sized window (or install it as an app). Use the demo user picker to switch between Lakshmi (Telugu), Ravi (Hindi), Salma (Urdu) and Anitha (field worker). Run `npm run db:reset` in `agent/` before each demo.

### Demo in five steps

1. As Lakshmi in Telugu, tap **Something happened** then **Crop damaged**. Watch the agent's live steps, then the policy card, the 3/6 readiness seal, the 7-day deadline and the next step. Tap **Listen**.
2. Tap **Add** on "Loss assessment report" and choose `agent/demo-docs/loss_assessment_lakshmi.png`. Check the extracted fields and save: the seal moves to 4/6.
3. Try `loss_assessment_blurry.jpg` (retake tip) and `passbook_ravi.png` (blocked: the name does not match Lakshmi's family).
4. Switch the language to Urdu to see the right-to-left layout, or to Hindi.
5. Switch the user to Anitha: families sorted by urgency, and a claim packet to print or copy.

`web/scripts/screenshots.mjs` drives this journey in a headless browser and saves screenshots to `web/screenshots/` (needs both servers running and `npx playwright install chromium`).

### Configuration highlights

| Variable | Purpose |
|---|---|
| `LLM_PROVIDER` / `LLM_FALLBACK` | `groq` or `ollama`; fallback `ollama` or `none` |
| `GROQ_API_KEY`, `GROQ_MODEL` | GroqCloud credentials and model id (default `openai/gpt-oss-120b`, provisional) |
| `OLLAMA_BASE_URL`, `OLLAMA_CHAT_MODEL` | Optional local fallback chat model |
| `EMBED_MODEL`, `EMBED_CACHE_DIR` | In-process embeddings (FastEmbed) |
| `DATABASE_URL`, `QDRANT_URL`, `QDRANT_COLLECTION` | Data stores |
| `DEV_AUTH_ENABLED` | Dev-only auth shim (refused in production) |

The full list, with defaults, is in SPEC.md section 12.1.

## API (v1)

```bash
curl -X POST http://localhost:8081/api/v1/agent/chat \
  -H "content-type: application/json" \
  -H "x-dev-user: lakshmi" \
  -d '{"message": "My crop was damaged due to rain. What should I do?", "language": "en"}'
```

Add `-H "accept: text/event-stream"` for server-sent events (`status`, `final`, `error`). The `final` payload contains structured cards (policy, checklist, renewal), readiness, next action and sources, so the UI never parses prose. Other endpoints: `GET/DELETE /api/v1/agent/threads/:id`, `GET /api/v1/agent/health`. See SPEC.md section 9.

## Repository layout

```
SPEC.md  README.md  CLAUDE.md  docker-compose.yml
.claude/              # settings, hooks, slash commands, subagents
agent/
  db/                 # migrations, seed
  knowledge/          # RAG source documents
  evals/              # golden cases and bake-off reports
  scripts/            # migrate, seed, ingest, bench-llm, chat-cli
  src/                # graph, nodes, tools, data, rag, llm, i18n, router
  test/
```

## Testing and evaluation

```bash
npm run test                          # deterministic tests, no LLM needed
npm run eval                          # golden cases (te/hi/ur/en) against the configured LLM
npm run bench:llm -- --models groq:openai/gpt-oss-120b,groq:Qwen/Qwen3.8-27B,ollama:qwen3.5:9b
```

## Contributing with Claude Code

The `.claude/` folder ships slash commands (`/add-tool`, `/add-intent`, `/add-eval-case`, `/run-evals`) and two review subagents (`langgraph-reviewer`, `i18n-checker`). Hooks block accidental edits to `.env*`, lockfiles and `.git/`, and format TypeScript on save.

## Team and licence

Team Kavach, LTC Hackathon. Licensed under the terms in [LICENSE](LICENSE). Seed data and policy documents are synthetic and are not legal policy text.
