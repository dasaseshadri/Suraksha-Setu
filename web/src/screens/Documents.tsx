import { Camera, CircleCheck, CircleX, FolderOpen, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type ChangeEvent } from 'react';
import { confirmDocument, rejectDocument, uploadDocument } from '../api';
import { Seal } from '../components/Seal';
import type { TKey } from '../i18n';
import { useApp } from '../state';
import type { Review } from '../types';

const DOC_TYPES = ['LOSS_ASSESSMENT', 'SUPPORTING_PHOTOS', 'CLAIM_FORM', 'BANK_DETAILS', 'ID_PROOF', 'POLICY_DOCUMENT'];

type Phase = { kind: 'pick' } | { kind: 'reading' } | { kind: 'review'; review: Review } | { kind: 'saving'; review: Review } | { kind: 'saved' } | { kind: 'error'; message: string };

export function Documents() {
  const { t, lang, claim, pendingDocType, setPendingDocType, send, go, activeFamily } = useApp();
  const firstMissing = claim?.checklist.items.find((i) => i.status !== 'AVAILABLE')?.docType;
  const [docType, setDocType] = useState(pendingDocType ?? firstMissing ?? '');
  const [phase, setPhase] = useState<Phase>({ kind: 'pick' });
  const [preview, setPreview] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  useEffect(() => () => setPendingDocType(undefined), [setPendingDocType]);

  const onFile = (source: 'camera' | 'file') => async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setPhase({ kind: 'reading' });
    try {
      const review = await uploadDocument(file, { source, docTypeHint: docType || undefined, language: lang, familyId: activeFamily });
      setValues(Object.fromEntries(review.fields.map((f) => [f.key, f.value])));
      setPhase({ kind: 'review', review });
    } catch (err) {
      setPhase({ kind: 'error', message: (err as Error).message || t('error.generic') });
    }
  };

  const save = async (review: Review) => {
    setPhase({ kind: 'saving', review });
    try {
      const res = await confirmDocument(review.uploadId, values);
      await send({ event: { type: 'document_confirmed', docType: res.docType } }, { navigate: false });
      setPhase({ kind: 'saved' });
    } catch (err) {
      setPhase({ kind: 'error', message: (err as Error).message || t('error.generic') });
    }
  };

  const reset = () => {
    setPhase({ kind: 'pick' });
    setPreview(null);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-3xl font-bold text-ink">{t('docs.title')}</h1>

      {phase.kind === 'pick' && (
        <>
          <fieldset>
            <legend className="mb-2 text-lg font-semibold text-ink">{t('docs.which')}</legend>
            <div className="flex flex-wrap gap-2">
              {[...DOC_TYPES, ''].map((d) => (
                <label
                  key={d || 'any'}
                  className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line bg-card px-4 has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-turmeric"
                >
                  <input type="radio" name="docType" value={d} checked={docType === d} onChange={() => setDocType(d)} className="sr-only" />
                  {d ? t(`doc.${d}` as TKey) : t('docs.any')}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-tile)] bg-ink p-4 text-lg font-semibold text-white hover:bg-ink-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-turmeric">
              <Camera aria-hidden="true" className="size-8" />
              {t('docs.camera')}
              <input type="file" accept="image/*" capture="environment" onChange={onFile('camera')} className="sr-only" />
            </label>
            <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-tile)] border-2 border-ink bg-card p-4 text-lg font-semibold text-ink hover:bg-turmeric-soft has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-turmeric">
              <FolderOpen aria-hidden="true" className="size-8" />
              {t('docs.choose')}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile('file')} className="sr-only" />
            </label>
          </div>
          <p className="text-sm text-ink-3">{t('docs.demoHint')}</p>
          <p className="text-sm text-ink-3">{t('docs.privacy')}</p>
        </>
      )}

      {phase.kind === 'reading' && (
        <div role="status" className="flex flex-col items-center gap-4 rounded-[var(--radius-tile)] bg-card p-6">
          {preview && <img src={preview} alt="" width={240} height={300} className="h-60 w-auto rounded-xl object-contain" />}
          <p className="flex items-center gap-2 text-lg text-ink">
            <LoaderCircle aria-hidden="true" className="size-6 animate-spin motion-reduce:animate-none" />
            {t('docs.reading')}
          </p>
        </div>
      )}

      {(phase.kind === 'review' || phase.kind === 'saving') &&
        (phase.review.status === 'QUALITY_REJECTED' ? (
          <div role="alert" className="space-y-4 rounded-[var(--radius-tile)] bg-kumkum-soft p-5 text-kumkum">
            <p className="flex items-start gap-3 text-lg font-semibold">
              <TriangleAlert aria-hidden="true" className="mt-1 size-6 shrink-0" />
              {t(`tip.${phase.review.quality.tip ?? 'UNREADABLE'}` as TKey)}
            </p>
            <button type="button" onClick={reset} className="min-h-12 rounded-full bg-kumkum px-5 font-semibold text-white">
              {t('docs.camera')} / {t('docs.choose')}
            </button>
          </div>
        ) : (
          <ReviewForm review={phase.review} preview={preview} values={values} setValues={setValues} saving={phase.kind === 'saving'} onSave={() => save(phase.review)} onDiscard={async () => {
            await rejectDocument(phase.review.uploadId).catch(() => undefined);
            reset();
          }} />
        ))}

      {phase.kind === 'saved' && (
        <div role="status" className="flex flex-col items-center gap-4 rounded-[var(--radius-tile)] bg-card p-6 text-center">
          {claim && <Seal done={claim.checklist.readiness.done} total={claim.checklist.readiness.total} size={176} label={t('seal.of', claim.checklist.readiness)} caption={t('seal.caption')} />}
          <p className="text-lg font-semibold text-paddy">{t('docs.saved')}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => go('chat')} className="min-h-12 rounded-full bg-ink px-5 font-semibold text-white hover:bg-ink-2">
              {t('nav.chat')}
            </button>
            <button type="button" onClick={reset} className="min-h-12 rounded-full border border-ink px-5 font-semibold text-ink hover:bg-turmeric-soft">
              {t('tile.documents')}
            </button>
          </div>
        </div>
      )}

      {phase.kind === 'error' && (
        <div role="alert" className="space-y-3 rounded-[var(--radius-tile)] bg-kumkum-soft p-5 text-kumkum">
          <p className="font-semibold">{phase.message}</p>
          <button type="button" onClick={reset} className="min-h-12 rounded-full bg-kumkum px-5 font-semibold text-white">
            {t('tile.documents')}
          </button>
        </div>
      )}
    </div>
  );
}

function ReviewForm(props: {
  review: Review;
  preview: string | null;
  values: Record<string, string>;
  setValues: (v: Record<string, string>) => void;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const { t } = useApp();
  const { review, values } = props;
  return (
    <form
      className="space-y-4 rounded-[var(--radius-tile)] bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        props.onSave();
      }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-bold text-ink">{review.docType ? t(`doc.${review.docType}` as TKey) : t('docs.review')}</h2>
        {review.source === 'demo-cache' && <span className="rounded-full bg-turmeric-soft px-2.5 py-1 text-sm font-semibold text-ink">{t('docs.demoSource')}</span>}
      </div>
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        {props.preview && <img src={props.preview} alt="" width={160} height={200} className="h-48 w-full rounded-xl border border-line object-contain sm:w-40" />}
        <ul className="space-y-2">
          {review.checks.map((c) => {
            const Icon = c.status === 'pass' ? CircleCheck : c.status === 'fail' ? CircleX : TriangleAlert;
            const tone = c.status === 'pass' ? 'text-paddy' : c.status === 'fail' ? 'text-kumkum' : 'text-ink-2';
            return (
              <li key={c.code} className={`flex items-start gap-2 ${tone}`}>
                <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
                {t(`check.${c.code}.${c.status}` as TKey)}
              </li>
            );
          })}
        </ul>
      </div>

      {review.fields.length > 0 && (
        <fieldset className="space-y-3">
          <legend className="font-semibold text-ink">{t('docs.review')}</legend>
          <p className="text-sm text-ink-3">{t('docs.reviewHint')}</p>
          {review.fields.map((f) => (
            <div key={f.key}>
              <label htmlFor={`f-${f.key}`} className="mb-1 block text-sm font-semibold text-ink-2">
                {t(`field.${f.key}` as TKey)}
              </label>
              <input
                id={`f-${f.key}`}
                name={f.key}
                value={values[f.key] ?? ''}
                onChange={(e) => props.setValues({ ...values, [f.key]: e.target.value })}
                autoComplete="off"
                spellCheck={false}
                translate="no"
                aria-describedby={f.confidence < 0.6 ? `low-${f.key}` : undefined}
                className={`min-h-12 w-full rounded-xl border bg-white px-4 text-base ${f.confidence < 0.6 ? 'border-turmeric' : 'border-line'}`}
              />
              {f.confidence < 0.6 && (
                <p id={`low-${f.key}`} className="mt-1 text-sm text-ink-2">
                  {t('check.LOW_CONFIDENCE.warn')}
                </p>
              )}
            </div>
          ))}
        </fieldset>
      )}

      {review.blocking && (
        <p role="alert" className="rounded-xl bg-kumkum-soft p-3 font-semibold text-kumkum">
          {t('docs.blocked')}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={review.blocking || props.saving} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-paddy px-6 font-semibold text-white hover:opacity-90 disabled:opacity-50">
          {props.saving && <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />}
          {props.saving ? t('docs.saving') : t('docs.save')}
        </button>
        <button type="button" onClick={props.onDiscard} className="min-h-12 rounded-full border border-line px-5 font-semibold text-ink hover:bg-paper">
          {t('docs.discard')}
        </button>
      </div>
    </form>
  );
}
