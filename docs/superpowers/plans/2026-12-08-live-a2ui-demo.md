# Live + A2UI on the demo Agent screen — plan to write by hand

**Goal:** `demo.html#/didi` talks through real Gemini Live; known topics show the hand-built pictures; anything
else shows an A2UI panel drawn by the second model while Didi keeps talking.
**Spec:** `docs/superpowers/specs/2026-12-08-live-a2ui-demo-design.md`

## How the pieces connect (read this first)

```
 mic ──► session.ts ──► Gemini Live (voice model, gemini-4-live)
                │  audio ──► voice.ts ──► DemoDidi mouth      (already works, nothing to do)
                │  onMood / onState ──► didi.mood / didi.listening
                │  onCaption ──► caption under Didi
                └  onTool(call) ──► viewFor(call)
                        ├─ 'covered' | 'deadline' | 'dates' ──► hand-built answer + paper passage
                        └─ 'ui' ──► requestGen() ──► POST /live/ui ──► ui_gen.py (2nd model) ──► GenPanel
                                     (not awaited: Didi keeps speaking while the panel is drawn)
```

Do NOT change: `server/*`, `src/live/session.ts`, `src/live/tools.ts`, `src/a2ui/*`. No new packages.
4 files to touch: 2 new (`liveMap.ts`, `useLive.ts`), 2 edited (`Agent.tsx`, `screens.css`).
The test for step 1 already exists: `tools/liveMap.test.mjs`.

---

## Step 1 — `src/demo/liveMap.ts` (new, ~15 lines)

Turns a Live tool call into "what the right side shows". Pure function, so it is unit-tested.

```ts
import type { LiveToolCall } from '../live/tools';

export type QId = 'covered' | 'deadline' | 'dates';

const CARD: Record<string, QId> = {
  '⟦card:policy.crop⟧': 'covered',
  '⟦card:deadline⟧': 'deadline',
  '⟦card:checklist⟧': 'deadline',
};
const PAGE: Record<string, QId> = { covered: 'covered', policies: 'covered', dates: 'dates' };

export function viewFor(call: LiveToolCall): QId | 'ui' | null {
  if (call.name === 'show_ui') return 'ui';
  if (call.name === 'show_card') return CARD[call.card] ?? null;
  return PAGE[call.page] ?? null;          // 'sos' and anything else → null (ignored)
}
```

Check: `node --test tools/liveMap.test.mjs` → `# pass 4`, `# fail 0`.

## Step 2 — `src/demo/useLive.ts` (new, ~35 lines)

Owns one Live session for the Agent screen. Copy of what `src/App.tsx` lines 65-91 + 206-212 do, minus the old UI.

```ts
import { useEffect, useRef, useState } from 'react';
import { createLiveSession, type LiveSession, type LiveState } from '../live/session';
import type { LiveToolCall } from '../live/tools';
import { hasLiveConsent } from '../live/LiveConsent';
import { hush } from '../didi/voice';
import { didi } from './DemoDidi';
import { viewFor, type QId } from './liveMap';

export function useLive(onView: (v: QId | 'ui', call: LiveToolCall) => void) {
  const [state, setState] = useState<LiveState>({ kind: 'idle' });
  const [caption, setCaption] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);          // one-time consent sheet
  const view = useRef(onView);
  useEffect(() => { view.current = onView; });           // latest callback, session not recreated
  const ref = useRef<LiveSession | null>(null);

  const session = () => (ref.current ??= createLiveSession({
    onState: s => { setState(s); didi.listening = s.kind === 'live' && s.userSpeaking; },
    onCaption: text => setCaption(text),
    onHeard: () => {},
    onMood: m => { didi.mood = m; },
    onTool: call => { const v = viewFor(call); if (v) view.current(v, call); else console.info('[live] no view for', call); },
    onTurn: () => {},
  }));
  useEffect(() => () => ref.current?.stop('user'), []);  // leaving the screen stops Live + mic

  const busy = state.kind === 'connecting' || state.kind === 'live' || state.kind === 'reconnecting';
  const start = () => { hush(); setCaption(null); void session().start(); };
  const toggle = () => { if (busy) session().stop('user'); else if (!hasLiveConsent()) setAsking(true); else start(); };
  const stop = () => { if (busy) session().stop('user'); };
  const answerConsent = (ok: boolean) => { setAsking(false); if (ok) start(); };
  return { state, caption, busy, asking, toggle, stop, answerConsent };
}
```

Check: `npx tsc -b` → no output, exit 0.

## Step 3 — edit `src/demo/Agent.tsx`

1. **Imports** — add:
   ```ts
   import { GenPanel, requestGen, type Gen } from '../a2ui/GenPanel';
   import { LivePill } from '../live/LivePill';
   import { LiveConsent } from '../live/LiveConsent';
   import { useLive } from './useLive';
   import type { QId } from './liveMap';
   ```
   and **delete** the local line `type QId = 'covered' | 'deadline' | 'dates';`.

2. **State** — inside `Agent`, after `const mark = ...`:
   ```ts
   const [gen, setGen] = useState<Gen | null>(null);
   const genSeq = useRef(0);                              // newest show_ui wins
   const live = useLive((v, call) => {
     flow.current++;                                      // cancel any scripted answer still playing
     if (v === 'ui') {
       if (call.name !== 'show_ui') return;
       const me = ++genSeq.current;
       setGen({ kind: 'loading' }); setStep(1);
       void requestGen(call.what, call.facts).then(g => { if (me === genSeq.current) setGen(g); });
       return;
     }
     genSeq.current++; setGen(null); setQid(v); setStep(2);   // Live already sets her mood; no clips here
   });
   ```

3. **Chips stop Live** — first lines of `ask`:
   ```ts
   live.stop(); genSeq.current++; setGen(null);
   ```

4. **Caption** — replace the `AG-caption` contents with:
   ```tsx
   {live.busy && live.caption ? <span lang="te">{live.caption}</span> : t(V[clip], EN[clip] ?? V[clip])}
   ```

5. **Pill** — right after the caption `<p>`: `<LivePill state={live.state} />`

6. **Speak button** — replace its `onClick` and label:
   ```tsx
   <button type="button" className="gold AG-mic" aria-pressed={live.busy} onClick={live.toggle}>
     <Mic aria-hidden="true" />{live.busy ? t('ఆపండి', 'Stop') : t('మాట్లాడండి', 'Speak')}
   </button>
   ```

7. **Right side** — in `AG-answer`:
   - `data-show={step >= 1 || gen ? true : undefined}`
   - first child becomes: `{gen ? <GenPanel gen={gen} /> : <> …the existing <h2> and body/empty… </>}`
   - in `AG-doc`: `data-show={!gen && step >= 2 ? true : undefined}` (a generated panel has no paper passage)

8. **Consent sheet** — last child inside `<div className="AG">`:
   `<LiveConsent open={live.asking} onAnswer={live.answerConsent} />`

Check: `npx tsc -b` exit 0, and `node --test tools/liveMap.test.mjs tools/guard.test.mjs` all pass.

## Step 4 — pattu look for the panel, append to `src/demo/screens.css`

The demo doesn't load the old `cards.css`, so the A2UI panel needs its own styles here (pattu tokens only):

```css
/* A2UI panel drawn by the second model (Agent screen) */
.AG-answer .gen-panel { display: grid; gap: 12px; }
.AG-answer .gen-title { margin: 0; font-family: var(--display); color: var(--pallu); }
.AG-answer .gen-card { background: var(--silk-pale); border-top: 3px solid var(--zari); border-radius: 12px; padding: 16px; }
.AG-answer .gen-card h3 { margin: 0 0 8px; color: var(--silk-ink); }
.AG-answer .gen-check, .AG-answer .gen-steps { margin: 0; display: grid; gap: 8px; line-height: 1.5; }
.AG-answer .gen-check { list-style: none; padding: 0; }
.AG-answer .gen-check li::before { content: "✓"; color: var(--pallu); font-weight: 700; margin-inline-end: 8px; }
.AG-answer .gen-steps li::marker { color: var(--zari-edge); font-weight: 700; }
.AG-answer .gen-loading { display: flex; gap: 8px; justify-content: center; padding: 24px; }
.AG-answer .gen-loading i { inline-size: 10px; block-size: 10px; border-radius: 50%; background: var(--zari); animation: gen-pulse 1s ease-out infinite alternate; }
@keyframes gen-pulse { from { opacity: .25; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .AG-answer .gen-loading i { animation: none; } }
```

The pill and consent sheet bring their own `live.css`; if they look off in the pattu world, tell me and I'll restyle.

## Step 5 — run it

1. Token server (it stopped earlier), from `didi-ui-practice/server`:
   `SURAKSHA_ENV_FILE="C:/Users/bolis/OneDrive/Desktop/sample/.env" uv run python -m uvicorn app:app --host 127.0.0.1 --port 8787`
2. `curl http://127.0.0.1:8787/live/health` → 200.
3. Open `http://127.0.0.1:5192/demo.html#/didi` → **Speak** → agree → pill goes connecting → live.
4. Ask about crop cover → covered pictures + paper passage. Ask about something else
   (e.g. hospital claim documents) → dots, then an A2UI panel, while she is still talking.
5. Tap a chip while live → Live stops, recorded answer plays.

If anything errors, paste the exact message (tsc output, browser console, or server log) and I'll fix it.
