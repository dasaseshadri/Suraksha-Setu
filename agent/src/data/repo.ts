// All SQL lives here. Every family-scoped query takes the caller's allowed family ids (SPEC 3.2).
import type pg from 'pg';
import type { I18nText, Lang, Principal, Role } from '../domain.js';

export type Db = pg.Pool;

export type PolicyRow = {
  id: string;
  code: string;
  familyId: string;
  status: 'ACTIVE' | 'EXPIRED';
  validFrom: string;
  validTill: string;
  sumInsuredPaise: number;
  premiumPaise: number;
  type: string;
  insurer: string;
  names: I18nText;
  coverage: I18nText[];
  exclusions: I18nText[];
  claimIntimationDays: number;
};

export type RequirementRow = { docType: string; mandatory: boolean; label: I18nText };
export type FamilyDocRow = { docType: string; status: 'AVAILABLE' | 'MISSING' | 'EXPIRED'; expiresOn: string | null };
export type IncidentRow = { id: string; policyId: string; incidentType: string; occurredOn: string; createdAt: string };
export type FamilyRow = { id: string; headName: string; village: string; district: string };

export async function loadPrincipal(db: Db, userId: string): Promise<Principal | null> {
  const user = (
    await db.query<{ id: string; name: string; role: Role; preferred_language: Lang }>(
      'SELECT id, name, role, preferred_language FROM app_user WHERE id = $1',
      [userId],
    )
  ).rows[0];
  if (!user) return null;
  const sql =
    user.role === 'FIELD_WORKER'
      ? 'SELECT family_id FROM field_worker_assignment WHERE user_id = $1 ORDER BY family_id'
      : 'SELECT DISTINCT family_id FROM beneficiary WHERE user_id = $1 ORDER BY family_id';
  const families = (await db.query<{ family_id: string }>(sql, [userId])).rows.map((r) => r.family_id);
  return { userId: user.id, name: user.name, role: user.role, familyIds: families, preferredLanguage: user.preferred_language };
}

export async function listFamilies(db: Db, allowed: string[]): Promise<FamilyRow[]> {
  const { rows } = await db.query(
    'SELECT id, head_name, village, district FROM family WHERE id = ANY($1) ORDER BY id',
    [allowed],
  );
  return rows.map((r) => ({ id: r.id, headName: r.head_name, village: r.village, district: r.district }));
}

const POLICY_SELECT = `
  SELECT p.id, p.code, p.family_id, p.status,
         to_char(p.valid_from, 'YYYY-MM-DD') AS valid_from, to_char(p.valid_till, 'YYYY-MM-DD') AS valid_till,
         p.sum_insured_paise, p.premium_paise, pr.type, pr.insurer, pr.names_i18n, pr.coverage, pr.exclusions,
         pr.claim_intimation_days
  FROM policy p JOIN policy_product pr ON pr.id = p.product_id`;

function toPolicy(r: Record<string, unknown>): PolicyRow {
  return {
    id: r.id as string,
    code: r.code as string,
    familyId: r.family_id as string,
    status: r.status as PolicyRow['status'],
    validFrom: r.valid_from as string,
    validTill: r.valid_till as string,
    sumInsuredPaise: Number(r.sum_insured_paise),
    premiumPaise: Number(r.premium_paise),
    type: r.type as string,
    insurer: r.insurer as string,
    names: r.names_i18n as I18nText,
    coverage: r.coverage as I18nText[],
    exclusions: r.exclusions as I18nText[],
    claimIntimationDays: Number(r.claim_intimation_days),
  };
}

export async function listPolicies(db: Db, familyId: string, allowed: string[]): Promise<PolicyRow[]> {
  const { rows } = await db.query(`${POLICY_SELECT} WHERE p.family_id = $1 AND p.family_id = ANY($2) ORDER BY p.code`, [
    familyId,
    allowed,
  ]);
  return rows.map(toPolicy);
}

export async function getPolicy(db: Db, policyId: string, allowed: string[]): Promise<PolicyRow | null> {
  const { rows } = await db.query(`${POLICY_SELECT} WHERE p.id = $1 AND p.family_id = ANY($2)`, [policyId, allowed]);
  return rows[0] ? toPolicy(rows[0]) : null;
}

export async function getRequirements(db: Db, policyType: string, incidentType: string): Promise<RequirementRow[]> {
  const { rows } = await db.query(
    `SELECT doc_type, mandatory, label_i18n FROM claim_requirement
     WHERE policy_type = $1 AND incident_type = $2 ORDER BY sort_order`,
    [policyType, incidentType],
  );
  return rows.map((r) => ({ docType: r.doc_type, mandatory: r.mandatory, label: r.label_i18n }));
}

export async function getRequirementLabel(db: Db, docType: string): Promise<I18nText | null> {
  const { rows } = await db.query('SELECT label_i18n FROM claim_requirement WHERE doc_type = $1 LIMIT 1', [docType]);
  return rows[0]?.label_i18n ?? null;
}

export async function listFamilyDocuments(db: Db, familyId: string, allowed: string[]): Promise<FamilyDocRow[]> {
  const { rows } = await db.query(
    `SELECT doc_type, status, to_char(expires_on, 'YYYY-MM-DD') AS expires_on
     FROM family_document WHERE family_id = $1 AND family_id = ANY($2)`,
    [familyId, allowed],
  );
  return rows.map((r) => ({ docType: r.doc_type, status: r.status, expiresOn: r.expires_on }));
}

export async function latestIncident(db: Db, familyId: string, allowed: string[]): Promise<IncidentRow | null> {
  const { rows } = await db.query(
    `SELECT id, policy_id, incident_type, to_char(occurred_on, 'YYYY-MM-DD') AS occurred_on, created_at::text
     FROM incident WHERE family_id = $1 AND family_id = ANY($2) ORDER BY created_at DESC LIMIT 1`,
    [familyId, allowed],
  );
  const r = rows[0];
  return r
    ? { id: r.id, policyId: r.policy_id, incidentType: r.incident_type, occurredOn: r.occurred_on, createdAt: r.created_at }
    : null;
}

export async function insertIncident(
  db: Db,
  row: {
    id: string;
    familyId: string;
    policyId: string;
    incidentType: string;
    occurredOn: string;
    summary: string | null;
    reportedBy: string;
    idempotencyKey: string;
  },
): Promise<{ id: string; created: boolean; occurredOn: string }> {
  const inserted = await db.query(
    `INSERT INTO incident (id, family_id, policy_id, incident_type, occurred_on, summary, reported_by, idempotency_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
    [row.id, row.familyId, row.policyId, row.incidentType, row.occurredOn, row.summary, row.reportedBy, row.idempotencyKey],
  );
  if (inserted.rowCount) return { id: row.id, created: true, occurredOn: row.occurredOn };
  const existing = await db.query(
    `SELECT id, to_char(occurred_on, 'YYYY-MM-DD') AS occurred_on FROM incident WHERE idempotency_key = $1`,
    [row.idempotencyKey],
  );
  return { id: existing.rows[0].id, created: false, occurredOn: existing.rows[0].occurred_on };
}

export async function upsertClaimDraft(db: Db, incidentId: string, done: number, total: number): Promise<string> {
  const id = `CD-${incidentId}`;
  await db.query(
    `INSERT INTO claim_draft (id, incident_id, readiness_done, readiness_total) VALUES ($1, $2, $3, $4)
     ON CONFLICT (incident_id) DO UPDATE SET readiness_done = EXCLUDED.readiness_done, readiness_total = EXCLUDED.readiness_total`,
    [id, incidentId, done, total],
  );
  return id;
}

export async function ensureThread(db: Db, threadId: string, userId: string, language: string): Promise<boolean> {
  const { rows } = await db.query('SELECT user_id FROM agent_thread WHERE thread_id = $1', [threadId]);
  if (rows[0]) return rows[0].user_id === userId;
  await db.query('INSERT INTO agent_thread (thread_id, user_id, language) VALUES ($1, $2, $3)', [threadId, userId, language]);
  return true;
}

export async function familyMemberNames(db: Db, familyId: string, allowed: string[]): Promise<string[]> {
  const { rows } = await db.query(
    'SELECT name FROM beneficiary WHERE family_id = $1 AND family_id = ANY($2)',
    [familyId, allowed],
  );
  return rows.map((r) => r.name as string);
}

// --- documents (SPEC 7A) ---

export type UploadRow = {
  id: string;
  familyId: string;
  uploadedBy: string;
  sha256: string;
  source: string;
  docTypeGuess: string | null;
  quality: unknown;
  fields: unknown;
  checks: unknown;
  status: string;
};

export async function insertUpload(db: Db, u: UploadRow & { mime: string; sizeBytes: number; storageKey: string | null }) {
  await db.query(
    `INSERT INTO document_upload (id, family_id, uploaded_by, sha256, mime, size_bytes, storage_key, source, doc_type_guess, quality, fields, checks, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [
      u.id,
      u.familyId,
      u.uploadedBy,
      u.sha256,
      u.mime,
      u.sizeBytes,
      u.storageKey,
      u.source,
      u.docTypeGuess,
      JSON.stringify(u.quality),
      JSON.stringify(u.fields),
      JSON.stringify(u.checks),
      u.status,
    ],
  );
}

export async function getUpload(db: Db, id: string, allowed: string[]): Promise<UploadRow | null> {
  const { rows } = await db.query('SELECT * FROM document_upload WHERE id = $1 AND family_id = ANY($2)', [id, allowed]);
  const r = rows[0];
  return r
    ? {
        id: r.id,
        familyId: r.family_id,
        uploadedBy: r.uploaded_by,
        sha256: r.sha256,
        source: r.source,
        docTypeGuess: r.doc_type_guess,
        quality: r.quality,
        fields: r.fields,
        checks: r.checks,
        status: r.status,
      }
    : null;
}

export async function setUploadStatus(db: Db, id: string, status: string) {
  await db.query('UPDATE document_upload SET status = $2 WHERE id = $1', [id, status]);
}

export async function saveConfirmedDocument(
  db: Db,
  d: { familyId: string; docType: string; uploadId: string; extracted: Record<string, string>; confidence: number; source: string; confirmedBy: string },
) {
  await db.query(
    `INSERT INTO family_document (family_id, doc_type, status, upload_id, extracted, extraction_confidence, source, verified_at, confirmed_by)
     VALUES ($1, $2, 'AVAILABLE', $3, $4, $5, $6, now(), $7)
     ON CONFLICT (family_id, doc_type) DO UPDATE SET status = 'AVAILABLE', upload_id = EXCLUDED.upload_id,
       extracted = EXCLUDED.extracted, extraction_confidence = EXCLUDED.extraction_confidence, source = EXCLUDED.source,
       verified_at = now(), confirmed_by = EXCLUDED.confirmed_by`,
    [d.familyId, d.docType, d.uploadId, JSON.stringify(d.extracted), d.confidence, d.source, d.confirmedBy],
  );
}
