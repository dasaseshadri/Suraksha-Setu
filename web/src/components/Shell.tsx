import { FileText, House, MessageCircle, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { LANGUAGES } from '../i18n';
import { DEMO_USERS, useApp, type Route } from '../state';

export function Shell({ children }: { children: ReactNode }) {
  const { t, lang, setLang, user, setUser, me, route } = useApp();
  const nav: { screen: Route['screen']; icon: typeof House; label: string }[] = [
    { screen: 'home', icon: House, label: t('nav.home') },
    { screen: 'chat', icon: MessageCircle, label: t('nav.chat') },
    ...(me?.role === 'FIELD_WORKER'
      ? [{ screen: 'families' as const, icon: Users, label: t('nav.families') }]
      : [{ screen: 'documents' as const, icon: FileText, label: t('nav.documents') }]),
  ];

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-white"
      >
        {t('skip')}
      </a>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] print:hidden lg:sticky lg:top-0 lg:h-dvh lg:border-t-0 lg:border-e lg:pb-0"
      >
        <div className="hidden px-5 pt-6 pb-4 lg:block">
          <Brand />
        </div>
        <ul className="grid grid-cols-3 lg:block lg:space-y-1 lg:px-3">
          {nav.map(({ screen, icon: Icon, label }) => {
            const current = route.screen === screen;
            return (
              <li key={screen}>
                <a
                  href={`#/${screen}`}
                  aria-current={current ? 'page' : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-base ${
                    current ? 'text-ink lg:bg-turmeric-soft' : 'text-ink-3 hover:text-ink lg:hover:bg-paper'
                  }`}
                >
                  <Icon aria-hidden="true" className={`size-6 ${current ? 'stroke-[2.5]' : ''}`} />
                  {label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex min-h-dvh min-w-0 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
        <header className="sticky top-0 z-20 bg-card/95 backdrop-blur print:hidden">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
            <div className="lg:hidden">
              <Brand />
            </div>
            <div
              role="group"
              aria-label={t('lang.label')}
              className="order-last flex w-full rounded-full bg-paper p-1 sm:order-none sm:w-auto"
            >
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  lang={l.code}
                  aria-pressed={lang === l.code}
                  onClick={() => setLang(l.code)}
                  className={`min-h-10 min-w-11 flex-1 rounded-full px-3 text-sm font-semibold sm:flex-none ${
                    lang === l.code ? 'bg-ink text-white' : 'text-ink-2 hover:bg-white'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <label className="ms-auto flex items-center gap-2 text-sm text-ink-3">
              <span className="sr-only sm:not-sr-only">{t('user.label')}</span>
              <select
                value={user}
                onChange={(e) => setUser(e.target.value)}
                className="min-h-10 max-w-[10rem] rounded-full border border-line bg-white px-3 text-ink"
              >
                {DEMO_USERS.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="ikat-band" aria-hidden="true" />
        </header>

        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 focus:outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}

function Brand() {
  const { t } = useApp();
  return (
    <a href="#/home" className="flex items-center gap-2.5" aria-label="SurakshaSetu">
      <img src="/icon.svg" width={36} height={36} alt="" className="rounded-lg" />
      <span className="leading-tight">
        <span className="block font-display text-xl font-bold text-ink" translate="no">
          SurakshaSetu
        </span>
        <span className="hidden text-xs text-ink-3 lg:block">{t('app.tagline')}</span>
      </span>
    </a>
  );
}
