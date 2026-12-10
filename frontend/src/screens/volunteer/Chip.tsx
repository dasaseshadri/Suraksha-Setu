// Status chip: icon + text + tint, never colour alone. Used by the family list, the family header and the policy rows.
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Tone } from './look';

export function Chip({ tone, icon: Icon, children }: { tone: Tone; icon: LucideIcon; children: ReactNode }) {
  return <span className="V-chip" data-tone={tone}><Icon aria-hidden="true" />{children}</span>;
}
