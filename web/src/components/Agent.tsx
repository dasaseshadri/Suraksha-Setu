import { CircleCheck, LoaderCircle, Square, Volume2, VolumeX } from 'lucide-react';
import type { TKey } from '../i18n';
import { useApp } from '../state';
import type { ChatPayload } from '../types';
import { useSpeech } from '../useSpeech';

/** Live agent steps (F5): shows the graph working, then folds away. */
export function StepTrace({ steps, done }: { steps: string[]; done: boolean }) {
  const { t } = useApp();
  if (!steps.length && done) return null;
  const list = (
    <ol className="space-y-1 text-sm text-ink-3">
      {steps.map((s, i) => (
        <li key={`${s}-${i}`} className="anim-rise flex items-center gap-2">
          <CircleCheck aria-hidden="true" className="anim-pop size-4 text-paddy" />
          {t(`step.${s}` as TKey)}
        </li>
      ))}
      {!done && steps.length > 0 && (
        <li className="flex items-center gap-2 text-ink">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />…
        </li>
      )}
    </ol>
  );
  if (!done && steps.length === 0) {
    return (
      <div role="status" aria-label="…" className="inline-flex items-center gap-1.5 rounded-full bg-card px-4 py-3 shadow-[0_1px_2px_rgb(31_42_107/0.08)]">
        {[0, 1, 2].map((i) => (
          <span key={i} className="typing-dot size-2 rounded-full bg-ink-3" style={{ animationDelay: `${i * 160}ms` }} />
        ))}
      </div>
    );
  }
  if (!done) return <div aria-live="polite">{list}</div>;
  return (
    <details className="text-sm text-ink-3">
      <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg">
        <CircleCheck aria-hidden="true" className="size-4 text-paddy" />
        {t('steps.summary', { n: steps.length })}
      </summary>
      <div className="mt-1 ps-6">{list}</div>
    </details>
  );
}

export function ListenButton({ payload }: { payload: ChatPayload }) {
  const { t } = useApp();
  const { available, networkVoice, speakingId, speak, stop } = useSpeech(payload.speech.lang);
  if (!available) {
    return (
      <p className="mt-2 flex items-center gap-2 text-sm text-ink-3">
        <VolumeX aria-hidden="true" className="size-4" />
        {t('listen.unavailable')}
      </p>
    );
  }
  const speaking = speakingId === payload.requestId;
  const texts = payload.speech.segments.map((s) => s.text).filter(Boolean);
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => (speaking ? stop() : speak(payload.requestId, texts))}
        aria-pressed={speaking}
        className={`press inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-semibold hover:opacity-90 ${speaking ? 'bg-turmeric text-ink' : 'bg-ink text-white'}`}
      >
        {speaking ? <Square aria-hidden="true" className="size-4" /> : <Volume2 aria-hidden="true" className="size-5" />}
        {speaking ? t('listen.stop') : t('listen')}
      </button>
      {networkVoice && <p className="mt-1 text-xs text-ink-3">{t('listen.network')}</p>}
    </div>
  );
}
