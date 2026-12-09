// Express router module (SPEC 9). The host app authenticates and sets req.principal; this module never trusts
// identity from the request body.
import { randomUUID } from 'node:crypto';
import { HumanMessage } from '@langchain/core/messages';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { z } from 'zod';
import type { Config } from '../config.js';
import * as repo from '../data/repo.js';
import { DocType, INCIDENT_TYPES, Lang, pick, type Principal } from '../domain.js';
import { processUpload } from '../documents/pipeline.js';
import type { AgentGraph } from '../graph/build.js';
import { buildPayload, numbersIn } from '../graph/payload.js';
import { TURN_RESET, type State } from '../graph/state.js';
import type { Llm } from '../llm/model.js';
import { formatDate, formatMoney, t } from '../i18n/index.js';
import { makeTools } from '../tools/makeTools.js';
import { calculateClaimReadiness, todayIST } from '../tools/pure.js';

declare module 'express-serve-static-core' {
  interface Request {
    principal?: Principal;
    requestId?: string;
  }
}

export type RouterDeps = { db: repo.Db; graph: AgentGraph; cfg: Config; llm: Llm };

class HttpError extends Error {
  constructor(
    public status: number,
    public type: string,
    message: string,
  ) {
    super(message);
  }
}

const ChatBody = z
  .object({
    threadId: z.string().uuid().optional(),
    message: z.string().trim().min(1).max(2000).optional(),
    language: Lang.optional(),
    channel: z.enum(['text', 'voice']).default('text'),
    familyId: z.string().max(40).optional(),
    event: z.object({ type: z.literal('document_confirmed'), docType: DocType }).optional(),
  })
  .strict()
  .refine((b) => b.message || b.event, 'message or event is required');

const ConfirmBody = z
  .object({ fields: z.record(z.string(), z.string().max(200)).default({}), overrideReason: z.string().max(300).optional() })
  .strict();

function principalOf(req: Request): Principal {
  if (!req.principal) throw new HttpError(401, 'unauthenticated', 'Sign in required');
  return req.principal;
}

function familyFor(p: Principal, requested?: string): string {
  const id = requested ?? (p.familyIds.length === 1 ? p.familyIds[0] : undefined);
  if (!id || !p.familyIds.includes(id)) throw new HttpError(404, 'not-found', 'Family not found');
  return id;
}

export function createAgentRouter(deps: RouterDeps): express.Router {
  const router = express.Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: deps.cfg.DOC_MAX_MB * 1024 * 1024, files: 1 } });

  router.use((req, res, next) => {
    req.requestId = (req.header('x-request-id') ?? randomUUID()).slice(0, 64);
    res.setHeader('x-request-id', req.requestId);
    next();
  });
  router.use(
    rateLimit({
      windowMs: 60_000,
      limit: deps.cfg.RATE_LIMIT_PER_MIN,
      keyGenerator: (req) => req.principal?.userId ?? 'anonymous',
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    }),
  );

  router.get('/agent/health', async (_req, res) => {
    const db = await deps.db.query('SELECT 1').then(() => 'ok', () => 'down');
    res.json({ status: db === 'ok' ? 'ok' : 'degraded', db, llm: deps.llm ? deps.cfg.LLM_PROVIDER : 'none (rules + templates)' });
  });

  router.get('/agent/me', async (req, res) => {
    const p = principalOf(req);
    const families = await repo.listFamilies(deps.db, p.familyIds);
    res.json({ userId: p.userId, name: p.name, role: p.role, preferredLanguage: p.preferredLanguage, families });
  });

  // --- chat (SPEC 9.2): JSON by default, SSE with Accept: text/event-stream ---
  router.post('/agent/chat', async (req, res) => {
    const p = principalOf(req);
    const body = ChatBody.parse(req.body);
    if (body.familyId && !p.familyIds.includes(body.familyId)) throw new HttpError(404, 'not-found', 'Family not found');
    const threadId = body.threadId ?? randomUUID();
    if (!(await repo.ensureThread(deps.db, threadId, p.userId, body.language ?? p.preferredLanguage))) {
      throw new HttpError(404, 'not-found', 'Thread not found');
    }
    const text = body.message ?? '';
    const input: Partial<State> = {
      ...TURN_RESET,
      messages: text ? [new HumanMessage(text)] : [],
      principal: p,
      text,
      uiLanguage: body.language ?? null,
      channel: body.channel,
      event: body.event ?? null,
      requestedFamilyId: body.familyId ?? null,
    };
    const config = {
      configurable: { thread_id: threadId, deps: { db: deps.db, cfg: deps.cfg, llm: deps.llm, today: todayIST() } },
      recursionLimit: 25,
      signal: AbortSignal.timeout(deps.cfg.AGENT_TIMEOUT_MS),
    };
    const sse = (req.header('accept') ?? '').includes('text/event-stream');
    if (sse) {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    }
    const send = (event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    try {
      for await (const update of await deps.graph.stream(input, { ...config, streamMode: 'updates' })) {
        if (sse) for (const node of Object.keys(update)) send('status', { node });
      }
      const state = (await deps.graph.getState(config)).values as State;
      const { allowedNumbers, ...payload } = buildPayload(state, threadId, deps.cfg.SPEECH_MAX_CHARS);
      // Guardrail: every number shown must come from a tool fact (SPEC 4.6).
      const stray = numbersIn(payload.answer).filter((n) => !allowedNumbers.includes(n));
      if (stray.length) payload.answer = t(state.language, 'reply.toolError');
      const out = { ...payload, requestId: req.requestId };
      if (sse) {
        send('final', out);
        res.end();
      } else res.json(out);
    } catch (err) {
      if (!sse) throw err;
      send('error', { type: 'agent-error', title: 'The assistant could not answer', status: 500 });
      res.end();
    }
  });

  // --- documents (SPEC 7A.7) ---
  router.post('/agent/documents', upload.single('file'), async (req, res) => {
    const p = principalOf(req);
    if (!req.file) throw new HttpError(400, 'invalid-input', 'file is required');
    const meta = z
      .object({ source: z.enum(['camera', 'file']).default('file'), docTypeHint: DocType.optional(), familyId: z.string().optional(), language: Lang.optional() })
      .parse(req.body);
    const review = await processUpload({ db: deps.db, cfg: deps.cfg, today: todayIST() }, p, {
      buffer: req.file.buffer,
      familyId: familyFor(p, meta.familyId),
      source: meta.source,
      docTypeHint: meta.docTypeHint,
      language: meta.language ?? p.preferredLanguage,
    });
    res.status(201).json({ ...review, requestId: req.requestId });
  });

  router.post('/agent/documents/:uploadId/confirm', async (req, res) => {
    const p = principalOf(req);
    const body = ConfirmBody.parse(req.body);
    const up = await repo.getUpload(deps.db, String(req.params.uploadId), p.familyIds);
    if (!up || up.status !== 'NEEDS_REVIEW' || !up.docTypeGuess) throw new HttpError(404, 'not-found', 'Upload not found');
    const failed = (up.checks as { code: string; status: string }[]).filter((c) => c.status === 'fail');
    if (failed.length && !(p.role === 'FIELD_WORKER' && body.overrideReason)) {
      throw new HttpError(409, 'checks-failed', `Cannot confirm: ${failed.map((c) => c.code).join(', ')}`);
    }
    const fields = Object.fromEntries((up.fields as { key: string; value: string }[]).map((f) => [f.key, f.value]));
    for (const [k, v] of Object.entries(body.fields)) if (k in fields) fields[k] = v;
    // Only masked identifiers are ever persisted (SPEC 7A.6).
    for (const k of Object.keys(fields)) if (/last4$/i.test(k)) fields[k] = fields[k]!.slice(-4);
    await repo.saveConfirmedDocument(deps.db, {
      familyId: up.familyId,
      docType: up.docTypeGuess,
      uploadId: up.id,
      extracted: fields,
      confidence: 1,
      source: up.source,
      confirmedBy: p.userId,
    });
    await repo.setUploadStatus(deps.db, up.id, 'CONFIRMED');
    res.json({ uploadId: up.id, status: 'CONFIRMED', docType: up.docTypeGuess, requestId: req.requestId });
  });

  router.post('/agent/documents/:uploadId/reject', async (req, res) => {
    const p = principalOf(req);
    const up = await repo.getUpload(deps.db, String(req.params.uploadId), p.familyIds);
    if (!up) throw new HttpError(404, 'not-found', 'Upload not found');
    await repo.setUploadStatus(deps.db, up.id, 'REJECTED');
    res.json({ uploadId: up.id, status: 'REJECTED' });
  });

  router.get('/agent/documents', async (req, res) => {
    const p = principalOf(req);
    const familyId = familyFor(p, typeof req.query.familyId === 'string' ? req.query.familyId : undefined);
    const docs = await repo.listFamilyDocuments(deps.db, familyId, p.familyIds);
    res.json({ familyId, documents: docs });
  });

  // --- field worker (SPEC 7C): deterministic, no LLM ---
  async function familySummary(p: Principal, familyId: string, lang: Lang) {
    const today = todayIST();
    const tools = makeTools({ db: deps.db, allowedFamilyIds: p.familyIds, familyId, userId: p.userId, today });
    const [family] = await repo.listFamilies(deps.db, [familyId]);
    const renewals = await tools.getRenewalStatus();
    const incident = await tools.openIncident();
    let claim = null;
    if (incident) {
      const policy = await tools.getPolicyDetails(incident.policyId);
      const items = await tools.checkAvailableDocuments(incident.policyId, incident.incidentType as (typeof INCIDENT_TYPES)[number]);
      const readiness = calculateClaimReadiness(items);
      const deadline = tools.claimDeadline(incident.occurredOn, policy.claimIntimationDays);
      claim = {
        incidentType: incident.incidentType,
        incidentLabel: t(lang, `incident.${incident.incidentType}`),
        occurredOn: incident.occurredOn,
        occurredOnLabel: formatDate(lang, incident.occurredOn),
        policy: { code: policy.code, name: pick(policy.names, lang), insurer: policy.insurer, validTillLabel: formatDate(lang, policy.validTill), sumInsuredLabel: formatMoney(policy.sumInsuredPaise) },
        items: items.map((i) => ({ docType: i.docType, label: pick(i.label, lang), status: i.status, statusLabel: t(lang, `doc.${i.status}`) })),
        readiness: { done: readiness.done, total: readiness.total, percent: readiness.percent },
        missing: items.filter((i) => i.status !== 'AVAILABLE').map((i) => pick(i.label, lang)),
        deadline: { ...deadline, dueOnLabel: formatDate(lang, deadline.dueOn) },
      };
    }
    const flags: string[] = [];
    if (claim && claim.deadline.daysLeft <= 3) flags.push('DEADLINE_NEAR');
    if (renewals.some((r) => r.state === 'DUE_SOON' || r.state === 'EXPIRED')) flags.push('RENEWAL_DUE');
    if (claim) flags.push('CLAIM_IN_PROGRESS');
    if (claim && claim.readiness.percent < 100) flags.push('DOCS_MISSING');
    return {
      family,
      flags,
      claim,
      renewals: renewals.map((r) => ({ code: r.policy.code, name: pick(r.policy.names, lang), validTillLabel: formatDate(lang, r.policy.validTill), daysLeft: r.daysLeft, state: r.state })),
    };
  }

  const urgency = (f: string[]) => (f.includes('DEADLINE_NEAR') ? 0 : f.includes('RENEWAL_DUE') ? 1 : f.includes('DOCS_MISSING') ? 2 : 3);

  router.get('/field/families', async (req, res) => {
    const p = principalOf(req);
    if (p.role !== 'FIELD_WORKER') throw new HttpError(404, 'not-found', 'Not found');
    const lang = Lang.catch('en').parse(req.query.lang);
    const rows = await Promise.all(p.familyIds.map((id) => familySummary(p, id, lang)));
    rows.sort((a, b) => urgency(a.flags) - urgency(b.flags));
    res.json({ families: rows });
  });

  router.get('/field/families/:familyId/claim-packet', async (req, res) => {
    const p = principalOf(req);
    if (p.role !== 'FIELD_WORKER') throw new HttpError(404, 'not-found', 'Not found');
    const familyId = familyFor(p, String(req.params.familyId));
    const lang = Lang.catch('en').parse(req.query.lang);
    res.json({ ...(await familySummary(p, familyId, lang)), preparedBy: p.name, generatedOn: formatDate(lang, todayIST()) });
  });

  // RFC 9457 problem+json, no stack traces.
  router.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    let status = 500;
    let type = 'internal-error';
    let detail = 'Something went wrong';
    if (err instanceof HttpError) [status, type, detail] = [err.status, err.type, err.message];
    else if (err instanceof z.ZodError) [status, type, detail] = [400, 'invalid-input', err.issues.map((i) => i.message).join('; ')];
    else if (err instanceof multer.MulterError) [status, type, detail] = [413, 'file-too-large', err.message];
    else if ((err as { status?: number }).status === 415) [status, type, detail] = [415, 'unsupported-file', (err as Error).message];
    else console.error('[agent] unhandled', (err as Error)?.message);
    res.status(status).type('application/problem+json').json({ type, title: detail, status, requestId: req.requestId });
  });

  return router;
}
