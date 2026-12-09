// Policies tab: one row per policy with its status, who verified it and where it came from; edit in place, then verify.
import { Pencil, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, type Policy } from './api';
import { Chip } from './Chip';
import type { PanelCtx } from './ctx';
import { useCopy, useFormat } from './copy';
import { useAction } from './hooks';
import { statusLook } from './look';

const num = (v: FormDataEntryValue | null) => (String(v ?? '').trim() === '' ? null : Number(v));

function PolicyRow({ policy, ctx }: { policy: Policy; ctx: PanelCtx }) {
  const c = useCopy(), f = useFormat();
  const [editing, setEditing] = useState(false);
  const action = useAction(ctx.onAuthLost, ctx.refresh);
  const { tone, icon } = statusLook(policy.status);
  const member = (id: number | null) => ctx.family.members.find(m => m.id === id)?.name;
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const nominee = num(d.get('nominee'));
    const body = { nominee_member_id: nominee, renewal_date: String(d.get('renewal')), sum_insured_rupees: Number(d.get('sum')), premium_rupees: num(d.get('premium')) };
    if (await action.run(() => api.editPolicy(ctx.family.id, policy.id, body))) setEditing(false);
  };
  return (
    <li className="V-policy" data-status={policy.status}>
      <div className="V-policy-top">
        <div>
          <h3>{policy.name}</h3>
          <p className="V-meta">{policy.provider} · {c.policyNo} <span className="num">{policy.policy_number}</span></p>
        </div>
        <Chip tone={tone} icon={icon}>{c.status[policy.status]}</Chip>
      </div>
      <dl className="V-facts V-facts-grid">
        <div><dt>{c.renewal}</dt><dd className="num">{f.date(policy.renewal_date)}</dd></div>
        <div><dt>{c.sum}</dt><dd className="num">{f.rupees(policy.sum_insured_rupees)}</dd></div>
        <div><dt>{c.premium}</dt><dd className="num">{policy.premium_rupees == null ? '—' : f.rupees(policy.premium_rupees)}</dd></div>
        <div><dt>{c.insured}</dt><dd>{member(policy.insured_member_id) ?? '—'}</dd></div>
        <div><dt>{c.nominee}</dt><dd>{member(policy.nominee_member_id) ?? c.none}</dd></div>
        <div><dt>{c.source}</dt><dd>{policy.source_reference}</dd></div>
      </dl>
      <p className="V-verify" data-reviewed={policy.review_status === 'reviewed' || undefined}>
        <ShieldCheck aria-hidden="true" />
        {policy.review_status === 'reviewed' && policy.verified_by && policy.verified_at
          ? c.verifiedBy(policy.verified_by, f.date(policy.verified_at))
          : <>{c.notVerified} · <small>{policy.entered_by_name}</small></>}
      </p>
      {editing ? (
        <form className="V-form V-inline" onSubmit={e => void submit(e)}>
          <label>{c.renewal}<input name="renewal" type="date" required min={policy.starts_on} defaultValue={policy.renewal_date} /></label>
          <label>{c.sum}<input name="sum" type="number" inputMode="numeric" min={0} step={1} required defaultValue={policy.sum_insured_rupees} /></label>
          <label>{c.premium}<input name="premium" type="number" inputMode="numeric" min={0} step={1} defaultValue={policy.premium_rupees ?? ''} /></label>
          <label>{c.nominee}<select name="nominee" defaultValue={policy.nominee_member_id ?? ''}>
            <option value="">{c.none}</option>
            {ctx.family.members.map(m => <option key={m.id} value={m.id}>{m.name} · {c.relation[m.relation]}</option>)}</select></label>
          <p className="V-hint">{c.editedNote}</p>
          <button type="submit" className="secondary" disabled={action.busy}>{action.busy ? c.saving : c.save}</button>
          <button type="button" className="V-ghost" onClick={() => setEditing(false)}>{c.cancel}</button>
          {action.error && <p role="alert" className="V-error">{c.error(action.error)}</p>}
        </form>
      ) : (
        <div className="V-actions">
          <button type="button" className="V-ghost" aria-label={`${c.edit}: ${policy.name}`} onClick={() => setEditing(true)}><Pencil aria-hidden="true" /><span>{c.edit}</span></button>
          {policy.review_status === 'unreviewed' && (
            <button type="button" className="secondary" aria-label={`${c.verify}: ${policy.name}`} disabled={action.busy} onClick={() => void action.run(() => api.verifyPolicy(ctx.family.id, policy.id))}>
              <ShieldCheck aria-hidden="true" />{c.verify}
            </button>)}
          {action.error && <p role="alert" className="V-error">{c.error(action.error)}</p>}
        </div>)}
    </li>
  );
}

export function Policies(ctx: PanelCtx) {
  return <ul className="V-policies">{ctx.family.policies.map(p => <PolicyRow key={p.id} policy={p} ctx={ctx} />)}</ul>;
}
