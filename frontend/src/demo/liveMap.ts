import type { LiveToolCall } from '../live/tools';

export type QId = 'covered' | 'deadline' | 'dates';

const CARD: Record<string, QId> = {
  '⟦card:policy.crop⟧': 'covered',
  '⟦card:deadline⟧': 'deadline',
  '⟦card:checklist⟧': 'deadline',
};
const PAGE: Record<string, QId> = { covered: 'covered', policies: 'covered', dates: 'dates' };

export function viewFor(call: LiveToolCall): QId | 'ui' | null {
  if (call.name === 'show_ui') return 'ui';
  if (call.name === 'show_card') return CARD[call.card] ?? null;
  return PAGE[call.page] ?? null;          // 'sos' and anything else → null (ignored)
}
