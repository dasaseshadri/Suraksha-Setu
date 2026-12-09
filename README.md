# Suraksha-Setu
Team Kavach LTC Hackathon Challenge 3 - Smart Insurance Platform for Rural Benefeciaries

## Didi prototype (Live + A2UI)

Practice prototype for the PBMT hackathon. Didi, a 3D Telugu-speaking helper, answers a family's insurance
questions by voice; a second model draws a matching on-screen panel while she talks.

## Repository layout

```
frontend/                 React + Vite app (no HTML file: vite.config.ts boots src/main.tsx)
  src/
    main.tsx, App.tsx     entry point and hash router (#/, #/home, #/didi)
    screens/              Landing, Home, Agent + shared visuals
    didi/                 3D Didi: stage (three.js), face rig, look, audio playback
    live/                 Gemini Live client: session, tools, guard, mic, useLive hook, tool-call → screen map
    a2ui/                 A2UI catalog and panel renderer
    i18n/                 Telugu/English toggle
    data/                 copy (content.ts), family/policy seed data, voice-clip lines
    styles/               global, screen and Live CSS
  public/assets/          3D model, expressions, recorded voice clips
  tests/                  JS unit tests (node --test)
  scripts/                make_voice.py (regenerates the voice clips)
backend/                  FastAPI: /live/token, /live/ui, /live/health; pytest tests
agent/                    agentic layer (Python): Live config + tools, UI model (Groq, Gemini fallback),
                          A2UI catalog, system prompts
docs/                     README.md (index), SETUP.md, ASSETS.md, product/ (spec, decisions),
                          design/ (Live + A2UI specs), didi/ (3D avatar guides, tech debt)
```

## How it works

1. **Gemini Live connection**: the browser asks the backend for a short-lived token whose config (prompt, tools)
   is locked server-side, then streams the mic to Gemini Live. Didi's mouth follows the audio; her mood follows
   `set_emotion`.
2. **A2UI**: the backend hands `show_ui` requests to `agent/ui_gen.py`, which asks a separate text model for an
   A2UI surface, validated against `agent/catalog_didi.json`; the frontend renders it, guarded so no numbers or
   dates slip in.
3. **Two models in parallel**: `show_ui` is NON_BLOCKING, so the Agent screen requests the panel without waiting;
   Didi keeps speaking and the panel appears when ready (newest request wins). Known topics (crop cover, 72-hour
   deadline, dates) show hand-built answers with the source passage instead.

## Run

Full guide (prerequisites, keys, architecture, troubleshooting): **[docs/SETUP.md](docs/SETUP.md)**.

```bash
# keys: create .env in the repo root with GEMINI_API_KEY=... and GROQ_API_KEY=... (gitignored; never commit it)
uv sync --project backend && (cd frontend && npm install)                                 # once
uv run --project backend python -m uvicorn backend.app:app --host 127.0.0.1 --port 8787   # terminal 1, repo root
cd frontend && npm run dev                                                                # terminal 2
```

Open http://127.0.0.1:5192/#/didi. Routes: `#/` landing, `#/home`, `#/didi` Agent screen (Live + A2UI).
Telugu/English toggle in the header.

## Checks

```bash
(cd backend && uv run python -m pytest -q)
(cd frontend && npx tsc -b && node --test tests/*.test.mjs && npx vite build)
```

All Telugu is a machine draft and needs a native speaker's review. Assets and licences: `docs/ASSETS.md`.
