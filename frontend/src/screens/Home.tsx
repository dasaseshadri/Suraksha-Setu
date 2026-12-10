// Home: a row of tall panels. Didi's is the widest (waist-up on the maroon pallu); the four function panels show a
// one-line preview while closed and widen one at a time. Below, the "show a paper" strip feeds the agent screen.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, FileText, ShieldCheck, Siren, Upload, Volume2, type LucideIcon } from 'lucide-react';
import { play } from '../didi/voice';
import { didi } from '../didi/DidiStage';
import { useT } from '../i18n/lang';
import { CROP_TILES, Ikat, Tiles } from './visuals';

type T = ReturnType<typeof useT>;
interface Panel { id: string; icon: LucideIcon; title: string; peek: string; q: string; body: ReactNode }
const panels = (t: T): Panel[] => [
  { id: 'policies', icon: FileText, title: t('నా బీమాలు', 'My policies'), peek: t('4 బీమాలు', '4 policies'), q: 'covered', body: (
    <ul className="mini-list">
      <li><b>{t('పంట బీమా', 'Crop insurance')}</b><span className="num">₹1,20,000</span></li>
      <li><b>{t('ఆరోగ్య కార్డు', 'Health card')}</b><span className="num">₹5,00,000</span></li>
      <li><b>{t('జీవన్ జ్యోతి', 'Life cover (PMJJBY)')}</b><span className="num">₹2,00,000</span></li>
      <li><b>{t('గేదె బీమా', 'Buffalo insurance')}</b><span className="num">₹50,000</span></li>
    </ul>) },
  { id: 'covered', icon: ShieldCheck, title: t('దేనికి వర్తిస్తుంది', "What's covered"), peek: t('వరద, కరువు, వడగళ్ళు…', 'Flood, drought, hail…'), q: 'covered',
    body: <Tiles tiles={CROP_TILES.slice(0, 4)} /> },
  { id: 'dates', icon: CalendarDays, title: t('తేదీలు', 'Dates'), peek: t('డిసెంబర్ 31', '31 December'), q: 'dates', body: (
    <div className="big-date"><b>{t('డిసెంబర్ 31', '31 December')}</b><span>{t('రబీ పంట బీమా నమోదు చివరి తేదీ', 'Last day to enrol for rabi crop insurance')}</span><em>{t('ఇంకా 23 రోజులు', '23 days left')}</em></div>) },
  { id: 'sos', icon: Siren, title: t('ఏదో జరిగింది', 'Something happened'), peek: t('పంట, ఆసుపత్రి, పశువు', 'Crop, hospital, animal'), q: 'deadline', body: (
    <div className="sos-grid">{[t('పంట నష్టం', 'Crop loss'), t('ఆసుపత్రి', 'Hospital'), t('పశువు చనిపోయింది', 'Animal died'), t('మరణం', 'Death')].map(s => <span key={s}>{s}</span>)}</div>) },
];

function DropStrip({ go }: { go: (to: string) => void }) {
  const t = useT();
  const [file, setFile] = useState<string | null>(null);
  const [p, setP] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!file || p >= 100) return;
    const id = setTimeout(() => setP(v => Math.min(100, v + 9)), 120);
    return () => clearTimeout(id);
  }, [file, p]);
  useEffect(() => { didi.mood = file && p < 100 ? 'thinking' : 'neutral'; }, [file, p]);
  return (
    <div className="H-drop" data-state={!file ? 'empty' : p < 100 ? 'reading' : 'done'}>
      <input ref={input} type="file" accept="image/*,application/pdf" hidden onChange={e => { const f = e.target.files?.[0]; if (f) { setFile(f.name); setP(0); } }} />
      {!file
        ? <button type="button" className="H-drop-btn" onClick={() => input.current?.click()}>
            <span className="H-drop-ico"><Upload aria-hidden="true" /></span>
            <b>{t('కాగితం చూపించండి', 'Show Didi a paper')}</b><span>{t('ఫోటో లేదా PDF · దీదీ చదివి చెబుతారు', 'Photo or PDF · she reads it and explains')}</span>
          </button>
        : <div className="H-file" role="status">
            <FileText aria-hidden="true" /><span className="H-file-name">{file}</span>
            {p < 100 ? <><em>{t('దీదీ చదువుతున్నారు…', 'Didi is reading…')}</em><i style={{ ['--p' as string]: `${p}%` }} /></>
              : <button type="button" className="gold" onClick={() => go('#/didi?q=covered')}>{t('దీదీ వివరిస్తారు', 'Hear what it says')}</button>}
          </div>}
    </div>
  );
}

export function Home({ go }: { go: (to: string) => void }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { didi.mood = 'happy'; didi.present = false; const id = setTimeout(() => { didi.mood = 'neutral'; }, 2500); return () => clearTimeout(id); }, []);
  return (
    <div className="H">
      <h1 className="H-hello">{t('నమస్కారం, రమేష్ గారి కుటుంబం', 'Namaskaram, Ramesh garu’s family')}</h1>
      <div className="H-row" data-open={open ?? undefined}>
        <section className="H-didi" aria-label={t('దీదీ', 'Didi')} data-didi-clip>
          <Ikat on className="ikat-edge" />
          <button type="button" className="H-slot" data-didi-slot="home" data-span="waist" data-k="2.5"
            aria-label={t('దీదీతో మాట్లాడండి', 'Talk to Didi')} onClick={() => go('#/didi')} />
          <div className="H-say">
            <p className="H-bubble">{t('ఈ రోజు మీకు ఏమి కావాలి?', 'What do you need today?')}</p>
            <div className="H-say-row">
              <button type="button" className="gold" onClick={() => go('#/didi')}>{t('దీదీతో మాట్లాడండి', 'Talk to Didi')}</button>
              <button type="button" className="hear hear-dark" aria-label={t('వినండి', 'Listen')} onClick={() => void play('ask')}><Volume2 aria-hidden="true" /></button>
            </div>
          </div>
        </section>
        {panels(t).map(p => (
          <section key={p.id} className="H-panel" data-id={p.id} data-open={open === p.id || undefined}>
            <button type="button" className="H-panel-head" aria-expanded={open === p.id} onClick={() => setOpen(o => (o === p.id ? null : p.id))}>
              <p.icon aria-hidden="true" /><span>{p.title}</span>{open !== p.id && <small>{p.peek}</small>}
            </button>
            {open === p.id && (
              <div className="H-panel-body">
                {p.body}
                <button type="button" className="ghost" onClick={() => go(`#/didi?q=${p.q}`)}>{t('దీదీని అడగండి', 'Ask Didi')}</button>
              </div>)}
          </section>))}
      </div>
      <DropStrip go={go} />
    </div>
  );
}
