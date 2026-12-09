import type { BaseMessage } from '@langchain/core/messages';
import { Annotation, messagesStateReducer } from '@langchain/langgraph';
import type pg from 'pg';
import type { Config } from '../config.js';
import type { PolicyRow } from '../data/repo.js';
import type { I18nText, IncidentType, Intent, Lang, Principal } from '../domain.js';
import type { Llm } from '../llm/model.js';
import type { DocStatus, Readiness, RenewalState } from '../tools/pure.js';

export type ChatEvent = { type: 'document_confirmed'; docType: string } | null;
export type NeedsInput = {
  kind: 'choose_policy' | 'choose_family' | 'upload_document';
  options?: { id: string; label: string }[];
  docType?: string;
  label?: string;
} | null;
export type Special =
  | 'toolError'
  | 'noPolicies'
  | 'noPolicyForIncident'
  | 'askIncident'
  | 'choosePolicy'
  | 'chooseFamily'
  | null;
export type Route = 'policy' | 'claims' | 'renewal' | 'respond';

export type ChecklistEntry = { docType: string; mandatory: boolean; label: I18nText; status: DocStatus };
export type Results = {
  policies?: PolicyRow[];
  policy?: PolicyRow;
  checklist?: ChecklistEntry[];
  readiness?: Readiness;
  deadline?: { dueOn: string; daysLeft: number };
  openIncident?: { id: string; occurredOn: string } | null;
  incident?: { incidentId: string; created: boolean };
  renewals?: { policy: PolicyRow; daysLeft: number; state: RenewalState; bucket: 30 | 15 | 7 | null }[];
  familyOptions?: { id: string; label: string }[];
  documentLabel?: I18nText | null;
};

export type GraphDeps = { db: pg.Pool; cfg: Config; llm: Llm; today: string };

const last = <T>(initial: T) => Annotation<T>({ reducer: (_: T, next: T) => next, default: () => initial });

export const AgentState = Annotation.Root({
  messages: Annotation<BaseMessage[]>({ reducer: messagesStateReducer, default: () => [] }),
  principal: Annotation<Principal>(),
  text: last(''),
  uiLanguage: last<Lang | null>(null),
  channel: last<'text' | 'voice'>('text'),
  event: last<ChatEvent>(null),
  requestedFamilyId: last<string | null>(null),
  language: last<Lang>('en'),
  intent: last<Intent | null>(null),
  incidentType: last<IncidentType | null>(null),
  classifiedBy: last<'llm' | 'rules' | 'event' | 'pending'>('rules'),
  activeFamilyId: last<string | null>(null),
  selectedPolicyId: last<string | null>(null),
  route: last<Route>('respond'),
  special: last<Special>(null),
  needsInput: last<NeedsInput>(null),
  pending: last<{ intent: Intent; incidentType: IncidentType | null } | null>(null),
  results: last<Results>({}),
  errors: last<string[]>([]),
  opening: last<string | null>(null),
});

export type State = typeof AgentState.State;

/** Fields reset at the start of every turn; activeFamilyId and pending carry over on purpose. */
export const TURN_RESET = {
  intent: null,
  incidentType: null,
  selectedPolicyId: null,
  route: 'respond',
  special: null,
  needsInput: null,
  results: {},
  errors: [],
  opening: null,
} satisfies Partial<State>;
