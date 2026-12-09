import { LoaderCircle, Send, Upload } from 'lucide-react';
import { useEffect, useRef, type FormEvent } from 'react';
import { StepTrace, ListenButton } from '../components/Agent';
import { CardList, ChecklistView } from '../components/Cards';
import type { TKey } from '../i18n';
import { useApp, type Turn } from '../state';

const SUGGESTIONS: TKey[] = ['msg.CROP_LOSS', 'msg.checklist', 'msg.policies', 'msg.renewals'];

export function Chat() {
  const { t, turns, busy, send, claim } = useApp();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'end' });
  }, [turns]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = e.currentTarget.elements.namedItem('m') as HTMLInputElement;
    const text = input.value.trim();
    if (!text || busy) return;
    input.value = '';
    void send({ message: text }, { navigate: false });
  };

  return (
    <div className="lg:grid lg:grid-cols-[1fr_20rem] lg:gap-6">
      <section aria-labelledby="chat-h" className="min-w-0">
        <h1 id="chat-h" className="sr-only">
          {t('chat.title')}
        </h1>
        {turns.length === 0 && (
          <div className="py-6">
            <p className="max-w-prose text-lg text-ink-2">{t('chat.empty')}</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {SUGGESTIONS.map((k) => (
                <li key={k}>
                  <button
                    type="button"
                    onClick={() => send({ message: t(k) }, { navigate: false })}
                    className="min-h-11 rounded-full border border-line bg-card px-4 text-start hover:border-ink-3"
                  >
                    {t(k)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <ol className="space-y-5 pb-36 lg:pb-6">
          {turns.map((turn) => (
            <li key={turn.id}>
              <TurnView turn={turn} />
            </li>
          ))}
        </ol>
        <div ref={end} />
        <form
          onSubmit={submit}
          className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur lg:sticky lg:bottom-0 lg:border-0 lg:bg-transparent lg:px-0"
        >
          <div className="mx-auto flex max-w-5xl gap-2">
            <label htmlFor="m" className="sr-only">
              {t('ask.label')}
            </label>
            <input id="m" name="m" autoComplete="off" placeholder={t('ask.placeholder')} className="min-h-12 min-w-0 flex-1 rounded-full border border-line bg-white px-5 text-base" />
            <button type="submit" aria-label={t('ask.send')} className="grid min-h-12 min-w-12 place-items-center rounded-full bg-ink text-white hover:bg-ink-2">
              {busy ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" /> : <Send aria-hidden="true" className="size-5 rtl:-scale-x-100" />}
            </button>
          </div>
        </form>
      </section>

      {claim && (
        <aside className="hidden lg:block" aria-label={t('home.claim')}>
          <div className="sticky top-24">
            <h2 className="mb-2 text-xl font-bold text-ink">{t('home.claim')}</h2>
            <ChecklistView card={claim.checklist} compact />
          </div>
        </aside>
      )}
    </div>
  );
}

function TurnView({ turn }: { turn: Turn }) {
  const { t, send, go, setPendingDocType } = useApp();
  if (turn.role === 'user') {
    return (
      <div className="ms-auto w-fit max-w-[85%] rounded-3xl rounded-ee-md bg-ink px-4 py-3 text-white">
        <span className="sr-only">{t('chat.you')}: </span>
        {turn.text}
      </div>
    );
  }
  const p = turn.payload;
  const showNext = Boolean(p?.nextAction && p.intent !== 'UPLOAD_DOCUMENT' && p.answer.includes(p.nextAction.text));
  return (
    <article className="max-w-2xl">
      <StepTrace steps={turn.steps} done={Boolean(p || turn.error)} />
      {turn.error && (
        <p role="alert" className="mt-2 rounded-2xl bg-kumkum-soft p-3 text-kumkum">
          {turn.error}
        </p>
      )}
      {p && (
        <div aria-live="polite">
          <p lang={p.language} className="mt-2 text-lg leading-relaxed text-text">
            {showNext ? p.answer.replace(p.nextAction!.text, '').trim() : p.answer}
          </p>
          <ListenButton payload={p} />
          <CardList cards={p.cards} sidePanel />
          {showNext && (
            <p className="mt-3 rounded-2xl border-s-4 border-turmeric bg-card p-3">
              <span className="block text-sm font-semibold text-ink-3">{t('next')}</span>
              {p.nextAction?.text.replace(/^[^:：]+[:：]\s*/, '')}
            </p>
          )}
          {p.needsInput?.options && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {p.needsInput.options.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => send({ message: o.id }, { navigate: false })} className="min-h-11 rounded-full border border-ink px-4 font-semibold text-ink hover:bg-turmeric-soft">
                    {o.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {p.needsInput?.kind === 'upload_document' && (
            <button
              type="button"
              onClick={() => {
                setPendingDocType(p.needsInput?.docType);
                go('documents');
              }}
              className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-full bg-kumkum px-5 font-semibold text-white hover:opacity-90"
            >
              <Upload aria-hidden="true" className="size-5" />
              {t('action.addDoc', { doc: p.needsInput.label ?? '' })}
            </button>
          )}
        </div>
      )}
    </article>
  );
}
