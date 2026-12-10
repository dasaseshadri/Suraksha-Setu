# Setup and how it works

How to run the Didi prototype on your machine, how the pieces talk to each other, and how to check it works.

## 1. Prerequisites

| Tool | Version used | Check |
|---|---|---|
| Node.js | 24.x | `node --version` |
| uv (Python package manager) | 0.10+ (installs Python 3.11+ itself) | `uv --version` |
| A browser with microphone access | Chrome or Edge | |
| Gemini API key | needed for the voice model | [aistudio.google.com](https://aistudio.google.com) |
| Groq API key | recommended, for the UI model | [console.groq.com](https://console.groq.com) |

## 2. Keys

Create a file named `.env` in the **repo root** (it is gitignored; never commit it, never paste keys in chat or code):

```
GEMINI_API_KEY=your-gemini-key
GROQ_API_KEY=your-groq-key
```

To keep the file elsewhere, set `SURAKSHA_ENV_FILE=/full/path/to/.env` when starting the backend.
Without `GROQ_API_KEY` the UI panels fall back to Gemini, which was 12-84 s per panel and capped at 20
requests/day on the free tier when tested; with Groq a panel takes about 2-3 s.

## 3. Install (once)

```bash
uv sync --project backend          # Python deps for backend + agent, into backend/.venv
cd frontend && npm install         # JS deps, into frontend/node_modules
```

## 4. Run (two terminals)

```bash
# terminal 1, from the repo root: backend + agent on :8787
uv run --project backend python -m uvicorn backend.app:app --host 127.0.0.1 --port 8787

# terminal 2: frontend on :5192
cd frontend && npm run dev
```

Check the backend: `curl http://127.0.0.1:8787/live/health` should print `{"ok":true,"hasKey":true}`.

Open in the browser:

| URL | Screen |
|---|---|
| http://127.0.0.1:5192/#/ | Landing |
| http://127.0.0.1:5192/#/home | Family home |
| http://127.0.0.1:5192/#/didi | Agent screen: talk to Didi (Live + A2UI) |
| http://127.0.0.1:5192/#/volunteer | Volunteer dashboard: pick a sample volunteer, then a filterable table of that volunteer's beneficiaries, with each one's records and documents |

On the Agent screen press **మాట్లాడండి / Speak**, accept the one-time consent sheet, allow the microphone, and talk.
The three question chips play recorded answers without any network or key.

## 5. How it works

```
 Browser (frontend/)                         Backend (backend/ + agent/)             Google / Groq
 ───────────────────                         ───────────────────────────             ─────────────
 Speak ─► POST /live/token ────────────────► app.py: create ephemeral token ───────► Gemini (auth)
          (config locked inside the token:      with agent/live_config.py:
           prompt, tools, voice)                prompt, tools, thinking level
 mic ─► session.ts ═══ WebSocket (token) ═══════════════════════════════════════════► Gemini Live
        ◄── audio ── voice.ts ─► Didi's mouth                                        (voice model)
        ◄── tool calls:
            set_emotion ─► Didi's face
            show_card / open_page ─► hand-built answer + source passage (no network)
            show_ui ─► POST /live/ui ───────────► app.py ─► agent/ui_gen.py ────────► Groq (UI model;
                       (not awaited:                 validates the A2UI surface        Gemini if no
                        Didi keeps talking)          against catalog_didi.json         Groq key)
            ◄── A2UI messages ─► GenPanel renders the panel (guarded: no numbers/dates)
```

- **The browser never sees an API key.** It only gets a short-lived token whose config is locked server-side.
- **Two models run in parallel.** `show_ui` is NON_BLOCKING: the voice model keeps speaking while the UI model
  draws the panel. If a newer panel request arrives, the older answer is dropped.
- **Numbers and dates never come from a model.** Amounts and deadlines are on hand-built cards from data
  (`frontend/src/data/seed.ts`); generated panels and Didi's speech pass a guard (`frontend/src/live/guard.ts`).
- The Vite dev server proxies `/live/*` and `/api/*` to `:8787`, so the browser stays same-origin (no CORS). If an older backend is still running on `:8787`, `/api` answers 404: stop it and start the current one.

## 6. Configuration

| Variable | Default | What it changes |
|---|---|---|
| `GEMINI_API_KEY` | (none) | Required for Live (voice) |
| `GROQ_API_KEY` | (none) | UI panels via Groq; without it, Gemini draws them |
| `GROQ_UI_MODEL` | `openai/gpt-oss-120b` | Groq model for panels (`qwen/qwen3.8-27b`, `openai/gpt-oss-20b` also work) |
| `UI_MODEL` | `gemini-3.5-flash` | Gemini model for panels when there is no Groq key |
| `SURAKSHA_ENV_FILE` | `<repo>/.env` | Where the backend reads keys from |
| `SURAKSHA_DATA_DIR` | `%LOCALAPPDATA%\SurakshaSaathi` (Windows), `~/.local/share/suraksha-saathi` | Where the local database and files live. Keep it outside OneDrive. |
| `SURAKSHA_SEED_SAMPLE` | on | `0` stops the 33 sample users loading into an empty database |
| `SURAKSHA_SESSION_SECRET` | random per run | Signs the dummy volunteer cookie; unset means a restart signs everyone out |

The Live model, voice, prompts and tools are in `agent/live_config.py` and `agent/prompts/`.

## 7. Where things live

| Path | What |
|---|---|
| `frontend/vite.config.ts` | Dev server, `/live` proxy, and the page shell (there is no `index.html`; Vite boots `src/main.tsx`) |
| `frontend/src/main.tsx`, `App.tsx` | Entry point and hash router |
| `frontend/src/screens/` | `Landing`, `Home`, `Agent`, shared `visuals` |
| `frontend/src/live/` | Live client: session, tool handlers, guard, mic worklet, status pill, consent sheet; `useLive.ts` runs the session, `liveMap.ts` maps tool calls to screens |
| `frontend/src/a2ui/` | A2UI component catalog and the panel renderer |
| `frontend/src/didi/` | `DidiStage` (three.js scene), face rig, look (toon shading, saree palette), audio playback |
| `frontend/src/i18n/` | Telugu/English toggle |
| `frontend/src/data/` | Screen copy (`content.ts`), seed data (`seed.ts`), voice-clip lines |
| `frontend/src/styles/` | Global, screen and Live CSS |
| `frontend/public/assets/` | 3D model (`didi/didi_motion.glb`), expressions, recorded voice clips |
| `frontend/tests/`, `scripts/` | JS unit tests; `make_voice.py` regenerates the voice clips |
| `backend/app.py` | FastAPI: `/live/token`, `/live/ui`, `/live/health`, rate limits |
| `backend/families.py`, `documents.py` | Volunteer API (thin routes): beneficiaries table with totals/filters/sort/paging, record, edits, document upload/attach/download |
| `backend/ops.py`, `domain.py` | The record-changing functions (shared with the agent tools) and the pure rules they use |
| `frontend/src/screens/volunteer/` | Volunteer dashboard (sign-in picker, beneficiaries table, beneficiary page); styles in `styles/volunteer.css` |
| `backend/db/`, `storage.py`, `auth.py`, `config.py` | Local data layer: SQLite schema and migrations, sample seed, file store, dummy volunteer sign-in. See [design/data-layer-spec.md](design/data-layer-spec.md) |
| `agent/` | Live config + tools, UI generator, A2UI catalog, system prompts (`te`, `en`) |

## 8. Testing

Automated (all must pass before pushing):

```bash
(cd backend && uv run python -m pytest -q)                          # backend + agent
(cd frontend && npx tsc -b && node --test tests/*.test.mjs)         # types + JS unit tests
(cd frontend && npx vite build)                                     # production build
```

Manual integration check (both servers running):

1. `#/`, `#/home`, `#/didi` load with Didi visible and no red errors in the browser console.
2. Speak → consent → the pill goes "connecting" → "listening".
3. Ask about crop insurance cover: the pictures and the highlighted paper passage appear.
4. Ask something else (e.g. hospital claim documents): loading dots, then a generated panel, while Didi talks.
5. Tap a question chip while live: Live stops and the recorded answer plays.

## 9. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Pill shows an error right after "connecting"; console `[live] connect failed` | Look at the WebSocket close reason. `1007 Thinking budget is not supported` means the Live config uses `thinking_budget`; it must be `thinking_level` (a test guards this). |
| Panel never appears; backend log `api.groq.com ... 404` | The Groq model was retired. List current models and set `GROQ_UI_MODEL`. |
| Backend log `429 RESOURCE_EXHAUSTED` | Gemini free-tier daily quota used up; add a Groq key or wait for the reset. |
| `/live/health` says `"hasKey":false` | The backend can't find `.env`; check the file location or `SURAKSHA_ENV_FILE`. |
| `Port 5192 is already in use` | Another dev server is running; stop it (Vite is pinned to 5192 on purpose). |
| Mic never turns on | Allow microphone access for `127.0.0.1` in the browser's site settings. |
| `favicon.ico 404` in the console | Harmless; the prototype has no favicon. |
