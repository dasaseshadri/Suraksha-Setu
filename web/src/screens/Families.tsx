import { ArrowLeft, CalendarClock, CircleCheck, CircleDashed, Copy, MessageCircle, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getClaimPacket, getFamilies } from '../api';
import { Seal } from '../components/Seal';
import type { TKey } from '../i18n';
import { useApp } from '../state';
import type { FamilySummary } from '../types';

const FLAG_TONE: Record<string, string> = {
  DEADLINE_NEAR: 'bg-kumkum text-white',
  RENEWAL_DUE: 'bg-kumkum-soft text-kumkum',
  DOCS_MISSING: 'bg-turmeric-soft text-ink',
  CLAIM_IN_PROGRESS: 'bg-paper text-ink-2',
};

export function Families() {
  const { t, me, route } = useApp();
  if (me && me.role !== 'FIELD_WORKER') return <p className="text-lg text-ink-2">{t('fw.onlyWorkers')}</p>;
  return route.screen === 'families' && route.param ? <Packet familyId={route.param} /> : <FamilyList />;
}

function FamilyList() {
  const { t, lang, go, setActiveFamily } = useApp();
  const [rows, setRows] = useState<FamilySummary[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let live = true;
    getFamilies(lang)
      .then((r) => live && setRows(r.families))
      .catch(() => live && setError(true));
    return () => {
      live = false;
    };
  }, [lang]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl font-bold text-ink">{t('fw.title')}</h1>
        <p className="text-ink-3">{t('fw.subtitle')}</p>
      </div>
      {error && <p role="alert" className="text-kumkum">{t('error.generic')}</p>}
      <ul className="grid gap-4 md:grid-cols-2">
        {rows?.map((f) => (
          <li key={f.family.id} className="flex flex-col gap-3 rounded-[var(--radius-tile)] border border-line bg-card p-4">
            <div className="flex items-start gap-4">
              {f.claim ? (
                <Seal done={f.claim.readiness.done} total={f.claim.readiness.total} size={84} label={t('seal.of', f.claim.readiness)} />
              ) : (
                <span className="grid size-[84px] shrink-0 place-items-center rounded-full bg-paper text-sm text-ink-3">{t('fw.noClaim')}</span>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="text-xl leading-tight font-bold text-ink">{f.family.headName}</h2>
                <p className="text-sm text-ink-3">
                  {f.family.village}, {f.family.district}
                </p>
                {f.claim && (
                  <p className="mt-1 text-sm">
                    {f.claim.incidentLabel} · {f.claim.policy.name}
                  </p>
                )}
              </div>
            </div>
            <ul className="flex flex-wrap gap-1.5" aria-label="Status">
              {f.flags.map((flag) => (
                <li key={flag} className={`rounded-full px-2.5 py-1 text-sm font-semibold ${FLAG_TONE[flag] ?? 'bg-paper'}`}>
                  {t(`fw.flag.${flag}` as TKey)}
                  {flag === 'DEADLINE_NEAR' && f.claim && <span className="tabular"> · {t('card.daysLeft', { n: f.claim.deadline.daysLeft })}</span>}
                </li>
              ))}
            </ul>
            <div className="mt-auto flex flex-wrap gap-2">
              <a href={`#/families/${f.family.id}`} className="inline-flex min-h-11 items-center rounded-full bg-ink px-4 font-semibold text-white hover:bg-ink-2">
                {t('fw.open')}
              </a>
              <button
                type="button"
                onClick={() => {
                  setActiveFamily(f.family.id);
                  go('chat');
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink px-4 font-semibold text-ink hover:bg-turmeric-soft"
              >
                <MessageCircle aria-hidden="true" className="size-4" />
                {t('fw.chat')}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Packet({ familyId }: { familyId: string }) {
  const { t, lang } = useApp();
  const [p, setP] = useState<Awaited<ReturnType<typeof getClaimPacket>> | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let live = true;
    getClaimPacket(familyId, lang)
      .then((r) => live && setP(r))
      .catch(() => live && setError(true));
    return () => {
      live = false;
    };
  }, [familyId, lang]);

  if (error) return <p role="alert" className="text-kumkum">{t('error.generic')}</p>;
  if (!p) return <p role="status">…</p>;
  const c = p.claim;

  const asText = () =>
    [
      `${t('packet.title')}: ${p.family.headName}, ${p.family.village}`,
      c && `${t('packet.policy')}: ${c.policy.name} (${c.policy.code}), ${c.policy.insurer}`,
      c && `${t('packet.incident')}: ${c.incidentLabel}, ${c.occurredOnLabel}`,
      c && `${t('seal.of', c.readiness)}`,
      ...(c?.items.map((i) => `${i.status === 'AVAILABLE' ? '✓' : '✗'} ${i.label}: ${i.statusLabel}`) ?? []),
      c && `${t('card.deadline')}: ${c.deadline.dueOnLabel} (${t('card.daysLeft', { n: c.deadline.daysLeft })})`,
      t('packet.preparedBy', { name: p.preparedBy, date: p.generatedOn }),
    ]
      .filter(Boolean)
      .join('\n');

  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <a href="#/families" className="inline-flex min-h-11 items-center gap-2 font-semibold text-ink print:hidden">
        <ArrowLeft aria-hidden="true" className="size-5 rtl:-scale-x-100" />
        {t('packet.back')}
      </a>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-ink-3">{t('packet.title')}</p>
          <h1 className="text-3xl font-bold text-ink">{p.family.headName}</h1>
          <p className="text-ink-3">
            {p.family.village}, {p.family.district}
          </p>
        </div>
        <div className="flex gap-2 print:hidden">
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(asText()).then(() => setCopied(true))}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink px-4 font-semibold text-ink hover:bg-turmeric-soft"
          >
            <Copy aria-hidden="true" className="size-4" />
            <span aria-live="polite">{copied ? t('packet.copied') : t('packet.copy')}</span>
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-4 font-semibold text-white hover:bg-ink-2">
            <Printer aria-hidden="true" className="size-4" />
            {t('packet.print')}
          </button>
        </div>
      </header>

      {!c ? (
        <p>{t('fw.noClaim')}</p>
      ) : (
        <>
          <section className="grid gap-4 rounded-[var(--radius-tile)] bg-card p-5 sm:grid-cols-[auto_1fr]">
            <Seal done={c.readiness.done} total={c.readiness.total} size={150} label={t('seal.of', c.readiness)} caption={t('seal.caption')} />
            <dl className="grid content-start gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-ink-3">{t('packet.policy')}</dt>
                <dd className="font-semibold">
                  {c.policy.name} (<span translate="no">{c.policy.code}</span>)
                </dd>
                <dd className="text-sm text-ink-3">{c.policy.insurer}</dd>
              </div>
              <div>
                <dt className="text-sm text-ink-3">{t('packet.incident')}</dt>
                <dd className="font-semibold">{c.incidentLabel}</dd>
                <dd className="text-sm text-ink-3">{c.occurredOnLabel}</dd>
              </div>
              <div>
                <dt className="text-sm text-ink-3">{t('card.sumInsured')}</dt>
                <dd className="tabular font-semibold">{c.policy.sumInsuredLabel}</dd>
              </div>
              <div className={`rounded-xl p-2 ${c.deadline.daysLeft <= 3 ? 'bg-kumkum-soft text-kumkum' : 'bg-turmeric-soft'}`}>
                <dt className="flex items-center gap-1 text-sm">
                  <CalendarClock aria-hidden="true" className="size-4" />
                  {t('card.deadline')}
                </dt>
                <dd className="font-semibold">
                  {c.deadline.dueOnLabel} · <span className="tabular">{t('card.daysLeft', { n: c.deadline.daysLeft })}</span>
                </dd>
              </div>
            </dl>
          </section>
          <section className="rounded-[var(--radius-tile)] bg-card p-5">
            <h2 className="mb-2 text-xl font-bold text-ink">{t('seal.of', c.readiness)}</h2>
            <ul className="divide-y divide-line">
              {c.items.map((i) => (
                <li key={i.docType} className="flex items-center gap-3 py-2.5">
                  {i.status === 'AVAILABLE' ? <CircleCheck aria-hidden="true" className="size-5 text-paddy" /> : <CircleDashed aria-hidden="true" className="size-5 text-kumkum" />}
                  <span className="flex-1">{i.label}</span>
                  <span className={i.status === 'AVAILABLE' ? 'text-paddy' : 'font-semibold text-kumkum'}>{i.statusLabel}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      {p.renewals.length > 0 && (
        <section className="rounded-[var(--radius-tile)] bg-card p-5">
          <h2 className="mb-2 text-xl font-bold text-ink">{t('card.renewals')}</h2>
          <ul className="divide-y divide-line">
            {p.renewals.map((r) => (
              <li key={r.code} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  <span className="font-semibold">{r.name}</span> <span className="text-sm text-ink-3">{r.validTillLabel}</span>
                </span>
                <span className={`rounded-full px-2.5 py-1 text-sm font-semibold ${r.state === 'OK' ? 'bg-paddy-soft text-paddy' : 'bg-kumkum-soft text-kumkum'}`}>
                  {t(`renewal.${r.state}` as TKey)}
                  {r.state === 'DUE_SOON' && <span className="tabular"> · {t('card.daysLeft', { n: r.daysLeft })}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-sm text-ink-3">{t('packet.preparedBy', { name: p.preparedBy, date: p.generatedOn })}</p>
    </article>
  );
}
