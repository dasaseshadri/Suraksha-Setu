// Demo shell: three screens on hash routes (#/ landing, #/home, #/didi) around one shared live Didi.
// The header is the saree's top border (anchu): maroon, zari lines, brand, sample badge, language switch.
import { useEffect, useState } from 'react';
import { ArrowLeft, House, Users } from 'lucide-react';
import { DidiStage } from './didi/DidiStage';
import { Landing } from './screens/Landing';
import { Home } from './screens/Home';
import { Agent } from './screens/Agent';
import { VolunteerApp } from './screens/volunteer/VolunteerApp';
import { LangProvider, LangToggle, useT } from './i18n/lang';

const route = () => { const [path, query = ''] = location.hash.slice(1).split('?'); return { path: path || '/', q: new URLSearchParams(query).get('q') ?? undefined }; };

function Shell() {
  const t = useT();
  const [r, setR] = useState(route);
  useEffect(() => {
    const on = () => { setR(route()); scrollTo({ top: 0 }); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const go = (to: string) => { location.hash = to.slice(1); };
  const volunteer = r.path.startsWith('/volunteer');

  return (
    <div className="demo" data-route={r.path}>
      <header className="D-top">
        <a className="D-brand" href="#/"><b>{t('సురక్ష సాథి', 'Suraksha Saathi')}</b><small>{t('ప్రశాంతి బాలమందిర ట్రస్ట్', 'Prashanti Balamandira Trust')}</small></a>
        <span className="D-sample">{volunteer ? t('నమూనా డేటా', 'Sample data') : t('నమూనా కుటుంబం', 'Sample family')}</span>
        <span className="top-gap" />
        {r.path === '/didi' && <a className="D-nav" href="#/home"><ArrowLeft aria-hidden="true" /><span>{t('వెనక్కి', 'Back')}</span></a>}
        {r.path === '/home' && <a className="D-nav" href="#/"><House aria-hidden="true" /><span>{t('పరిచయం', 'About')}</span></a>}
        {(r.path === '/' || r.path === '/home') && <a className="D-nav" href="#/volunteer"><Users aria-hidden="true" /><span>{t('వాలంటీర్', 'Volunteer')}</span></a>}
        {volunteer && <a className="D-nav" href="#/"><House aria-hidden="true" /><span>{t('పరిచయం', 'About')}</span></a>}
        <LangToggle />
      </header>
      {volunteer ? <VolunteerApp path={r.path} /> : r.path === '/home' ? <Home go={go} /> : r.path === '/didi' ? <Agent key={r.q ?? ''} initial={r.q} /> : <Landing go={go} />}
      {!volunteer && <DidiStage />}
    </div>
  );
}

export function App() {
  return <LangProvider><Shell /></LangProvider>;
}
