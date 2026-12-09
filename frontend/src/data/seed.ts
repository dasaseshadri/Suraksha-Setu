// SYNTHETIC sample family for the prototype. Not real people, not Trust-approved content (PRODUCT.md "Evidence on hand").
// Scheme facts are simplified from public scheme rules and must be checked before any real use.
import { Milk, HeartPulse, ShieldPlus, Sprout, UserRound, type LucideIcon } from 'lucide-react';
import type { Clip } from '../didi/voice';

export type PolicyId = 'crop' | 'life' | 'accident' | 'health' | 'livestock';
export type Status = 'active' | 'lapsed' | 'renewSoon';

export interface Policy {
  id: PolicyId; short: string; scheme: string; icon: LucideIcon; member: string; status: Status;
  sum: number; sumClip: Clip; detail: string; doc: string; src: string; note?: string; noteClip?: Clip;
  covered: string[]; notCovered: string[];
}

export const FAMILY = 'రమేష్, లక్ష్మి, వెంకయ్య';

export const POLICIES: Policy[] = [
  { id: 'accident', short: 'ప్రమాద బీమా', scheme: 'ప్రధాన మంత్రి సురక్ష బీమా యోజన', icon: ShieldPlus, member: 'లక్ష్మి', status: 'lapsed',
    sum: 200000, sumClip: 'num_2l', detail: 'ఏటా బ్యాంకు ఖాతా నుండి ప్రీమియం', doc: 'బ్యాంకు నమోదు ఫారం', src: 'మూలం: బ్యాంకు నమోదు ఫారం ఫోటో',
    note: '31 మే 2026 న ప్రీమియం ఖాతా నుండి కట్ కాలేదు', noteClip: 'lapsed',
    covered: ['ప్రమాదంలో మరణం', 'ప్రమాదంలో పూర్తి వైకల్యం', 'ప్రమాదంలో పాక్షిక వైకల్యం'],
    notCovered: ['జబ్బు వల్ల మరణం', 'ప్రీమియం కట్ కాని సంవత్సరంలో జరిగినది'] },
  { id: 'livestock', short: 'గేదె బీమా', scheme: 'పశు బీమా పథకం', icon: Milk, member: 'వెంకయ్య', status: 'renewSoon',
    sum: 50000, sumClip: 'num_50k', detail: 'ముర్రా గేదె · చెవి ట్యాగ్ ఉంది', doc: 'పశు బీమా పత్రం', src: 'మూలం: పశు బీమా పత్రం ఫోటో',
    note: '14 జనవరి 2027 న రెన్యువల్', noteClip: 'date_buffalo',
    covered: ['జబ్బు వల్ల పశువు మరణం', 'ప్రమాదం వల్ల పశువు మరణం'],
    notCovered: ['చెవి ట్యాగ్ లేని పశువు', 'అమ్మేసిన లేదా దొంగిలించబడిన పశువు'] },
  { id: 'crop', short: 'పంట బీమా', scheme: 'ప్రధాన మంత్రి ఫసల్ బీమా యోజన', icon: Sprout, member: 'రమేష్', status: 'active',
    sum: 120000, sumClip: 'num_crop_sum', detail: 'రబీ 2026–27 · వేరుశనగ · 2 ఎకరాలు', doc: 'నమోదు రసీదు', src: 'మూలం: నమోదు రసీదు ఫోటో',
    covered: ['వర్షం, వరద, కరువు వల్ల పంట నష్టం', 'పురుగులు, తెగుళ్ళ వల్ల నష్టం', 'కోత తర్వాత పొలంలో ఆరబెట్టిన పంటకు అకాల వర్షం వల్ల నష్టం'],
    notCovered: ['యుద్ధం వల్ల నష్టం', 'కావాలని చేసిన నష్టం లేదా దొంగతనం', 'పశువులు మేయడం వల్ల నష్టం'] },
  { id: 'health', short: 'ఆరోగ్య బీమా', scheme: 'ఆయుష్మాన్ భారత్ (PM-JAY)', icon: HeartPulse, member: 'కుటుంబం అందరికీ', status: 'active',
    sum: 500000, sumClip: 'num_5l', detail: 'ఏటా కుటుంబానికి', doc: 'ఆరోగ్య కార్డు', src: 'మూలం: ఆరోగ్య కార్డు ఫోటో',
    covered: ['ఆసుపత్రిలో చేరి చేసే చికిత్స', 'చేరే ముందు, డిశ్చార్జ్ తర్వాత కొన్ని రోజుల ఖర్చులు', 'జాబితాలో ఉన్న ఆసుపత్రుల్లో డబ్బు కట్టకుండా'],
    notCovered: ['ఆసుపత్రిలో చేరకుండా చూపించుకునే ఖర్చులు', 'జాబితాలో లేని ఆసుపత్రులు'] },
  { id: 'life', short: 'జీవిత బీమా', scheme: 'ప్రధాన మంత్రి జీవన్ జ్యోతి బీమా యోజన', icon: UserRound, member: 'రమేష్', status: 'active',
    sum: 200000, sumClip: 'num_2l', detail: 'ఏటా బ్యాంకు ఖాతా నుండి ప్రీమియం', doc: 'బ్యాంకు నమోదు ఫారం', src: 'మూలం: బ్యాంకు నమోదు ఫారం ఫోటో',
    covered: ['ఏ కారణం వల్లనైనా మరణం'],
    notCovered: ['చేరిన మొదటి నెలలో, ప్రమాదం కాని మరణం', 'ప్రీమియం కట్ కాని సంవత్సరం'] },
];
export const policy = (id: PolicyId) => POLICIES.find(p => p.id === id)!;
