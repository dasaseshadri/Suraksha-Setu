import { Ambulance, BellRing, Camera, ChevronRight, CloudRainWind, Hospital, PawPrint, Send, ShieldCheck, Sprout, X } from 'lucide-react';
import { useRef, type FormEvent } from 'react';
import { DeadlineView } from '../components/Cards';
import { Seal } from '../components/Seal';
import type { TKey } from '../i18n';
import { useApp } from '../state';
import { Families } from './Families';

const INCIDENTS = [
  { id: 'CROP_LOSS', icon: Sprout, tone: 'bg-paddy-soft text-paddy' },
  { id: 'LIVESTOCK_DEATH', icon: PawPrint, tone: 'bg-turmeric-soft text-ink' },
  { id: 'HOSPITALIZATION', icon: Hospital, tone: 'bg-kumkum-soft text-kumkum' },
  { id: 'ACCIDENT', icon: Ambulance, tone: 'bg-paper text-ink' },
] as const;

export function Home() {
  const { t, me, send, go, claim, busy } = useApp();
  const sheet = useRef<HTMLDialogElement>(null);

  if (me?.role === 'FIELD_WORKER') return <Families />;

  const firstName = me?.name.split(' ')[0] ?? '';
  const ask = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = e.currentTarget.elements.namedItem('q') as HTMLInputElement;
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    void send({ message: text });
  };

  const actions = [
    { key: 'tile.policies', icon: ShieldCheck, tone: 'bg-ink text-white', onClick: () => send({ message: t('msg.policies') }) },
    { key: 'tile.renewals', icon: BellRing, tone: 'bg-paddy text-white', onClick: () => send({ message: t('msg.renewals') }) },
    { key: 'tile.documents', icon: Camera, tone: 'bg-kumkum text-white', onClick: () => go('documents') },
  ] as const;

  return (
    <div className="space-y-5">
      <section className="anim-rise relative overflow-hidden rounded-[2rem] bg-ink p-5 text-white sm:p-7" aria-labelledby="hello">
        <div aria-hidden="true" className="ikat-weave pointer-events-none absolute -end-6 -top-6 size-56 opacity-40" />
        <h1 id="hello" className="relative text-3xl leading-tight font-bold sm:text-4xl">
          {t('home.greeting', { name: firstName })}
        </h1>
        <p className="relative mt-1 text-lg text-white/80">{t('home.subtitle')}</p>

        <button
          type="button"
          onClick={() => sheet.current?.showModal()}
          className="press lift relative mt-5 flex min-h-18 w-full items-center gap-4 rounded-2xl bg-turmeric px-4 py-3 text-start text-ink"
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-ink text-turmeric">
            <CloudRainWind aria-hidden="true" className="size-7" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-2xl leading-tight font-bold">{t('tile.incident')}</span>
            <span className="text-sm text-ink-2">{t('tile.incident.hint')}</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-6 shrink-0 rtl:-scale-x-100" />
        </button>

        <form onSubmit={ask} className="relative mt-3 flex gap-2">
          <label htmlFor="q" className="sr-only">
            {t('ask.label')}
          </label>
          <input
            id="q"
            name="q"
            autoComplete="off"
            placeholder={t('ask.placeholder')}
            className="min-h-12 min-w-0 flex-1 rounded-full border border-white/20 bg-white/10 px-5 text-base text-white placeholder:text-white/60 focus:bg-white focus:text-ink focus:placeholder:text-ink-3"
          />
          <button type="submit" aria-label={t('ask.send')} className="press grid min-h-12 min-w-12 place-items-center rounded-full bg-white text-ink hover:bg-turmeric-soft">
            <Send aria-hidden="true" className="size-5 rtl:-scale-x-100" />
          </button>
        </form>
      </section>

      {claim && (
        <section aria-labelledby="claim-h" className="anim-rise rounded-[var(--radius-tile)] bg-card p-5 shadow-[0_1px_2px_rgb(31_42_107/0.06),0_8px_24px_-16px_rgb(31_42_107/0.25)]" style={{ animationDelay: '80ms' }}>
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
            <Seal done={claim.checklist.readiness.done} total={claim.checklist.readiness.total} size={176} label={t('seal.of', claim.checklist.readiness)} caption={t('seal.caption')} />
            <div className="w-full flex-1 space-y-3">
              <h2 id="claim-h" className="text-2xl font-bold text-ink">
                {t('home.claim')}
              </h2>
              {claim.deadline && <DeadlineView card={claim.deadline} />}
              <button type="button" onClick={() => send({ message: t('msg.checklist') })} className="press min-h-12 w-full rounded-full bg-ink px-5 font-semibold text-white hover:bg-ink-2 sm:w-auto">
                {t('home.continue')}
              </button>
            </div>
          </div>
        </section>
      )}

      <ul className="grid gap-3 sm:grid-cols-3">
        {actions.map(({ key, icon: Icon, tone, onClick }, i) => (
          <li key={key} className="anim-rise" style={{ animationDelay: `${120 + i * 70}ms` }}>
            <button
              type="button"
              onClick={onClick}
              disabled={busy && key !== 'tile.documents'}
              className="press lift flex w-full items-center gap-4 rounded-2xl border border-line bg-card p-4 text-start hover:border-ink-3 disabled:opacity-60 sm:flex-col sm:items-start"
            >
              <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${tone}`}>
                <Icon aria-hidden="true" className="size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-xl leading-tight font-bold text-ink">{t(key as TKey)}</span>
                <span className="text-sm text-ink-3">{t(`${key}.hint` as TKey)}</span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-3 sm:hidden rtl:-scale-x-100" />
            </button>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink-3">{t('privacy.ai')}</p>

      <dialog
        ref={sheet}
        aria-labelledby="incident-h"
        className="sheet mx-0 mt-auto mb-0 max-h-[88dvh] w-full max-w-none rounded-t-[2rem] p-0 backdrop:bg-ink/45 backdrop:backdrop-blur-[2px] sm:m-auto sm:w-[32rem] sm:rounded-[2rem]"
        onClick={(e) => e.target === sheet.current && sheet.current?.close()}
      >
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div aria-hidden="true" className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-line sm:hidden" />
          <div className="mb-4 flex items-center justify-between">
            <h2 id="incident-h" className="text-2xl font-bold text-ink">
              {t('incident.title')}
            </h2>
            <button type="button" onClick={() => sheet.current?.close()} className="press grid size-11 place-items-center rounded-full hover:bg-paper" aria-label="Close">
              <X aria-hidden="true" className="size-6" />
            </button>
          </div>
          <ul className="grid grid-cols-2 gap-3">
            {INCIDENTS.map(({ id, icon: Icon, tone }, i) => (
              <li key={id} className="anim-rise" style={{ animationDelay: `${80 + i * 60}ms` }}>
                <button
                  type="button"
                  onClick={() => {
                    sheet.current?.close();
                    void send({ message: t(`msg.${id}` as TKey) });
                  }}
                  className="press flex min-h-32 w-full flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-card p-3 text-lg font-semibold text-ink hover:border-ink-3"
                >
                  <span className={`grid size-14 place-items-center rounded-2xl ${tone}`}>
                    <Icon aria-hidden="true" className="size-8" />
                  </span>
                  {t(`incident.${id}` as TKey)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </div>
  );
}
