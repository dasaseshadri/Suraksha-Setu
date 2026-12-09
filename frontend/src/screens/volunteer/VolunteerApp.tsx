// Volunteer surface: sign-in, then the beneficiaries dashboard (totals, filters, table) or one beneficiary's page.
// Filters live here, so coming back from a beneficiary's page returns to the same filtered, sorted view.
import { LogOut } from 'lucide-react';
import { useCallback, useState } from 'react';
import { api, DEFAULT_FILTERS, type FamiliesPage, type Filters, type SortKey } from './api';
import { useCopy } from './copy';
import { Dashboard } from './Dashboard';
import { FamilyPanel } from './FamilyPanel';
import { useLoad } from './hooks';
import { SignIn } from './SignIn';

const familyId = (path: string) => { const m = /^\/volunteer\/family\/(\d+)$/.exec(path); return m ? Number(m[1]) : null; };
const EMPTY: FamiliesPage = { totals: { beneficiaries: 0, needing_action: 0, lapsed_policies: 0, renewals_due: 0 }, facets: { villages: [], languages: [], policy_types: [] }, matching: 0, limit: 25, offset: 0, families: [] };

export function VolunteerApp({ path }: { path: string }) {
  const c = useCopy();
  const session = useLoad(api.me, 'me');
  const me = session.status === 'ready' ? session.data : null;
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [clears, setClears] = useState(0);
  const change = useCallback((patch: Partial<Filters>) => setFilters(f => ({ ...f, page: 0, ...patch })), []);
  const sort = useCallback((key: SortKey) => setFilters(f => ({ ...f, page: 0, sort: key, descending: f.sort === key ? !f.descending : false })), []);
  const clear = useCallback(() => { setFilters(DEFAULT_FILTERS); setClears(n => n + 1); }, []);
  const table = useLoad(() => (me ? api.families(filters) : Promise.resolve(EMPTY)), `table-${me?.id ?? 0}-${JSON.stringify(filters)}`, { keepPrevious: true });
  const { reload: reloadSession } = session, { reload: reloadTable } = table;
  const signOut = useCallback(() => { void api.logout().finally(reloadSession); }, [reloadSession]);
  const id = familyId(path);

  if (session.status === 'loading') return <main className="V"><p role="status" className="V-state">{c.loading}</p></main>;
  if (session.status === 'error') return <main className="V"><div role="alert" className="V-state V-state-error"><p>{c.error(session.error.code)}</p><button type="button" className="secondary" onClick={session.reload}>{c.retry}</button></div></main>;
  if (!me) return <main className="V"><SignIn onSignedIn={reloadSession} /></main>;

  return (
    <main className="V">
      <div className="V-bar">
        <span><b>{me.name}</b>{table.status === 'ready' && <small> · {c.families(table.data.totals.beneficiaries)}</small>}</span>
        <button type="button" className="V-ghost" onClick={signOut}><LogOut aria-hidden="true" /><span>{c.signOut}</span></button>
      </div>
      {id !== null
        ? <FamilyPanel key={id} id={id} refreshList={reloadTable} onAuthLost={reloadSession} />
        : table.status === 'loading' ? <p role="status" className="V-state">{c.loading}</p>
        : table.status === 'error'
          ? <div role="alert" className="V-state V-state-error"><p>{c.error(table.error.code)}</p><button type="button" className="secondary" onClick={table.reload}>{c.retry}</button></div>
          : <Dashboard page={table.data} stale={table.stale} filters={filters} resetKey={clears} onChange={change} onSort={sort} onClear={clear} />}
    </main>
  );
}
