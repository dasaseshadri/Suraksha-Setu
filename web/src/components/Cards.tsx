import { BellRing, CalendarClock, CircleCheck, CircleDashed, CircleX, ShieldCheck } from 'lucide-react';
import { useApp } from '../state';
import type { Card, ChecklistCard, CoverageCard, DeadlineCard, PolicyCard, RenewalCard } from '../types';
import { Seal } from './Seal';

const box = 'rounded-[var(--radius-card)] border border-line bg-card p-4';

export function PolicyView({ card }: { card: PolicyCard }) {
  const { t } = useApp();
  const active = card.status === 'ACTIVE';
  return (
    <article className={box} aria-label={card.name}>
      <div className="flex items-start gap-3">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-ink" />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg leading-tight font-semibold text-ink">{card.name}</h3>
          <p className="text-sm break-words text-ink-3">
            <span translate="no">{card.code}</span> · {card.insurer}
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold ${active ? 'bg-paddy-soft text-paddy' : 'bg-kumkum-soft text-kumkum'}`}
        >
          {active ? <CircleCheck aria-hidden="true" className="size-4" /> : <CircleX aria-hidden="true" className="size-4" />}
          {card.statusLabel}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-ink-3">{t('card.validTill')}</dt>
          <dd className="font-semibold">{card.validTillLabel}</dd>
        </div>
        <div>
          <dt className="text-ink-3">{t('card.sumInsured')}</dt>
          <dd className="tabular font-semibold">{card.sumInsuredLabel}</dd>
        </div>
      </dl>
    </article>
  );
}

export function ChecklistView({ card, compact = false }: { card: ChecklistCard; compact?: boolean }) {
  const { t, me, go, setPendingDocType } = useApp();
  const { done, total } = card.readiness;
  const canAdd = me?.role === 'BENEFICIARY';
  return (
    <article className={`${box} ${compact ? '' : 'sm:flex sm:items-start sm:gap-5'}`}>
      <div className="flex justify-center sm:block">
        <Seal done={done} total={total} size={compact ? 128 : 150} label={t('seal.of', { done, total })} caption={t('seal.caption')} />
      </div>
      <ul className="mt-3 flex-1 space-y-1.5 sm:mt-0">
        {card.items.map((item) => {
          const ok = item.status === 'AVAILABLE';
          return (
            <li key={item.docType} className="flex min-h-11 items-center gap-3 rounded-xl px-1">
              {ok ? (
                <CircleCheck aria-hidden="true" className="size-6 shrink-0 text-paddy" />
              ) : (
                <CircleDashed aria-hidden="true" className="size-6 shrink-0 text-kumkum" />
              )}
              <span className="min-w-0 flex-1 break-words">{item.label}</span>
              {ok || !canAdd ? (
                <span className={`text-sm ${ok ? 'text-paddy' : 'text-kumkum'}`}>{item.statusLabel}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPendingDocType(item.docType);
                    go('documents');
                  }}
                  className="min-h-11 rounded-full border border-kumkum/40 px-3 text-sm font-semibold text-kumkum hover:bg-kumkum-soft"
                >
                  {t('action.addDoc', { doc: '' }).trim() || item.statusLabel}
                  <span className="sr-only">: {item.label}</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </article>
  );
}

export function DeadlineView({ card }: { card: DeadlineCard }) {
  const { t } = useApp();
  const passed = card.daysLeft < 0;
  const urgent = card.daysLeft <= 3;
  return (
    <div
      className={`flex items-center gap-3 rounded-[var(--radius-card)] p-4 ${urgent ? 'bg-kumkum-soft text-kumkum' : 'bg-turmeric-soft text-ink'}`}
    >
      <CalendarClock aria-hidden="true" className="size-7 shrink-0" />
      <div className="min-w-0">
        <p className="text-sm">{passed ? t('card.deadlinePassed') : t('card.deadline')}</p>
        {!passed && (
          <p className="font-display text-xl font-bold">
            {card.dueOnLabel} · <span className="tabular">{t('card.daysLeft', { n: card.daysLeft })}</span>
          </p>
        )}
      </div>
    </div>
  );
}

export function CoverageView({ card }: { card: CoverageCard }) {
  const { t } = useApp();
  return (
    <div className={`${box} grid gap-4 sm:grid-cols-2`}>
      <section>
        <h3 className="mb-2 font-semibold text-paddy">{t('card.covered')}</h3>
        <ul className="space-y-2">
          {card.covered.map((c) => (
            <li key={c} className="flex gap-2">
              <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-paddy" />
              {c}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="mb-2 font-semibold text-kumkum">{t('card.notCovered')}</h3>
        <ul className="space-y-2">
          {card.notCovered.map((c) => (
            <li key={c} className="flex gap-2">
              <CircleX aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-kumkum" />
              {c}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function RenewalView({ card }: { card: RenewalCard }) {
  const { t } = useApp();
  return (
    <section className={box}>
      <h3 className="mb-2 flex items-center gap-2 font-semibold text-ink">
        <BellRing aria-hidden="true" className="size-5" />
        {t('card.renewals')}
      </h3>
      <ul className="divide-y divide-line">
        {card.items.map((r) => (
          <li key={r.policyId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <span className="min-w-0">
              <span className="font-semibold">{r.name}</span> <span className="text-sm text-ink-3">{r.validTillLabel}</span>
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-sm font-semibold ${
                r.state === 'OK' ? 'bg-paddy-soft text-paddy' : 'bg-kumkum-soft text-kumkum'
              }`}
            >
              {t(`renewal.${r.state}`)}
              {r.state === 'DUE_SOON' && <span className="tabular"> · {t('card.daysLeft', { n: r.daysLeft })}</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** sidePanel: on wide screens the checklist lives in the pinned claim panel, so it is not repeated inline. */
export function CardList({ cards, sidePanel = false }: { cards: Card[]; sidePanel?: boolean }) {
  return (
    <div className="mt-3 space-y-3">
      {cards.map((card, i) => (
        <div
          key={i}
          className={`anim-rise ${sidePanel && card.type === 'checklist' ? 'lg:hidden' : ''}`}
          style={{ animationDelay: `${150 + i * 90}ms` }}
        >
          {renderCard(card)}
        </div>
      ))}
    </div>
  );
}

function renderCard(card: Card) {
  switch (card.type) {
    case 'policy':
      return <PolicyView card={card} />;
    case 'checklist':
      return <ChecklistView card={card} />;
    case 'deadline':
      return <DeadlineView card={card} />;
    case 'coverage':
      return <CoverageView card={card} />;
    case 'renewal':
      return <RenewalView card={card} />;
    default:
      return null;
  }
}
