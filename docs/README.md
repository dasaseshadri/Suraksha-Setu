# Docs

Start with **[SETUP.md](SETUP.md)** to run the prototype.

| Doc | Read it when |
|---|---|
| [SETUP.md](SETUP.md) | Installing, running, testing, troubleshooting |
| [ASSETS.md](ASSETS.md) | Adding or shipping any asset: every model, texture and voice clip with its licence |
| [product/PRODUCT.md](product/PRODUCT.md) | You need the product spec: users, flows, guardrails, design tokens, what "done" means |
| [product/avatar-decisions.md](product/avatar-decisions.md) | Changing how the avatar behaves; the **Decision** lines are the source of truth |
| [design/live-a2ui-spec.md](design/live-a2ui-spec.md) | Changing the Agent screen: Live + A2UI design, parallel voice/UI models |
| [design/data-layer-spec.md](design/data-layer-spec.md) | Touching the local database, file store or volunteer sign-in; the sample dataset |
| [design/gemini-live-spec.md](design/gemini-live-spec.md) | Touching the Gemini Live session: tokens, config, tools, session limits |
| [didi/app-integration.md](didi/app-integration.md) | Driving Didi from code: body loops, face shapes, emotion, lip sync |
| [didi/presentation-guide.md](didi/presentation-guide.md) | Framing Didi on a screen: camera, crop, lighting per layout |
| [didi/techdebt.md](didi/techdebt.md) | Improving the 3D model: known defects, ranked |
| [didi/quality-brief.md](didi/quality-brief.md) | Planning the next avatar quality pass (tiers A–C) |

Notes on older docs:
- `avatar-decisions.md` calls the character **Akka** and later **Mahi** in early rounds; she is now **Didi**.
- `gemini-live-spec.md` was written before the first live run; its ⚠ items have since been checked. One fix it
  predates: `gemini-4-live` needs `thinking_level`, not `thinking_budget` (see SETUP.md, Troubleshooting).
- `presentation-guide.md` and `quality-brief.md` mention screenshots and probe code on the author's machine; those
  are not in the repo.
- The Blender pipeline that builds `didi_motion.glb` is not in this repo; only the exported model is.
