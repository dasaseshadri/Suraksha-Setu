import type { FamilyDetail } from './api';

/** What every tab of the family panel receives: the record, a way to refresh it (and the list), and the sign-out hook. */
export interface PanelCtx { family: FamilyDetail; refresh: () => void; onAuthLost: () => void }
