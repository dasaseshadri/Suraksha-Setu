# Live + A2UI in the demo (Agent screen) — short design

**Intent.** One working prototype that shows all three goals in the look the user liked: (1) a real Gemini Live
voice connection, (2) A2UI panels drawn by a second model, (3) the voice model and the UI model running in
parallel. Built on `demo.html` (pattu landing/home/agent + Tier A Didi). Repo cleanup comes after, separately.

**Goals.** Speak to Didi on `#/didi`; she answers in Live audio with her mouth and mood driven by it; the right
side shows the hand-built picture answer for the three known topics, or an A2UI panel for anything else.

**Non-goals.** No change to landing or home beyond the Speak button routing there. No new Live tools, no
server rewrite, no new dependencies. No English translation of Live speech.

**Anti-goals.** A right side that waits on the UI model before Didi speaks. A number or date reaching the screen
through the model (the existing card-token and guard rules stay).

## Approaches (user picked B)
- A. A2UI only: every answer is a generated panel. Loses the liked tiles/coins/72h strip/paper passage.
- **B. Mixed (picked):** Live's existing card tokens and `open_page` show the hand-built answers for
  covered / deadline / dates, paper passage included; `show_ui` shows a generated A2UI panel for anything else.

## Design
- **Where:** `src/screens/Agent.tsx` only gains Live; a new `src/live/useLive.ts` hook wraps `createLiveSession`
  so Agent stays under 400 lines.
- **Speak button** = start/stop Live (consent sheet first time, reusing `LiveConsent`), status from `LivePill`.
- **Hooks → screen:**
  - `onMood` → `didi.mood`; `live.userSpeaking` → `didi.listening`. Mouth already follows `voice.ts`.
  - `onCaption` → the caption under Didi (Telugu transcript, shown in both language modes).
  - `show_card ⟦card:policy.crop⟧` and `open_page covered|policies` → covered answer.
  - `show_card ⟦card:deadline⟧ | ⟦card:checklist⟧` → deadline answer.
  - `open_page dates` → dates answer. `open_page sos` → ignored (logged).
  - `show_ui` → right side shows `GenPanel` (loading → panel or safe fallback); newest request wins;
    the paper section hides because a generated panel has no source passage.
- **Parallel path unchanged:** `show_ui` is NON_BLOCKING; the panel request goes to `/live/ui` (separate model,
  `ui_gen.py`) while Didi keeps talking.
- **Fallback:** the three question chips keep the scripted clips; tapping one while Live runs stops Live first.
  No key / token / mic errors show in the pill and leave the chips working.
- **Style:** A2UI panel and pill restyled to pattu tokens in `screens.css`.

## Verification
`npx tsc -b` exit 0; `node --test tests/guard.test.mjs` passes; token server up; in a real browser: Live connects,
a spoken question about crop cover shows the covered answer, an off-script question shows an A2UI panel while
Didi is still speaking; screenshots at desktop and 390px. Real mic + Telugu speech needs the user's own test.

## Left to the builder
Exact pill placement on the plate; loading skeleton look for the panel.
