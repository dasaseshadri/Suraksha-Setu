// Landing: a length of pattu. Didi stands on the maroon pallu (sticky, left) with the anchu border as the seam; the
// story runs on saffron silk (right). Each chapter crossing mid-screen sets her framing, mood and turn, and brings its
// ikat row into register. The last chapter turns the whole width into the pallu. Copy is a machine draft.
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, FileText, MessageSquare, School, Smartphone, Volume2 } from 'lucide-react';
import { play } from '../didi/voice';
import type { Mood } from '../didi/face';
import { didi, type Span } from '../didi/DidiStage';
import { useT } from '../i18n/lang';
import { CROP_TILES, Coins, DayStrip, Ikat, Tiles } from './visuals';

interface Chapter { span: Span; mood: Mood; yaw: number }
const CH: Chapter[] = [
  { span: 'full', mood: 'happy', yaw: 0 },
  { span: 'knee', mood: 'concerned', yaw: -6 },
  { span: 'waist', mood: 'thinking', yaw: -10 },
  { span: 'waist', mood: 'happy', yaw: -10 },
  { span: 'waist', mood: 'reassuring', yaw: -8 },
  { span: 'full', mood: 'happy', yaw: 0 },
];

/** The small print families actually receive (decorative here, so hidden from screen readers). */
function Papers() {
  const docs = [
    { h: 'PMFBY · Policy Schedule', l: ['Sum insured per hectare as notified by the State', 'Indemnity level 80% · threshold yield (TY)', 'Claims settled to the account linked at enrolment', 'Intimation of localised loss within 72 hours'] },
    { h: 'Ayushman Bharat · e-Card', l: ['Cover up to ₹5,00,000 per family per year', 'Cashless at empanelled hospitals only', 'Pre-existing conditions covered from day one'] },
    { h: 'PMJJBY · Enrolment Form', l: ['Annual renewal by auto-debit before 31 May', 'Risk cover ₹2,00,000 on death due to any cause', 'Lien period of 30 days from enrolment'] },
  ];
  return (
    <div className="papers" aria-hidden="true" lang="en">
      {docs.map((d, i) => (
        <div key={d.h} className="paper" style={{ ['--i' as string]: i }}>
          <b>{d.h}</b>{d.l.map(x => <span key={x}>{x}</span>)}
        </div>))}
    </div>
  );
}

function UploadPeek() {
  const t = useT();
  return (
    <div className="upload-peek">
      <div className="drop"><FileText aria-hidden="true" /><b>{t('కాగితం ఫోటో లేదా PDF', 'Photo or PDF of a paper')}</b><span>{t('ఇక్కడ వేయండి', 'Drop it here')}</span></div>
      <div className="file-row" data-done><span>{t('పంట బీమా రసీదు.jpg', 'crop-insurance-receipt.jpg')}</span><em>{t('దీదీ చదివారు', 'Didi has read it')}</em></div>
      <div className="file-row"><span>{t('ఆరోగ్య కార్డు.pdf', 'health-card.pdf')}</span><em>{t('చదువుతున్నారు…', 'Reading…')}</em><i style={{ ['--p' as string]: '62%' }} /></div>
      <p className="kept"><b>{t('దీదీ ఉంచినది:', 'What Didi kept:')}</b> {t('₹1,20,000 వరకు · వరద, కరువు, వడగళ్ళు · 72 గంటల్లో చెప్పాలి', 'up to ₹1,20,000 · flood, drought, hail · report within 72 hours')}</p>
    </div>
  );
}

function Routes() {
  const t = useT();
  const steps = [
    { icon: Smartphone, title: t('ఫోన్‌లోనే', 'On the phone'), text: t('నెట్ లేకపోయినా సేవ్ అవుతుంది', 'Saved even with no signal') },
    { icon: School, title: t('ట్రస్ట్ క్యాంపస్', 'Trust campus'), text: t('Wi-Fi దగ్గరికి రాగానే వెళ్తుంది', 'Goes out on campus Wi-Fi') },
    { icon: MessageSquare, title: 'SMS', text: t('అత్యవసరమైతే బీమా కంపెనీకి SMS', 'Urgent? An SMS to the insurer') },
  ];
  return (
    <ol className="routes">
      {steps.map(s => <li key={s.title}><span className="route-node"><s.icon aria-hidden="true" /></span><b>{s.title}</b><span>{s.text}</span></li>)}
    </ol>
  );
}

export function Landing({ go }: { go: (to: string) => void }) {
  const t = useT();
  const [ch, setCh] = useState(0);
  const story = useRef<HTMLElement>(null);

  useEffect(() => {
    const io = new IntersectionObserver(es => {
      for (const e of es) if (e.isIntersecting) setCh(Number((e.target as HTMLElement).dataset.ch));
    }, { rootMargin: '-45% 0px -45% 0px' });
    story.current?.querySelectorAll('[data-ch]').forEach(s => io.observe(s));
    return () => io.disconnect();
  }, []);
  useEffect(() => { didi.mood = CH[ch].mood; didi.present = CH[ch].yaw !== 0; }, [ch]);

  const meet = (
    <div className="cta-row">
      <button type="button" className="gold" onClick={() => go('#/home')}>{t('దీదీని కలవండి', 'Meet Didi')}<ArrowRight aria-hidden="true" /></button>
      <button type="button" className="ghost" onClick={() => void play('intro')}><Volume2 aria-hidden="true" />{t('దీదీ మాట వినండి', 'Hear Didi (Telugu)')}</button>
    </div>
  );
  const asks: [string, string, string][] = [
    ['covered', 'నా పంట బీమా దేనికి వర్తిస్తుంది?', 'What does my crop insurance cover?'],
    ['deadline', 'పంట దెబ్బతింటే ఎప్పటిలోగా చెప్పాలి?', 'Crop damaged: how soon must I report?'],
    ['dates', 'నా బీమా తేదీలు ఏవి?', 'Which dates matter for me?'],
  ];

  return (
    <div className="L" data-ch={ch}>
      <aside className="L-stage">
        <Ikat on className="ikat-edge" />
        <div className="L-plate" data-didi-clip>
          <div className="L-slot" data-didi-slot="landing" data-span={CH[ch].span} data-yaw={CH[ch].yaw} data-k="2.5" />
          <div className="L-loading">{t('దీదీ వస్తున్నారు…', 'Didi is on her way…')}</div>
        </div>
        <div className="L-zari" aria-hidden="true" />
        <Ikat on className="ikat-edge" />
      </aside>

      <main className="L-story" ref={story}>
        <section className="L-ch L-hero" data-ch="0">
          <h1 className="resolve">{t('బీమా కాగితం ఏమంటుందో, దీదీ మీ భాషలో చెబుతారు.', 'Didi tells you what your insurance paper says, in your language.')}</h1>
          <p className="lead">{t('మీ ఫోన్‌లో, మీ మాటల్లో. నెట్ లేకపోయినా.', 'On your phone, in your words. Even with no signal.')}</p>
          {meet}
          <div className="L-try">
            <span>{t('ఇప్పుడే అడగండి', 'Ask her now')}</span>
            {asks.map(([q, te, en]) => <a key={q} className="chip" href={`#/didi?q=${q}`}>{t(te, en)}</a>)}
          </div>
        </section>

        <section className="L-ch" data-ch="1">
          <Ikat on={ch >= 1} />
          <h2>{t('కాగితాలు ఉన్నాయి. అర్థం కావడం లేదు.', 'The papers are there. The meaning is not.')}</h2>
          <p className="lead">{t('పంట బీమా, ఆరోగ్య కార్డు, జీవన్ జ్యోతి. అన్నీ ఇంగ్లీషులో, చిన్న అక్షరాల్లో. గడువు దాటితే డబ్బు రాదు.',
            'Crop insurance, health card, life cover. All in English, in small print. Miss a deadline and the money never comes.')}</p>
          <Papers />
        </section>

        <section className="L-ch" data-ch="2">
          <Ikat on={ch >= 2} />
          <h2>{t('ఫోటో తీయండి. దీదీ చదువుతారు.', 'Take a photo. Didi reads it.')}</h2>
          <p className="lead">{t('కాగితం ఫోటో లేదా PDF పంపండి. ముఖ్యమైనవి మాత్రమే ఉంచి, మిగతావి వదిలేస్తారు.',
            'Send a photo or a PDF. She keeps only what matters and lets the rest go.')}</p>
          <UploadPeek />
        </section>

        <section className="L-ch" data-ch="3">
          <Ikat on={ch >= 3} />
          <h2>{t('గ్రాఫ్‌లు కాదు. బొమ్మలతో చెబుతారు.', 'No graphs. She explains with pictures.')}</h2>
          <p className="lead">{t('దేనికి వర్తిస్తుంది, ఎంత డబ్బు, ఎన్ని రోజుల్లో చెప్పాలి. చూసి, విని అర్థం చేసుకోండి.',
            'What is covered, how much money, how many days to report. See it, hear it, understand it.')}</p>
          <Tiles tiles={CROP_TILES} />
          <div className="pair">
            <Coins amount={120000} clip="num_crop_sum" note={t('పంట బీమా · గరిష్ఠం', 'Crop insurance · at most')} />
            <DayStrip days={[t('ఈ రోజు', 'Today'), t('రేపు', 'Tomorrow'), t('ఎల్లుండి', 'Day after')]} clip="num_72h" label={t('72 గంటల్లో చెప్పాలి', 'Report within 72 hours')} />
          </div>
        </section>

        <section className="L-ch" data-ch="4">
          <Ikat on={ch >= 4} />
          <h2>{t('నెట్ లేకపోయినా ఆగదు.', 'No signal does not stop it.')}</h2>
          <p className="lead">{t('మీ పని ఫోన్‌లోనే సేవ్ అవుతుంది. దారి దొరకగానే వెళ్తుంది.', 'Your work is saved on the phone and goes out the moment a route opens.')}</p>
          <Routes />
        </section>

        <section className="L-ch L-end" data-ch="5">
          <h2>{t('దీదీని కలవండి.', 'Meet Didi.')}</h2>
          <p className="lead">{t('మీ కుటుంబం బీమాలు, గడువులు, క్లెయిమ్. ఒకే చోట, ఒకే గొంతుతో.', "Your family's policies, deadlines and claims. One place, one voice.")}</p>
          {meet}
          <p className="L-note">{t('నమూనా: కుటుంబం, పత్రాలు, మొత్తాలు అన్నీ ఉదాహరణలు మాత్రమే.', 'Sample: every family, paper and amount here is an example.')}</p>
        </section>
      </main>
    </div>
  );
}
