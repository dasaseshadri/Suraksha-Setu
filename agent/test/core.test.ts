import { describe, expect, it } from 'vitest';
import { classifyDocument, extractFields, runChecks } from '../src/documents/pipeline.js';
import { numbersIn } from '../src/graph/payload.js';
import { fill, formatDate, joinList } from '../src/i18n/index.js';
import { classifyByRules, detectScript, isSafeOpening } from '../src/llm/rules.js';
import { calculateClaimReadiness, claimDeadline, daysBetween, renewalStatus } from '../src/tools/pure.js';

describe('calculateClaimReadiness', () => {
  const item = (docType: string, status: 'AVAILABLE' | 'MISSING' | 'EXPIRED', mandatory = true) => ({ docType, status, mandatory });

  it('matches the diagram sample: 3 of 6 = 50%', () => {
    const r = calculateClaimReadiness([
      item('POLICY_DOCUMENT', 'AVAILABLE'),
      item('ID_PROOF', 'AVAILABLE'),
      item('BANK_DETAILS', 'AVAILABLE'),
      item('LOSS_ASSESSMENT', 'MISSING'),
      item('SUPPORTING_PHOTOS', 'MISSING'),
      item('CLAIM_FORM', 'MISSING'),
    ]);
    expect(r).toEqual({ done: 3, total: 6, percent: 50, missing: ['LOSS_ASSESSMENT', 'SUPPORTING_PHOTOS', 'CLAIM_FORM'] });
  });

  it('counts expired as missing and ignores optional documents', () => {
    const r = calculateClaimReadiness([item('A', 'AVAILABLE'), item('B', 'EXPIRED'), item('C', 'MISSING', false)]);
    expect(r).toMatchObject({ done: 1, total: 2, percent: 50, missing: ['B'] });
  });

  it('handles no requirements without dividing by zero', () => {
    expect(calculateClaimReadiness([])).toMatchObject({ done: 0, total: 0, percent: 0 });
  });
});

describe('dates, renewals and deadlines', () => {
  it('computes day differences across months', () => {
    expect(daysBetween('2026-12-09', '2027-03-31')).toBe(112);
  });

  it.each([
    ['2026-12-29', 20, 'DUE_SOON', 30],
    ['2026-12-20', 11, 'DUE_SOON', 15],
    ['2026-12-14', 5, 'DUE_SOON', 7],
    ['2027-03-31', 112, 'OK', null],
    ['2026-12-01', -8, 'EXPIRED', null],
  ])('renewal for %s', (validTill, daysLeft, state, bucket) => {
    expect(renewalStatus(validTill, '2026-12-09')).toEqual({ daysLeft, state, bucket });
  });

  it('claim deadline = occurred on + intimation days', () => {
    expect(claimDeadline('2026-12-09', 7, '2026-12-09')).toEqual({ dueOn: '2026-12-16', daysLeft: 7 });
    expect(claimDeadline('2026-11-20', 7, '2026-12-09').daysLeft).toBeLessThan(0);
  });
});

describe('language and intent rules', () => {
  it.each([
    ['వర్షం వల్ల నా పంట నష్టపోయింది. ఏం చేయాలి?', 'te', 'REPORT_INCIDENT', 'CROP_LOSS'],
    ['मेरी गाय मर गई, क्या करूँ?', 'hi', 'REPORT_INCIDENT', 'LIVESTOCK_DEATH'],
    ['میرے شوہر ہسپتال میں داخل ہیں', 'ur', 'REPORT_INCIDENT', 'HOSPITALIZATION'],
    ['My crop was damaged due to rain', null, 'REPORT_INCIDENT', 'CROP_LOSS'],
    ['Which documents do I need for the claim?', null, 'CLAIM_CHECKLIST', null],
    ['When is my policy renewal?', null, 'RENEWAL_STATUS', null],
    ['Does my crop insurance cover flood?', null, 'COVERAGE_QA', 'CROP_LOSS'],
    ['I want to upload a document', null, 'UPLOAD_DOCUMENT', null],
    ['Namaste', null, 'SMALLTALK', null],
    ['Can you give me a loan?', null, 'OUT_OF_SCOPE', null],
  ])('%s', (text, lang, intent, incidentType) => {
    expect(detectScript(text)).toBe(lang);
    expect(classifyByRules(text)).toMatchObject({ intent, incidentType });
  });

  it('does not treat "his" as a greeting', () => {
    expect(classifyByRules('his phone').intent).toBe('OUT_OF_SCOPE');
  });
});

describe('guardrails', () => {
  it('rejects LLM openings with numbers, links or the wrong script', () => {
    expect(isSafeOpening('I am sorry about your crop. Let us get your claim ready.', 'en')).toBe(true);
    expect(isSafeOpening('You will get 5000 rupees.', 'en')).toBe(false);
    expect(isSafeOpening('మీకు ౫ రోజులు ఉన్నాయి', 'te')).toBe(false);
    expect(isSafeOpening('I am sorry about your crop.', 'te')).toBe(false);
    expect(isSafeOpening('See https://example.com', 'en')).toBe(false);
  });

  it('extracts numbers the way the answer guardrail compares them', () => {
    expect(numbersIn('₹50,000 by 16 December 2026, 3 of 6')).toEqual(['50000', '16', '2026', '3', '6']);
  });

  it('fill() refuses unknown placeholders', () => {
    expect(fill('{{a}} and {{b}}', { a: '1' })).toBeNull();
    expect(fill('{{a}}', { a: 'x' })).toBe('x');
  });

  it('formats dates and lists per language', () => {
    expect(formatDate('te', '2027-03-31')).toBe('31 మార్చి 2027');
    expect(joinList('en', ['A', 'B', 'C'])).toBe('A, B and C');
    expect(joinList('ur', ['A', 'B', 'C'])).toBe('A، B اور C');
  });
});

describe('document extraction (regex-first)', () => {
  const loss = `Crop Loss Assessment Report\nFarmer Name: Lakshmi Devi\nPolicy No: POLO01\nCrop: Paddy\nCause: Heavy rain\nDate of loss: 05/12/2026\nRef No: AO-2026-1123`;

  it('classifies and extracts a loss assessment, fixing O/0 in codes', () => {
    expect(classifyDocument(loss).docType).toBe('LOSS_ASSESSMENT');
    const fields = Object.fromEntries(extractFields('LOSS_ASSESSMENT', loss, 90).map((f) => [f.key, f.value]));
    expect(fields).toMatchObject({ policyNumber: 'POL001', name: 'Lakshmi Devi', dateOfLoss: '2026-12-05', crop: 'Paddy', referenceNumber: 'AO-2026-1123' });
  });

  it('keeps only the last 4 digits of an account number', () => {
    const fields = extractFields('BANK_DETAILS', 'Bank Passbook\nAccount Holder: Ravi Kumar\nAccount No: 123456784821\nIFSC: SBIN0001234', 90);
    expect(fields.find((f) => f.key === 'accountLast4')?.value).toBe('4821');
    expect(JSON.stringify(fields)).not.toContain('12345678');
  });

  it('fails NAME_MATCH for another family member and POLICY_MATCH for a foreign policy', () => {
    const checks = runChecks(
      [
        { key: 'name', value: 'Ravi Kumar', confidence: 0.9 },
        { key: 'policyNumber', value: 'POL003', confidence: 0.9 },
      ],
      { memberNames: ['Lakshmi Devi', 'Ramesh'], policyCodes: ['POL001', 'POL002'], today: '2026-12-09', requirementOpen: true },
    );
    expect(checks.filter((c) => c.status === 'fail').map((c) => c.code)).toEqual(['NAME_MATCH', 'POLICY_MATCH']);
  });
});
