// The beneficiaries dashboard: totals that double as quick filters, a filter bar, and a sortable, paged table.
// Totals and filter choices cover every beneficiary the volunteer manages; the table shows the filtered page.
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ListFilter, Search, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { PAGE_SIZE, type FamiliesPage, type FamilySummary, type Filters, type ReasonFilter, type SortKey } from './api';
import { Chip } from './Chip';
import { LANG_NAME, useCopy, useFormat } from './copy';
import { reasonLook } from './look';

const isFiltered = (f: Filters) => !!(f.q || f.reason || f.village || f.language || f.policy_type);

/** Totals as a strip of counts. Each is a button that applies the matching status filter (pressing it again clears it). */
function Totals({ page, filters, onChange }: { page: FamiliesPage; filters: Filters; onChange: (p: Partial<Filters>) => void }) {
  const c = useCopy();
  const t = page.totals;
  const items: { label: string; value: number; filter: ReasonFilter | '' }[] = [
    { label: c.totals.beneficiaries, value: t.beneficiaries, filter: '' }, { label: c.needs, value: t.needing_action, filter: 'needs_action' },
    { label: c.totals.lapsed, value: t.lapsed_policies, filter: 'lapsed' }, { label: c.totals.renewals, value: t.renewals_due, filter: 'renewal_due' },
  ];
  return (
    <ul className="V-totals">
      {items.map(i => {
        const on = i.filter !== '' && filters.reason === i.filter;
        return (
          <li key={i.label}>
            <button type="button" aria-pressed={i.filter === '' ? undefined : on} data-plain={i.filter === '' || undefined}
              disabled={i.filter === ''} onClick={() => onChange({ reason: on ? '' : i.filter })}>
              <span className="num V-total-n">{i.value}</span><span>{i.label}</span>
            </button>
          </li>);
      })}
    </ul>
  );
}

function FilterBar({ page, filters, onChange, onClear }: { page: FamiliesPage; filters: Filters; onChange: (p: Partial<Filters>) => void; onClear: () => void }) {
  const c = useCopy();
  const id = useId();
  const [q, setQ] = useState(filters.q);
  const [open, setOpen] = useState(false);   // phone only: the selects fold away behind one button
  const active = [filters.reason, filters.village, filters.language, filters.policy_type].filter(Boolean).length;
  useEffect(() => { if (q === filters.q) return; const h = setTimeout(() => onChange({ q }), 250); return () => clearTimeout(h); }, [q, filters.q, onChange]);
  const select = (name: keyof Filters, label: string, all: string, options: [string, string][]) => (
    <div className="V-field">
      <label htmlFor={`${id}-${name}`}>{label}</label>
      <select id={`${id}-${name}`} value={String(filters[name])} onChange={e => onChange({ [name]: e.target.value } as Partial<Filters>)}>
        <option value="">{all}</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </div>);
  const reasons: [string, string][] = [['needs_action', c.needs], ...(['deadline_running', 'lapsed', 'renewal_due', 'visit_task', 'unreviewed'] as const).map(r => [r, c.reason(r, 1)] as [string, string]), ['none', c.noAction]];
  return (
    <form className="V-filters" role="search" aria-label={c.filters} onSubmit={e => e.preventDefault()}>
      <div className="V-field V-field-search">
        <label htmlFor={`${id}-q`} className="V-sr">{c.search}</label>
        <Search aria-hidden="true" />
        <input id={`${id}-q`} type="search" value={q} placeholder={c.search} autoComplete="off" onChange={e => setQ(e.target.value)} />
      </div>
      <button type="button" className="secondary V-filter-toggle" aria-expanded={open} aria-controls={`${id}-selects`} onClick={() => setOpen(o => !o)}>
        <ListFilter aria-hidden="true" />{c.filters}{active > 0 && <span className="num"> ({active})</span>}
      </button>
      <div id={`${id}-selects`} className="V-filter-selects" data-open={open || undefined}>
        {select('reason', c.statusLabel, c.allStatus, reasons)}
        {select('village', c.village2, c.allVillages, page.facets.villages.map(v => [v, v]))}
        {select('language', c.language, c.allLanguages, page.facets.languages.map(l => [l, LANG_NAME[l] ?? l]))}
        {select('policy_type', c.policy, c.allTypes, page.facets.policy_types.map(p => [p, c.policyType[p] ?? p]))}
      </div>
      {isFiltered(filters) && <button type="button" className="V-ghost V-clear" onClick={onClear}><X aria-hidden="true" /><span>{c.clear}</span></button>}
    </form>
  );
}

function SortHeader({ col, label, filters, onSort }: { col: SortKey; label: string; filters: Filters; onSort: (k: SortKey) => void }) {
  const c = useCopy();
  const active = filters.sort === col;
  const Arrow = filters.descending ? ArrowDown : ArrowUp;
  return (
    <th scope="col" role="columnheader" aria-sort={active ? (filters.descending ? 'descending' : 'ascending') : 'none'}>
      <button type="button" className="V-sort" aria-label={c.sortBy(label)} onClick={() => onSort(col)}>{label}{active && <Arrow aria-hidden="true" />}</button>
    </th>
  );
}

function Row({ family }: { family: FamilySummary }) {
  const c = useCopy(), f = useFormat();
  const go = () => { location.hash = `#/volunteer/family/${family.id}`; };
  return (
    <tr role="row" className="V-tr" data-needs={family.needs_action || undefined} onClick={go}>
      <th scope="row" role="rowheader" data-label={c.col.name}><a className="V-name" href={`#/volunteer/family/${family.id}`} onClick={e => e.stopPropagation()}>{family.name}</a></th>
      <td role="cell" data-label={c.col.village}>{family.village}</td>
      <td role="cell" data-label={c.col.language}>{LANG_NAME[family.language] ?? family.language}</td>
      <td role="cell" className="num" data-label={c.col.policies}>{family.policies}</td>
      <td role="cell" className="num" data-label={c.col.next}>{family.next_renewal ? f.date(family.next_renewal) : c.noneYet}</td>
      <td role="cell" data-label={c.col.status}>
        {family.reasons.length === 0 ? <span className="V-meta">{c.noAction}</span> : (
          <span className="V-chips">{family.reasons.map(r => { const { tone, icon } = reasonLook(r.code); return <Chip key={r.code} tone={tone} icon={icon}>{c.reason(r.code, r.count)}</Chip>; })}</span>)}
      </td>
    </tr>
  );
}

export function Dashboard({ page, stale, filters, resetKey, onChange, onSort, onClear }: {
  page: FamiliesPage; stale: boolean; filters: Filters; resetKey: number; onChange: (p: Partial<Filters>) => void; onSort: (k: SortKey) => void; onClear: () => void;
}) {
  const c = useCopy();
  const from = page.offset + 1, to = page.offset + page.families.length;
  return (
    <section className="V-dash" aria-labelledby="V-dash-h" aria-busy={stale || undefined}>
      <h1 id="V-dash-h">{c.title}</h1>
      <Totals page={page} filters={filters} onChange={onChange} />
      <FilterBar key={resetKey} page={page} filters={filters} onChange={onChange} onClear={onClear} />   {/* remounts when filters are cleared, which empties the search box */}
      {page.families.length === 0 ? (
        <p className="V-state" role="status">{page.totals.beneficiaries === 0 ? c.noFamilies : c.noMatch}</p>
      ) : (
        <table className="V-grid" role="table" aria-label={c.title} data-stale={stale || undefined}>
          <thead role="rowgroup">
            <tr role="row">
              <SortHeader col="name" label={c.col.name} filters={filters} onSort={onSort} />
              <SortHeader col="village" label={c.col.village} filters={filters} onSort={onSort} />
              <th scope="col" role="columnheader">{c.col.language}</th>
              <SortHeader col="policies" label={c.col.policies} filters={filters} onSort={onSort} />
              <SortHeader col="next_renewal" label={c.col.next} filters={filters} onSort={onSort} />
              <SortHeader col="priority" label={c.col.status} filters={filters} onSort={onSort} />
            </tr>
          </thead>
          <tbody role="rowgroup">{page.families.map(f => <Row key={f.id} family={f} />)}</tbody>
        </table>)}
      {page.matching > PAGE_SIZE && (
        <nav className="V-pager" aria-label={c.showing(from, to, page.matching)}>
          <span className="num" role="status">{c.showing(from, to, page.matching)}</span>
          <button type="button" className="secondary" disabled={filters.page === 0} onClick={() => onChange({ page: filters.page - 1 })}><ChevronLeft aria-hidden="true" />{c.prev}</button>
          <button type="button" className="secondary" disabled={to >= page.matching} onClick={() => onChange({ page: filters.page + 1 })}>{c.next}<ChevronRight aria-hidden="true" /></button>
        </nav>)}
    </section>
  );
}
