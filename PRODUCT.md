# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Trust volunteer ("field worker", Saathi)**: literate and trained, works for Prashanti Balamandira Trust (PBMT). Helps rural
  families keep their insurance records and prepare claims. Uses a mid-range Android phone in the field and a laptop at a
  campus. Looks after up to about 25 families. The dashboard is shown on laptop (desktop view) and on a phone (mobile view).
- **Beneficiary family** (the "normal users"): the people the volunteer helps. Telugu-speaking, often low-literacy. They use
  Didi, the voice helper, not this dashboard. Their records are what the dashboard manages.
- Other roles exist in the data (admin, family member) but have no screen yet.

## Product Purpose

Suraksha Saathi lets rural families see what insurance they hold, what it covers, and what to do when something happens, by
asking Didi in Telugu. The **volunteer dashboard** is the second actor's surface: the volunteer signs in, sees which assigned
families need action, opens a family, keeps members, policies and nominees accurate, and attaches policy documents (PDF
or photo). Success: a volunteer finds the family that needs attention first, and the records they enter are traceable
(who entered, who verified).

## Positioning

A voice-first insurance helper for rural families that a Trust volunteer can stand behind: every record has a source
document and a named person who verified it, and the assistant never sells, recommends or approves insurance.

## Operating Context

- Records and files are stored locally on the Trust's machine; nothing is sent to a cloud service (`docs/design/data-layer-spec.md`).
- Sign-in is a dummy picker for the prototype; each volunteer sees only their own families, enforced in the backend.
- Telugu and English are both live in the app (language toggle in the header). All Telugu is a machine draft and needs a native
  speaker's review.
- Claim deadlines (e.g. crop loss, 72 hours) matter; renewal status (`Renewal due`, `Lapsed`) is shown but no reminders are sent.

## Capabilities and Constraints

- Stack already exists: React 19 + Vite + TypeScript, hash-routed screens, plain CSS tokens in `frontend/src/styles/`, lucide icons,
  FastAPI + SQLite backend. No new frontend dependency without a one-line justification.
- Dashboard v1: sign-in picker, families list (search, status chips, needing-action first), family detail with members, policies
  and nominee edit, documents tab (PDF and image preview, upload). Enrolment wizard and claims tracking come after.
- Money is whole rupees; dates are ISO; PII rule: never store a full Aadhaar or bank account number.
- Must work in Telugu and English (long Telugu strings, a different script and line height) and on a phone and a laptop.

## Brand Commitments

- Name: **Suraksha Saathi / సురక్ష సాథి**, "Sample family" badge, Prashanti Balamandira Trust byline.
- The app's existing visual world is established in `frontend/src/styles/` and the Landing/Home/Agent screens (saffron silk,
  maroon pallu, zari lines). Whether the dashboard inherits it is decided in the surface work, not recorded here.

## Evidence on Hand

- A synthetic sample dataset: 33 users, 20 families, 30 policies, 50 documents, 15 claims (`backend/db/seed.py`). All fictional.
- Six generated one-page PDFs are stored for preview; the rest of the documents are metadata only.
- Not available: real families, real scheme documents, Trust-approved Telugu copy, a native Telugu reviewer. Do not fabricate them.

## Product Principles

1. The volunteer's next action leads: what needs attention comes before everything else.
2. Every fact traces to a source document and a named person.
3. Information, not advice: the product never recommends, sells or approves insurance.
4. Works for Telugu and English readers, on a phone in a home and a laptop at a desk.
5. Local by default: family records stay on the Trust's own machine.

## Accessibility & Inclusion

Telugu script must render cleanly at every size with generous line height. Keyboard access and visible focus are required.
Status is never conveyed by colour alone. Touch targets suit one-handed phone use.
