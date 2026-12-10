# Local data layer (spec)

Everything the volunteer dashboard and the agent store lives **on this machine**: one SQLite database plus a folder of
files. Nothing is sent to a cloud service. Status: built (Phase 1), no UI yet. Code: `backend/db/`, `backend/storage.py`,
`backend/auth.py`, `backend/config.py`. Tests: `backend/test_data_layer.py`.

## Where it lives

| Item | Location |
|---|---|
| Data directory | `%LOCALAPPDATA%\SurakshaSaathi\` on Windows, `~/.local/share/suraksha-saathi/` elsewhere. Override with `SURAKSHA_DATA_DIR`. |
| Database | `<data dir>/suraksha.db` (SQLite, WAL mode, foreign keys on) |
| Files | `<data dir>/files/<sha256[:2]>/<sha256>` |

The default is **outside the repo on purpose**: the repo sits inside OneDrive, and anything under it would sync family
records to the cloud. The server logs a warning if the data directory is inside a OneDrive folder.

## Three kinds of data

| Kind | Stored as | Notes |
|---|---|---|
| Structured records | SQLite tables (`backend/db/migrations/0001_init.sql`) | Strict types, `CHECK` constraints for every closed set, ISO dates. |
| Files (PDF, JPEG, PNG) | Bytes on disk, content-addressed; metadata in `documents` | Same file uploaded twice is stored once. The type comes from the file's magic bytes, never from its name. Max 10 MB. Served only through a route that checks the volunteer's scope, never as static files. |
| Unstructured agent data | `kb_chunks` (searchable text, SQLite FTS5) and `agent_events` (JSON log of turns, tool calls, guard trips) | Keyword search only; embeddings are deferred. |

## Tables

`users` (roles `admin`, `field_worker` = the Trust volunteer, `beneficiary` = the family, `family_member`) ·
`beneficiaries` (assigned to one field worker) · `members` (people in the household; one is `self`) · `consents` (DPDP
record: who, when, purposes) · `family_access` (a relative's consent-scoped view) · `insurance_providers` ·
`insurance_policies` (sum insured, premium, insured member, nominee, who entered and who verified) · `documents` ·
`claims` (with `intimation_deadline_at`, the 72-hour clock for crop loss) · `claim_requirements` · `claim_documents` ·
`ai_interactions` · `field_worker_tasks` (the volunteer's follow-up list) · `audit_logs` · `kb_chunks` · `agent_events` ·
`schema_version`.

Rules the schema enforces:
- **A policy, document or claim cannot point at another family.** Child rows carry `(parent_id, beneficiary_id)` as a
  composite foreign key, so a document on policy 1 must belong to the same beneficiary as policy 1.
- **Money is whole rupees** (`INTEGER`), never float. Dates are `YYYY-MM-DD` text, timestamps are ISO UTC text.
- **Every foreign key has an index.** A test fails if one is missing.
- A `stored` document must have its hash, size and type; a `metadata_only` one must have none. A `reviewed` policy must
  say who verified it and when.
- PII rules from `PRODUCT.md` §9.5 still apply: never store a full Aadhaar or bank account number.

## Migrations

Numbered files `backend/db/migrations/NNNN_name.sql`, applied in order, each in one transaction, recorded in
`schema_version`. Never edit a released migration; add the next number. The database is created and migrated the first
time the backend touches it.

## Sample dataset

An empty database is filled with **33 synthetic users**: 1 admin, 4 field workers (the volunteers you pick at sign-in),
20 beneficiaries (5 per volunteer) and 8 family members, with 46 household members, 30 policies, 50 documents, 15 claims
and so on (`backend/db/seed.py`, ported from the reviewed Postgres sample script). Everything is fictional (`.invalid`
emails, "Demo ..." names). Six documents carry a generated one-page PDF so file preview can be tried.

- `SURAKSHA_SEED_SAMPLE=0` skips loading it.
- The sample accounts are all `account_status = 'disabled'`; the dummy sign-in ignores that field.
- Load by hand into an empty database: `uv run --project backend python -m backend.db.seed`.

## Sign-in and access scoping

Dummy sign-in (**not production**): `GET /api/auth/volunteers` lists the sample volunteers, `POST /api/auth/login
{volunteer_id}` sets an HMAC-signed, HttpOnly, 12-hour cookie, `GET /api/auth/me`, `POST /api/auth/logout`. There is no
password. `SURAKSHA_SESSION_SECRET` fixes the signing key; without it a random key is made per run, so a restart signs
everyone out.

SQLite has no row-level security, so scoping is in code. Every route that touches a family depends on
`scoped_beneficiary`: it returns the family only if it is assigned to the signed-in volunteer, otherwise **404** (never 403,
so ids do not leak) and a `denied` row in `audit_logs`. Tests prove volunteer A cannot reach volunteer B's family.

## Known limits

- No encryption at rest: the database and files are plain on disk. Encrypt the disk holding the data directory before any
  real family's data is stored. On Windows 11 Pro/Enterprise use BitLocker; on **Windows 11 Home** (no BitLocker
  management) use Device encryption (Settings → Privacy & security → Device encryption), which needs supporting hardware
  (TPM 2.0 and a Microsoft account sign-in). If the machine cannot do either, keep real data off it. The sample data is
  fictional, so this does not matter yet.
- No row-level security and no real authentication; both are replaced later through `current_volunteer`.
- FTS5's default tokenizer matched Telugu whole words and suffixed forms in a three-document check; it has not been
  tried on a real corpus. If recall disappoints, the `trigram` tokenizer also worked in that check.
- Backups are copying the data directory while the backend is stopped.
- Differences from the reviewed Postgres sample script: `reminders` and `r2_object_key` are removed (SMS and reminders
  are out of scope, storage is local); members, nominees, consents, file metadata, claim deadlines and agent data are added;
  Tamil is allowed as a language.

## Volunteer API (Phase 2)

The routes are thin wrappers: every write is a plain function in `backend/ops.py` (`edit_family`, `add_member`, `edit_member`, `edit_policy`, `verify_policy`, `set_task_status`, `add_document`, `attach_file`, `read_document`). Each validates, writes and audits, checks that the actor is the assigned volunteer, and takes `via=` (the audit detail gets `{"via": "agent"}` when the agent calls it). Pure rules (`policy_status`, `today`, `REASONS`, `RENEWAL_WINDOW_DAYS`) are in `backend/domain.py` with no FastAPI import.

All routes need the volunteer cookie (401 otherwise) and only reach the signed-in volunteer's own families (404 otherwise,
plus a `denied` audit row). Every edit writes an audit row with the changed fields.

| Route | What it does |
|---|---|
| `GET /api/families` | The beneficiaries table: `totals` (beneficiaries, needing action, lapsed policies, renewals due in 30 days), `facets` (villages, languages, policy types present), `matching`, and the page of `families`. Filters: `q` (name or village), `reason` (`needs_action`, `none`, or one reason), `village`, `language`, `policy_type`. Sort: `sort` (`priority` default = needing action first, `name`, `village`, `policies`, `next_renewal`) and `descending`. Paging: `limit` (default 25, max 200) and `offset`. Totals and facets always cover all of the volunteer's beneficiaries, whatever the filter. Reasons, most urgent first: `deadline_running`, `lapsed`, `renewal_due` (within 30 days), `visit_task`, `unreviewed`. |
| `GET /api/families/{id}` | The family record: reasons, members, policies (with derived status), documents, visit tasks, claims, consent. |
| `PATCH /api/families/{id}` | Village, preferred language. |
| `POST /api/families/{id}/members`, `PATCH .../members/{mid}` | Add a member (never `self`), edit name / birth year. |
| `PATCH .../policies/{pid}` | Nominee (must be a member of the family), renewal date, sum insured, premium. Resets the policy to `unreviewed`. |
| `POST .../policies/{pid}/verify` | Marks the policy `reviewed` by the signed-in volunteer, now. |
| `PATCH .../tasks/{tid}` | Visit task status. |
| `POST .../documents?policy_id=&document_type=&filename=` | Upload a new document: the request body is the raw file (not multipart). |
| `PUT .../documents/{did}/file` | Attach (or replace) the file of an existing record. |
| `GET .../documents/{did}/file` | The file, inline, with its detected type and `nosniff`. |

Upload limits and type checks are the file store's (10 MB; PDF, JPEG or PNG by magic bytes): 413 too large, 415 unsupported
type, 400 empty. There is no delete yet.
