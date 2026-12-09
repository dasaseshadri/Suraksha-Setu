-- SurakshaSetu agent schema (SPEC section 6). Applied by scripts/migrate.ts; never edit after it has run anywhere, add a new migration instead.

CREATE TABLE IF NOT EXISTS app_user (
  id                 text PRIMARY KEY,
  role               text NOT NULL CHECK (role IN ('BENEFICIARY', 'FIELD_WORKER')),
  name               text NOT NULL,
  preferred_language text NOT NULL DEFAULT 'te' CHECK (preferred_language IN ('en', 'te', 'hi', 'ur')),
  auto_listen        boolean NOT NULL DEFAULT false,
  speech_rate        numeric(3, 2) NOT NULL DEFAULT 1.00,
  phone              text
);

CREATE TABLE IF NOT EXISTS family (
  id        text PRIMARY KEY,
  head_name text NOT NULL,
  village   text NOT NULL,
  district  text NOT NULL,
  state     text NOT NULL
);

CREATE TABLE IF NOT EXISTS beneficiary (
  id        text PRIMARY KEY,
  family_id text NOT NULL REFERENCES family (id),
  user_id   text REFERENCES app_user (id),
  name      text NOT NULL,
  relation  text NOT NULL,
  dob       date
);
CREATE INDEX IF NOT EXISTS beneficiary_user_idx ON beneficiary (user_id);

CREATE TABLE IF NOT EXISTS field_worker_assignment (
  user_id   text NOT NULL REFERENCES app_user (id),
  family_id text NOT NULL REFERENCES family (id),
  PRIMARY KEY (user_id, family_id)
);

CREATE TABLE IF NOT EXISTS policy_product (
  id                    text PRIMARY KEY,
  type                  text NOT NULL CHECK (type IN ('CROP', 'LIVESTOCK', 'HEALTH', 'ACCIDENT', 'LIFE')),
  insurer               text NOT NULL,
  names_i18n            jsonb NOT NULL,
  coverage              jsonb NOT NULL DEFAULT '[]',
  exclusions            jsonb NOT NULL DEFAULT '[]',
  claim_intimation_days integer NOT NULL
);

CREATE TABLE IF NOT EXISTS policy (
  id                text PRIMARY KEY,
  code              text NOT NULL UNIQUE,
  family_id         text NOT NULL REFERENCES family (id),
  product_id        text NOT NULL REFERENCES policy_product (id),
  status            text NOT NULL CHECK (status IN ('ACTIVE', 'EXPIRED')),
  valid_from        date NOT NULL,
  valid_till        date NOT NULL,
  sum_insured_paise bigint NOT NULL,
  premium_paise     bigint NOT NULL,
  nominee           text
);
CREATE INDEX IF NOT EXISTS policy_family_idx ON policy (family_id);

CREATE TABLE IF NOT EXISTS claim_requirement (
  policy_type   text NOT NULL,
  incident_type text NOT NULL,
  doc_type      text NOT NULL,
  mandatory     boolean NOT NULL DEFAULT true,
  label_i18n    jsonb NOT NULL,
  sort_order    integer NOT NULL,
  PRIMARY KEY (policy_type, incident_type, doc_type)
);

CREATE TABLE IF NOT EXISTS document_upload (
  id             text PRIMARY KEY,
  family_id      text NOT NULL REFERENCES family (id),
  uploaded_by    text NOT NULL REFERENCES app_user (id),
  sha256         text NOT NULL,
  mime           text NOT NULL,
  size_bytes     integer NOT NULL,
  storage_key    text,
  source         text NOT NULL CHECK (source IN ('camera', 'file', 'demo-cache')),
  doc_type_guess text,
  quality        jsonb NOT NULL DEFAULT '{}',
  fields         jsonb NOT NULL DEFAULT '[]',
  checks         jsonb NOT NULL DEFAULT '[]',
  status         text NOT NULL CHECK (status IN ('QUALITY_REJECTED', 'NEEDS_REVIEW', 'CONFIRMED', 'REJECTED')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  purge_after    timestamptz NOT NULL DEFAULT now() + interval '30 days'
);

CREATE TABLE IF NOT EXISTS family_document (
  id                    serial PRIMARY KEY,
  family_id             text NOT NULL REFERENCES family (id),
  doc_type              text NOT NULL,
  status                text NOT NULL CHECK (status IN ('AVAILABLE', 'MISSING', 'EXPIRED')),
  upload_id             text REFERENCES document_upload (id),
  extracted             jsonb NOT NULL DEFAULT '{}',
  extraction_confidence numeric(4, 3),
  source                text NOT NULL DEFAULT 'seed',
  storage_key           text,
  expires_on            date,
  verified_at           timestamptz,
  confirmed_by          text,
  UNIQUE (family_id, doc_type)
);

CREATE TABLE IF NOT EXISTS incident (
  id              text PRIMARY KEY,
  family_id       text NOT NULL REFERENCES family (id),
  policy_id       text NOT NULL REFERENCES policy (id),
  incident_type   text NOT NULL,
  occurred_on     date NOT NULL,
  summary         text,
  reported_by     text NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS incident_family_idx ON incident (family_id, created_at DESC);

CREATE TABLE IF NOT EXISTS claim_draft (
  id              text PRIMARY KEY,
  incident_id     text NOT NULL UNIQUE REFERENCES incident (id),
  readiness_done  integer NOT NULL,
  readiness_total integer NOT NULL,
  status          text NOT NULL DEFAULT 'DRAFT',
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agent_thread (
  thread_id  text PRIMARY KEY,
  user_id    text NOT NULL REFERENCES app_user (id),
  family_id  text,
  language   text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS schema_migration (
  name       text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
