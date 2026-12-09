// Which tone and icon each reason / policy status gets. Kept apart from Chip.tsx so that file only exports a component.
import { CalendarClock, CircleCheck, ClipboardList, ShieldQuestion, Timer, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { PolicyStatus, ReasonCode } from './api';

export type Tone = 'bad' | 'warn' | 'info' | 'ok';

const REASON: Record<ReasonCode, { tone: Tone; icon: LucideIcon }> = {
  deadline_running: { tone: 'bad', icon: Timer }, lapsed: { tone: 'bad', icon: TriangleAlert },
  renewal_due: { tone: 'warn', icon: CalendarClock }, visit_task: { tone: 'warn', icon: ClipboardList }, unreviewed: { tone: 'info', icon: ShieldQuestion },
};
export const reasonLook = (code: ReasonCode) => REASON[code];

const STATUS: Record<PolicyStatus, { tone: Tone; icon: LucideIcon }> = {
  lapsed: REASON.lapsed, renewal_due: REASON.renewal_due, active: { tone: 'ok', icon: CircleCheck },
};
export const statusLook = (status: PolicyStatus) => STATUS[status];
