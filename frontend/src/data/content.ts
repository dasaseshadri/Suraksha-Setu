// All on-screen Telugu. MACHINE DRAFT: needs native-speaker review before anyone outside the team sees it.
// English glosses are for the hackathon judges only (decision: Telugu-only product).
// Didi's spoken lines live in voice-lines.json (one source for the caption and the recorded clip).
import LINES from './voice-lines.json';

export const V = LINES;

export type FnId = 'policies' | 'covered' | 'dates' | 'sos';

// Text the Live pill, the consent sheet and the claim checklist tool use. Machine draft: needs a native speaker.
export const T = {
  checkPhotos: 'దెబ్బతిన్న పంట ఫోటోలు',
  checkReceipt: 'పంట బీమా నమోదు రసీదు',
  checkPassbook: 'బ్యాంకు పాస్‌బుక్',
  liveConnecting: 'దీదీని కలుపుతున్నాం…',
  liveListening: 'దీదీ వింటున్నారు',
  liveYouSpeak: 'మీ మాట వింటున్నారు',
  liveReconnecting: (n: number) => `మళ్ళీ కలుపుతున్నాం · ${n}/3`,
  liveClosedSilence: 'మాట ఆగింది · మళ్ళీ దీదీని తాకండి',
  liveClosedLimit: 'సమయం అయిపోయింది · మళ్ళీ దీదీని తాకండి',
  liveClosedOffline: 'నెట్ లేదు · కార్డులు ఇక్కడే ఉన్నాయి',
  liveErr: {
    no_key: 'ప్రత్యక్ష మాట ఇప్పుడు లేదు',
    token: 'దీదీని కలపలేకపోయాం',
    network: 'నెట్ సరిగా లేదు',
    mic_denied: 'మైక్ అనుమతి లేదు',
  },
  consentTitle: 'దీదీతో నేరుగా మాట్లాడదామా?',
  consentVoice: 'మీ మాట గూగుల్ సర్వర్‌కు వెళ్తుంది. దీదీ జవాబు చెప్పడానికే.',
  consentPrivate: 'మీ ఇంటిపేరు, ఆధార్, ఖాతా నంబర్లు పంపము.',
  consentStop: 'ఎప్పుడు ఆపాలన్నా దీదీని తాకండి.',
  consentYes: 'సరే, మాట్లాడదాం',
  consentNo: 'వద్దు',
};
