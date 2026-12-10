// Transcript watcher (spec section 6): the backstop behind masking. Pure function, no imports, unit-tested in tools/guard.test.mjs.
// check() sees the whole turn's caption so far and returns a trip reason, or null when the text is clean.

// MACHINE DRAFT: every list below is machine-written and needs native Telugu review before any real use.
const TELUGU_DIGIT = /[౦-౯]/;
const ASCII_RUN = /[0-9]{2,}/;

// Telugu number words (substring match: Telugu is agglutinative, \b does not work on it).
const NUMBER_WORDS = ['వెయ్యి', 'లక్ష', 'కోటి', 'వంద', 'ఇరవై', 'ముప్పై', 'నలభై', 'యాభై', 'అరవై', 'డెబ్బై', 'ఎనభై', 'తొంభై',
  'పది', 'పన్నెండు', 'పద్నాలుగు', 'పదిహేను'];
// Money and date words. A number word only trips when one of these is close by.
const MONEY_DATE_WORDS = ['రూపాయ', 'రూ.', '₹', 'డబ్బు', 'మొత్తం', 'బీమా మొత్తం', 'తేదీ', 'తేది', 'గడువు', 'జనవరి', 'ఫిబ్రవరి', 'మార్చి', 'ఏప్రిల్',
  'మే ', 'జూన్', 'జూలై', 'ఆగస్టు', 'సెప్టెంబర్', 'అక్టోబర్', 'నవంబర్', 'డిసెంబర్', 'సంవత్సరం', 'నెల', 'గంటలు', 'రోజులు', 'ప్రీమియం'];

// English number + money/date words (whole-word match so 'ten' never trips 'listen' or 'written').
const EN_NUMBER_RE = /\b(hundred|thousand|lakhs?|crores?|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|ten|twelve|fourteen|fifteen)\b/g;
const EN_MONEY_DATE_WORDS = ['rupee', 'rupees', 'rs.', '₹', 'amount', 'sum insured', 'premium', 'date', 'deadline',
  'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'year', 'month', 'hours', 'days'];
const NEAR = 30;   // characters

// Forbidden phrases: recommending, approving, eligibility, buying (Telugu + English). Lower-cased before matching.
const FORBIDDEN = [
  'మంజూరు అవుతుంది', 'మంజూరు అవుతుందని', 'మీకు అర్హత ఉంది', 'అర్హత ఉంది', 'కొనండి', 'కొనమని', 'ఉత్తమ', 'తీసుకోవాలి',
  'సిఫార్సు చేస్తున్నాను', 'తప్పకుండా వస్తుంది',
  'will be approved', 'is approved', 'you should buy', 'you should take', 'best policy', 'i recommend', 'you are eligible', 'you are entitled',
];

const nearEachOther = (text: string, a: string[], b: string[]): boolean => {
  for (const x of a) {
    for (let i = text.indexOf(x); i !== -1; i = text.indexOf(x, i + 1)) {
      const lo = Math.max(0, i - NEAR), hi = i + x.length + NEAR;
      const window = text.slice(lo, hi);
      if (b.some(y => window.includes(y))) return true;
    }
  }
  return false;
};

const nearRegex = (text: string, re: RegExp, b: string[]): boolean => {
  re.lastIndex = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const lo = Math.max(0, m.index - NEAR), hi = m.index + m[0].length + NEAR;
    const window = text.slice(lo, hi);
    if (b.some(y => window.includes(y))) return true;
  }
  return false;
};

/** Why this caption must not be spoken, or null when it is clean. */
export function check(text: string): string | null {
  const t = text.toLowerCase().replace(/\s+/g, ' ');
  if (ASCII_RUN.test(t)) return 'digits';
  if (TELUGU_DIGIT.test(t)) return 'telugu_digits';
  const phrase = FORBIDDEN.find(p => t.includes(p));
  if (phrase) return `forbidden:${phrase}`;
  if (nearEachOther(t, NUMBER_WORDS, MONEY_DATE_WORDS)) return 'number_words';
  if (nearRegex(t, EN_NUMBER_RE, EN_MONEY_DATE_WORDS)) return 'number_words';
  return null;
}
