// Volunteer API client: same-origin fetch (the Vite proxy forwards /api to the backend), cookie session, typed results.
export type ReasonCode = 'deadline_running' | 'lapsed' | 'renewal_due' | 'visit_task' | 'unreviewed';
export interface Reason { code: ReasonCode; count: number }
export interface Me { id: number; name: string }
export interface VolunteerChoice { id: number; name: string; families: number }
export interface FamilySummary {
  id: number; name: string; village: string; language: string; policies: number; policy_types: string[]; next_renewal: string | null;
  reasons: Reason[]; needs_action: boolean;
}
export interface Totals { beneficiaries: number; needing_action: number; lapsed_policies: number; renewals_due: number }
export interface FamiliesPage {
  totals: Totals; facets: { villages: string[]; languages: string[]; policy_types: string[] };
  matching: number; limit: number; offset: number; families: FamilySummary[];
}
export type ReasonFilter = 'needs_action' | 'none' | ReasonCode;
export type SortKey = 'priority' | 'name' | 'village' | 'policies' | 'next_renewal';
export interface Filters {
  q: string; reason: ReasonFilter | ''; village: string; language: string; policy_type: string;
  sort: SortKey; descending: boolean; page: number;
}
export const PAGE_SIZE = 25;
export const DEFAULT_FILTERS: Filters = { q: '', reason: '', village: '', language: '', policy_type: '', sort: 'priority', descending: false, page: 0 };

export type Relation = 'self' | 'spouse' | 'child' | 'parent' | 'other';
export interface Member { id: number; name: string; relation: Relation; birth_year: number | null }
export type PolicyStatus = 'lapsed' | 'renewal_due' | 'active';
export interface Policy {
  id: number; policy_number: string; name: string; type: string; scheme_code: string | null; provider: string;
  sum_insured_rupees: number; premium_rupees: number | null; starts_on: string; renewal_date: string; status: PolicyStatus;
  insured_member_id: number | null; nominee_member_id: number | null;
  coverage_summary: string; exclusions_summary: string; source_reference: string;
  review_status: 'reviewed' | 'unreviewed'; verified_by: string | null; verified_at: string | null; entered_by_name: string;
}
export interface Doc { id: number; policy_id: number; document_type: string; filename: string; stored: boolean; mime_type: string | null; size_bytes: number | null; created_at: string }
export type TaskStatus = 'open' | 'in_progress' | 'completed';
export interface Task { id: number; title: string; status: TaskStatus; due_on: string }
export interface Claim { id: number; policy_id: number; incident_type: string; incident_date: string; deadline_at: string | null; status: string }
export interface FamilyDetail {
  id: number; name: string; village: string; language: string; reasons: Reason[];
  members: Member[]; policies: Policy[]; documents: Doc[]; tasks: Task[]; claims: Claim[]; consent: { given_at: string; language: string } | null;
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code; }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try { res = await fetch(path, { credentials: 'same-origin', ...init }); }
  catch { throw new ApiError(0, 'network'); }
  if (!res.ok) {
    const body: unknown = await res.json().catch(() => null);
    const detail = body && typeof body === 'object' ? (body as { detail?: unknown }).detail : undefined;
    throw new ApiError(res.status, typeof detail === 'string' ? detail : res.status === 422 ? 'invalid_values' : 'error');
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const fam = (id: number) => `/api/families/${id}`;

export const api = {
  me: (): Promise<Me | null> => request<Me>('/api/auth/me').catch(e => { if (e instanceof ApiError && e.status === 401) return null; throw e; }),
  volunteers: () => request<VolunteerChoice[]>('/api/auth/volunteers'),
  login: (volunteerId: number) => request<Me>('/api/auth/login', json('POST', { volunteer_id: volunteerId })),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
  families: (f: Filters) => {
    const p = new URLSearchParams({ sort: f.sort, descending: String(f.descending), limit: String(PAGE_SIZE), offset: String(f.page * PAGE_SIZE) });
    for (const k of ['q', 'reason', 'village', 'language', 'policy_type'] as const) if (f[k]) p.set(k, f[k]);
    return request<FamiliesPage>(`/api/families?${p}`);
  },
  family: (id: number) => request<FamilyDetail>(fam(id)),
  editFamily: (id: number, body: { village?: string; preferred_language?: string }) => request(fam(id), json('PATCH', body)),
  addMember: (id: number, body: { full_name: string; relation: Exclude<Relation, 'self'>; birth_year?: number | null }) => request(`${fam(id)}/members`, json('POST', body)),
  editMember: (id: number, memberId: number, body: { full_name?: string; birth_year?: number | null }) => request(`${fam(id)}/members/${memberId}`, json('PATCH', body)),
  editPolicy: (id: number, policyId: number, body: { nominee_member_id?: number | null; renewal_date?: string; sum_insured_rupees?: number; premium_rupees?: number | null }) =>
    request(`${fam(id)}/policies/${policyId}`, json('PATCH', body)),
  verifyPolicy: (id: number, policyId: number) => request(`${fam(id)}/policies/${policyId}/verify`, { method: 'POST' }),
  editTask: (id: number, taskId: number, status: TaskStatus) => request(`${fam(id)}/tasks/${taskId}`, json('PATCH', { status })),
  upload: (id: number, file: File, policyId: number, documentType: string) =>
    request(`${fam(id)}/documents?${new URLSearchParams({ policy_id: String(policyId), document_type: documentType, filename: file.name })}`, { method: 'POST', body: file }),
  attach: (id: number, docId: number, file: File) => request(`${fam(id)}/documents/${docId}/file`, { method: 'PUT', body: file }),
  fileUrl: (id: number, docId: number) => `${fam(id)}/documents/${docId}/file`,
};
