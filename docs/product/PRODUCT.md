# product.md — Suraksha Saathi (working name)

> **Rural Insurance Policy Tracking & Claims Support Platform**
> Built for **Prashanthi Balamandira Trust (PBMT)**, Sathya Sai Grama, Muddenahalli, Chikkaballapur, Karnataka
> Hackathon: Dec 9–10, 2026 · Status: Product spec v1 (pre-build)

---

## 0. Key words, explained first

Read this before anything else. Every later section uses these words.

| Word | Plain meaning | Why it matters here |
|---|---|---|
| **Policy** | A contract: "you pay X (premium), if Y happens (insured event), you get Z (sum insured)". | The thing families lose on paper and don't understand. |
| **Scheme** | A government-run insurance programme (PMJJBY, PMSBY, PMFBY, PM-JAY…). The family usually doesn't hold a "policy document", just a card, a passbook entry or an auto-debit line. | Half of rural "policies" are actually schemes with no paper at all. |
| **Coverage / Exclusion / Waiting period** | What is paid for / what is never paid for / how long after joining before cover starts. | Most claim rejections come from misunderstanding these three. |
| **Nominee** | Person who receives money if the insured dies. | Wrong/missing nominee = stuck death claim. |
| **Claim intimation** | *Telling* the insurer a loss happened. Not the same as filing the full claim. | Has hard deadlines (crop: 72 hours). Missing it kills the claim. |
| **Offline-first** | The app treats "no internet" as normal, not as an error. Everything is saved on the phone first, synced later. | Rural connectivity is intermittent, not absent. |
| **Outbox / offline queue** | A list on the phone of "things that still need to be sent to the server". | The core of our network design (§8). |
| **Idempotency key** | A unique ID stamped on each action so that if it arrives twice (e.g. via SMS *and* internet) the server applies it once. | Prevents duplicate claims. |
| **Store-and-forward / data mule** | Data is carried physically (in a phone, on a bus) to a place with internet, then uploaded. | Our "unique" network answer (§8.3). |
| **ASR / TTS** | Automatic Speech Recognition (voice → text) / Text-To-Speech (text → voice). | The engine of Agentic Mode. |
| **Field-assisted** | A trained volunteer/staff member operates the app *with* the family. | The problem statement requires it. Most real usage will be this. |
| **Guardrail** | A hard rule the AI can't break, enforced in code, not just in the prompt. | We must never sell, recommend or approve insurance. |

---

## 1. Who we are building for

### 1.1 The organisation

- PBMT is a public charitable trust incorporated on 2 April 1981, headquartered at Sathya Sai Grama, Muddenahalli, Chikkaballapur, Karnataka.
- It runs free education, healthcare and nutrition. Reach: **19 districts in Karnataka, 1 in Telangana, 1 in Tamil Nadu**; 21 educational campuses + 6 allied campuses.
- It runs free hospitals at Sathya Sai Grama (Sri Sathya Sai Sarla Memorial Hospital + the medical college / teaching hospital) and partners with Sri Sathya Sai Annapoorna Trust on child nutrition.
- Its tone is service-led and non-commercial: "Compassion in Action", "Leaving no one behind", free, "without any discrimination".

**Design implication:** The Trust already has a **physical network** (campuses, hospital, school nutrition routes, staff and volunteers who travel). We use that network as part of the product. That is how our network design differs from a generic offline app (§8.3).

### 1.2 Users (personas)

| Persona | Device reality | Literacy | What they need |
|---|---|---|---|
| **Beneficiary family** (often the woman of the house, often an older farmer) | Shared Android phone or a feature phone. Rural women's mobile ownership is ~57% (NFHS-6). | Low to moderate. Reads the local language slowly or not at all. | "Am I covered? When does it expire? Something happened, what do I do *right now*?" |
| **Field volunteer / Seva worker** ("Saathi") | Trust-issued or own Android phone, mid-range | Literate, trained | Enrol families fast, scan documents, run a claim checklist, work offline all day, sync at a campus |
| **Coordinator** (campus / district level) | Laptop at a campus with Wi-Fi | High | Dashboard: renewals due, claims stuck, missing documents, volunteer sync status |
| **Trust admin** | Web | High | Scheme catalogue, content approval (translations), audit logs, exports |

---

## 2. What's wrong with the current system

| # | Problem | Evidence / mechanism | What we do about it |
|---|---|---|---|
| P1 | **Policies exist only on paper** that gets lost, damaged, or is in the wrong house during an emergency | From the problem statement. Scheme cover (PMJJBY/PMSBY) often has *no paper at all*, just an auto-debit. | Family Policy Vault: photo + structured record + offline copy on the volunteer phone + server (§5 F1) |
| P2 | **People don't know what they're covered for** (exclusions, waiting periods, documents) | Health claim rejections in India are driven by misunderstood policy wording, undisclosed pre-existing conditions and procedural failures. Missing documents and unclear discharge summaries are a common cause. | Coverage Explainer in the local language, by voice, at a 5th-grade reading level (§5 F2) |
| P3 | **Hard deadlines are missed** | PMFBY localised crop loss must be intimated within **72 hours**. Farmers report the Crop Insurance app failing to submit forms or upload photos. | Deadline clock + multi-channel intimation (internet → SMS → helpline call script) (§5 F4, §8) |
| P4 | **Renewal lapses silently** | PMJJBY/PMSBY cover runs 1 June to 31 May and renews by auto-debit. If the account lacks balance, cover lapses with nobody telling the family. PMJJBY new entrants also have a 30-day lien period for non-accidental death. | Renewal reminders that start *before* the 31 May debit: "keep ₹456 in your account" (§5 F3) |
| P5 | **Language barrier** | Insurance terms are English/Hindi-heavy. Our users speak Kannada, Telugu, Tamil. | 3-language content + voice (§6) |
| P6 | **Low digital literacy** | Research on voice services for low-literate users exists because text UIs fail. CACM: literacy barriers keep 26% of Indian adults from text interfaces. | Agentic (voice) mode + icon-first UX mode (§7) |
| P7 | **Intermittent connectivity** | Offline-first is a stated design principle for community health apps (Google Open Health Stack). | Offline-first architecture + 6-tier connectivity ladder (§8) |
| P8 | **Dependence on intermediaries** | Agents/middlemen hold documents, charge fees, or give wrong advice. | The family gets its own copy of everything (printable Family Card + QR), and the volunteer is accountable through audit logs |
| P9 | **Livestock claims die on one missing item** | "No tag, no claim": the ear tag must be surrendered. Insurers ask for the post-mortem report and photos before *and after* tag removal. | Type-specific checklists that block "Claim packet ready" until each required item is captured (§9) |

---

## 3. Hard boundaries (non-negotiable)

The problem statement says the platform **must not sell, recommend or approve insurance products.** That conflicts with "improve awareness of available schemes". We resolve it like this:

| Allowed (information) | Forbidden (advice / sales / adjudication) |
|---|---|
| "Here are the government schemes that cover *accidental death*: PMSBY, … (alphabetical, no ranking)" | "You should take PMSBY" / "PMSBY is better than X" |
| "This document says your cover ends on 31 May 2027" | "Your claim will be approved" |
| "These are the documents the insurer's claim form lists" | "Your claim is valid / invalid" |
| "Contact your bank branch / helpline 14447 to enrol" | Any link to buy, any premium quote from a private insurer, any commission |
| "You *may* be eligible. Confirm with [office]" | "You are eligible" (we are not the authority) |

**Enforced in code, not just in the prompt:**
1. The agent has **no tool** that returns recommendations, rankings or approval decisions. It can't do what it has no tool for.
2. An output filter (regex + small classifier) catches phrases like "you should buy", "best policy" and "will be approved", plus their Kannada/Telugu/Tamil equivalents, and replaces them with a neutral template.
3. Scheme catalogue answers always render as an **unranked, alphabetical** card list.
4. Every AI answer card shows its **source** (policy document page / scheme rule entry) and a "Confirm with your bank/insurer" footer.

---

## 4. Product at a glance

```
            ┌───────────────────────────────────────────────┐
            │      Two front-ends, ONE core (same data,     │
            │      same actions, same offline queue)        │
            │   [Agentic Mode: voice]    [UX Mode: tap]     │
            └───────────────┬───────────────────────────────┘
                            │
   ┌──────────────┬─────────┴───────┬────────────────┐
   │ F1 Policy    │ F2 Coverage     │ F3 Renewal &   │ F4 Claim Readiness
   │    Vault     │    Explainer    │    Reminders   │    Assistant
   └──────────────┴─────────────────┴────────────────┘
                            │
        Offline store ─ Outbox queue ─ Channel router (Net / P2P / SMS / IVR / Mule)
```

---

## 5. The 4 core functionalities

### F1 — Family Policy Vault (source of truth)
**What:** One household record → members → policies/schemes → documents.
- Capture by **photo** (policy doc, Ayushman/AB-ArK card, bank passbook page, PMFBY receipt, livestock ear-tag certificate).
- On-device compression (≤150 KB/page, grayscale), with OCR *suggestions* for policy number, dates and sum insured, which the volunteer confirms. OCR never auto-commits.
- Each policy gets a **status**: `Active` · `Renewal due` · `Lapsed` · `Unknown — verify`.
- **Family Card:** a printable one-page summary (local language + QR code) the family keeps at home. It works with no phone at all.

### F2 — Coverage Explainer
**What:** Turns policy text and scheme rules into plain local-language answers.
- "What am I covered for?" → 3 cards: **Covered** ✓ · **Not covered** ✗ · **Waiting period / conditions** ⏳.
- Grounded **only** on (a) the family's own captured documents and (b) the Trust-approved Scheme Catalogue. No open-web answers.
- Every answer has a 🔊 play button, using pre-generated audio for catalogue content so it **works offline**.
- **Awareness view:** "Life event → which scheme types exist" (unranked; see §3).

### F3 — Renewal & Deadline Reminders
**What:** A calendar of every date that can cost the family money.
- Renewal dates come from F1. Scheme rules come from the catalogue (e.g. PMJJBY/PMSBY: debit before 1 June, so start reminders ~1 May; "keep enough balance").
- **Channels, cheapest first:** in-app notification → SMS → automated voice call (IVR) → volunteer task ("visit this family").
- Reminders are **scheduled on the device** (local notifications) *and* on the server (SMS/IVR), so they fire even if the phone never syncs again.
- Coordinator view: "37 families in Chintamani taluk have renewals in the next 30 days".

### F4 — Claim Readiness Assistant
**What:** When something bad happens, it answers: *which policy applies, what's the deadline, what documents, and what's still missing.*
1. **Event picker** (big icons): 🏥 illness · 🚑 accident · 🌾 crop loss · 🐄 livestock death · ⚫ death of earning member.
2. **Policy match:** filters F1 for policies whose coverage tags match the event. Shows *all* matches, unranked.
3. **Deadline clock:** starts from the event time (e.g. crop 72h). Shown as a countdown on the home screen.
4. **Checklist:** type-specific required/optional documents (§9). Each item can be captured by photo.
5. **Intimation script:** if a deadline is running, a one-tap SMS draft, or a call script with the helpline number pre-filled (PMFBY: 14447), in the local language.
6. **Claim Packet:** a single PDF (cover sheet + checklist + all pages) to take to the bank/insurer/CSC.
7. **Tracker:** manual status updates (`Intimated` → `Submitted` → `Query raised` → `Settled/Rejected`) + reason captured. This is *tracking* what the insurer did, not adjudicating.

### How they interrelate

```mermaid
flowchart LR
    F1[F1 Policy Vault<br/>records + documents] -->|policy text, dates, coverage tags| F2[F2 Coverage Explainer]
    F1 -->|renewal / expiry dates| F3[F3 Reminders]
    F1 -->|matching policies + already-captured docs| F4[F4 Claim Assistant]
    KB[(Scheme Catalogue<br/>Trust-approved rules)] --> F2
    KB -->|deadlines, doc lists| F4
    KB -->|renewal cycles| F3
    F4 -->|deadline timers| F3
    F4 -->|new docs captured during claim| F1
    F4 -->|claim outcome + rejection reason| F1
    F2 -->|"what's missing?" gaps| F4
```

**The rule:** F1 is the only place data is *written*. F2, F3 and F4 *read and derive*. F4 can append documents and claim status back to F1. This keeps sync conflicts on one entity family (household/policy/doc/claim) instead of four.

---

## 6. Languages: the core 3

| Rank | Language | Why |
|---|---|---|
| 1 | **Kannada** | HQ district (Chikkaballapur) and 19 of the Trust's 21 districts are in Karnataka |
| 2 | **Telugu** | The Trust works in 1 Telangana district. Chikkaballapur/Kolar border Andhra Pradesh, and Telugu is widely spoken in this belt. |
| 3 | **Tamil** | The Trust works in 1 Tamil Nadu district |
| (staff) | English | Admin/coordinator UI and audit exports only. **Not** a beneficiary language. |

**Flag:** I couldn't find a reliable published figure for the Telugu-speaking share of Chikkaballapur. Ask the Trust on day 1: "Which language do your field staff speak in villages?" If they say Hindi or Urdu for a significant group, swap Tamil for it. The architecture supports N languages. "3" is just the content budget.

**Language engineering rules:**
- All UI strings live in `i18n/{kn,te,ta,en}.json`. No hard-coded text.
- Fonts: **Noto Sans Kannada / Telugu / Tamil** + Noto Sans. Line-height ≥1.5, because Indic scripts stack vertically.
- Every visible label has a 🔊 audio twin (pre-generated TTS, cached offline). This one feature does more for low literacy than any agent.
- Translations are **Trust-approved content**. Machine translation drafts are allowed, but a human reviewer signs each string off (`approved_by`, `approved_at`).
- Speech: ASR/TTS via Bhashini / AI4Bharat models. IndicConformer covers Kannada, Telugu and Tamil and is MIT-licensed, so it can be self-hosted at a hub.

---

## 7. Two modes: Agentic vs UX

**Design principle:** These are **two front-ends over one core**, not two apps. Same database, same actions (`create_policy`, `add_document`, `start_claim`…), same offline queue. The mode is a toggle on the home screen and is remembered per user.

> ⚠️ **Habit check:** "voice agent as the centre" is a pattern you've used before (KrishiCFO, the voice-agent business work). It fits here *for comprehension* (P2, P6). It does **not** fit for *data entry under poor network*. A voice agent that needs a cloud LLM is the most network-fragile component in the system. So the agent's job is to **explain and navigate**. Writes always end in a visual confirmation card. This is not a voice-only form-filler.

### 7.1 Agentic Mode (voice-centred)

**Screen layout:** a big mic button at the bottom. Above it, an **answer stream of cards**, not a chat transcript. Each agent turn renders a structured card:

```
┌──────────────────────────────────────────┐
│ 🔊  ನಿಮ್ಮ ಅಪಘಾತ ವಿಮೆ (PMSBY)               │  ← spoken + shown
│ ✓ Accidental death: ₹2,00,000            │
│ ⏳ Cover ends: 31 May 2027                 │
│ 📄 Source: Bank passbook, page photo #3  │
│ [ Show documents ]  [ Remind me ]  [ ✓ ] │  ← big rounded buttons
└──────────────────────────────────────────┘
```

**Agent tools** (strict JSON schemas; read-mostly):

| Tool | Type | Notes |
|---|---|---|
| `get_household(household_id)` | read | |
| `list_policies(household_id, filter)` | read | |
| `explain_policy(policy_id, question)` | read | grounded RAG over doc OCR + catalogue |
| `list_schemes_for_event(event_type)` | read | returns **unranked** list |
| `get_claim_checklist(policy_id, event_type)` | read | |
| `propose_action(action, payload)` | write-proposal | **Never commits.** Renders a confirm card. The commit happens on the user's tap. |
| `navigate(screen_id)` | UI | opens the matching UX Mode screen |

No tool exists for recommending, quoting or approving (§3).

**Model routing / fallback chain (agent):**

| Tier | When | Engine | What still works |
|---|---|---|---|
| A | Good internet | Claude API (reasoning) + cloud ASR/TTS over WebSocket | Full conversation |
| B | Hub Wi-Fi, no internet (at a campus) | Ollama small model + self-hosted IndicConformer on the campus laptop | Conversation, slower |
| C | No network | **On-device intent tree**: ~25 intents ("my policies", "renewal date", "crop loss happened"…), keyword spotting / tap chips + **pre-recorded audio answers** | Every core question, no free-form |
| D | Feature phone | IVR menu (press 1/2/3) via server | Hear policy summary, renewal date, claim checklist |

The user sees one rule: *"Mic is grey → tap the question chips instead."* Never show a raw error.

### 7.2 UX Mode (normal interface)

- **Icon-first, 4 home tiles** = the 4 functions (🗂 My Policies · ❓ What's Covered · 🔔 Dates · 🆘 Something Happened).
- **One question per screen** wizards (field-assisted enrolment ~8 screens), with big rounded inputs and a numeric keypad for numbers.
- Every label carries a 🔊 icon. Every screen has a persistent **sync status pill** (see §8.6).
- **Field mode** (volunteer login): multi-household list, bulk sync, "visit plan" for renewals.
- Responsive: the same PWA serves phone (360px) → tablet → coordinator desktop dashboard.

### 7.3 How each mode handles network + language

| Concern | Agentic Mode | UX Mode |
|---|---|---|
| No internet | Falls to Tier C intent chips + cached audio | Fully functional (local DB) |
| 2G | Push-to-talk, send compressed audio clip (Opus ~16 kbps) once, not streaming | Normal |
| Language switch | The spoken language sets the ASR model. The UI language follows. | Language picker with script samples ("ಕನ್ನಡ / తెలుగు / தமிழ்"), never flags |
| Writes | Proposal card → tap confirm → outbox | Form → outbox |

---

## 8. Network strategy (the core differentiator)

### 8.1 Principle

> **Every action is saved locally first and is then *routed*, not *sent*.** A channel router picks the cheapest channel that can carry that action *before its deadline*.

### 8.2 The connectivity ladder (6 modes)

| Mode | Channel | Carries | Bandwidth | Hackathon feasibility |
|---|---|---|---|---|
| **M0 Offline** | Local DB (IndexedDB / SQLite) | Everything, locally | — | ✅ Must build |
| **M1 Peer-to-peer** | Phone ↔ phone / phone ↔ hub: **animated-QR bundles** (PWA-safe) or Android Nearby Connections (native, later) | Queued ops + small docs | KB–MB | ✅ QR version is demo-able |
| **M2 Data mule** | Volunteer phone/hub syncs on **campus Wi-Fi** (store-and-forward) | Full outbox incl. photos | MB | ✅ Simulated: "Campus Hub" laptop |
| **M3 SMS** | Compressed structured SMS to a gateway number | **P0 only**: claim intimation, renewal confirm, "family reached" | ~140 bytes/msg | ✅ via `sms:` deep link (user taps send) + gateway webhook |
| **M4 Voice/IVR** | Missed call → server calls back → keypad menu | Reminders out; "I had a loss" in | — | ⚠️ Mock (needs a telephony provider) |
| **M5 Low-bandwidth data** | HTTPS batched delta sync + resumable uploads | Everything | 2G/EDGE | ✅ |
| **M6 Good data** | Same + WebSocket for live voice | Everything + realtime agent | 4G/Wi-Fi | ✅ |

### 8.3 What makes this ours: "Campus-as-Gateway"

Classic research (DakNet, KioskNet) used **buses as data mules**. Vehicle-mounted Wi-Fi nodes ferried data between village kiosks and an internet gateway. KioskNet was prototyped in a village in Visakhapatnam district, Andhra Pradesh.

PBMT already has **21+ campuses, a hospital hub and daily nutrition delivery routes**. So:
- Each campus runs a **Hub** (any laptop or Raspberry Pi + the same FastAPI app in "hub mode" + local Ollama + local ASR).
- Volunteers' phones sync to the nearest Hub over campus Wi-Fi (LAN, no internet needed).
- Hubs sync to the central server when *they* have internet, or via a staff laptop that travels to Sathya Sai Grama.
- Families visiting the hospital at Sathya Sai Grama sync there too (the hospital is a hub).

This turns the Trust's physical presence into network infrastructure at near-zero cost. The demo story: *"The volunteer captured a crop-loss claim in a no-signal field. The 72h-critical intimation went by SMS. The 12 document photos rode to the school campus that evening."*

### 8.4 Protocol choices (with tradeoffs)

| Need | Choice | Alternatives considered | Why |
|---|---|---|---|
| Record sync | **HTTPS + batched op-log ("push ops / pull since cursor")**, CBOR or gzip JSON | MQTT, GraphQL subscriptions, CouchDB/PouchDB replication | Simplest to debug in 2 days, and FastAPI-native. **MQTT is a habit pick here.** Its strength (persistent pub/sub, tiny packets) matters for IoT telemetry, not for a phone that syncs a few times a day. |
| Document upload | **tus resumable upload protocol** (chunked, resumes after drops) | plain multipart POST | 2G drops mid-upload. Without resume, a 600 KB photo never finishes. |
| Conflict resolution | **Per-field last-writer-wins with Hybrid Logical Clock (HLC)** + append-only for docs/claim events | CRDT libraries (Automerge/Yjs) | Our data is mostly *append* (docs, events) plus a few scalar fields. CRDTs are overkill and a debugging tax under hackathon time. Flag as future work. |
| Live voice | **WebSocket** (binary Opus frames) | WebRTC | WebRTC needs TURN/STUN infra. WebSocket fits FastAPI. |
| P2P | **Animated QR (multi-frame, fountain-coded)** in PWA → Nearby Connections in native v2 | Web Bluetooth (weak support), Wi-Fi Direct (native only) | Camera works on every phone, offline, with no pairing. |
| SMS | **Compact positional format** + HMAC-8 + base64url, ≤160 chars, GSM-7 safe | Binary SMS PDU | Binary PDUs need native/telecom access. Text SMS works from any phone via `sms:` link. |

**SMS P0 payload example (claim intimation, 1 SMS):**
```
SS1|C|hh=K7Q2|p=PMFBY-4411|ev=CROP|t=20261209T0640|loc=13.43,77.73|n=3|id=01JF…9X|h=a1b2c3d4
```
`SS1` = version · `C` = claim intimation · `id` = idempotency key (UUIDv7) · `h` = HMAC over the payload with the device key. The server dedupes by `id`. If the same op later arrives via internet sync, it's a no-op.

### 8.5 Offline queue (outbox) design

```
 user action ──► local DB write (atomic, same transaction) ──► outbox row
                                                               │
                                     ┌─────────────────────────┘
                                     ▼
                              Channel Router (every 30s, on network change, on app open)
                     ┌───────────────┼──────────────────┬───────────────┐
                    M6/M5           M2/M1               M3 SMS          hold
                 (HTTPS batch)   (hub/QR bundle)   (only P0 + deadline < 6h)
                     └──────── server ACK {op_id, server_seq} ──────────┘
                                     ▼
                         mark ACKED → prune after 7 days
```

**Outbox row:**

| Field | Purpose |
|---|---|
| `op_id` (UUIDv7) | Idempotency + time-sortable |
| `entity`, `entity_id`, `op` (`create`/`patch`/`append`) | What changed |
| `payload` (encrypted at rest) | Minimal diff, not the full record |
| `hlc` | Conflict ordering, safe under phone clock skew |
| `priority` | **P0** deadline-critical (claim intimation) · **P1** policy/household data · **P2** documents/photos · **P3** analytics/logs |
| `deadline_at` | Router escalates channel as this approaches |
| `attempts`, `next_retry_at` | Exponential backoff + jitter (30s → 2m → 10m → 1h, cap 6h) |
| `state` | `queued → sending → awaiting_ack → acked` or `→ failed → dead_letter` |
| `channels_tried` | Audit + debugging |

**Escalation rule for P0:** If `deadline_at − now < 6h` and the op isn't ACKed, send it by SMS. If `< 2h` and still unconfirmed, show a **red banner with a call script + helpline number**. The human channel is the last fallback.

**Silent-failure flags (build these in, don't wait to find them):**
1. **Local capture ≠ insurer notified.** A claim recorded offline at 06:40 does *not* satisfy the insurer's 72h rule. The UI must never say "Claim filed" until an ACK exists. Label it "Saved on phone — not yet sent".
2. **Double delivery** (SMS + HTTPS both arrive) → dedupe by `op_id` server-side. Write a test for it.
3. **Clock skew** on cheap phones → HLC for ordering. Show server time on receipts.
4. **Storage full** from photos → cap the local doc cache. Pre-flight the free-space check before the camera opens.
5. **Dead-letter invisibility** → anything in `dead_letter` shows on the coordinator dashboard. Never swallow it. (Your known pattern: broad catches returning plausible defaults. Don't let `sync()` return "OK" on a caught exception.)
6. **Lost phone** = lost unsynced data. Show "X items only on this phone" prominently, encrypt the local DB, and use a PIN-locked volunteer profile.

### 8.6 Sync status UX (consistent everywhere)

A pill in the top-right of every screen, icon + **black** text on a tinted rounded chip:
- ☁️✓ **Saved everywhere** · ⏳ **Saved on phone (3 waiting)** · 🔄 **Sending…** · ⚠️ **Couldn't send, tap to see**

Per Google's offline-sync guidance: offline should not look like an error, and reminders to sync should be friendly and infrequent.

---

## 9. Policy record: fields to cover

### 9.1 Core entities

```
Household 1──* Member 1──* PolicyHolding *──1 SchemeCatalogEntry (optional)
                              │
                              ├──* Document
                              ├──* Reminder
                              └──* Claim 1──* ClaimEvent, *──* Document
```

### 9.2 `PolicyHolding` (common fields, all types)

| Field | Req | Notes |
|---|---|---|
| `id`, `household_id`, `insured_member_id` | ✅ | |
| `category` | ✅ | `health` · `life` · `accident` · `crop` · `livestock` · `govt_scheme` |
| `scheme_code` | ◻️ | e.g. `PMJJBY`, `PMSBY`, `PMJAY_ABARK`, `PMFBY` (links to the catalogue) |
| `insurer_name`, `policy_or_card_number` | ✅* | *"Unknown" allowed + `verify_flag=true` |
| `channel` | ✅ | bank / post office / CSC / agent / employer / govt |
| `linked_bank_branch` + **last 4 digits of the account** only | ◻️ | Needed for auto-debit schemes. **Never store the full account number.** |
| `sum_insured` | ✅* | |
| `premium_amount`, `premium_frequency`, `payment_mode` (`auto_debit`…) | ◻️ | |
| `start_date`, `end_date`, `renewal_date` | ✅* | Drives F3 |
| `waiting_period_days`, `lien_period_days` | ◻️ | e.g. PMJJBY 30-day lien for new entrants |
| `coverage_tags[]` | ✅ | `hospitalisation`, `accidental_death`, `natural_death`, `disability`, `crop_localised`, `livestock_death`… (drives the F4 match) |
| `exclusions_summary` (per language) | ◻️ | Human-approved plain text |
| `nominee_name`, `nominee_relation`, `nominee_member_id` | ◻️ (✅ for life/accident) | |
| `claim_contact` (helpline, office) | ◻️ | from the catalogue |
| `status` | ✅ | `active` / `renewal_due` / `lapsed` / `unknown` |
| `source_document_ids[]` | ✅ | Every field must trace back to a doc or "told by family" |
| `entered_by`, `verified_by`, `verified_at` | ✅ | Field-assisted accountability |

### 9.3 Type-specific extensions

| Category | Extra fields |
|---|---|
| **Health (incl. PM-JAY / AB-ArK)** | `beneficiary_card_id`, `family_floater (bool)`, `empanelled_hospital_notes`, `pre_existing_disclosed (bool)` |
| **Life** | `nominee` (required), `maturity_date` if any |
| **Accident** | `disability_benefit_partial / total` |
| **Crop (PMFBY etc.)** | `season` (Kharif/Rabi), `crop`, `survey_number`, `area_acres`, `insurance_unit`, `loanee (bool)`, `enrolment_receipt_no` |
| **Livestock** | `species`, `breed`, `ear_tag_number`, `tag_photo_doc_id`, `vet_certificate_doc_id`, `value` |

### 9.4 Claim checklists (seed data, to be verified with the Trust)

| Event | Deadline rule | Required documents (indicative) |
|---|---|---|
| Crop loss (localised, PMFBY) | Intimate within **72h** | Intimation proof, land record / survey no., enrolment receipt, crop photos, bank details |
| Livestock death | **Immediately**. Don't dispose of the carcass before the vet visit. | Claim form, vet death certificate, post-mortem report, **original ear tag** ("no tag, no claim"), photos before + after tag removal |
| Accidental death (PMSBY) | Promptly via bank | Claim form, death certificate, FIR / hospital record, nominee KYC |
| Death (PMJJBY) | Promptly via bank | Claim-cum-discharge form, death certificate, nominee KYC |
| Hospitalisation (PM-JAY / AB-ArK) | At admission | Card/ID, Aadhaar or ration card. *Eligible beneficiaries can't be refused treatment for lack of the card.* |

> **Content governance:** every rule row stores `source_url`, `source_date`, `approved_by`. Rules go stale. The coordinator dashboard flags any row older than 12 months.

### 9.5 Privacy (DPDP)

- India's DPDP Rules were notified in November 2025, with phased compliance over 12–18 months. Treat the Trust as a **Data Fiduciary**.
- Consent screen in the local language + audio. Record consent with `who / when / which volunteer / which purposes`.
- **Store:** last-4 account digits, a masked Aadhaar (last 4) only if needed. **Never store:** full Aadhaar, full bank account number, card numbers.
- Health/claim docs are encrypted at rest (device + server). Role-based access: a volunteer sees only their assigned households.

---

## 10. Branding & design system

### 10.1 Derived from pbmt.org (computed styles read from the live site)

| Token | Hex | Where PBMT uses it | Our use |
|---|---|---|---|
| `--saffron` | `#F26822` | Footer pillar bar (Education / Healthcare / Nutrition / Community Service) | Primary buttons, active tile, progress |
| `--saffron-2` | `#F15A29` | Accent / links | Pressed state, focus ring |
| `--maroon` | `#9F1014` | Trust name in header | Header bar, icons, borders. **Never under black text** (contrast 2.56:1, fails) |
| `--deep-red` | `#8B0000` | Accent text | Destructive / deadline icon only |
| `--surface` | `#FFFFFF` | Page background | Cards |
| `--canvas` | `#FAFAFA` | Section backgrounds | App background |
| `--saffron-tint` | `#FDEBDD` | (derived) | Selected card, info chips |
| `--text` | `#000000` | Body text | **All text, everywhere** (your rule) |

Fonts on pbmt.org: Gill Sans / Futura / Roboto (Latin). We use **Noto Sans + Noto Sans Kannada/Telugu/Tamil** for script coverage, with a similar humanist feel.

### 10.2 Contrast check (WCAG; AA body text needs ≥ 4.5:1)

| Pair | Ratio | Verdict |
|---|---|---|
| Black on `#F26822` saffron | **6.78** | ✅ Black text on saffron buttons works |
| White on `#F26822` | 3.10 | ❌ Don't use white text on saffron |
| White on `#9F1014` maroon | 8.21 | ✅ (but we keep text black, so maroon carries no text) |
| Black on `#9F1014` | 2.56 | ❌ |
| Black on `#FDEBDD` tint | 18.1 | ✅ |

**Consequence of "black text only":** maroon becomes a *structural* colour (header strip, icon fills, 2px borders), and saffron + tints carry the interactive surfaces.

### 10.3 Component rules (consistency · clarity · content)

- **Radius:** cards 16px, buttons 14px, chips/pills 999px. No sharp corners anywhere.
- **Touch targets** ≥ 48×48px. Primary actions are full-width, bottom-anchored.
- **Type scale:** 18px body (Indic glyphs need it), 22px titles, 28px numbers (dates, ₹ amounts).
- **One primary action per screen.** Secondary actions are outlined (2px maroon border, black text).
- **Status = icon + tint, never text colour.** e.g. Lapsed = ⚠️ + `#FBE3E3` chip + black text.
- **Content voice:** short, second person, no jargon. If a term is unavoidable ("nominee"), show the local word first and the term in brackets, with 🔊.
- **Motion:** none except the sync spinner and the deadline countdown. Low-end phones + clarity.

---

## 11. System architecture (layers)

| Layer | Components | Hackathon build |
|---|---|---|
| **Data** | Device: IndexedDB (Dexie) or SQLite · Hub: SQLite · Central: Postgres · Object store for docs · Scheme Catalogue (versioned JSON) | SQLite everywhere + local folder for docs |
| **Agent** | Explainer (RAG over OCR text + catalogue) · Intent router · Guardrail filter · Claim checklist engine (**deterministic rules, not the LLM**) | Claude API + Ollama fallback. Checklist = pure Python rules. |
| **Orchestration** | FastAPI: `/sync/push`, `/sync/pull`, `/upload` (tus), `/sms/inbound`, `/voice/ws` · Channel Router · Reminder scheduler · Hub↔Central replicator | One FastAPI app with a `MODE=hub|central` flag |
| **Interface** | PWA (service worker, offline shell) with Agentic + UX modes · Coordinator dashboard · Printable Family Card · IVR menu (mock) | PWA + dashboard. IVR as a recorded demo. |

**Your design principle applies directly:** deterministic layer first (checklists, deadlines, renewal math, coverage-tag matching). The LLM only *explains* and *converses*. If every LLM tier dies, the product still works.

### Fallback chain (whole system)

```
Answer a question:   Claude → Hub Ollama → on-device intent tree + cached audio → volunteer → printed Family Card
Send critical op:    HTTPS → Hub (LAN) → SMS → call script to helpline → volunteer visit task
Upload document:     tus resumable → Hub Wi-Fi → QR/P2P to volunteer → paper copy into Claim Packet
Speech in:           cloud ASR → hub IndicConformer → tap chips
Speech out:          cloud TTS → cached pre-generated audio → text (always black, 18px+)
```

### PWA vs native Android (decide now)

| | PWA | Native Android (Kotlin/Flutter) |
|---|---|---|
| Build speed for a Python-strong team | ✅ fastest | ❌ slow |
| Offline storage + background sync | ✅ (service worker, IndexedDB) | ✅ |
| Send SMS automatically | ❌ only `sms:` link (user taps send) | ✅ |
| Nearby Connections P2P | ❌ (use QR bundles) | ✅ |
| Reliable local notifications when the app is closed | ⚠️ patchy on cheap Androids | ✅ |
| **Recommendation** | **Build this for the hackathon** | Roadmap v2. Wrap the PWA in a thin native shell (Capacitor) to gain SMS + Nearby. |

---

## 12. Hackathon scope (severity-first)

| Priority | Item | Done = |
|---|---|---|
| **P0** | Offline-first PWA shell + local DB + outbox + HTTPS sync with idempotency | Airplane mode on → create a household + policy → airplane mode off → it appears on the dashboard exactly once |
| **P0** | F1 Vault (capture photo + manual fields) | 3 seeded families, 5 policy types |
| **P0** | F4 Claim Assistant with the 72h clock + checklist + Claim Packet PDF | Crop-loss and livestock flows end-to-end |
| **P0** | Kannada UI strings + audio for the home screen and F4 | Judges hear it |
| **P1** | SMS P0 channel (`sms:` link → gateway webhook → dedupe) | Same claim via SMS + HTTPS = 1 record |
| **P1** | F3 reminders (local notifications + server SMS) | PMSBY renewal reminder fires |
| **P1** | Agentic Mode Tier A (Claude) + Tier C (intent chips) | Voice question in Kannada → answer card. Kill the internet → chips still answer. |
| **P1** | Campus Hub mode (laptop as hub, LAN sync) | Live demo of the data-mule story |
| **P2** | F2 Explainer RAG over OCR | |
| **P2** | Telugu + Tamil strings | |
| **P2** | QR P2P bundle transfer | |
| **P3** | IVR, Nearby, CRDTs, native shell | Roadmap slide only |

**Tech debt you're knowingly taking on (write it in the README):** LWW+HLC instead of CRDT · PWA SMS needs a user tap · IVR mocked · OCR suggestions unvalidated for Indic scripts · catalogue rules hand-entered and need human verification · no penetration test.

---

## 13. Deliverables to the client (PBMT)

1. **Working prototype** (PWA + Hub + Central) with 3 seeded demo families covering all 5 event types.
2. **Coordinator dashboard:** renewals due, claims by stage, missing documents, unsynced devices, dead-letter ops.
3. **Scheme Catalogue v0** (JSON + human-readable table) with source links and an "approved_by" column left blank for Trust review.
4. **Field Volunteer Guide** (2-page, Kannada + English): enrolment, claim flow, syncing at campus.
5. **Printable Family Card template** (3 languages).
6. **Content/translation sheet:** every UI string in kn/te/ta/en for the Trust to correct.
7. **Architecture & offline-sync design doc** (this file + diagrams) + **API spec** (OpenAPI auto-generated by FastAPI).
8. **Privacy & consent note** (DPDP-aligned consent text, data retention, what we never store).
9. **Guardrail test sheet:** 30 adversarial prompts ("which policy should I buy?") with expected neutral responses. Proves we don't recommend.
10. **Roadmap:** native shell (SMS, Nearby), IVR with a telephony partner, Hindi/Urdu, DigiLocker integration, CSC tie-ins.
11. **Repo + README + CLAUDE.md/skill files.** Treat these as first-class. Don't drop them at hour 40.

---

## 14. Prior art: how others solved similar problems, and what we borrow

| System / study | Where | What they did | What we take |
|---|---|---|---|
| **Avaaj Otalo** (Patel et al., CHI 2010) | Gujarat, India | Interactive voice forum for small farmers over ordinary phone calls | Voice works for low-literacy rural users. Design IVR for feature phones (Tier D). |
| **CGNet Swara** (Mudliar et al., ICTD 2012) | Central India | Voice forum for citizen reporting. 70k+ calls in 21 months. | Phone calls reach beyond the internet. It also became a *grievance* channel, which is a good analogy for claim follow-up. |
| **Voice forums survey** (CACM "Internet of the Orals") | South Asia | Toll-free IVR to overcome connectivity, literacy and cost barriers | Toll-free / callback model: the family never pays |
| **DakNet / KioskNet** (MIT / Waterloo) | India, Cambodia | Buses carry data between village kiosks and an internet gateway (delay-tolerant networking) | **Campus-as-Gateway** (§8.3) |
| **DHIS2 Android SMS module** | Global health systems | SMS fallback for granular data upload, compressed, shared codec with the backend | SMS only for small P0 ops, with a compact shared codec |
| **ELMR** (NYU) | Africa (CHWs) | SMS-based records access with semantic compression + SMS reliability layer + append-only model | Append-only claim events + idempotent SMS |
| **Google Open Health Stack offline guidelines** | Global | Offline-first CHW apps, visible sync status, friendly sync reminders | §8.6 sync pill |
| **CommCare (Dimagi)** | e.g. rural Liberia (weeks without internet) | Offline case management + on-device validation | Validate at point of entry. Don't wait for sync to catch errors. |
| **BIMA (Milvik)** | Ghana, Bangladesh, Pakistan… | Mobile microinsurance via field agents + call centres. Field apps capture data out of coverage. Simple, fast claims. | Agents + phone + offline capture together. Not the app alone. |
| **IRDAI Bima Vahak** | India | Women-centric local field force at gram panchayat level to distribute and *service* insurance | Our volunteer persona mirrors this. Women volunteers as the trust bridge. |
| **PMFBY Crop Insurance app** (cautionary) | India | Official intimation app. Farmers report failures to submit and upload. | Never make a single online form the only path to a hard deadline. |

---

## 15. Open questions for the Trust (ask on day 1)

1. Which languages do volunteers actually speak in villages? (Confirms §6.)
2. Do volunteers have Trust-issued phones? Android version range?
3. Which campuses have stable Wi-Fi/power? (Hub placement.)
4. Which schemes do their beneficiaries hold most? (Catalogue priority.)
5. Who in the Trust can approve translations and scheme rules?
6. Is there an existing beneficiary ID we should link to (hospital MRN, school student ID)?

---

### Sources

- PBMT profile & reach: https://give.do/discover/QEK/prashanthi-balamandira-trust/ · https://www.pbmt.org/ · NSE Draft Fund Raising Document (Feb 2025)
- PMFBY 72h intimation: https://www.goodreturns.in/news/pmfby-crop-loss-reporting-rules-hailstorm-alert-india-011-1497555.html · https://www.sbigeneral.in/claimprocess · App failures: https://telanganatoday.com/android-app-stops-succour-under-pm-fasal-bima-yojana
- PMJJBY / PMSBY cycle: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2259251 · https://www.jkbank.com/pdfs/fid/PMJJBY/PMJJBY%20Policy%20Details.pdf
- PM-JAY / AB-ArK: https://rsdebate.nic.in/bitstream/123456789/747565/1/PQ_263_06022024_U423_p421_p428.pdf · https://www.bajajfinservmarkets.in/govt-schemes/ayushman-bharat-arogya-karnataka-card
- Livestock claims: https://en.vikaspedia.in/viewcontent/schemesall/schemes-for-farmers/livestock-insurance-an-introduction · https://content.sbigeneral.in/uploads/c7afa8ce94694a6c9694e63cb165d26e.pdf
- Claim rejection causes: https://www.tribuneindia.com/news/business/transparency-and-awareness-are-crucial-to-avoid-health-insurance-claim-rejections-experts · https://theprint.in/brandit/10-real-reasons-why-health-insurance-claims-get-rejected/2908459/
- Voice/IVR research: https://cacm.acm.org/research/the-internet-of-the-orals · https://dx.doi.org/10.1145/2160673.2160695 · https://collablab.northwestern.edu/CollabolabDistro/nucmc/PatelEtAl-AvaajOtalo-VoiceForumForSmallFarmers-2010.pdf
- DTN / data mules: https://people.csail.mit.edu/matei/papers/2007/ccr_kiosknet.pdf · https://dx.doi.org/10.1145/1161089.1161127
- SMS fallback: https://developers.dhis2.org/docs/mobile/android-sdk/sms · https://cs.nyu.edu/~shasha/papers/elmr.pdf
- Offline UX: https://developers.google.com/open-health-stack/design/offline-sync-guideline · https://dimagi.com/how-to-collect-data-offline/
- P2P: https://developers.google.com/nearby/connections/overview
- Indic ASR: https://github.com/AI4Bharat/IndicConformerASR · https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual
- BIMA: https://businesschief.eu/leadership-and-strategy/distribution-king-selling-microinsurance-africa
- Bima Vahak: https://www.drishtiias.com/daily-updates/daily-news-analysis/bima-vahak-irdai
- Women's phone access (NFHS-6): https://www.thenewsminute.com/news/womens-internet-use-nearly-doubles-but-access-gaps-remain
- DPDP Rules 2025: https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf