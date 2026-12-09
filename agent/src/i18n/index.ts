import en from './en.json' with { type: 'json' };
import te from './te.json' with { type: 'json' };
import hi from './hi.json' with { type: 'json' };
import ur from './ur.json' with { type: 'json' };
import type { Lang } from '../domain.js';

type Dict = Record<string, string | string[]>;
const DICTS: Record<Lang, Dict> = { en, te, hi, ur };

export const SPEECH_LANG: Record<Lang, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN', ur: 'ur-IN' };

export function t(lang: Lang, key: string): string {
  const value = DICTS[lang][key] ?? DICTS.en[key];
  if (typeof value !== 'string') throw new Error(`missing i18n key ${key}`);
  return value;
}

/** Replaces {{key}} from vars; returns null if any key is unknown (treated as a guardrail failure). */
export function fill(template: string, vars: Record<string, string>): string | null {
  let ok = true;
  const out = template.replace(/\{\{([\w.]+)\}\}/g, (_, key: string) => {
    const v = vars[key];
    if (v === undefined) ok = false;
    return v ?? '';
  });
  return ok ? out : null;
}

export function formatDate(lang: Lang, iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const months = DICTS[lang].months as string[];
  return `${d} ${months[(m ?? 1) - 1]} ${y}`;
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export function formatMoney(paise: number): string {
  return `₹${inr.format(Math.round(paise / 100))}`;
}

export function spokenMoney(lang: Lang, paise: number): string {
  return fill(t(lang, 'spoken.rupees'), { n: inr.format(Math.round(paise / 100)) }) ?? '';
}

export function spokenPercent(lang: Lang, n: number): string {
  return fill(t(lang, 'spoken.percent'), { n: String(n) }) ?? '';
}

/** Codes such as POL001 are read character by character. */
export function spellCode(code: string): string {
  return code.split('').join(' ');
}

export function joinList(lang: Lang, items: string[]): string {
  if (items.length <= 1) return items.join('');
  const comma = lang === 'ur' ? '، ' : ', ';
  return `${items.slice(0, -1).join(comma)} ${t(lang, 'and')} ${items.at(-1)}`;
}
