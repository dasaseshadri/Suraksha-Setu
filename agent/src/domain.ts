import { z } from 'zod';

export const LANGS = ['en', 'te', 'hi', 'ur'] as const;
export const Lang = z.enum(LANGS);
export type Lang = z.infer<typeof Lang>;

export const INTENTS = [
  'MY_POLICIES',
  'POLICY_DETAIL',
  'COVERAGE_QA',
  'REPORT_INCIDENT',
  'CLAIM_CHECKLIST',
  'DOCUMENT_STATUS',
  'UPLOAD_DOCUMENT',
  'RENEWAL_STATUS',
  'SMALLTALK',
  'OUT_OF_SCOPE',
] as const;
export const Intent = z.enum(INTENTS);
export type Intent = z.infer<typeof Intent>;

export const INCIDENT_TYPES = [
  'CROP_LOSS',
  'LIVESTOCK_DEATH',
  'HOSPITALIZATION',
  'ACCIDENT',
  'HOUSE_DAMAGE',
  'DEATH',
  'OTHER',
] as const;
export const IncidentType = z.enum(INCIDENT_TYPES);
export type IncidentType = z.infer<typeof IncidentType>;

export const POLICY_TYPES_FOR_INCIDENT: Record<IncidentType, string[]> = {
  CROP_LOSS: ['CROP'],
  LIVESTOCK_DEATH: ['LIVESTOCK'],
  HOSPITALIZATION: ['HEALTH'],
  ACCIDENT: ['ACCIDENT'],
  DEATH: ['LIFE', 'ACCIDENT'],
  HOUSE_DAMAGE: [],
  OTHER: [],
};

export const DOC_TYPES = [
  'POLICY_DOCUMENT',
  'ID_PROOF',
  'BANK_DETAILS',
  'LOSS_ASSESSMENT',
  'SUPPORTING_PHOTOS',
  'CLAIM_FORM',
] as const;
export const DocType = z.enum(DOC_TYPES);
export type DocType = z.infer<typeof DocType>;

export type Role = 'BENEFICIARY' | 'FIELD_WORKER';

export type Principal = {
  userId: string;
  name: string;
  role: Role;
  familyIds: string[];
  preferredLanguage: Lang;
};

export type I18nText = Partial<Record<Lang, string>> & { en: string };

export function pick(text: I18nText | null | undefined, lang: Lang): string {
  if (!text) return '';
  return text[lang] ?? text.en;
}
