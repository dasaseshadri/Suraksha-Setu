// Non-chart answer pictures for families who don't read graphs: a big picture per fact, a tick or a cross,
// money as a stack of coins, time as days you can count. Each one carries a speaker so it can be heard, not read.
import { Check, CloudHail, CloudRain, Hand, Sun, Bug, X, Volume2, type LucideIcon } from 'lucide-react';
import { play, type Clip } from '../didi/voice';
import { useT } from '../i18n/lang';

export interface Tile { icon: LucideIcon; te: string; en: string; ok: boolean }
export const CROP_TILES: Tile[] = [
  { icon: CloudRain, te: 'అధిక వర్షం, వరద', en: 'Heavy rain, flood', ok: true },
  { icon: Sun, te: 'కరువు', en: 'Drought', ok: true },
  { icon: CloudHail, te: 'వడగళ్ళు', en: 'Hailstorm', ok: true },
  { icon: Bug, te: 'పురుగు, తెగులు', en: 'Pests, disease', ok: true },
  { icon: Hand, te: 'దొంగతనం', en: 'Theft', ok: false },
];

export function Hear({ clip, label }: { clip: Clip; label: string }) {
  const t = useT();
  return (
    <button type="button" className="hear" aria-label={`${label} · ${t('వినండి', 'listen')}`} onClick={() => void play(clip)}>
      <Volume2 aria-hidden="true" />
    </button>
  );
}

export function Tiles({ tiles }: { tiles: Tile[] }) {
  const t = useT();
  return (
    <ul className="tiles">
      {tiles.map(x => (
        <li key={x.en} className="tile" data-ok={x.ok || undefined}>
          <span className="tile-pic"><x.icon aria-hidden="true" /></span>
          <span className="tile-mark" aria-label={x.ok ? t('వర్తిస్తుంది', 'covered') : t('వర్తించదు', 'not covered')}>
            {x.ok ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}</span>
          <span className="tile-label">{t(x.te, x.en)}</span>
        </li>))}
    </ul>
  );
}

/** Money as something you can see the size of: one coin per ₹10,000, the amount written once, large. */
export function Coins({ amount, clip, note }: { amount: number; clip: Clip; note: string }) {
  const coins = Math.round(amount / 10000);
  return (
    <div className="coins-card">
      <div className="coins" aria-hidden="true">
        {Array.from({ length: coins }, (_, i) => <span key={i} className="coin" style={{ ['--i' as string]: i }} />)}
      </div>
      <div className="coins-text">
        <b className="num">₹{amount.toLocaleString('en-IN')}</b>
        <span>{note}</span>
      </div>
      <Hear clip={clip} label={note} />
    </div>
  );
}

/** A deadline as days you can count on your fingers; today is lit, the last day is marked. */
export function DayStrip({ days, clip, label }: { days: string[]; clip: Clip; label: string }) {
  return (
    <div className="daystrip-card">
      <ol className="daystrip">
        {days.map((d, i) => (
          <li key={d} data-today={i === 0 || undefined} data-last={i === days.length - 1 || undefined}>
            <span className="day-n num">{i + 1}</span><span className="day-name">{d}</span>
          </li>))}
      </ol>
      <div className="daystrip-foot"><b>{label}</b><Hear clip={clip} label={label} /></div>
    </div>
  );
}

/** One row of stepped-diamond ikat. `data-on` brings the dyed threads into register (see .ikat in demo.css). */
export function Ikat({ on, className = '' }: { on?: boolean; className?: string }) {
  return <div className={`ikat ${className}`} data-on={on || undefined} aria-hidden="true" />;
}
