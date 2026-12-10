# Suraksha Saathi: avatar experience decisions (Q&A)

Older rounds call the character **Akka**; from Round 7 she is **Mahi (మహి)**.

Decisions from the grilling sessions on the avatar-centred agentic experience. Each entry records the question, the recommendation, your answer and the decision that stands. **Decision** lines are the source of truth; the rest is the reasoning trail.

Started 2026-12-06. Builds on [PRODUCT.md](PRODUCT.md); where a decision here contradicts PRODUCT.md, this file wins.

## Decisions at a glance

| Area | Decision |
|---|---|
| Character | One animated character, **Mahi (మహి)** (renamed from Akka on 2026-12-06), from the Didi sheet, in **salwar kameez**. Vikas Bhai and Dada Ji are dropped. |
| Language | **Telugu only** for now. Kannada and Tamil are out of scope. |
| Audience | The **villager family**. Mahi acts as the educated elder sister in the house, not the volunteer's assistant. |
| Platform | **Desktop first**. Mobile later. |
| Voice agent | **Gemini Live** (`gemini-4-live`, native audio, Telugu `te`), with built-in voice activity detection and barge-in. |
| Numbers | A deterministic layer owns every number. Numbers appear on **widget cards** while Mahi talks, and cards speak numbers from pre-generated clips. |
| Animation | **Code puppet**: cut-out body plus a face drawn in code (brows, eyelids, moving irises, mouth). No Rive. Every channel runs on time-based springs; lite mode for reduced motion. |
| Expressions | Seven: neutral, happy, reassuring, thinking, concerned, worried, apologetic. Data rules set them; Gemini may suggest through a closed-set tool but never sets *worried*. |
| Offline | Automatic switch to **normal mode** showing the last cached documents and information. Mahi stays docked. |
| Demo | The crop-loss story: no signal in the field → 72h checklist → SMS intimation → photos ride to the campus later. |

---

## Round 1

### Q1. One hero, not three rigs
**Asked:** Animate one hero character, all three, or a cast with roles? Each rig costs hours and there is one build day.
**Recommended:** One animated hero (Didi). Dada Ji as a still image at trust moments.
**Your answer:** Only Didi. Skip the other two characters.
**Decision:** One character only. Vikas Bhai and Dada Ji are out entirely, including still images.

### Q2. Regional fit of the characters
**Asked:** The sheets are North-Indian coded (Hindi kinship names, Rajasthani pagdi). Re-skin for the south?
**Recommended:** Didi → Akka, Vikas Bhai → Anna, Dada Ji → Ajja/Thatha, with southern clothing.
**Your answer:** Go with Akka, written in Telugu script, not in English.
**Decision:** The character is **అక్క (Akka)**. Her name label is in Telugu script.

### Q3. Vikas Bhai reads as an insurance agent
**Asked:** Recast him as the field volunteer avatar so he never looks like a salesman?
**Your answer:** Go first with Akka.
**Decision:** Moot. Vikas Bhai is dropped (see Q1).

### Q4. The avatar overrides PRODUCT.md's "no motion" rule
**Asked:** Replace the "no motion" rule with a motion budget (only the avatar moves, plus a lite mode)?
**Your answer:** The agent introduces itself first, then sits automatically in a widget with information around it. When the user speaks, it transitions smoothly to occupy half the screen and acts like the educated big sister in the house. Decide how to minimise load after a working prototype exists.
**Decision:**
- Three states: **intro** (full) → **docked** (widget, information cards around her) → **talking** (half the screen).
- Motion is allowed. Load optimisation is decided after the prototype, against measured numbers.

### Q5. Akka acts out the network state
**Asked:** Should Akka act out the outbox (letter into bag, "sent by SMS", worried near a deadline), with the text sync pill kept too?
**Recommended:** Both. She never says "sent" unless a server acknowledgement (ACK) exists.
**Your answer:** Proceed.
**Decision:** Akka shows the network state. The text pill stays as the accessible source of truth. "Sent" is only said after an ACK.

### Q6. Who Akka talks to
**Asked:** The family (with the volunteer operating), whoever holds the phone, or the volunteer?
**Your answer:** Akka is designed for the villagers, not the volunteer. She acts as the educated person in the family, giving information on anything they ask.
**Decision:** Her audience is the villager family. She speaks to them directly as their educated elder sister.

### Q7. Honesty and number safety
**Asked:** Should she say she's a phone helper, not a person? Should her spoken output have a stricter guardrail?
**Your answer:** Anything numerical or sensitive goes through a deterministic layer so she never speaks wrong information.
**Decision:** A deterministic layer owns all numerical and sensitive data. (Disclosure was settled in Round 3 Q3.)

### Q8. Art made before the event
**Asked:** Can rigged character art be prepared before Dec 9, or only code at the event?
**Your answer:** Art characters can be made beforehand.
**Decision:** Character art and the rig are prepared before the hackathon. App code is written on the day.

### Q9. The demo flow
**Asked:** Use the crop-loss story from the spec as the single demo flow?
**Your answer:** Yes, proceed.
**Decision:** The crop-loss story is the demo.

---

## Round 2

### Q1. Language
**Asked:** Is Telugu now the primary demo language, with her name switching script per language?
**Your answer:** Mainly Telugu only.
**Decision:** Telugu only. Kannada and Tamil are out of scope for the hackathon (this changes PRODUCT.md §6).

### Q2. Rendering technology
**Asked:** Rive, dotLottie, or sprite pose swap? Pay $9 to remove the Rive splash screen?
**Facts:** Rive's web runtime is MIT. Free exports play a Rive splash screen; the Cadet plan ($9 per seat per month) removes it. State machines are driven through data binding.
**Your answer:** A hybrid of Rive and sprites.
**Decision:** A Rive rig with a state machine, plus a sprite-pose fallback (about 8 poses from the same art) for low-end devices and reduced motion.
**Open:** Whether to pay $9 for one month of Cadet to remove the splash screen.

### Q3. Lip-sync
**Asked:** Drive her mouth from audio loudness (a WebAudio analyser feeding a `mouthOpen` value in Rive)?
**Your answer:** Proceed.
**Decision:** Loudness-driven mouth with 3–4 mouth shapes, the same for live and cached audio.

### Q4. One voice online and offline
**Asked:** Should cached offline answers and live answers use the same voice?
**Your answer:** Cached answers should say "switch to normal mode".
**Decision:** Offline, Akka does not answer questions from cached audio. Cached clips only tell the family she is switching to normal mode (see Round 3 Q2 for the voice).

### Q5. Layout
**Asked:** On a portrait phone, the talking state takes the top half instead of a side half?
**Your answer:** Build a desktop version first. Mobile later.
**Decision:** Desktop first. In the talking state Akka takes **one side half** of the screen and the cards take the other.

### Q6. What starts a conversation
**Asked:** Always-on mic, tap to talk, or a wake word?
**Your answer:** Use the latest Gemini Live models, which detect speech themselves.
**Decision:** Gemini Live with built-in voice activity detection and barge-in (the family can interrupt her). Mic rules are in Round 3 Q4.

### Q7. Her first line
**Your answer:** "I'm Akka, your helper for assisting in your financial matters, from the Sathya Sai Grama Trust."
**Decision:** Revised in Round 3 Q3.

### Q8. Deterministic number layer
**Asked:** The model writes slots, code fills the numbers, a validator rejects stray numbers, and every number shows on screen.
**Your answer:** Proceed.
**Decision:** Accepted, then adapted for native audio in Round 3 Q1.

### Q9. Retire the Agentic/UX mode toggle
**Your answer:** Proceed.
**Decision:** No mode toggle for the online experience. Docked Akka is the tap interface and talking Akka is the voice interface. Normal mode exists only as the offline fallback (Round 3 Q2).

### Q10. Akka with no network
**Asked:** Stay animated and answer ~25 common questions from cached audio, or something else?
**Your answer:** Go to normal mode, where the last cached documents and related information are displayed.
**Decision:** Offline = **normal mode** with the last cached documents and information. Free-form Q&A needs the network.

---

## Round 3

**Facts gathered:**
- `gemini-4-live` is the recommended Live model. It supports Telugu (`te`), has automatic voice activity detection and barge-in, and supports tool calling, with async calls by default.
- It outputs **audio only**. Text is available only as a live transcription of what it says.
- Proactive audio is always on: the model decides whether speech is aimed at it.
- A connection lasts about 10 minutes, with resumption handles and ephemeral tokens for browsers.
- Output is 24 kHz PCM. Price is about $0.005 per minute of audio in and $0.018 per minute out.

### Q1. Numbers vs a model that speaks directly
**Asked:** (a) Akka talks while cards carry the numbers, (b) drop native audio for STT + text model + our own TTS, or (c) trust the prompt?
**Your answer:** Go with (a). It should feel interactive: any numerical data is displayed as widget cards while she talks. Send the policy data to the model so she can explain policies and conditions. Also send predetermined data from the documents the customer uploaded, so the voice model has context for what we're saying.
**Decision:**
- Akka talks. Every number appears on a **widget card** from the deterministic layer while she speaks, and the card's 🔊 plays the number from a pre-generated clip.
- The model receives the policy data and a **context packet** built from the customer's uploaded documents, so it can explain coverage, conditions and exclusions.
- A transcript watcher cuts her audio if a number she wasn't given slips out.
- Open: how numbers appear inside that context packet (Round 4 Q1).

### Q2. Normal mode
**Your answer:** Proceed.
**Decision:**
- Normal mode keeps Akka docked in an idle "reading" pose. The switch to normal mode is automatic.
- When signal returns, she *offers* to resume rather than jumping in.
- Cached lines are generated once from Gemini Live in her own voice, so her voice never changes.

### Q3. Intro line
**Your answer:** Proceed with the recommendation.
**Decision:** "I'm Akka, a helper inside this phone from the Prashanthi Balamandira Trust at Sathya Sai Grama. I help your family with insurance and government schemes." Spoken in Telugu.

### Q4. When the mic is live
**Your answer:** Proceed.
**Decision:**
- The session opens after the intro and a one-tap consent ("Akka will listen while this screen is open"), and a listening indicator stays visible.
- After 2 minutes of silence she docks and the mic closes. Tapping her reopens it.
- Resumption handles hide the 10-minute reconnects, and consent is recorded per PRODUCT.md §9.5.

### Q5. Tools in the browser, no web search
**Your answer:** Proceed.
**Decision:**
- The PRODUCT.md §7.1 tools run in the browser against the local Dexie store. FastAPI only issues ephemeral tokens.
- `google_search` stays off, so answers are grounded only in the family's records and the Trust's scheme catalogue.

### Q6. Network theatre for the desktop demo
**Your answer:** Proceed.
**Decision:** The desktop build has a judge-facing **network theatre** panel:
- Connection toggles: Online, Campus hub, SMS only, Offline.
- Shows the outbox, the SMS payload arriving and the ACK, with Akka reacting to each.

### Q7. Who builds the Rive rig
**Your answer:** Proceed.
**Decision:**
- Claude prepares the parts plan, the state-machine spec (states plus data-bound `mouthOpen`, `mood`, `pose`) and the fallback pose list.
- You cut the parts and assemble the rig in the Rive editor before Dec 9.

### Q8. Clothing
**Your answer:** No, keep the salwar kameez.
**Decision:** Akka keeps the salwar kameez and the pink and green palette from the Didi sheet.

---

## Round 4

### Q1. Numbers in what we send Gemini
**Asked:** Run a deterministic masking pass so every number in the context packet becomes a card token (⟦card:waiting_period⟧)?
**Your answer:** Yes.
**Decision:** Real numbers never reach the model. Every number in structured fields and document text is replaced by a card token before sending, and the card shows and speaks the real value.

### Q2. Context packet contents and timing
**Your answer:** Proceed.
**Decision:**
- **At session start:** household members (first names and relations); each policy's scheme, status, coverage tags and masked exclusion/condition text; the documents held; open claims with checklist progress.
- **Mid-session:** a document added or a claim changed pushes an update into the live session.
- One function builds the packet for both the model and the cards.

### Q3. Personal data sent to Google
**Your answer:** OK with not sharing personal data, but the voice must be able to answer any question about a document the family has agreed to share, and explain that document's policy or the question asked.
**Decision:**
- No surnames, Aadhaar, account or card numbers go to Google.
- For each document the family **agrees to share**, its full text (number-masked) goes into the context, so Akka can explain anything in it.
- Consent is per document, and the consent screen names Google as the processor.

### Q4. Cards while she talks
**Your answer:** Proceed.
**Decision:**
- Tool results slide in as cards on the card side.
- Akka switches to a presenting pose with her palm toward the active card, and the active card is highlighted.
- Earlier cards stay stacked for the conversation.

### Q5. Saves need a tap
**Your answer:** Proceed.
**Decision:** Akka proposes and a human taps a confirm button on the card. A spoken "yes" never saves anything.

### Q6. Adding a document
**Your answer:** Proceed.
**Decision:**
- The family takes a still photo, and Gemini reads it into a suggestion card. Every number must be confirmed by tap before storage.
- It works offline: the photo is saved and read later.
- Sending the photo to Google gets its own consent line.

### Q7. Mood from data
**Your answer:** Proceed.
**Decision:** The deterministic layer sets Akka's expression:
- **Worried:** a deadline is under 6 hours away.
- **Concerned:** a policy has lapsed or a required document is missing.
- **Happy:** the claim packet is ready or the cover is active.

### Q8. Gemini API key
**Your answer:** Proceed.
**Decision:** You set `GEMINI_API_KEY` in your shell or a git-ignored `.env` in C:\dev\suraksha-practice. Claude reads it from the environment and never asks for it in chat.

### Q9. Layout prototype first
**Your answer:** Proceed.
**Decision:** After grilling, build a UI prototype: 3 structurally different desktop layouts of intro → docked → talking, switchable with `?variant=` and arrow keys, using a cut-out still of Akka.

### Q10. Rive cost
**Your answer:** Is Rive paid? Is there a free alternative? This is a hackathon and you want everything free.
**Facts:** Rive has a free plan, but its exports play a Rive splash screen; removing it needs Cadet at $9 per seat per month. The runtime itself is free (MIT).
**Decision:** Reopened as Round 5 Q1.

---

## Round 5

### Q1. A free way to animate Akka
**Asked:** (a) Rive free plan with splash, (b) a cut-out puppet in plain web code (Web Animations API, no libraries), (c) GSAP, or (d) Live2D/Spine/DragonBones?
**Facts:**
- Rive: the **runtimes** are open source (MIT); the **editor** is a proprietary web app whose free plan adds a splash screen to exports.
- GSAP is no-cost but under a "Standard no-charge licence", which is not open source.
**Your answer:** Show a sample demo of (b) before agreeing. Is Rive open source?
**Built:** `C:\dev\suraksha-practice\akka-puppet\index.html` (throwaway prototype).
- Akka is cut from the Didi sheet into 4 WebP layers (base, head, mouth, arm) plus eyelid shapes, about 68 KB of images.
- Breathing, blinking, head sway, the presenting gesture, mood poses and intro → docked → talking transitions all use the browser's built-in animation API, with no libraries.
- The mouth follows Telugu audio loudness: during the intro it opened up to 0.99 and closed in the pauses (measured).
- The deadline card shows and speaks "72 hours" from the deterministic layer, and a lite mode switches to two-frame, sprite-style motion.
- Total assets: 229 KB, of which 161 KB is audio.
**Decision:** Pending your review of the demo.

### Q2. Transcript watcher guards §3 phrases
**Your answer:** Proceed.
**Decision:** The watcher cuts Akka's audio on unauthorised numbers **and** on §3 forbidden phrases ("you should take", "will be approved", "you are eligible"; Telugu and English lists), replacing the moment with a neutral "Confirm with your bank" card.

### Q3. The connection weakens mid-conversation
**Your answer:** Proceed. If the outage is long, switch to normal mode, where important information and notes are stored in the cache.
**Decision:**
- A cached clip in her voice ("The line is weak, one moment…") plays, followed by one reconnect attempt with the resumption handle.
- If that fails or the outage lasts, she switches to normal mode.
- Normal mode shows the cached documents **and important notes** from the conversation, so nothing she said is lost.

### Q4. Thinking pose
**Your answer:** Proceed.
**Decision:** After about 1 s of silence following the family's speech, or while a tool runs, the app's timer puts Akka in a thinking pose. The model doesn't control it.

### Q5. What surrounds docked Akka
**Your answer:** Proceed.
**Decision:** The four PRODUCT.md functions are the cards around docked Akka (My Policies · What's Covered · Dates · Something Happened). A deadline banner appears whenever a claim clock is running. The layout prototype varies the arrangement, not the contents.

### Q6. Demo script
**Your answer:** Yes, proceed.
**Decision:**
1. The family says the rain damaged their crop.
2. Akka goes worried. Cards: the 72h countdown and the PMFBY policy.
3. Checklist card, and she asks for photos, which save locally.
4. Network theatre set to Offline: she switches to normal mode and the intimation goes by SMS. She says "sent" only after the ACK.
5. Photo card: "Saved on this device, will go when we reach the school."
6. Toggle to Campus hub: photos upload, she goes happy, and the claim packet is ready.

### Q7. Build-day plan timing
**Your answer:** Proceed.
**Decision:** Plan the hackathon day (task order, Sonnet/Opus/Gemini routing) after the layout prototype, using its measured build times.

### Q8. Tooling home
**Your answer:** Proceed.
**Decision:** When the grilling is complete, create the `akka-avatar-experience` skill in `~/.claude/skills/` (decisions, specs, rules, demo script, test scenarios; no app code) and a short `CLAUDE.md` in `sample/` pointing at this file and the skill.

---

## Round 6: emotions and facial expressions (2026-12-06)

Trigger: "the expressions are always happy." The source art has the smile painted in, so every pose looked happy.

**What the demo now does:** brows and smile creases are painted out of the head image. Brows, mouth and eyelids are drawn in code from a few numbers (inner-brow raise, brow lift, smile, mouth width, mouth open, lid close, head tilt), so one drawing can make any expression. Speech loudness opens the mouth *inside* the current emotion, so she can talk while looking concerned. A "Face: drawn | art" toggle compares this with the original art.

| Emotion | Face recipe | Proposed trigger |
|---|---|---|
| Neutral | soft smile, open eyes | default |
| Happy | big smile with teeth, cheek creases, lids lifted by the cheeks, small bounce | claim packet ready, upload ACKed, policy renewed |
| Reassuring | warm smile, inner brows slightly up, head tilt, slow nod | explaining that cover is active *after* bad news |
| Thinking | one brow up, mouth pressed and off-centre, head tilt | app timer: silence after the family speaks, or a tool running |
| Concerned | inner brows up and pulled together, slight frown | loss reported, a doc missing, a policy lapsed |
| Worried | inner brows high, eyes wide, mouth slightly open, faster breathing | deadline under 6 h |
| Apologetic | brows up, lids heavy, head down and tilted | she can't help (forbidden §3 topic, offline, "confirm with your bank") |

Questions and answers:

### Q1. Emotion set
Seven emotions, with no anger, no crying and no surprise. An elder sister shouldn't show anger at the family, and crying over a crop loss would frighten them.
**Your answer:** Proceed.
**Decision:** Seven emotions only: neutral, happy, reassuring, thinking, concerned, worried, apologetic. No anger, crying or surprise.

### Q2. Who picks the expression
Data triggers (the table) always win. Gemini may suggest a conversational expression through a closed-set `set_expression` tool (`neutral | happy | reassuring | thinking | concerned | apologetic`). It may never set `worried`, which belongs to the deadline layer, and it may not override a data-set emotion for the next 10 s.
**Your answer:** Proceed.
**Decision:** Data triggers win. Gemini may suggest one of six expressions through a closed-set `set_expression` tool. It may never set `worried`, and it can't override a data-set emotion for 10 s.

### Q3. Happy after a loss
When cover is active but the family has just reported a loss, use **reassuring**, not happy. Happy is reserved for good outcomes (packet ready, upload ACKed). This changes Round 4 Q7, and demo beat 2 becomes "Akka goes concerned", because 72 h is not under 6 h.
**Your answer:** Proceed.
**Decision:** After bad news, active cover shows as **reassuring**. **Happy** is for good outcomes only (packet ready, upload confirmed). Demo beat 2 becomes "Mahi goes concerned".

### Q4. Art approach for the face
(a) Code-drawn brows, mouth and lids over a neutral head (now in the demo, free, any blend). (b) A painted expression sheet: 7 whole-head images plus mouth shapes, better looking but blends only by cross-fade. (c) Hybrid: painted brows and mouth sprites per emotion, swapped by code.
**Your answer:** Proceed. Make the blends very smooth; the experience must be very good.
**Decision:** (a) code-drawn face over a neutral head, so Round 5 Q1 resolves to **(b) the code puppet**, not Rive.

## Round 7: name, polish and smoothness (2026-12-06)

**Your request:** "the face expressions are still not good, they are bugged … make the blends very smooth and I want a very good experience; instead of Akka let's give it a name, Mahi."

**Decision: name.** The character is **Mahi (మహి)**. The intro line becomes "నేను మహిని…" (machine-draft Telugu, needs native review).

**Decision: what "smooth" means (measured in the prototype):**
- Every face, head, gaze, mouth and arm value is a time-based spring, never a per-frame step. A blend looks the same at 30, 60 or 144 fps and settles in about 0.6 s.
- Motion starts from rest, so there is no jolt when an expression changes.
- Parts settle at different speeds (brows first, mouth next, head last), so a change reads as one organic motion.
- Breathing never restarts when the mood changes.
- The layout transition scales Mahi uniformly, so she never stretches. Measured: width/height stays at 0.4734 throughout.

**Decision: what makes her feel alive:**
- Eyelids follow the traced eye outline, and blinks close fast and open slower, with an occasional double blink. She often blinks when her expression changes.
- The irises move. She looks at the card she presents, glances up and aside when thinking, follows the pointer when idle, and makes tiny eye movements in between.
- A real smile lifts the lower lids.
- Lip shapes follow the voice: loudness opens the jaw, and bright sounds ("ee") widen the lips while dark sounds ("oo") round them.

**Bugs found and fixed:**
- Rectangular eyelids floated above the eyes.
- Blend speed depended on the frame rate.
- Every mood change restarted the breathing (a body jump).
- The happy bounce had a sharp cusp.
- The layout transition stretched her.
- The open lower lip came to a V.
- The lip line overshot the corners.
- A pale strip covered the lower lash line.
- A sliver of eye white showed when the eye was shut.

---

## Round 8: 3D avatar experiment (2026-12-06)

**Tried:** a 3D Mahi built in headless Blender from CC0 MakeHuman/MPFB assets (Avaturn was blocked by its licence). It passed the technical checks: 16/16 required face shapes, 3.27 MB GLB, all 7 moods, blink and lip-sync driven by the puppet's own mood table in three.js, 60 fps unthrottled.
**Your verdict:** the face is not good-looking or cute. You wanted an Indian look, brighter skin and long hair. The free asset set has no South Asian skin and no black hair; both would need tinting.
**Decision:** 3D is **parked**. The 2D code puppet stays Mahi. The experiment showed that Blender can be driven by Claude headless (tools in `akka-puppet/tools/`) if 3D is revisited after the hackathon.

## Round 9: desktop layout pick (2026-12-07)

**Compared:** three structures around Mahi, built in `C:\dev\suraksha-practice\layout-proto` (screenshots: `layout-proto/shots/compare.html`).
- **A · Courtyard ring:** Mahi centred, functions two each side; while talking her words sit left and the card right.
- **B · Hearth:** Mahi large in a left panel; one right column (big function rows, then countdown → current card → earlier-card chips → her words).
- **C · Thread:** chat-style; her lines, the family's words and cards scroll in one column.

**Your pick:** **B · Hearth.** It's the only one with a single reading path ("one calm next step"), and it collapses to a phone (Mahi on top, same column below).

**Fixes carried into the design pass:**
- Her spoken line goes *above* the card.
- The four function buttons stay visible while she talks (in the prototype they fall below the fold).

**Not chosen:** A was the most striking for the demo, but its answer screen splits attention across three zones. C is the most reading-heavy, and the prototype shows a card clipped under the countdown.

## Still open
- Design pass on B: the look, a motion plan, the insides of the four functions, offline normal mode, mobile, and loading/empty/error states. Then DESIGN.md.
- Then the build-day plan.
