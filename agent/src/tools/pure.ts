// Pure business rules (SPEC 5): no I/O, fully unit-tested.

export type DocStatus = 'AVAILABLE' | 'MISSING' | 'EXPIRED';
export type ChecklistItem = { docType: string; mandatory: boolean; status: DocStatus };
export type Readiness = { done: number; total: number; percent: number; missing: string[] };

export function calculateClaimReadiness(items: ChecklistItem[]): Readiness {
  const mandatory = items.filter((i) => i.mandatory);
  const done = mandatory.filter((i) => i.status === 'AVAILABLE').length;
  const total = mandatory.length;
  return {
    done,
    total,
    percent: total === 0 ? 0 : Math.round((100 * done) / total),
    missing: mandatory.filter((i) => i.status !== 'AVAILABLE').map((i) => i.docType),
  };
}

export function todayIST(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

export function daysBetween(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  return Math.round((Date.UTC(ty!, tm! - 1, td!) - Date.UTC(fy!, fm! - 1, fd!)) / 86_400_000);
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
}

export type RenewalState = 'OK' | 'DUE_SOON' | 'EXPIRED';

export function renewalStatus(validTill: string, today: string): { daysLeft: number; state: RenewalState; bucket: 30 | 15 | 7 | null } {
  const daysLeft = daysBetween(today, validTill);
  if (daysLeft < 0) return { daysLeft, state: 'EXPIRED', bucket: null };
  const bucket = daysLeft <= 7 ? 7 : daysLeft <= 15 ? 15 : daysLeft <= 30 ? 30 : null;
  return { daysLeft, state: bucket ? 'DUE_SOON' : 'OK', bucket };
}

export function generateRenewalReminders(policies: { id: string; validTill: string }[], asOf: string) {
  return policies.flatMap((p) => {
    const { bucket } = renewalStatus(p.validTill, asOf);
    return bucket ? [{ policyId: p.id, bucket, dueOn: p.validTill }] : [];
  });
}

export function claimDeadline(occurredOn: string, intimationDays: number, today: string) {
  const dueOn = addDays(occurredOn, intimationDays);
  return { dueOn, daysLeft: daysBetween(today, dueOn) };
}
