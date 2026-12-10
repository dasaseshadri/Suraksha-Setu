// Volunteer screen copy (Telugu is a machine draft; it needs a native speaker's review) and number/date formatting.
import { useLang, useT } from '../../i18n/lang';
import type { Lang } from '../../i18n/lang';
import type { ReasonCode } from './api';

export function useCopy() {
  const t = useT();
  return {
    signIn: t('వాలంటీర్ లాగిన్', 'Volunteer sign-in'), pick: t('మీ పేరు ఎంచుకోండి', 'Choose your name'),
    prototype: t('నమూనా లాగిన్ · పాస్‌వర్డ్ లేదు', 'Prototype sign-in · no password'), families: (n: number) => t(`${n} లబ్ధిదారులు`, n === 1 ? '1 beneficiary' : `${n} beneficiaries`),
    search: t('పేరు లేదా గ్రామం వెతకండి', 'Search name or village'), needs: t('చర్య అవసరం', 'Needs action'),
    noMatch: t('ఈ ఫిల్టర్లకు ఎవరూ లేరు', 'No beneficiaries match these filters'), noFamilies: t('మీకు ఇంకా లబ్ధిదారులను కేటాయించలేదు', 'No beneficiaries are assigned to you yet'),
    signOut: t('సైన్ అవుట్', 'Sign out'), backToList: t('లబ్ధిదారుల జాబితా', 'All beneficiaries'), title: t('లబ్ధిదారులు', 'Beneficiaries'),
    totals: { beneficiaries: t('లబ్ధిదారులు', 'Beneficiaries'), lapsed: t('గడువు ముగిసిన బీమాలు', 'Lapsed policies'), renewals: t('30 రోజుల్లో రెన్యువల్', 'Renewals in 30 days') },
    filters: t('ఫిల్టర్లు', 'Filters'), clear: t('ఫిల్టర్లు తీసివేయండి', 'Clear filters'), statusLabel: t('స్థితి', 'Status'), allStatus: t('అన్నీ', 'All'),
    noAction: t('చర్య అవసరం లేదు', 'No action needed'), allVillages: t('అన్ని గ్రామాలు', 'All villages'), allLanguages: t('అన్ని భాషలు', 'All languages'),
    allTypes: t('అన్ని రకాలు', 'All types'), village2: t('గ్రామం', 'Village'),
    policyType: { health: t('ఆరోగ్య', 'Health'), life: t('జీవిత', 'Life'), accident: t('ప్రమాద', 'Accident'), crop: t('పంట', 'Crop'), livestock: t('పశు', 'Livestock'), government: t('ప్రభుత్వ', 'Government') } as Record<string, string>,
    col: { name: t('లబ్ధిదారు', 'Beneficiary'), village: t('గ్రామం', 'Village'), language: t('భాష', 'Language'), policies: t('బీమాలు', 'Policies'), next: t('తదుపరి రెన్యువల్', 'Next renewal'), status: t('చర్య అవసరం', 'Needs action') },
    showing: (from: number, to: number, total: number) => t(`${from}–${to} / ${total}`, `Showing ${from}–${to} of ${total}`), prev: t('వెనుకకు', 'Previous'), next: t('తర్వాత', 'Next'),
    sortBy: (col: string) => t(`${col} ప్రకారం క్రమం`, `Sort by ${col}`), noneYet: t('—', '—'),
    reason: (code: ReasonCode, n: number) => ({
      deadline_running: t('క్లెయిమ్ గడువు నడుస్తోంది', 'Claim deadline running'), lapsed: t('గడువు ముగిసింది', n > 1 ? `${n} lapsed` : 'Lapsed'),
      renewal_due: t('త్వరలో రెన్యువల్', 'Renewal due'), visit_task: t('సందర్శన పని', 'Visit task'), unreviewed: t('ధృవీకరణ కాలేదు', 'Not verified'),
    })[code],
    status: { active: t('చెల్లుబాటులో ఉంది', 'Active'), lapsed: t('గడువు ముగిసింది', 'Lapsed'), renewal_due: t('త్వరలో రెన్యువల్', 'Renewal due') },
    tabs: { overview: t('అవలోకనం', 'Overview'), policies: t('బీమాలు', 'Policies'), documents: t('పత్రాలు', 'Documents') },
    taskStatus: { open: t('తెరిచి ఉంది', 'Open'), in_progress: t('జరుగుతోంది', 'In progress'), completed: t('పూర్తయింది', 'Done') },
    tasks: t('సందర్శన పనులు', 'Visit tasks'), noTasks: t('పనులు లేవు', 'No visit tasks'), due: t('గడువు', 'Due'), done: t('పూర్తయింది', 'Mark done'), reopen: t('మళ్ళీ తెరవండి', 'Reopen'),
    members: t('కుటుంబ సభ్యులు', 'Members'), details: t('కుటుంబ వివరాలు', 'Family details'), village: t('గ్రామం', 'Village'), language: t('భాష', 'Language'),
    relation: { self: t('స్వయంగా', 'Self'), spouse: t('భార్య/భర్త', 'Spouse'), child: t('బిడ్డ', 'Child'), parent: t('తల్లిదండ్రులు', 'Parent'), other: t('ఇతరులు', 'Other') },
    relationLabel: t('సంబంధం', 'Relation'), name: t('పేరు', 'Name'), birthYear: t('పుట్టిన సంవత్సరం', 'Birth year'), addMember: t('సభ్యుడిని చేర్చండి', 'Add a member'),
    edit: t('మార్చండి', 'Edit'), save: t('సేవ్ చేయండి', 'Save'), cancel: t('రద్దు', 'Cancel'), saving: t('సేవ్ అవుతోంది…', 'Saving…'),
    policyNo: t('పాలసీ నంబర్', 'Policy no.'), renewal: t('రెన్యువల్ తేదీ', 'Renewal date'), sum: t('బీమా మొత్తం', 'Sum insured'), premium: t('ప్రీమియం', 'Premium'),
    nominee: t('నామినీ', 'Nominee'), none: t('లేదు', 'None'), insured: t('బీమా పొందేవారు', 'Insured'), source: t('మూలం', 'Source'),
    verifiedBy: (who: string, when: string) => t(`${who} ధృవీకరించారు · ${when}`, `Verified by ${who} · ${when}`), notVerified: t('ఇంకా ధృవీకరించలేదు', 'Not verified yet'),
    verify: t('ధృవీకరించండి', 'Verify'), editedNote: t('మార్చిన తర్వాత మళ్ళీ ధృవీకరించాలి', 'A change needs to be verified again'),
    upload: t('పత్రం అప్లోడ్ చేయండి', 'Upload a document'), policy: t('బీమా', 'Policy'), type: t('రకం', 'Type'), chooseFile: t('ఫైల్ ఎంచుకోండి (PDF, JPEG, PNG)', 'Choose a file (PDF, JPEG, PNG)'),
    docType: { policy_copy: t('పాలసీ కాపీ', 'Policy copy'), supporting_record: t('సహాయక రికార్డు', 'Supporting record'), other: t('ఇతరం', 'Other') } as Record<string, string>,
    preview: t('చూడండి', 'Preview'), attach: t('ఫైల్ జత చేయండి', 'Attach a file'), noFile: t('ఫైల్ ఇంకా జత చేయలేదు', 'No file attached yet'), openTab: t('కొత్త ట్యాబ్‌లో తెరవండి', 'Open in a new tab'),
    closePreview: t('మూసివేయండి', 'Close preview'), uploading: t('అప్లోడ్ అవుతోంది…', 'Uploading…'), noDocs: t('ఈ కుటుంబానికి పత్రాలు లేవు', 'This family has no documents yet'),
    retry: t('మళ్ళీ ప్రయత్నించండి', 'Try again'), loading: t('లోడ్ అవుతోంది…', 'Loading…'),
    error: (code: string) => ({
      network: t('సర్వర్‌ను చేరలేకపోయాం. బ్యాకెండ్ నడుస్తోందో చూడండి.', 'Cannot reach the server. Check that the backend is running.'),
      not_found: t('ఈ కుటుంబం కనిపించలేదు', 'This family was not found'), unsupported_type: t('PDF, JPEG లేదా PNG ఫైల్ మాత్రమే', 'Only PDF, JPEG or PNG files'),
      file_too_large: t('ఫైల్ 10 MB కంటే చిన్నదిగా ఉండాలి', 'The file must be smaller than 10 MB'), empty_file: t('ఫైల్ ఖాళీగా ఉంది', 'The file is empty'),
      invalid_values: t('విలువలు సరిగా లేవు', 'Those values are not valid'), rate_limited: t('కొంచెం తర్వాత ప్రయత్నించండి', 'Too many attempts, try again in a minute'),
    } as Record<string, string>)[code] ?? t('ఏదో తప్పు జరిగింది', 'Something went wrong'),
  };
}

export const LANG_NAME: Record<string, string> = { te: 'తెలుగు', en: 'English', hi: 'हिन्दी', kn: 'ಕನ್ನಡ', ta: 'தமிழ்' };

export function useFormat() {
  const { lang } = useLang();
  return {
    rupees: (n: number) => `₹${n.toLocaleString('en-IN')}`,
    date: (iso: string) => dateFormat(iso, lang),
    size: (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`),
  };
}

function dateFormat(iso: string, lang: Lang): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(lang === 'te' ? 'te-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
