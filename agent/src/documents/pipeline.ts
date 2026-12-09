// Document upload, OCR and extraction (SPEC 7A). Day-1 scope: images only (PDF later), regex-first extraction,
// review then explicit confirmation. Images and OCR text never leave this process.
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { createWorker, type Worker } from 'tesseract.js';
import type { Config } from '../config.js';
import * as repo from '../data/repo.js';
import { pick, type DocType, type Lang, type Principal } from '../domain.js';

export type Field = { key: string; value: string; confidence: number };
export type Check = { code: string; status: 'pass' | 'warn' | 'fail' };
export type Quality = { ok: boolean; width: number; height: number; sharpness: number; brightness: number; tip: string | null };

const ALLOWED = new Map([
  ['ffd8ff', 'image/jpeg'],
  ['89504e', 'image/png'],
  ['524946', 'image/webp'],
]);

export function sniffMime(buf: Buffer): string | null {
  return ALLOWED.get(buf.subarray(0, 3).toString('hex')) ?? null;
}

// Laplacian variance on a 1200px greyscale copy: clean scans measured 700+, a blurred copy 206 (demo set).
// Natural photos are softer than printed documents, so they get a lower bar.
const MIN_SHARPNESS = { document: 400, photo: 150 };

export async function assessQuality(buf: Buffer, kind: 'document' | 'photo' = 'document'): Promise<Quality> {
  const img = sharp(buf).rotate();
  const meta = await img.metadata();
  const grey = img.clone().greyscale().resize({ width: 1200, withoutEnlargement: true });
  const [lap, stats] = await Promise.all([
    grey.clone().convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0] }).stats(),
    grey.clone().stats(),
  ]);
  const sharpness = Math.round((lap.channels[0]?.stdev ?? 0) ** 2);
  const brightness = Math.round(stats.channels[0]?.mean ?? 0);
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  let tip: string | null = null;
  if (Math.min(width, height) < 500) tip = 'LOW_RESOLUTION';
  else if (brightness < 60) tip = 'TOO_DARK';
  else if (sharpness < MIN_SHARPNESS[kind]) tip = 'BLURRY';
  return { ok: tip === null, width, height, sharpness, brightness, tip };
}

const workers = new Map<string, Promise<Worker>>();
function ocrWorker(langs: string): Promise<Worker> {
  if (!workers.has(langs)) workers.set(langs, createWorker(langs.split('+')));
  return workers.get(langs)!;
}

export async function ocr(buf: Buffer, langs: string): Promise<{ text: string; confidence: number }> {
  const prepared = await sharp(buf).rotate().greyscale().normalize().resize({ width: 2000, withoutEnlargement: true }).png().toBuffer();
  const { data } = await (await ocrWorker(langs)).recognize(prepared);
  return { text: data.text, confidence: data.confidence };
}

const DOC_KEYWORDS: [DocType, RegExp][] = [
  ['LOSS_ASSESSMENT', /loss assessment|నష్ట అంచనా|crop damage report|post-?mortem|discharge summary/i],
  ['CLAIM_FORM', /claim form|క్లెయిమ్ ఫారం|claimant/i],
  ['BANK_DETAILS', /passbook|ifsc|పాస్ ?బుక్|account no/i],
  ['ID_PROOF', /aadhaar|ఆధార్|voter|identity card/i],
  ['POLICY_DOCUMENT', /policy (certificate|schedule)|certificate of insurance/i],
];

export function classifyDocument(text: string, hint?: DocType): { docType: DocType | null; confidence: number } {
  const hit = DOC_KEYWORDS.find(([, re]) => re.test(text))?.[0] ?? null;
  if (hit) return { docType: hit, confidence: hint && hint !== hit ? 0.6 : 0.95 };
  return { docType: hint ?? null, confidence: hint ? 0.5 : 0 };
}

const line = (text: string, label: RegExp) => {
  const m = new RegExp(`(?:${label.source})\\s*[:：\\-]\\s*(.+)`, 'i').exec(text);
  return m?.[1]?.split(/\s{3,}|\n/)[0]?.trim() ?? null;
};

/** Regex-first extraction (SPEC 7A.4). Full ID/account numbers are reduced to the last 4 digits immediately. */
export function extractFields(docType: DocType, text: string, ocrConfidence: number): Field[] {
  const conf = Math.max(0.3, Math.min(0.99, ocrConfidence / 100));
  const fields: Field[] = [];
  const add = (key: string, value: string | null | undefined, c = conf) => value && fields.push({ key, value: value.trim(), confidence: c });
  const date = (label: RegExp) => {
    const v = line(text, label);
    const m = v && /(\d{4}-\d{2}-\d{2})|(\d{2})[/.-](\d{2})[/.-](\d{4})/.exec(v);
    return m ? (m[1] ?? `${m[4]}-${m[3]}-${m[2]}`) : null;
  };
  // OCR often reads 0 as O inside codes: POLO01 -> POL001.
  const pol = /\bP[O0]L\s?([O0-9]{3,})\b/i.exec(text);
  add('policyNumber', pol ? `POL${pol[1]!.toUpperCase().replace(/O/g, '0')}` : null);
  switch (docType) {
    case 'LOSS_ASSESSMENT':
      add('name', line(text, /farmer name|name of farmer|రైతు పేరు|name/));
      add('dateOfLoss', date(/date of loss|నష్టం తేదీ|date/));
      add('crop', line(text, /crop|పంట/));
      add('cause', line(text, /cause|కారణం/));
      add('referenceNumber', line(text, /ref(?:erence)?\.? ?no\.?|సూచన సంఖ్య/));
      break;
    case 'CLAIM_FORM':
      add('name', line(text, /claimant name|name/));
      add('dateOfLoss', date(/date of loss|date/));
      add('claimedAmount', /(?:rs\.?|₹|inr)\s?([\d,]+)/i.exec(text)?.[1]);
      break;
    case 'BANK_DETAILS': {
      add('name', line(text, /account holder|name/));
      add('ifsc', /\b[A-Z]{4}0[A-Z0-9]{6}\b/.exec(text)?.[0]);
      const acct = /(?:a\/?c|account)\s*(?:no\.?|number)?\s*[:\-]?\s*([\dX*\s]{8,})/i.exec(text)?.[1]?.replace(/\s/g, '');
      add('accountLast4', acct ? acct.slice(-4) : null);
      break;
    }
    case 'ID_PROOF': {
      add('name', line(text, /name|పేరు/));
      const id = /\b(\d{4}\s?\d{4}\s?(\d{4}))\b/.exec(text);
      add('idLast4', id?.[2]);
      break;
    }
    default:
      break;
  }
  return fields;
}

const normalizeName = (s: string) => s.toLowerCase().replace(/[^a-zఀ-౿ऀ-ॿ؀-ۿ ]/g, '').split(/\s+/).filter(Boolean);

export function runChecks(fields: Field[], ctx: { memberNames: string[]; policyCodes: string[]; today: string; requirementOpen: boolean }): Check[] {
  const checks: Check[] = [];
  const get = (k: string) => fields.find((f) => f.key === k)?.value;
  const name = get('name');
  if (name) {
    const tokens = normalizeName(name);
    const match = ctx.memberNames.some((m) => normalizeName(m).some((tok) => tokens.includes(tok)));
    checks.push({ code: 'NAME_MATCH', status: match ? 'pass' : 'fail' });
  }
  const policy = get('policyNumber');
  if (policy) checks.push({ code: 'POLICY_MATCH', status: ctx.policyCodes.includes(policy) ? 'pass' : 'fail' });
  const loss = get('dateOfLoss');
  if (loss) checks.push({ code: 'DATE_VALID', status: loss <= ctx.today ? 'pass' : 'fail' });
  checks.push({ code: 'REQUIREMENT_MATCH', status: ctx.requirementOpen ? 'pass' : 'warn' });
  if (fields.some((f) => f.confidence < 0.6)) checks.push({ code: 'LOW_CONFIDENCE', status: 'warn' });
  return checks;
}

type Manifest = { files: { file: string; sha256: string; docType: DocType; fields: Record<string, string> }[] };
let manifest: Manifest | null | undefined;
function demoManifest(): Manifest | null {
  if (manifest !== undefined) return manifest;
  const path = join(import.meta.dirname, '..', '..', 'demo-docs', 'manifest.json');
  manifest = existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Manifest) : null;
  return manifest;
}

export type Review = Awaited<ReturnType<typeof processUpload>>;

export async function processUpload(
  deps: { db: repo.Db; cfg: Config; today: string },
  principal: Principal,
  input: { buffer: Buffer; familyId: string; source: 'camera' | 'file'; docTypeHint?: DocType; language: Lang },
) {
  const mime = sniffMime(input.buffer);
  if (!mime) throw Object.assign(new Error('Only JPEG, PNG or WebP images are accepted'), { status: 415 });
  const sha256 = createHash('sha256').update(input.buffer).digest('hex');
  const id = `UP-${randomUUID().slice(0, 12)}`;

  const quality = await assessQuality(input.buffer, input.docTypeHint === 'SUPPORTING_PHOTOS' ? 'photo' : 'document');
  const cached = input.docTypeHint !== 'SUPPORTING_PHOTOS' && deps.cfg.DEMO_DOC_CACHE ? demoManifest()?.files.find((f) => f.sha256 === sha256) : undefined;
  let source: 'camera' | 'file' | 'demo-cache' = input.source;
  let docType: DocType | null = null;
  let docTypeConfidence = 0;
  let fields: Field[] = [];

  if (cached) {
    source = 'demo-cache';
    docType = cached.docType;
    docTypeConfidence = 1;
    fields = Object.entries(cached.fields).map(([key, value]) => ({ key, value, confidence: 1 }));
  } else if (quality.ok) {
    // Always OCR: the user's type hint is a prior, never the truth (a passbook picked as "photos" must still be caught).
    // English pass for identifiers and codes (mixed-script models mangle Latin, e.g. POL001), Indic pass only to classify.
    const { text, confidence } = await ocr(input.buffer, 'eng');
    let c = classifyDocument(text, input.docTypeHint);
    if (!c.docType && deps.cfg.OCR_LANGS !== 'eng') c = classifyDocument((await ocr(input.buffer, deps.cfg.OCR_LANGS)).text, input.docTypeHint);
    docType = c.docType;
    docTypeConfidence = c.confidence;
    fields = docType ? extractFields(docType, text, confidence) : [];
  }

  if (quality.ok && !cached && !docType) quality.tip = 'UNREADABLE';
  const status = (quality.ok && docType) || cached ? 'NEEDS_REVIEW' : 'QUALITY_REJECTED';
  let checks: Check[] = [];
  let requirementLabel: string | null = null;
  if (status === 'NEEDS_REVIEW' && docType) {
    const scope = principal.familyIds;
    const [members, policies, docs, label] = await Promise.all([
      repo.familyMemberNames(deps.db, input.familyId, scope),
      repo.listPolicies(deps.db, input.familyId, scope),
      repo.listFamilyDocuments(deps.db, input.familyId, scope),
      repo.getRequirementLabel(deps.db, docType),
    ]);
    requirementLabel = label ? pick(label, input.language) : null;
    const alreadyHave = docs.some((d) => d.docType === docType && d.status === 'AVAILABLE');
    checks = runChecks(fields, {
      memberNames: members,
      policyCodes: policies.map((p) => p.code),
      today: deps.today,
      requirementOpen: !alreadyHave,
    });
    if (alreadyHave) checks.push({ code: 'DUPLICATE', status: 'warn' });
  }

  let storageKey: string | null = null;
  if (status === 'NEEDS_REVIEW') {
    await mkdir(deps.cfg.DOC_STORAGE_DIR, { recursive: true });
    storageKey = `${id}.${mime.split('/')[1]}`;
    // Re-encode to strip EXIF/GPS before storing (SPEC 7A.6).
    await writeFile(join(deps.cfg.DOC_STORAGE_DIR, storageKey), await sharp(input.buffer).rotate().toBuffer());
  }

  await repo.insertUpload(deps.db, {
    id,
    familyId: input.familyId,
    uploadedBy: principal.userId,
    sha256,
    mime,
    sizeBytes: input.buffer.length,
    storageKey,
    source,
    docTypeGuess: docType,
    quality,
    fields,
    checks,
    status,
  });

  return {
    uploadId: id,
    familyId: input.familyId,
    status,
    source,
    docType,
    docTypeConfidence,
    requirementLabel,
    language: input.language,
    quality: { ok: status === 'NEEDS_REVIEW', tip: cached ? null : quality.tip },
    fields,
    checks,
    blocking: checks.some((c) => c.status === 'fail'),
  };
}
