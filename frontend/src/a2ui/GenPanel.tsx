// Renders one generated A2UI surface, or a safe localized fallback card when anything about it is invalid.
// Every visible string goes through the same guard as Didi's speech.
import { useMemo } from 'react';
import { MessageProcessor } from '@a2ui/web_core';
import { A2uiSurface } from '@a2ui/react';
import { check } from '../live/guard';
import { A2uiCtx, didiCatalog, VISIBLE_FIELDS } from './catalog';

export type Gen = { kind: 'loading' } | { kind: 'failed'; why: string } | { kind: 'ready'; messages: unknown[] };

const FALLBACK = {
  te: { title: 'దీదీ మాటల్లో చెబుతుంది', body: 'ఈ విషయం దీదీ మీకు నోటితో వివరిస్తుంది. వింటూ ఉండండి.' },
  en: { title: 'Didi will explain out loud', body: 'Didi is walking through this with you by voice. Keep listening.' },
} as const;

const COMPONENTS = new Set(['Panel', 'InfoCard', 'Checklist', 'Steps', 'CoverageGrid', 'ContactCard', 'ActionChips']);

/** First reason to refuse the surface (unknown component, or a guard trip in any visible field), or null. */
export function tripIn(messages: unknown[]): string | null {
  for (const m of messages) {
    const comps = (m as { createSurface?: { components?: unknown[] } })?.createSurface?.components ?? [];
    for (const c of comps as Record<string, unknown>[]) {
      // The renderer silently skips a component it doesn't know, so a half panel would show.
      if (!COMPONENTS.has(String(c.component))) return `${String(c.id)}: unknown component ${String(c.component)}`;
      for (const f of VISIBLE_FIELDS) {
        const v = c[f];
        for (const s of Array.isArray(v) ? v : [v]) {
          const why = typeof s === 'string' ? check(s) : null;
          if (why) return `${String(c.id)}.${f}: ${why}`;
        }
      }
    }
  }
  return null;
}

function build(messages: unknown[]) {
  const trip = tripIn(messages);
  if (trip) return { error: `guard ${trip}` };
  try {
    const p = new MessageProcessor([didiCatalog]);
    p.processMessages(messages as Parameters<typeof p.processMessages>[0]);
    const surface = [...p.model.surfacesMap.values()][0];
    return surface ? { surface } : { error: 'no surface' };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'rejected' };
  }
}

export function GenPanel({ gen, lang = 'te', onPrompt }: { gen: Gen; lang?: 'te' | 'en'; onPrompt?: (prompt: string) => void }) {
  const built = useMemo(() => (gen.kind === 'ready' ? build(gen.messages) : null), [gen]);
  if (gen.kind === 'loading') return <div className="card gen-card gen-loading" role="status" aria-label="loading"><i /><i /><i /></div>;
  if (built?.surface) {
    return (
      <A2uiCtx.Provider value={{ lang, onPrompt }}>
        <A2uiSurface surface={built.surface} />
      </A2uiCtx.Provider>
    );
  }
  const why = gen.kind === 'failed' ? gen.why : built?.error;
  console.warn('[a2ui] fallback card:', why);
  const fb = FALLBACK[lang];
  return (
    <article className="card gen-card" data-fallback>
      <h3>{fb.title}</h3>
      <p>{fb.body}</p>
    </article>
  );
}

/** Ask the server to draw the panel. Never throws: every failure becomes { kind: 'failed' }. */
export async function requestGen(what: string, facts: string[], lang: 'te' | 'en' = 'te'): Promise<Gen> {
  try {
    const r = await fetch('/live/ui', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ what, facts, lang }),
    });
    const body: unknown = await r.json().catch(() => null);
    const messages = (body as { messages?: unknown })?.messages;
    if (r.ok && Array.isArray(messages)) return { kind: 'ready', messages };
    return { kind: 'failed', why: `${r.status} ${String((body as { error?: unknown })?.error ?? '')}` };
  } catch {
    return { kind: 'failed', why: 'network' };
  }
}
