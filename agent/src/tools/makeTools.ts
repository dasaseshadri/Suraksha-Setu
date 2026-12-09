// Tool factory (SPEC 5). Identity is captured here from the authenticated principal and never taken from the LLM.
import { createHash, randomUUID } from 'node:crypto';
import * as repo from '../data/repo.js';
import { POLICY_TYPES_FOR_INCIDENT, type IncidentType } from '../domain.js';
import { calculateClaimReadiness, claimDeadline, renewalStatus, type ChecklistItem, type DocStatus } from './pure.js';

export class ToolError extends Error {
  constructor(
    public code: 'NOT_FOUND' | 'INVALID_INPUT' | 'UPSTREAM_UNAVAILABLE',
    message: string,
  ) {
    super(message);
  }
}

export type ToolContext = { db: repo.Db; allowedFamilyIds: string[]; familyId: string; userId: string; today: string };

export function makeTools(ctx: ToolContext) {
  if (!ctx.allowedFamilyIds.includes(ctx.familyId)) throw new ToolError('NOT_FOUND', 'family not found');
  const scope = ctx.allowedFamilyIds;

  async function getPolicyDetails(policyId: string) {
    const policy = await repo.getPolicy(ctx.db, policyId, scope);
    if (!policy || policy.familyId !== ctx.familyId) throw new ToolError('NOT_FOUND', 'policy not found');
    return policy;
  }

  async function getClaimRequirements(policyId: string, incidentType: IncidentType) {
    const policy = await getPolicyDetails(policyId);
    return repo.getRequirements(ctx.db, policy.type, incidentType);
  }

  async function checkAvailableDocuments(policyId: string, incidentType: IncidentType) {
    const [requirements, docs] = await Promise.all([
      getClaimRequirements(policyId, incidentType),
      repo.listFamilyDocuments(ctx.db, ctx.familyId, scope),
    ]);
    const byType = new Map(docs.map((d) => [d.docType, d]));
    return requirements.map((r) => {
      const doc = byType.get(r.docType);
      let status: DocStatus = doc?.status === 'AVAILABLE' ? 'AVAILABLE' : 'MISSING';
      if (doc?.expiresOn && doc.expiresOn < ctx.today) status = 'EXPIRED';
      return { docType: r.docType, mandatory: r.mandatory, label: r.label, status };
    });
  }

  return {
    getFamilyPolicies: () => repo.listPolicies(ctx.db, ctx.familyId, scope),
    getPolicyDetails,
    getClaimRequirements,
    checkAvailableDocuments,
    calculateClaimReadiness: (items: ChecklistItem[]) => calculateClaimReadiness(items),
    claimDeadline: (occurredOn: string, days: number) => claimDeadline(occurredOn, days, ctx.today),

    async getRenewalStatus() {
      const policies = await repo.listPolicies(ctx.db, ctx.familyId, scope);
      return policies.map((p) => ({ policy: p, ...renewalStatus(p.validTill, ctx.today) }));
    },

    policiesForIncident: async (incidentType: IncidentType) => {
      const types = POLICY_TYPES_FOR_INCIDENT[incidentType];
      const policies = await repo.listPolicies(ctx.db, ctx.familyId, scope);
      return policies.filter((p) => p.status === 'ACTIVE' && types.includes(p.type));
    },

    openIncident: () => repo.latestIncident(ctx.db, ctx.familyId, scope),

    /** The only chat write tool: idempotent per family, policy, incident type and day (SPEC 5). */
    async recordIncident(input: { policyId: string; incidentType: IncidentType; occurredOn?: string; summary?: string }) {
      await getPolicyDetails(input.policyId);
      const occurredOn = input.occurredOn ?? ctx.today;
      const key = createHash('sha256')
        .update([ctx.familyId, input.policyId, input.incidentType, ctx.today].join('|'))
        .digest('hex');
      const incident = await repo.insertIncident(ctx.db, {
        id: `INC-${randomUUID().slice(0, 8)}`,
        familyId: ctx.familyId,
        policyId: input.policyId,
        incidentType: input.incidentType,
        occurredOn,
        summary: input.summary ?? null,
        reportedBy: ctx.userId,
        idempotencyKey: key,
      });
      return { incidentId: incident.id, created: incident.created, occurredOn: incident.occurredOn };
    },

    saveClaimDraft: (incidentId: string, done: number, total: number) => repo.upsertClaimDraft(ctx.db, incidentId, done, total),
  };
}

export type Tools = ReturnType<typeof makeTools>;
