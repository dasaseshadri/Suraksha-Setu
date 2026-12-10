-- Local data layer v1. Applied by backend/db/core.py inside one transaction; do not edit once released, add 0002_*.sql.
-- Roles keep the names of the reviewed sample schema: field_worker = the Trust volunteer, beneficiary = the family.
-- Dates are ISO text (YYYY-MM-DD), timestamps are ISO UTC text. Money is whole rupees (INTEGER), never float.
-- Every foreign key has an index (a test enforces it). No row-level security exists in SQLite: access is scoped in
-- backend/auth.py (scoped_beneficiary), and tests prove one volunteer cannot read another's families.

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL CHECK (length(full_name) BETWEEN 1 AND 120),
  phone TEXT UNIQUE,
  email TEXT UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'field_worker', 'beneficiary', 'family_member')),
  account_status TEXT NOT NULL DEFAULT 'disabled' CHECK (account_status IN ('disabled', 'active')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (phone IS NOT NULL OR email IS NOT NULL)
) STRICT;

CREATE TABLE beneficiaries (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  assigned_field_worker_id INTEGER NOT NULL REFERENCES users(id),
  village TEXT NOT NULL,
  preferred_language TEXT NOT NULL CHECK (preferred_language IN ('en', 'te', 'hi', 'kn', 'ta')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT;
CREATE INDEX beneficiaries_worker_idx ON beneficiaries (assigned_field_worker_id);

CREATE TABLE members (
  id INTEGER PRIMARY KEY,
  beneficiary_id INTEGER NOT NULL REFERENCES beneficiaries(id),
  full_name TEXT NOT NULL CHECK (length(full_name) BETWEEN 1 AND 120),
  relation TEXT NOT NULL CHECK (relation IN ('self', 'spouse', 'child', 'parent', 'other')),
  birth_year INTEGER CHECK (birth_year BETWEEN 1900 AND 2100),
  UNIQUE (id, beneficiary_id)
) STRICT;
CREATE INDEX members_beneficiary_idx ON members (beneficiary_id);

-- DPDP consent record: who recorded it, when, for which purposes (JSON array of strings).
CREATE TABLE consents (
  id INTEGER PRIMARY KEY,
  beneficiary_id INTEGER NOT NULL REFERENCES beneficiaries(id),
  recorded_by INTEGER NOT NULL REFERENCES users(id),
  language TEXT NOT NULL CHECK (language IN ('en', 'te', 'hi', 'kn', 'ta')),
  purposes TEXT NOT NULL CHECK (json_valid(purposes) AND json_type(purposes) = 'array'),
  given_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT;
CREATE INDEX consents_beneficiary_idx ON consents (beneficiary_id);
CREATE INDEX consents_recorded_by_idx ON consents (recorded_by);

CREATE TABLE family_access (
  id INTEGER PRIMARY KEY,
  beneficiary_id INTEGER NOT NULL REFERENCES beneficiaries(id),
  family_user_id INTEGER NOT NULL REFERENCES users(id),
  access_scope TEXT NOT NULL CHECK (access_scope IN ('policy_summary', 'policies_and_documents')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'revoked')),
  requested_at TEXT NOT NULL,
  granted_at TEXT,
  revoked_at TEXT,
  UNIQUE (beneficiary_id, family_user_id),
  CHECK ((status = 'pending' AND granted_at IS NULL AND revoked_at IS NULL)
      OR (status = 'active' AND granted_at IS NOT NULL AND revoked_at IS NULL)
      OR (status = 'revoked' AND granted_at IS NOT NULL AND revoked_at IS NOT NULL)),
  CHECK (granted_at IS NULL OR granted_at >= requested_at),
  CHECK (revoked_at IS NULL OR revoked_at >= granted_at)
) STRICT;
CREATE INDEX family_access_user_idx ON family_access (family_user_id);

CREATE TABLE insurance_providers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  contact_email TEXT NOT NULL
) STRICT;

CREATE TABLE insurance_policies (
  id INTEGER PRIMARY KEY,
  beneficiary_id INTEGER NOT NULL REFERENCES beneficiaries(id),
  provider_id INTEGER NOT NULL REFERENCES insurance_providers(id),
  insured_member_id INTEGER,
  nominee_member_id INTEGER,
  scheme_code TEXT,
  policy_number TEXT NOT NULL UNIQUE,
  policy_name TEXT NOT NULL,
  policy_type TEXT NOT NULL CHECK (policy_type IN ('health', 'life', 'accident', 'crop', 'livestock', 'government')),
  sum_insured_rupees INTEGER NOT NULL CHECK (sum_insured_rupees >= 0),
  premium_rupees INTEGER CHECK (premium_rupees >= 0),
  starts_on TEXT NOT NULL CHECK (date(starts_on) = starts_on),
  renewal_date TEXT NOT NULL CHECK (date(renewal_date) = renewal_date),
  coverage_summary TEXT NOT NULL,
  exclusions_summary TEXT NOT NULL,
  source_reference TEXT NOT NULL,
  review_status TEXT NOT NULL CHECK (review_status IN ('unreviewed', 'reviewed')),
  entered_by INTEGER NOT NULL REFERENCES users(id),
  verified_by INTEGER REFERENCES users(id),
  verified_at TEXT,
  UNIQUE (id, beneficiary_id),
  FOREIGN KEY (insured_member_id, beneficiary_id) REFERENCES members(id, beneficiary_id),
  FOREIGN KEY (nominee_member_id, beneficiary_id) REFERENCES members(id, beneficiary_id),
  CHECK (renewal_date >= starts_on),
  CHECK ((review_status = 'reviewed' AND verified_by IS NOT NULL AND verified_at IS NOT NULL)
      OR (review_status = 'unreviewed' AND verified_by IS NULL AND verified_at IS NULL))
) STRICT;
CREATE INDEX policies_beneficiary_idx ON insurance_policies (beneficiary_id);
CREATE INDEX policies_provider_idx ON insurance_policies (provider_id);
CREATE INDEX policies_insured_idx ON insurance_policies (insured_member_id, beneficiary_id);
CREATE INDEX policies_nominee_idx ON insurance_policies (nominee_member_id, beneficiary_id);
CREATE INDEX policies_entered_by_idx ON insurance_policies (entered_by);
CREATE INDEX policies_verified_by_idx ON insurance_policies (verified_by);

-- File bytes live on disk, content-addressed (backend/storage.py); this row is the metadata.
CREATE TABLE documents (
  id INTEGER PRIMARY KEY,
  beneficiary_id INTEGER NOT NULL REFERENCES beneficiaries(id),
  policy_id INTEGER NOT NULL,
  uploaded_by INTEGER NOT NULL REFERENCES users(id),
  document_type TEXT NOT NULL,
  filename TEXT NOT NULL CHECK (length(filename) BETWEEN 1 AND 120),
  storage_status TEXT NOT NULL CHECK (storage_status IN ('metadata_only', 'stored')),
  sha256 TEXT CHECK (sha256 IS NULL OR (length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*')),
  size_bytes INTEGER CHECK (size_bytes IS NULL OR size_bytes > 0),
  mime_type TEXT CHECK (mime_type IS NULL OR mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (policy_id, beneficiary_id) REFERENCES insurance_policies(id, beneficiary_id),
  UNIQUE (id, policy_id, beneficiary_id),
  CHECK ((storage_status = 'metadata_only' AND sha256 IS NULL AND size_bytes IS NULL AND mime_type IS NULL)
      OR (storage_status = 'stored' AND sha256 IS NOT NULL AND size_bytes IS NOT NULL AND mime_type IS NOT NULL))
) STRICT;
CREATE INDEX documents_beneficiary_idx ON documents (beneficiary_id);
CREATE INDEX documents_policy_idx ON documents (policy_id, beneficiary_id);
CREATE INDEX documents_uploaded_by_idx ON documents (uploaded_by);
CREATE INDEX documents_sha256_idx ON documents (sha256);

CREATE TABLE claims (
  id INTEGER PRIMARY KEY,
  beneficiary_id INTEGER NOT NULL REFERENCES beneficiaries(id),
  policy_id INTEGER NOT NULL,
  incident_type TEXT NOT NULL,
  incident_date TEXT NOT NULL CHECK (date(incident_date) = incident_date),
  intimation_deadline_at TEXT,  -- the 72-hour clock for crop loss; NULL when the scheme has no hard deadline
  preparation_status TEXT NOT NULL CHECK (preparation_status IN ('draft', 'collecting', 'ready_for_review', 'needs_follow_up')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (policy_id, beneficiary_id) REFERENCES insurance_policies(id, beneficiary_id),
  UNIQUE (id, policy_id, beneficiary_id)
) STRICT;
CREATE INDEX claims_beneficiary_idx ON claims (beneficiary_id);
CREATE INDEX claims_policy_idx ON claims (policy_id, beneficiary_id);

CREATE TABLE claim_requirements (
  id INTEGER PRIMARY KEY,
  policy_id INTEGER NOT NULL REFERENCES insurance_policies(id),
  document_type TEXT NOT NULL,
  description TEXT NOT NULL,
  source_reference TEXT NOT NULL,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('unverified', 'verified')),
  last_verified_on TEXT CHECK (last_verified_on IS NULL OR date(last_verified_on) = last_verified_on),
  UNIQUE (id, policy_id),
  UNIQUE (policy_id, document_type),
  CHECK (verification_status <> 'verified' OR last_verified_on IS NOT NULL)
) STRICT;

CREATE TABLE claim_documents (
  id INTEGER PRIMARY KEY,
  claim_id INTEGER NOT NULL,
  requirement_id INTEGER NOT NULL,
  document_id INTEGER NOT NULL,
  policy_id INTEGER NOT NULL,
  beneficiary_id INTEGER NOT NULL,
  review_status TEXT NOT NULL CHECK (review_status IN ('needs_review', 'reviewed')),
  FOREIGN KEY (claim_id, policy_id, beneficiary_id) REFERENCES claims(id, policy_id, beneficiary_id),
  FOREIGN KEY (requirement_id, policy_id) REFERENCES claim_requirements(id, policy_id),
  FOREIGN KEY (document_id, policy_id, beneficiary_id) REFERENCES documents(id, policy_id, beneficiary_id),
  UNIQUE (claim_id, requirement_id)
) STRICT;
CREATE INDEX claim_documents_claim_idx ON claim_documents (claim_id, policy_id, beneficiary_id);
CREATE INDEX claim_documents_requirement_idx ON claim_documents (requirement_id, policy_id);
CREATE INDEX claim_documents_document_idx ON claim_documents (document_id, policy_id, beneficiary_id);

CREATE TABLE ai_interactions (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  beneficiary_id INTEGER NOT NULL REFERENCES beneficiaries(id),
  policy_id INTEGER,
  question TEXT NOT NULL,
  response TEXT NOT NULL,
  source_reference TEXT,
  needs_human_review INTEGER NOT NULL DEFAULT 1 CHECK (needs_human_review IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (policy_id, beneficiary_id) REFERENCES insurance_policies(id, beneficiary_id)
) STRICT;
CREATE INDEX ai_interactions_user_idx ON ai_interactions (user_id);
CREATE INDEX ai_interactions_beneficiary_idx ON ai_interactions (beneficiary_id);
CREATE INDEX ai_interactions_policy_idx ON ai_interactions (policy_id, beneficiary_id);

-- The volunteer's follow-up list (e.g. "visit this family" when a deadline is running).
CREATE TABLE field_worker_tasks (
  id INTEGER PRIMARY KEY,
  beneficiary_id INTEGER NOT NULL REFERENCES beneficiaries(id),
  assigned_to INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'in_progress', 'completed')),
  due_on TEXT NOT NULL CHECK (date(due_on) = due_on),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT;
CREATE INDEX tasks_beneficiary_idx ON field_worker_tasks (beneficiary_id);
CREATE INDEX tasks_assignee_idx ON field_worker_tasks (assigned_to, status);

CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY,
  actor_user_id INTEGER NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id INTEGER NOT NULL,
  occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'denied')),
  detail TEXT CHECK (detail IS NULL OR json_valid(detail))  -- changed fields, as JSON
) STRICT;
CREATE INDEX audit_actor_idx ON audit_logs (actor_user_id, occurred_at);
CREATE INDEX audit_resource_idx ON audit_logs (resource_type, resource_id);

-- Unstructured data for the agent. kb_chunks is searchable text (FTS5; the default tokenizer matches Telugu words),
-- agent_events is a JSON log of turns, tool calls and guard trips. Embeddings are deferred.
CREATE TABLE kb_chunks (
  id INTEGER PRIMARY KEY,
  source TEXT NOT NULL,
  lang TEXT NOT NULL CHECK (lang IN ('en', 'te', 'hi', 'kn', 'ta')),
  body TEXT NOT NULL CHECK (length(body) > 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT;

CREATE VIRTUAL TABLE kb_chunks_fts USING fts5(body, content='kb_chunks', content_rowid='id', tokenize='unicode61');
CREATE TRIGGER kb_chunks_ai AFTER INSERT ON kb_chunks BEGIN
  INSERT INTO kb_chunks_fts(rowid, body) VALUES (new.id, new.body);
END;
CREATE TRIGGER kb_chunks_ad AFTER DELETE ON kb_chunks BEGIN
  INSERT INTO kb_chunks_fts(kb_chunks_fts, rowid, body) VALUES ('delete', old.id, old.body);
END;
CREATE TRIGGER kb_chunks_au AFTER UPDATE ON kb_chunks BEGIN
  INSERT INTO kb_chunks_fts(kb_chunks_fts, rowid, body) VALUES ('delete', old.id, old.body);
  INSERT INTO kb_chunks_fts(rowid, body) VALUES (new.id, new.body);
END;

CREATE TABLE agent_events (
  id INTEGER PRIMARY KEY,
  beneficiary_id INTEGER REFERENCES beneficiaries(id),
  kind TEXT NOT NULL CHECK (kind IN ('turn', 'tool_call', 'guard_trip', 'ui_panel')),
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT;
CREATE INDEX agent_events_beneficiary_idx ON agent_events (beneficiary_id);
