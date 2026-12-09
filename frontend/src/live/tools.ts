// Tools the Live model can call (spec section 5). They run HERE, on seed data; results go back with sendToolResponse.
// Money and dates leave this file only as ⟦card:…⟧ tokens, so a number reaches the family on a card and never through the model.
// Everything the model sends is untrusted: arguments are checked against closed enums and nothing else steers the app.
import type { Mood } from '../didi/face';
import type { FnId } from '../data/content';
import { T } from '../data/content';
import { POLICIES } from '../data/seed';

export type LiveToolCall = { name: 'show_card'; card: string } | { name: 'open_page'; page: FnId }
  | { name: 'show_ui'; what: string; facts: string[] };   // A2UI spike

export interface ToolResult {
  response: Record<string, unknown>;
  ok: boolean;
  mood?: Mood;
  effect?: LiveToolCall;
}

const EMOTIONS: Record<string, Mood> = {
  neutral: 'neutral', happy: 'happy', reassure: 'reassuring', think: 'thinking',
  concern: 'concerned', sorry: 'apologetic', listening: 'neutral',   // no 'worried': Gemini never sets it
};
const EVENTS = ['crop_loss', 'hospital', 'death', 'livestock'];
const PAGES: FnId[] = ['policies', 'covered', 'dates', 'sos'];
const invalid = (): ToolResult => ({ response: { error: 'invalid_args' }, ok: false });

/** Declared NON_BLOCKING on the server: their responses carry scheduling SILENT (the server cannot set it, only the client can). */
export const isNonBlocking = (name: string) => name === 'set_emotion' || name === 'show_card' || name === 'open_page' || name === 'show_ui';

/** One toolbox per session: it remembers which card tokens it has issued, and show_card accepts only those. */
export function createToolbox() {
  const issued = new Set<string>();
  const token = (t: string) => { issued.add(t); return t; };

  function run(name: string, raw: unknown): ToolResult {
    const args = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    switch (name) {
      case 'set_emotion': {
        const mood = typeof args.name === 'string' && Object.hasOwn(EMOTIONS, args.name) ? EMOTIONS[args.name] : undefined;
        return mood ? { response: { ok: true }, ok: true, mood } : invalid();
      }
      case 'get_family_policies':
        return {
          ok: true,
          response: { policies: POLICIES.map(p => ({ kind: p.id, scheme: p.scheme, status: p.status, cover: token(`⟦card:policy.${p.id}⟧`) })) },
        };
      case 'get_claim_checklist': {
        if (typeof args.event !== 'string' || !EVENTS.includes(args.event)) return invalid();
        // The sample family only has the crop-loss claim; the rest is "not enough information" on purpose.
        if (args.event !== 'crop_loss') return { response: { error: 'no_data' }, ok: false };
        return {
          ok: true,
          response: { documents: [T.checkPhotos, T.checkReceipt, T.checkPassbook], deadline: token('⟦card:deadline⟧'), checklist: token('⟦card:checklist⟧') },
        };
      }
      case 'show_card': {
        if (typeof args.card !== 'string') return invalid();
        if (!issued.has(args.card)) return { response: { error: 'unknown_card' }, ok: false };
        return { response: { shown: true }, ok: true, effect: { name: 'show_card', card: args.card } };
      }
      case 'show_ui': {   // A2UI spike: sizes match the server's UiRequest, so a bad call fails here, not there
        const facts = Array.isArray(args.facts) ? args.facts.filter((f): f is string => typeof f === 'string' && f.length <= 300).slice(0, 8) : [];
        if (typeof args.what !== 'string' || !args.what.trim() || args.what.length > 300) return invalid();
        return { response: { drawing: true }, ok: true, effect: { name: 'show_ui', what: args.what, facts } };
      }
      case 'open_page': {
        const page = PAGES.find(p => p === args.page);
        return page ? { response: { opened: true }, ok: true, effect: { name: 'open_page', page } } : invalid();
      }
      default:
        return { response: { error: 'unknown_tool' }, ok: false };
    }
  }
  return { run };
}
