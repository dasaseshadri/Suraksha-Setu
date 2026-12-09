// Interactive A2UI catalog for Didi's side panel. Mirrors server/catalog_didi.json.
// Components are interactive (checkable lists, step progress, read-aloud, follow-up chips) while keeping
// all visible strings validated by guard.ts before rendering.
import { createContext, useContext, useState } from 'react';
import { z } from 'zod';
import { Catalog } from '@a2ui/web_core';
import { CommonSchemas } from '@a2ui/web_core/v1_0';
import { createComponentImplementation } from '@a2ui/react';
import { Building2, Check, MessageCircleQuestion, Volume2, X } from 'lucide-react';

export const CATALOG_ID = 'https://suraksha.local/catalogs/didi/v1.json';

export interface A2uiContextValue {
  lang: 'te' | 'en';
  onPrompt?: (prompt: string) => void;
}

export const A2uiCtx = createContext<A2uiContextValue>({ lang: 'te' });

function speakText(text: string, lang: 'te' | 'en') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'en' ? 'en-IN' : 'te-IN';
    window.speechSynthesis.speak(u);
  } catch { /* speech synthesis unavailable */ }
}

const Panel = createComponentImplementation(
  { name: 'Panel', schema: z.object({ title: z.string(), children: CommonSchemas.ChildList }) },
  ({ props, buildChild }) => (
    <section className="gen-panel" aria-label={props.title}>
      <h2 className="gen-title">{props.title}</h2>
      {(props.children ?? []).map(c => (typeof c === 'string' ? buildChild(c) : buildChild(c.id, c.basePath)))}
    </section>
  ),
);

const TONE = { info: '', reassure: ' card-ok', caution: ' card-worry' } as const;
const InfoCard = createComponentImplementation(
  { name: 'InfoCard', schema: z.object({ title: z.string(), body: z.string(), tone: z.enum(['info', 'reassure', 'caution']).optional() }) },
  ({ props }) => {
    const { lang } = useContext(A2uiCtx);
    return (
      <article className={`card gen-card${TONE[props.tone ?? 'info']}`}>
        <div className="gen-card-head">
          <h3>{props.title}</h3>
          <button
            type="button"
            className="hear gen-listen"
            aria-label={lang === 'en' ? `Listen: ${props.title}` : `వినండి: ${props.title}`}
            onClick={() => speakText(`${props.title}. ${props.body}`, lang)}
          >
            <Volume2 aria-hidden="true" />
          </button>
        </div>
        <p>{props.body}</p>
      </article>
    );
  },
);

const Checklist = createComponentImplementation(
  { name: 'Checklist', schema: z.object({ title: z.string(), items: z.array(z.string()).min(1).max(6) }) },
  ({ props }) => {
    const { lang } = useContext(A2uiCtx);
    const [done, setDone] = useState<Record<number, boolean>>({});
    const toggle = (i: number) => setDone(d => ({ ...d, [i]: !d[i] }));
    const readyCount = props.items.filter((_, i) => done[i]).length;
    return (
      <article className="card gen-card">
        <div className="gen-card-head">
          <h3>{props.title}</h3>
          <span className="gen-badge num">{readyCount}/{props.items.length} {lang === 'en' ? 'ready' : 'సిద్ధం'}</span>
        </div>
        <ul className="gen-check">
          {props.items.map((t, i) => {
            const checked = !!done[i];
            return (
              <li key={i}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  className="gen-check-btn"
                  data-checked={checked || undefined}
                  onClick={() => toggle(i)}
                >
                  <span className="gen-box" aria-hidden="true">{checked && <Check />}</span>
                  <span>{t}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </article>
    );
  },
);

const Steps = createComponentImplementation(
  { name: 'Steps', schema: z.object({ title: z.string(), steps: z.array(z.string()).min(1).max(6) }) },
  ({ props }) => {
    const [done, setDone] = useState<Record<number, boolean>>({});
    const toggle = (i: number) => setDone(d => ({ ...d, [i]: !d[i] }));
    return (
      <article className="card gen-card">
        <h3>{props.title}</h3>
        <ol className="gen-steps">
          {props.steps.map((t, i) => {
            const isDone = !!done[i];
            return (
              <li key={i}>
                <button
                  type="button"
                  className="gen-step-btn"
                  aria-pressed={isDone}
                  data-done={isDone || undefined}
                  onClick={() => toggle(i)}
                >
                  <span className="gen-step-n num" aria-hidden="true">{isDone ? <Check /> : i + 1}</span>
                  <span>{t}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </article>
    );
  },
);

const CoverageGrid = createComponentImplementation(
  {
    name: 'CoverageGrid',
    schema: z.object({
      title: z.string(),
      covered: z.array(z.string()).min(1).max(6),
      notCovered: z.array(z.string()).max(6).optional(),
    }),
  },
  ({ props }) => {
    const { lang } = useContext(A2uiCtx);
    return (
      <article className="card gen-card">
        <h3>{props.title}</h3>
        <ul className="gen-cov">
          {props.covered.map((item, i) => (
            <li key={`y-${i}`} className="gen-cov-item" data-ok>
              <span className="gen-cov-mark" aria-label={lang === 'en' ? 'Covered' : 'వర్తిస్తుంది'}><Check aria-hidden="true" /></span>
              <span>{item}</span>
            </li>
          ))}
          {(props.notCovered ?? []).map((item, i) => (
            <li key={`n-${i}`} className="gen-cov-item" data-no>
              <span className="gen-cov-mark" aria-label={lang === 'en' ? 'Not covered' : 'వర్తించదు'}><X aria-hidden="true" /></span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </article>
    );
  },
);

const ContactCard = createComponentImplementation(
  { name: 'ContactCard', schema: z.object({ title: z.string(), who: z.string(), note: z.string() }) },
  ({ props }) => (
    <article className="card gen-card gen-contact">
      <div className="gen-contact-row">
        <span className="gen-contact-ico" aria-hidden="true"><Building2 /></span>
        <div>
          <h3>{props.title}</h3>
          <b className="gen-contact-who">{props.who}</b>
        </div>
      </div>
      <p>{props.note}</p>
    </article>
  ),
);

const ActionChips = createComponentImplementation(
  { name: 'ActionChips', schema: z.object({ title: z.string(), prompts: z.array(z.string()).min(1).max(3) }) },
  ({ props }) => {
    const { onPrompt } = useContext(A2uiCtx);
    return (
      <article className="card gen-card gen-actions">
        <h3><MessageCircleQuestion aria-hidden="true" />{props.title}</h3>
        <div className="gen-chips">
          {props.prompts.map((p, i) => (
            <button key={i} type="button" className="chip" onClick={() => onPrompt?.(p)}>
              {p}
            </button>
          ))}
        </div>
      </article>
    );
  },
);

export const didiCatalog = new Catalog(
  CATALOG_ID,
  '1.0',
  [Panel, InfoCard, Checklist, Steps, CoverageGrid, ContactCard, ActionChips],
  [],
);

/** The fields a family actually reads. Only these go through the guard (ids and the catalog URL are not text). */
export const VISIBLE_FIELDS = ['title', 'body', 'items', 'steps', 'covered', 'notCovered', 'who', 'note', 'prompts'] as const;
