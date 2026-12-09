// Overview tab: visit tasks, members (edit in place, add), and the family's own details.
import { Check, Pencil, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, type Member, type Task } from './api';
import type { PanelCtx } from './ctx';
import { LANG_NAME, useCopy, useFormat } from './copy';
import { useAction } from './hooks';

const yearOf = (v: FormDataEntryValue | null) => (String(v ?? '').trim() === '' ? null : Number(v));

function Tasks({ family, refresh, onAuthLost }: PanelCtx) {
  const c = useCopy(), f = useFormat();
  const action = useAction(onAuthLost, refresh);
  const toggle = (t: Task) => void action.run(() => api.editTask(family.id, t.id, t.status === 'completed' ? 'open' : 'completed'));
  return (
    <section aria-labelledby="V-tasks-h" className="V-sec">
      <h2 id="V-tasks-h">{c.tasks}</h2>
      {family.tasks.length === 0 ? <p className="V-empty">{c.noTasks}</p> : (
        <ul className="V-tasks">
          {family.tasks.map(t => (
            <li key={t.id} data-done={t.status === 'completed' || undefined}>
              <span className="V-task-title">{t.title}</span>
              <small>{c.taskStatus[t.status]} · {c.due} <span className="num">{f.date(t.due_on)}</span></small>
              <button type="button" className="secondary" disabled={action.busy} onClick={() => toggle(t)}>
                <Check aria-hidden="true" />{t.status === 'completed' ? c.reopen : c.done}
              </button>
            </li>))}
        </ul>)}
      {action.error && <p role="alert" className="V-error">{c.error(action.error)}</p>}
    </section>
  );
}

function MemberRow({ member, ctx, editing, onEdit }: { member: Member; ctx: PanelCtx; editing: boolean; onEdit: (on: boolean) => void }) {
  const c = useCopy();
  const action = useAction(ctx.onAuthLost, ctx.refresh);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    if (await action.run(() => api.editMember(ctx.family.id, member.id, { full_name: String(d.get('name')).trim(), birth_year: yearOf(d.get('year')) }))) onEdit(false);
  };
  if (!editing) {
    return (
      <li className="V-member">
        <span className="V-member-name">{member.name}</span>
        <span className="V-meta">{c.relation[member.relation]}{member.birth_year ? <> · {c.birthYear} <span className="num">{member.birth_year}</span></> : null}</span>
        <button type="button" className="V-ghost" aria-label={`${c.edit}: ${member.name}`} onClick={() => onEdit(true)}><Pencil aria-hidden="true" /><span>{c.edit}</span></button>
      </li>);
  }
  return (
    <li className="V-member V-editing">
      <form className="V-form V-inline" onSubmit={e => void submit(e)}>
        <label>{c.name}<input name="name" defaultValue={member.name} required maxLength={120} /></label>
        <label>{c.birthYear}<input name="year" type="number" inputMode="numeric" min={1900} max={2100} defaultValue={member.birth_year ?? ''} /></label>
        <button type="submit" className="secondary" disabled={action.busy}>{action.busy ? c.saving : c.save}</button>
        <button type="button" className="V-ghost" onClick={() => onEdit(false)}>{c.cancel}</button>
        {action.error && <p role="alert" className="V-error">{c.error(action.error)}</p>}
      </form>
    </li>);
}

function Members(ctx: PanelCtx) {
  const c = useCopy();
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const action = useAction(ctx.onAuthLost, ctx.refresh);
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const relation = String(d.get('relation')) as Exclude<Member['relation'], 'self'>;
    if (await action.run(() => api.addMember(ctx.family.id, { full_name: String(d.get('name')).trim(), relation, birth_year: yearOf(d.get('year')) }))) setEditing(null);
  };
  return (
    <section aria-labelledby="V-members-h" className="V-sec">
      <h2 id="V-members-h">{c.members}</h2>
      <ul className="V-members">
        {ctx.family.members.map(m => <MemberRow key={m.id} member={m} ctx={ctx} editing={editing === m.id} onEdit={on => setEditing(on ? m.id : null)} />)}
      </ul>
      {editing === 'new' ? (
        <form className="V-form V-inline" onSubmit={e => void add(e)}>
          <label>{c.name}<input name="name" required maxLength={120} autoFocus /></label>
          <label>{c.relationLabel}<select name="relation" defaultValue="spouse">
            {(['spouse', 'child', 'parent', 'other'] as const).map(r => <option key={r} value={r}>{c.relation[r]}</option>)}</select></label>
          <label>{c.birthYear}<input name="year" type="number" inputMode="numeric" min={1900} max={2100} /></label>
          <button type="submit" className="secondary" disabled={action.busy}>{action.busy ? c.saving : c.save}</button>
          <button type="button" className="V-ghost" onClick={() => setEditing(null)}>{c.cancel}</button>
          {action.error && <p role="alert" className="V-error">{c.error(action.error)}</p>}
        </form>
      ) : <button type="button" className="V-ghost V-add" onClick={() => setEditing('new')}><Plus aria-hidden="true" />{c.addMember}</button>}
    </section>
  );
}

function Details({ family, refresh, onAuthLost }: PanelCtx) {
  const c = useCopy();
  const [editing, setEditing] = useState(false);
  const action = useAction(onAuthLost, refresh);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    if (await action.run(() => api.editFamily(family.id, { village: String(d.get('village')).trim(), preferred_language: String(d.get('language')) }))) setEditing(false);
  };
  return (
    <section aria-labelledby="V-details-h" className="V-sec">
      <h2 id="V-details-h">{c.details}</h2>
      {editing ? (
        <form className="V-form V-inline" onSubmit={e => void submit(e)}>
          <label>{c.village}<input name="village" defaultValue={family.village} required maxLength={80} /></label>
          <label>{c.language}<select name="language" defaultValue={family.language}>
            {Object.entries(LANG_NAME).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
          <button type="submit" className="secondary" disabled={action.busy}>{action.busy ? c.saving : c.save}</button>
          <button type="button" className="V-ghost" onClick={() => setEditing(false)}>{c.cancel}</button>
          {action.error && <p role="alert" className="V-error">{c.error(action.error)}</p>}
        </form>
      ) : (
        <>
          <dl className="V-facts">
            <div><dt>{c.village}</dt><dd>{family.village}</dd></div>
            <div><dt>{c.language}</dt><dd>{LANG_NAME[family.language] ?? family.language}</dd></div>
          </dl>
          <button type="button" className="V-ghost V-add" onClick={() => setEditing(true)}><Pencil aria-hidden="true" /><span>{c.edit}</span></button>
        </>)}
    </section>
  );
}

export function Overview(ctx: PanelCtx) {
  return <><Tasks {...ctx} /><Members {...ctx} /><Details {...ctx} /></>;
}
