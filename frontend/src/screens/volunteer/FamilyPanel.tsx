// The right-hand panel: the selected family's header and three tabs. Reloading after an edit keeps the old data on screen.
import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { api } from './api';
import { Chip } from './Chip';
import { LANG_NAME, useCopy } from './copy';
import { Documents } from './Documents';
import { useLoad } from './hooks';
import { reasonLook } from './look';
import { Overview } from './Overview';
import { Policies } from './Policies';

const TABS = ['overview', 'policies', 'documents'] as const;
type Tab = (typeof TABS)[number];

export function FamilyPanel({ id, refreshList, onAuthLost }: { id: number; refreshList: () => void; onAuthLost: () => void }) {
  const c = useCopy();
  const load = useLoad(() => api.family(id), `family-${id}`);
  const [tab, setTab] = useState<Tab>('overview');
  const tabs = useRef<Record<Tab, HTMLButtonElement | null>>({ overview: null, policies: null, documents: null });
  const { reload } = load;
  const refresh = useCallback(() => { reload(); refreshList(); }, [reload, refreshList]);
  const authLost = load.status === 'error' && load.error.status === 401;
  useEffect(() => { if (authLost) onAuthLost(); }, [authLost, onAuthLost]);

  if (load.status === 'loading') {
    return <section className="V-panel" aria-busy="true"><a className="V-back" href="#/volunteer"><ArrowLeft aria-hidden="true" />{c.backToList}</a><p role="status" className="V-state">{c.loading}</p><div className="V-skel" aria-hidden="true" /></section>;
  }
  if (load.status === 'error') {
    return (
      <section className="V-panel">
        <a className="V-back" href="#/volunteer"><ArrowLeft aria-hidden="true" />{c.backToList}</a>
        <div role="alert" className="V-state V-state-error">
          <p>{c.error(load.error.status === 404 ? 'not_found' : load.error.code)}</p>
          {load.error.status !== 404 && <button type="button" className="secondary" onClick={load.reload}>{c.retry}</button>}
        </div>
      </section>);
  }

  const family = load.data;
  const ctx = { family, refresh, onAuthLost };
  const counts: Record<Tab, number | null> = { overview: null, policies: family.policies.length, documents: family.documents.length };
  const onKeys = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
    setTab(next); tabs.current[next]?.focus();
  };
  return (
    <section className="V-panel" aria-labelledby="V-family-h">
      <header className="V-head">
        <a className="V-back" href="#/volunteer"><ArrowLeft aria-hidden="true" />{c.backToList}</a>
        <h1 id="V-family-h">{family.name}</h1>
        <p className="V-meta">{family.village} · {LANG_NAME[family.language] ?? family.language}</p>
        {family.reasons.length > 0 && (
          <p className="V-chips">{family.reasons.map(r => { const { tone, icon } = reasonLook(r.code); return <Chip key={r.code} tone={tone} icon={icon}>{c.reason(r.code, r.count)}</Chip>; })}</p>)}
        <div className="V-tabs" role="tablist" aria-label={family.name} onKeyDown={onKeys}>
          {TABS.map(t => (
            <button key={t} id={`V-tab-${t}`} ref={el => { tabs.current[t] = el; }} type="button" role="tab" aria-selected={tab === t} aria-controls={`V-pane-${t}`}
              tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)}>
              {c.tabs[t]}{counts[t] != null && <span className="num"> {counts[t]}</span>}
            </button>))}
        </div>
      </header>
      <div id={`V-pane-${tab}`} role="tabpanel" aria-labelledby={`V-tab-${tab}`} className="V-pane" tabIndex={0}>
        {tab === 'overview' && <Overview {...ctx} />}
        {tab === 'policies' && <Policies {...ctx} />}
        {tab === 'documents' && <Documents {...ctx} />}
      </div>
    </section>
  );
}
