// Graph nodes (SPEC 4.3). Code decides which tools run; the LLM only classifies and writes an optional opening.
import type { LangGraphRunnableConfig } from '@langchain/langgraph';
import * as repo from '../data/repo.js';
import type { IncidentType } from '../domain.js';
import { classifyWithLlm, writeOpening } from '../llm/model.js';
import { classifyByRules, detectScript } from '../llm/rules.js';
import { makeTools } from '../tools/makeTools.js';
import type { GraphDeps, State } from './state.js';

const depsOf = (config: LangGraphRunnableConfig) => config.configurable?.deps as GraphDeps;

function toolsFor(state: State, config: LangGraphRunnableConfig) {
  const d = depsOf(config);
  return makeTools({
    db: d.db,
    allowedFamilyIds: state.principal.familyIds,
    familyId: state.activeFamilyId!,
    userId: state.principal.userId,
    today: d.today,
  });
}

/** Any thrown error becomes a degraded, localized answer instead of a crash (SPEC 4.5). */
function safe(name: string, fn: (s: State, c: LangGraphRunnableConfig) => Promise<Partial<State>>) {
  return async (state: State, config: LangGraphRunnableConfig): Promise<Partial<State>> => {
    if (state.errors.length) return {};
    try {
      return await fn(state, config);
    } catch (err) {
      depsOf(config)?.cfg && console.error(`[agent] node ${name} failed:`, (err as Error).message);
      return { errors: [...state.errors, name], route: 'respond' };
    }
  };
}

export async function detectLanguage(state: State): Promise<Partial<State>> {
  return { language: state.uiLanguage ?? detectScript(state.text) ?? state.principal.preferredLanguage ?? 'en' };
}

export async function classifyIntent(state: State, config: LangGraphRunnableConfig): Promise<Partial<State>> {
  if (state.event?.type === 'document_confirmed') {
    return { intent: 'CLAIM_CHECKLIST', classifiedBy: 'event' };
  }
  const answersPending = /\bPOL\d{3,}\b/i.test(state.text) || /\bF\d+\b/.test(state.text);
  if (state.pending && answersPending) {
    return { intent: state.pending.intent, incidentType: state.pending.incidentType, classifiedBy: 'pending' };
  }
  const { llm } = depsOf(config);
  if (llm) {
    try {
      const c = await classifyWithLlm(llm, state.text);
      if (c.confidence >= 0.5) {
        const latin = !state.uiLanguage && !detectScript(state.text);
        return {
          intent: c.intent,
          incidentType: c.incidentType,
          classifiedBy: 'llm',
          ...(latin ? { language: c.language } : {}),
        };
      }
    } catch (err) {
      console.warn('[agent] LLM classification failed, using rules:', (err as Error).message);
    }
  }
  const r = classifyByRules(state.text);
  return { intent: r.intent, incidentType: r.incidentType, classifiedBy: 'rules' };
}

const NO_POLICY_NEEDED = ['MY_POLICIES', 'RENEWAL_STATUS', 'SMALLTALK', 'OUT_OF_SCOPE'];

export const resolveContext = safe('resolve_context', async (state, config) => {
  const p = state.principal;
  const d = depsOf(config);
  if (state.intent === 'SMALLTALK' || state.intent === 'OUT_OF_SCOPE') return { route: 'respond', pending: null };

  let familyId: string | null = null;
  const familyHint = /\bF\d+\b/.exec(state.text)?.[0];
  if (p.role === 'BENEFICIARY') familyId = p.familyIds[0] ?? null;
  else if (state.requestedFamilyId && p.familyIds.includes(state.requestedFamilyId)) familyId = state.requestedFamilyId;
  else if (familyHint && p.familyIds.includes(familyHint)) familyId = familyHint;
  else if (p.familyIds.length === 1) familyId = p.familyIds[0]!;
  else if (state.activeFamilyId && p.familyIds.includes(state.activeFamilyId)) familyId = state.activeFamilyId;

  if (!familyId) {
    const families = await repo.listFamilies(d.db, p.familyIds);
    const options = families.map((f) => ({ id: f.id, label: `${f.headName}, ${f.village}` }));
    return {
      route: 'respond',
      special: 'chooseFamily',
      needsInput: { kind: 'choose_family', options },
      pending: { intent: state.intent!, incidentType: state.incidentType },
    };
  }
  const tools = makeTools({ db: d.db, allowedFamilyIds: p.familyIds, familyId, userId: p.userId, today: d.today });
  const base = { activeFamilyId: familyId };

  if (state.intent === 'MY_POLICIES') return { ...base, route: 'policy', pending: null };
  if (state.intent === 'RENEWAL_STATUS') return { ...base, route: 'renewal', pending: null };
  if (NO_POLICY_NEEDED.includes(state.intent ?? '')) return { ...base, route: 'respond', pending: null };

  const policies = await tools.getFamilyPolicies();
  const hint = /\bPOL\d{3,}\b/i.exec(state.text)?.[0]?.toUpperCase();
  const byHint = hint ? policies.find((x) => x.code === hint) : undefined;
  const choose = (candidates: typeof policies) => ({
    ...base,
    route: 'respond' as const,
    special: 'choosePolicy' as const,
    needsInput: {
      kind: 'choose_policy' as const,
      options: candidates.map((x) => ({ id: x.code, label: `${x.names.en} (${x.code})` })),
    },
    pending: { intent: state.intent!, incidentType: state.incidentType },
  });

  if (state.intent === 'POLICY_DETAIL' || state.intent === 'COVERAGE_QA') {
    const byType = state.incidentType ? await tools.policiesForIncident(state.incidentType) : [];
    const chosen = byHint ?? (byType.length === 1 ? byType[0] : undefined) ?? (policies.length === 1 ? policies[0] : undefined);
    if (!chosen) return policies.length ? choose(policies) : { ...base, route: 'respond', special: 'noPolicies' };
    return { ...base, route: 'policy', selectedPolicyId: chosen.id, pending: null };
  }

  // Claim intents: REPORT_INCIDENT, CLAIM_CHECKLIST, DOCUMENT_STATUS, UPLOAD_DOCUMENT.
  let incidentType: IncidentType | null = state.incidentType;
  let openIncident: { id: string; occurredOn: string } | null = null;
  let selected = byHint;
  if (state.intent !== 'REPORT_INCIDENT' && (!incidentType || incidentType === 'OTHER')) {
    const open = await tools.openIncident();
    if (open) {
      incidentType = open.incidentType as IncidentType;
      openIncident = { id: open.id, occurredOn: open.occurredOn };
      selected = selected ?? policies.find((x) => x.id === open.policyId);
    }
  }
  if (!incidentType || incidentType === 'OTHER') {
    return { ...base, route: 'respond', special: 'askIncident', pending: { intent: state.intent!, incidentType: null } };
  }
  if (!selected) {
    const candidates = await tools.policiesForIncident(incidentType);
    if (candidates.length === 0) return { ...base, incidentType, route: 'respond', special: 'noPolicyForIncident', pending: null };
    if (candidates.length > 1) return { ...choose(candidates), incidentType };
    selected = candidates[0];
  }
  return {
    ...base,
    incidentType,
    selectedPolicyId: selected!.id,
    route: 'claims',
    pending: null,
    results: { ...state.results, openIncident },
  };
});

export const policyNode = safe('policy', async (state, config) => {
  const tools = toolsFor(state, config);
  const policies = await tools.getFamilyPolicies();
  const policy = state.selectedPolicyId ? await tools.getPolicyDetails(state.selectedPolicyId) : undefined;
  return { results: { ...state.results, policies, policy } };
});

export const claimsNode = safe('claims', async (state, config) => {
  const tools = toolsFor(state, config);
  const policy = await tools.getPolicyDetails(state.selectedPolicyId!);
  const d = depsOf(config);
  const documentLabel = state.event ? await repo.getRequirementLabel(d.db, state.event.docType) : null;
  return { results: { ...state.results, policy, documentLabel } };
});

export const documentsNode = safe('documents', async (state, config) => {
  const tools = toolsFor(state, config);
  const checklist = await tools.checkAvailableDocuments(state.selectedPolicyId!, state.incidentType!);
  return { results: { ...state.results, checklist } };
});

export const computeReadiness = safe('compute_readiness', async (state, config) => {
  const tools = toolsFor(state, config);
  const readiness = tools.calculateClaimReadiness(state.results.checklist ?? []);
  const policy = state.results.policy!;
  const occurredOn =
    state.results.openIncident?.occurredOn ?? (state.intent === 'REPORT_INCIDENT' ? depsOf(config).today : null);
  const deadline = occurredOn ? tools.claimDeadline(occurredOn, policy.claimIntimationDays) : undefined;
  return { results: { ...state.results, readiness, deadline } };
});

export const recordIncident = safe('record_incident', async (state, config) => {
  const tools = toolsFor(state, config);
  const res = await tools.recordIncident({
    policyId: state.selectedPolicyId!,
    incidentType: state.incidentType!,
    summary: state.text.slice(0, 500),
  });
  const r = state.results.readiness!;
  await tools.saveClaimDraft(res.incidentId, r.done, r.total);
  const deadline = tools.claimDeadline(res.occurredOn, state.results.policy!.claimIntimationDays);
  return { results: { ...state.results, deadline, incident: { incidentId: res.incidentId, created: res.created } } };
});

export const renewalNode = safe('renewal', async (state, config) => {
  const renewals = await toolsFor(state, config).getRenewalStatus();
  return { results: { ...state.results, renewals } };
});

export async function respond(state: State, config: LangGraphRunnableConfig): Promise<Partial<State>> {
  const { llm } = depsOf(config);
  if (!llm || state.intent !== 'REPORT_INCIDENT' || state.errors.length || state.special) return {};
  try {
    return { opening: await writeOpening(llm, state.language, state.text) };
  } catch {
    return {};
  }
}
