// Agent screen: Didi (waist-up, turned toward the sources) explains; the right side shows the answer as pictures and,
// below, the exact passage in the family's own paper, highlighted and numbered, so a son or a bank clerk can check it.
// Scripted with the existing Telugu clips; in English mode the caption is an English gloss of what she says.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Camera, FileCheck2, Landmark, Mic } from 'lucide-react';
import { hush, play, type Clip } from '../didi/voice';
import { V } from '../data/content';
import type { Mood } from '../didi/face';
import { didi } from '../didi/DidiStage';
import { useLang, useT } from '../i18n/lang';
import { CROP_TILES, Coins, DayStrip, Tiles } from './visuals';
import { GenPanel, requestGen, type Gen } from '../a2ui/GenPanel';
import { LivePill } from '../live/LivePill';
import { LiveConsent } from '../live/LiveConsent';
import { useLive } from '../live/useLive';
import type { QId } from '../live/liveMap';

type T = ReturnType<typeof useT>;
interface Answer {
  q: string; mood: Mood; clips: Clip[]; doc: string; page: string;
  source: { before: string; mark: string; after: string };
  body: ReactNode;
}
const EN: Partial<Record<Clip, string>> = {
  ask: 'What do you need today?',
  fn_covered: "What's covered: here you can see which insurance covers what.",
  num_crop_sum: 'One lakh twenty thousand rupees.',
  crop: 'Oh no, did the rain damage your crop? Don’t worry. This card shows how much time you have to tell the insurer.',
  num_72h: 'Seventy-two hours.',
  page_dates: 'These are your coming important dates. The nearest is on top.',
  date_rabi: 'Rabi crop insurance enrolment closes on December thirty-first.',
};
const answers = (t: T): Record<QId, Answer> => ({
  covered: {
    q: t('నా పంట బీమా దేనికి వర్తిస్తుంది?', 'What does my crop insurance cover?'), mood: 'reassuring', clips: ['fn_covered', 'num_crop_sum'],
    doc: 'PMFBY Policy Schedule · Rabi 2026–27', page: 'p. 2',
    source: { before: 'Sum insured: ₹1,20,000 for groundnut, 2 acres. ', mark: 'Risks covered: yield loss due to drought, dry spell, flood, inundation, hailstorm, pests and diseases.', after: ' Losses arising from theft, malicious damage or war are excluded. Claims are settled to the bank account linked at enrolment.' },
    body: <><Tiles tiles={CROP_TILES} /><Coins amount={120000} clip="num_crop_sum" note={t('గరిష్ఠంగా వచ్చే డబ్బు', 'The most you can receive')} /></>,
  },
  deadline: {
    q: t('పంట దెబ్బతింటే ఎప్పటిలోగా చెప్పాలి?', 'Crop damaged: how soon must I report?'), mood: 'concerned', clips: ['crop', 'num_72h'],
    doc: 'PMFBY Operational Guidelines · §17', page: 'p. 41',
    source: { before: 'Localised calamities: hailstorm, landslide, inundation, cloud burst. ', mark: 'The insured farmer shall intimate the loss within 72 hours of its occurrence', after: ' to the insurance company, the bank or the agriculture department, through the toll-free number or the crop insurance app.' },
    body: <>
      <DayStrip days={[t('ఈ రోజు', 'Today'), t('రేపు', 'Tomorrow'), t('ఎల్లుండి', 'Day after')]} clip="num_72h" label={t('72 గంటల్లో చెప్పాలి', 'Report within 72 hours')} />
      <ul className="checklist">
        <li><Camera aria-hidden="true" />{t('దెబ్బతిన్న పంట ఫోటోలు', 'Photos of the damage')}</li>
        <li><FileCheck2 aria-hidden="true" />{t('నమోదు రసీదు', 'Enrolment receipt')}</li>
        <li><Landmark aria-hidden="true" />{t('బ్యాంకు పాస్‌బుక్', 'Bank passbook')}</li>
      </ul></>,
  },
  dates: {
    q: t('నా బీమా తేదీలు ఏవి?', 'Which dates matter for me?'), mood: 'neutral', clips: ['page_dates', 'date_rabi'],
    doc: 'Bank enrolment receipt · PMFBY', page: 'p. 1',
    source: { before: 'Farmer: Ramesh (sample). Crop: groundnut. Season: Rabi 2026–27. ', mark: 'Last date for enrolment / premium debit: 31-12-2026.', after: ' Premium ₹1,800 debited from SB a/c ending ••42.' },
    body: (
      <ol className="date-cards">
        <li data-soon><b className="num">31</b><span>{t('డిసెంబర్', 'December')}</span><em>{t('రబీ నమోదు చివరి తేదీ', 'Last day for rabi enrolment')}</em></li>
        <li><b className="num">14</b><span>{t('జనవరి', 'January')}</span><em>{t('గేదె బీమా రెన్యువల్', 'Buffalo insurance renewal')}</em></li>
        <li><b className="num">31</b><span>{t('మే', 'May')}</span><em>{t('జీవన్ జ్యోతి ప్రీమియం', 'Life cover premium')}</em></li>
      </ol>),
  },
});
const ORDER: QId[] = ['covered', 'deadline', 'dates'];

export function Agent({ initial }: { initial?: string }) {
  const { lang } = useLang();
  const t = useT();
  const A = answers(t);
  const [qid, setQid] = useState<QId | null>(null);
  const [clip, setClip] = useState<Clip>('ask');
  const [step, setStep] = useState(0);            // 0 nothing shown, 1 pictures, 2 source
  const flow = useRef(0);
  const mark = useRef<HTMLElement>(null);
  const [gen, setGen] = useState<Gen | null>(null);
  const genSeq = useRef(0);                              // newest show_ui wins
  const live = useLive(lang, (v, call) => {
    flow.current++;                                      // cancel any scripted answer still playing
    if (v === 'ui') {
      if (call.name !== 'show_ui') return;
      const me = ++genSeq.current;
      setGen({ kind: 'loading' }); setStep(1);
      void requestGen(call.what, call.facts, lang).then(g => { if (me === genSeq.current) setGen(g); });
      return;
    }
    genSeq.current++; setGen(null); setQid(v); setStep(2);   // Live already sets her mood; no clips here
  });

  const handleFollowUp = (prompt: string) => {
    if (live.busy) {
      live.sendText(prompt);
      return;
    }
    const me = ++genSeq.current;
    setGen({ kind: 'loading' }); setStep(1);
    void requestGen(prompt, [], lang).then(g => { if (me === genSeq.current) setGen(g); });
  };

  const ask = async (id: QId) => {
    live.stop(); genSeq.current++; setGen(null);
    const my = ++flow.current;
    hush();
    setQid(id); setStep(0); didi.mood = 'thinking'; didi.present = true;
    await new Promise(r => setTimeout(r, 500));
    if (my !== flow.current) return;
    didi.mood = A[id].mood; setStep(1);
    for (const c of A[id].clips) {
      if (my !== flow.current) return;
      setClip(c);
      await play(c);
      if (my !== flow.current) return;
      setStep(2);
    }
  };
  useEffect(() => {
    didi.present = true; didi.mood = 'neutral';
    if (initial && initial in A) void ask(initial as QId);
    return () => { flow.current++; hush(); didi.present = false; };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (step === 2) mark.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [step, qid]);

  const a = qid ? A[qid] : null;
  const toMark = () => mark.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  return (
    <div className="AG">
      <section className="AG-left">
        <div className="AG-plate" data-didi-clip>
          <div className="AG-slot" data-didi-slot="agent" data-span="waist" data-yaw="-10" data-k="2.5" />
        </div>
        <p className="AG-caption" aria-live="polite">
          {live.busy && live.caption ? <span lang={lang}>{live.caption}</span> : t(V[clip], EN[clip] ?? V[clip])}
        </p>
        <LivePill state={live.state} />
        <div className="AG-asks">
          {ORDER.map(id => (
            <button key={id} type="button" className="chip" aria-pressed={qid === id} onClick={() => void ask(id)}>{A[id].q}</button>))}
          <button type="button" className="gold AG-mic" aria-pressed={live.busy} onClick={live.toggle}>
            <Mic aria-hidden="true" />{live.busy ? t('ఆపండి', 'Stop') : t('మాట్లాడండి', 'Speak')}
          </button>
        </div>
      </section>

      <section className="AG-right">
        <div className="AG-answer" data-show={step >= 1 || gen ? true : undefined}>
          {gen ? <GenPanel gen={gen} lang={lang} onPrompt={handleFollowUp} /> : <>
            <h2>{a ? a.q : t('దీదీ జవాబు ఇక్కడ బొమ్మలతో వస్తుంది', "Didi's answer appears here, in pictures")}</h2>
            {a && step >= 1 ? <div className="AG-answer-body" key={qid}>{a.body}
              <button type="button" className="cite" onClick={toMark}>
                <span className="cite-n num">1</span>{t('కాగితంలో చూడండి', 'See it in the paper')} · <span className="num">{a.page}</span></button></div>
              : <p className="AG-empty">{t('ఒక ప్రశ్న నొక్కండి, లేదా మాట్లాడండి.', 'Tap a question, or speak.')}</p>}
          </>}
        </div>
        <div className="AG-doc" data-show={!gen && step >= 2 ? true : undefined}>
          <header><b lang="en">{a?.doc ?? t('మీ కాగితం', 'Your paper')}</b><span className="num">{a?.page}</span><em>{t('నమూనా పత్రం', 'Sample document')}</em></header>
          <div className="AG-paper" lang="en">
            {a ? <p>{a.source.before}<mark ref={mark}><span className="cite-n num" aria-label="source 1">1</span>{a.source.mark}</mark>{a.source.after}</p>
              : <p className="AG-empty">{t('దీదీ చెప్పిన మాట మీ కాగితంలో ఎక్కడ ఉందో ఇక్కడ చూపిస్తారు.', 'Where Didi’s words come from in your paper shows up here.')}</p>}
          </div>
        </div>
      </section>
      <LiveConsent open={live.asking} onAnswer={live.answerConsent} />
    </div>
  );
}
