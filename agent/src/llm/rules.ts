// Deterministic language detection and keyword intent classification.
// Used when no LLM is configured or the LLM fails (SPEC 4.5), so the demo never depends on the model.
import type { IncidentType, Intent, Lang } from '../domain.js';

const SCRIPTS: [Lang, RegExp][] = [
  ['te', /[ఀ-౿]/g],
  ['hi', /[ऀ-ॿ]/g],
  ['ur', /[؀-ۿ]/g],
];

export function detectScript(text: string): Lang | null {
  let best: Lang | null = null;
  let bestCount = 0;
  for (const [lang, re] of SCRIPTS) {
    const count = text.match(re)?.length ?? 0;
    if (count > bestCount) [best, bestCount] = [lang, count];
  }
  return best;
}

const INCIDENT_WORDS: [IncidentType, string[]][] = [
  ['CROP_LOSS', ['crop', 'harvest', 'paddy', 'cotton', 'fasal', 'panta', 'పంట', 'వరి', 'పత్తి', 'फसल', 'धान', 'فصل', 'کھیت']],
  ['LIVESTOCK_DEATH', ['cow', 'buffalo', 'goat', 'sheep', 'animal', 'cattle', 'పశువు', 'ఆవు', 'గేదె', 'మేక', 'गाय', 'भैंस', 'बकरी', 'पशु', 'گائے', 'بھینس', 'بکری', 'جانور', 'مویشی']],
  ['HOSPITALIZATION', ['hospital', 'admitted', 'surgery', 'operation', 'ఆసుపత్రి', 'ఆస్పత్రి', 'అస్పత్రి', 'अस्पताल', 'भर्ती', 'ہسپتال', 'اسپتال']],
  ['ACCIDENT', ['accident', 'injured', 'injury', 'ప్రమాద', 'గాయ', 'दुर्घटना', 'चोट', 'حادثہ', 'چوٹ']],
  ['HOUSE_DAMAGE', ['house', 'roof', 'home', 'ఇల్లు', 'ఇంటి', 'घर', 'छत', 'گھر', 'چھت']],
];

const DAMAGE_WORDS = [
  'damage', 'damaged', 'loss', 'lost', 'destroyed', 'died', 'dead', 'death', 'flood', 'rain', 'drought', 'pest', 'fire',
  'నష్ట', 'పాడై', 'దెబ్బతి', 'చనిపో', 'మరణ', 'వర్షం', 'వరద', 'కరువు',
  'नुकसान', 'खराब', 'बर्बाद', 'मर', 'मृत्यु', 'बारिश', 'बाढ़', 'सूखा',
  'نقصان', 'خراب', 'تباہ', 'مر', 'موت', 'بارش', 'سیلاب', 'خشک',
];

const INTENT_WORDS: [Intent, string[]][] = [
  ['UPLOAD_DOCUMENT', ['upload', 'add document', 'send document', 'photo of', 'అప్‌లోడ్', 'అప్లోడ్', 'పత్రం జోడ', 'अपलोड', 'दस्तावेज़ जोड़', 'اپلوڈ', 'اپ لوڈ']],
  ['RENEWAL_STATUS', ['renew', 'renewal', 'expire', 'expiry', 'due date', 'పునరుద్ధరణ', 'రెన్యూ', 'గడువు', 'नवीनीकरण', 'रिन्यू', 'समाप्त', 'تجدید', 'رینیو', 'میعاد']],
  ['COVERAGE_QA', ['cover', 'covered', 'covers', 'include', 'exclusion', 'కవర్', 'వర్తిస్త', 'कवर', 'शामिल', 'کور', 'شامل']],
  ['DOCUMENT_STATUS', ['my documents', 'missing document', 'which documents do i have', 'నా పత్రాలు', 'मेरे दस्तावेज़', 'میری دستاویزات']],
  ['CLAIM_CHECKLIST', ['document', 'documents', 'checklist', 'papers', 'claim', 'పత్రాలు', 'క్లెయిమ్', 'दस्तावेज़', 'कागज', 'दावा', 'دستاویز', 'کاغذات', 'دعوی', 'کلیم']],
  ['MY_POLICIES', ['policy', 'policies', 'insurance', 'పాలసీ', 'బీమా', 'पॉलिसी', 'बीमा', 'پالیسی', 'بیمہ']],
  ['SMALLTALK', ['hello', 'hi', 'namaste', 'namaskar', 'thank', 'నమస్తే', 'నమస్కారం', 'ధన్యవాద', 'नमस्ते', 'धन्यवाद', 'السلام', 'شکریہ', 'آداب']],
];

// Latin words match whole-word (short ones exactly, longer ones as prefixes: "renew" matches "renewal").
function has(text: string, words: string[]): boolean {
  return words.some((w) => {
    if (!/^[a-z ]+$/.test(w)) return text.includes(w);
    return new RegExp(w.length <= 3 ? `\\b${w}\\b` : `\\b${w}`, 'i').test(text);
  });
}

const words = (intent: Intent) => INTENT_WORDS.find(([i]) => i === intent)![1];

export function classifyByRules(raw: string): { intent: Intent; incidentType: IncidentType | null; confidence: number } {
  const text = raw.toLowerCase();
  const incidentType = INCIDENT_WORDS.find(([, w]) => has(text, w))?.[0] ?? null;
  const damage = has(text, DAMAGE_WORDS);
  const asksCover = has(text, words('COVERAGE_QA'));
  const asksDocs = has(text, words('CLAIM_CHECKLIST'));

  if (has(text, words('UPLOAD_DOCUMENT'))) return { intent: 'UPLOAD_DOCUMENT', incidentType, confidence: 0.8 };
  if (has(text, words('RENEWAL_STATUS'))) return { intent: 'RENEWAL_STATUS', incidentType: null, confidence: 0.75 };
  if (asksCover) return { intent: 'COVERAGE_QA', incidentType, confidence: 0.7 };
  if (has(text, words('DOCUMENT_STATUS'))) return { intent: 'DOCUMENT_STATUS', incidentType, confidence: 0.7 };
  if (asksDocs && !damage) return { intent: 'CLAIM_CHECKLIST', incidentType, confidence: 0.7 };
  if (damage || (incidentType && incidentType !== 'HOUSE_DAMAGE')) {
    return { intent: 'REPORT_INCIDENT', incidentType: incidentType ?? 'OTHER', confidence: incidentType ? 0.85 : 0.6 };
  }
  if (asksDocs) return { intent: 'CLAIM_CHECKLIST', incidentType, confidence: 0.7 };
  if (has(text, words('MY_POLICIES'))) return { intent: 'MY_POLICIES', incidentType: null, confidence: 0.7 };
  if (has(text, words('SMALLTALK'))) return { intent: 'SMALLTALK', incidentType: null, confidence: 0.8 };
  return { intent: 'OUT_OF_SCOPE', incidentType: null, confidence: 0.3 };
}

const DIGITS = /[0-9౦-౯०-९٠-٩۰-۹]/;

/** Guardrail for LLM-written text: no numerals of any script, right script, short, no links. */
export function isSafeOpening(text: string, lang: Lang): boolean {
  if (!text || text.length > 220 || DIGITS.test(text) || /https?:|www\./i.test(text) || text.includes('{{')) return false;
  return lang === 'en' ? detectScript(text) === null : detectScript(text) === lang;
}
