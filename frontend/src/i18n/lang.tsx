// Telugu / English switch for the demo. Telugu is the product; English is for the judges. Didi's recorded voice
// stays Telugu in both, so English mode shows an English caption under her Telugu speech.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'te' | 'en';
const KEY = 'ss.lang';
const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'te', setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem(KEY) === 'en' ? 'en' : 'te'));
  useEffect(() => { localStorage.setItem(KEY, lang); document.documentElement.lang = lang; }, [lang]);
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);
/** `t('తెలుగు', 'English')` picks the active language. */
export function useT() {
  const { lang } = useContext(Ctx);
  return (te: string, en: string) => (lang === 'te' ? te : en);
}

/** Two-segment switch; the thumb slides. Each option is labelled in its own script so either reader can find theirs. */
export function LangToggle() {
  const { lang, setLang } = useLang();
  return (
    <div className="lang" role="radiogroup" aria-label="భాష · Language" data-lang={lang}
      onKeyDown={e => {
        if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        const next = lang === 'te' ? 'en' : 'te';
        setLang(next);
        e.currentTarget.querySelector<HTMLElement>(`[lang="${next}"]`)?.focus();
      }}>
      <span className="lang-thumb" aria-hidden="true" />
      {(['te', 'en'] as const).map(l => (
        <button key={l} type="button" role="radio" aria-checked={lang === l} tabIndex={lang === l ? 0 : -1}
          lang={l} aria-label={l === 'te' ? 'తెలుగు' : 'English'} onClick={() => setLang(l)}>
          <span className="lang-full">{l === 'te' ? 'తెలుగు' : 'English'}</span><span className="lang-short" aria-hidden="true">{l === 'te' ? 'తె' : 'EN'}</span></button>))}
    </div>
  );
}
