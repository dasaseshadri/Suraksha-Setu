// Builds the final answer, cards and speech from tool results only (SPEC 4.6, 7B).
// Every fact goes through a placeholder; the only LLM text is an optional opening already checked by isSafeOpening.
import { pick, type Lang } from '../domain.js';
import {
  fill,
  formatDate,
  formatMoney,
  joinList,
  SPEECH_LANG,
  spellCode,
  spokenMoney,
  spokenPercent,
  t,
} from '../i18n/index.js';
import type { State } from './state.js';

type Fact = { d: string; s: string };

export type FinalPayload = ReturnType<typeof buildPayload>;

const CLAIM_INTENTS = ['REPORT_INCIDENT', 'CLAIM_CHECKLIST', 'DOCUMENT_STATUS', 'UPLOAD_DOCUMENT'];

export function buildPayload(state: State, threadId: string, maxSpeechChars: number) {
  const L: Lang = state.language;
  const r = state.results;
  const facts: Record<string, Fact> = {};
  const set = (key: string, d: string, s = d) => (facts[key] = { d, s });

  if (state.incidentType) set('incident.name', t(L, `incident.${state.incidentType}`));
  if (r.policy) {
    set('policy.name', pick(r.policy.names, L));
    set('policy.code', r.policy.code, spellCode(r.policy.code));
    set('policy.status', t(L, `status.${r.policy.status}`));
    set('policy.validTill', formatDate(L, r.policy.validTill));
    set('policy.sumInsured', formatMoney(r.policy.sumInsuredPaise), spokenMoney(L, r.policy.sumInsuredPaise));
  }
  const checklist = r.checklist ?? [];
  const missingLabels = checklist.filter((c) => c.mandatory && c.status !== 'AVAILABLE').map((c) => pick(c.label, L));
  if (r.readiness) {
    set('readiness.done', String(r.readiness.done));
    set('readiness.total', String(r.readiness.total));
    set('readiness.percent', `${r.readiness.percent}%`, spokenPercent(L, r.readiness.percent));
    set('missing.list', joinList(L, missingLabels));
    if (missingLabels[0]) set('missing.first', missingLabels[0]);
  }
  if (r.deadline) {
    set('deadline.dueOn', formatDate(L, r.deadline.dueOn));
    set('deadline.daysLeft', String(r.deadline.daysLeft));
  }
  if (r.policies) set('policies.count', String(r.policies.length));
  const due = (r.renewals ?? []).filter((x) => x.state === 'DUE_SOON').sort((a, b) => a.daysLeft - b.daysLeft)[0];
  if (due) {
    set('renewal.name', pick(due.policy.names, L));
    set('renewal.validTill', formatDate(L, due.policy.validTill));
    set('renewal.daysLeft', String(due.daysLeft));
  }
  if (r.documentLabel) set('document.label', pick(r.documentLabel, L));

  // Next best action (codes are data; wording comes from i18n).
  let nextCode: string | null = null;
  if (CLAIM_INTENTS.includes(state.intent ?? '') && r.readiness) {
    nextCode = r.readiness.total === 0 ? 'NO_REQUIREMENTS' : r.readiness.missing.length ? 'COLLECT_MISSING_DOCS' : 'READY_TO_SUBMIT';
  } else if (state.intent === 'RENEWAL_STATUS' && due) {
    nextCode = 'RENEW_SOON';
  }
  const render = (key: string, mode: 'd' | 's') =>
    fill(t(L, key), Object.fromEntries(Object.entries(facts).map(([k, v]) => [k, v[mode]])));
  let nextAction: { code: string; text: string } | null = null;
  if (nextCode) {
    const d = render(`next.${nextCode}`, 'd');
    const s = render(`next.${nextCode}`, 's');
    if (d && s) {
      set('nextAction.text', d, s);
      nextAction = { code: nextCode, text: d };
    }
  }

  // Which sentences make up the answer.
  const parts: string[] = [];
  let useOpening = false;
  if (state.errors.length) parts.push('reply.toolError');
  else if (state.special) parts.push(`reply.${state.special}`);
  else {
    switch (state.intent) {
      case 'REPORT_INCIDENT':
        useOpening = Boolean(state.opening);
        if (!useOpening) parts.push('opening.incident');
        parts.push('reply.incident');
        if (r.deadline) parts.push(r.deadline.daysLeft >= 0 ? 'reply.deadline' : 'reply.deadlinePassed');
        break;
      case 'CLAIM_CHECKLIST':
        parts.push(state.event ? 'reply.documentConfirmed' : 'reply.checklist');
        if (r.deadline && !state.event) parts.push(r.deadline.daysLeft >= 0 ? 'reply.deadline' : 'reply.deadlinePassed');
        break;
      case 'DOCUMENT_STATUS':
        parts.push('reply.docStatus');
        break;
      case 'UPLOAD_DOCUMENT':
        parts.push(missingLabels.length ? 'reply.uploadPrompt' : 'reply.uploadAllDone');
        break;
      case 'MY_POLICIES':
        parts.push(r.policies?.length ? 'reply.policies' : 'reply.noPolicies');
        break;
      case 'POLICY_DETAIL':
        parts.push('reply.policyDetail');
        break;
      case 'COVERAGE_QA':
        parts.push('reply.coverage');
        break;
      case 'RENEWAL_STATUS':
        parts.push(due ? 'reply.renewalDue' : 'reply.renewal');
        break;
      case 'SMALLTALK':
        parts.push('reply.smalltalk');
        break;
      default:
        parts.push('reply.outOfScope');
    }
    if (nextAction && state.intent !== 'UPLOAD_DOCUMENT') parts.push('nextAction.text');
  }

  const sentence = (key: string, mode: 'd' | 's') =>
    key === 'nextAction.text' ? facts['nextAction.text']![mode] : render(key, mode);
  const shown = parts.map((k) => sentence(k, 'd'));
  const spoken = parts.map((k) => sentence(k, 's'));
  const failed = shown.some((x) => x === null) || spoken.some((x) => x === null);
  const opening = useOpening && state.opening ? [state.opening] : [];
  const answer = failed ? t(L, 'reply.toolError') : [...opening, ...shown].join(' ');
  const speechText = failed ? answer : [...opening, ...spoken].join(' ').replace(/[()]/g, '');

  // Structured cards: the UI renders these, never parses prose.
  const cards: Record<string, unknown>[] = [];
  const policyCard = (p: NonNullable<typeof r.policy>) => ({
    type: 'policy',
    policyId: p.id,
    code: p.code,
    name: pick(p.names, L),
    insurer: p.insurer,
    policyType: p.type,
    status: p.status,
    statusLabel: t(L, `status.${p.status}`),
    validTill: p.validTill,
    validTillLabel: formatDate(L, p.validTill),
    sumInsuredLabel: formatMoney(p.sumInsuredPaise),
  });
  if (!state.errors.length && !state.special) {
    if (state.intent === 'MY_POLICIES') (r.policies ?? []).forEach((p) => cards.push(policyCard(p)));
    else if (r.policy) cards.push(policyCard(r.policy));
    if (state.intent === 'COVERAGE_QA' && r.policy) {
      cards.push({
        type: 'coverage',
        policyId: r.policy.id,
        covered: r.policy.coverage.map((c) => pick(c, L)),
        notCovered: r.policy.exclusions.map((c) => pick(c, L)),
      });
    }
    if (checklist.length && r.readiness) {
      cards.push({
        type: 'checklist',
        incidentType: state.incidentType,
        items: checklist.map((c) => ({
          docType: c.docType,
          label: pick(c.label, L),
          mandatory: c.mandatory,
          status: c.status,
          statusLabel: t(L, `doc.${c.status}`),
        })),
        readiness: { done: r.readiness.done, total: r.readiness.total, percent: r.readiness.percent },
      });
    }
    if (r.deadline) {
      cards.push({ type: 'deadline', dueOn: r.deadline.dueOn, dueOnLabel: formatDate(L, r.deadline.dueOn), daysLeft: r.deadline.daysLeft });
    }
    if (r.renewals) {
      cards.push({
        type: 'renewal',
        items: r.renewals.map((x) => ({
          policyId: x.policy.id,
          code: x.policy.code,
          name: pick(x.policy.names, L),
          validTill: x.policy.validTill,
          validTillLabel: formatDate(L, x.policy.validTill),
          daysLeft: x.daysLeft,
          state: x.state,
          bucket: x.bucket,
        })),
      });
    }
  }

  let needsInput = state.needsInput;
  if (state.intent === 'UPLOAD_DOCUMENT' && !state.special && !state.errors.length) {
    const first = checklist.find((c) => c.mandatory && c.status !== 'AVAILABLE');
    if (first) needsInput = { kind: 'upload_document', docType: first.docType, label: pick(first.label, L) };
  }

  const segments = [{ id: 'answer', text: speechText }];
  for (const c of checklist) {
    segments.push({
      id: `checklist:${c.docType}`,
      text: fill(t(L, 'listen.checklistItem'), { label: pick(c.label, L), status: t(L, `doc.${c.status}`) }) ?? '',
    });
  }

  return {
    threadId,
    language: L,
    intent: state.intent,
    incidentType: state.incidentType,
    answer,
    cards,
    readiness: r.readiness ? { done: r.readiness.done, total: r.readiness.total, percent: r.readiness.percent } : null,
    nextAction,
    needsInput,
    sources: [] as string[],
    incident: r.incident ?? null,
    classifiedBy: state.classifiedBy,
    speech: {
      lang: SPEECH_LANG[L],
      text: speechText.slice(0, maxSpeechChars * 2),
      segments: segments.map((s) => ({ ...s, text: s.text.slice(0, maxSpeechChars) })),
    },
    allowedNumbers: [...new Set(Object.values(facts).flatMap((f) => numbersIn(f.d)))],
  };
}

export function numbersIn(text: string): string[] {
  return text.replace(/(\d),(?=\d)/g, '$1').match(/\d+/g) ?? [];
}
