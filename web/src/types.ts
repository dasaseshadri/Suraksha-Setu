// Mirrors agent/src/graph/payload.ts and router responses (no codegen on Day 1).
export type Lang = 'en' | 'te' | 'hi' | 'ur';

export type PolicyCard = {
  type: 'policy';
  policyId: string;
  code: string;
  name: string;
  insurer: string;
  policyType: string;
  status: 'ACTIVE' | 'EXPIRED';
  statusLabel: string;
  validTillLabel: string;
  sumInsuredLabel: string;
};
export type ChecklistItem = { docType: string; label: string; mandatory: boolean; status: 'AVAILABLE' | 'MISSING' | 'EXPIRED'; statusLabel: string };
export type Readiness = { done: number; total: number; percent: number };
export type ChecklistCard = { type: 'checklist'; incidentType: string | null; items: ChecklistItem[]; readiness: Readiness };
export type DeadlineCard = { type: 'deadline'; dueOn: string; dueOnLabel: string; daysLeft: number };
export type CoverageCard = { type: 'coverage'; policyId: string; covered: string[]; notCovered: string[] };
export type RenewalCard = {
  type: 'renewal';
  items: { policyId: string; code: string; name: string; validTillLabel: string; daysLeft: number; state: 'OK' | 'DUE_SOON' | 'EXPIRED' }[];
};
export type Card = PolicyCard | ChecklistCard | DeadlineCard | CoverageCard | RenewalCard;

export type NeedsInput = {
  kind: 'choose_policy' | 'choose_family' | 'upload_document';
  options?: { id: string; label: string }[];
  docType?: string;
  label?: string;
} | null;

export type ChatPayload = {
  threadId: string;
  language: Lang;
  intent: string | null;
  incidentType: string | null;
  answer: string;
  cards: Card[];
  readiness: Readiness | null;
  nextAction: { code: string; text: string } | null;
  needsInput: NeedsInput;
  incident: { incidentId: string; created: boolean } | null;
  speech: { lang: string; text: string; segments: { id: string; text: string }[] };
  requestId: string;
};

export type Me = {
  userId: string;
  name: string;
  role: 'BENEFICIARY' | 'FIELD_WORKER';
  preferredLanguage: Lang;
  families: { id: string; headName: string; village: string; district: string }[];
};

export type Review = {
  uploadId: string;
  status: 'QUALITY_REJECTED' | 'NEEDS_REVIEW';
  source: 'camera' | 'file' | 'demo-cache';
  docType: string | null;
  requirementLabel: string | null;
  quality: { ok: boolean; tip: string | null };
  fields: { key: string; value: string; confidence: number }[];
  checks: { code: string; status: 'pass' | 'warn' | 'fail' }[];
  blocking: boolean;
};

export type FamilySummary = {
  family: { id: string; headName: string; village: string; district: string };
  flags: string[];
  claim: null | {
    incidentLabel: string;
    occurredOnLabel: string;
    policy: { code: string; name: string; insurer: string; validTillLabel: string; sumInsuredLabel: string };
    items: { docType: string; label: string; status: string; statusLabel: string }[];
    readiness: Readiness;
    missing: string[];
    deadline: { dueOn: string; dueOnLabel: string; daysLeft: number };
  };
  renewals: { code: string; name: string; validTillLabel: string; daysLeft: number; state: string }[];
};
