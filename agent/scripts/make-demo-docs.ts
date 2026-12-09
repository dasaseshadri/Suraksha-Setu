// Generates the SYNTHETIC demo document set (SPEC 7A.1) and manifest.json with expected values.
// Every document is fictional and stamped as a sample. Usage: npm run demo:docs
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const out = join(import.meta.dirname, '..', 'demo-docs');
mkdirSync(out, { recursive: true });

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function page(title: string, subtitle: string, lines: [string, string][], accent: string) {
  const rows = lines
    .map(
      ([k, v], i) =>
        `<text x="70" y="${300 + i * 72}" font-size="30" fill="#333">${esc(k)}:</text>` +
        `<text x="470" y="${300 + i * 72}" font-size="32" fill="#111" font-weight="600">${esc(v)}</text>`,
    )
    .join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="1250">
  <rect width="100%" height="100%" fill="#fdfdf8"/>
  <rect x="30" y="30" width="1040" height="1190" fill="none" stroke="${accent}" stroke-width="4"/>
  <g font-family="Nirmala UI, Noto Sans Telugu, Arial, sans-serif">
    <text x="70" y="120" font-size="40" font-weight="700" fill="${accent}">${esc(title)}</text>
    <text x="70" y="175" font-size="28" fill="#444">${esc(subtitle)}</text>
    <line x1="70" y1="215" x2="1030" y2="215" stroke="#999" stroke-width="2"/>
    ${rows}
    <text x="70" y="1150" font-size="24" fill="#b3261e">SAMPLE - SYNTHETIC DEMO DOCUMENT - NOT VALID</text>
  </g></svg>`);
}

type Entry = { file: string; docType: string; family: string; note: string; fields: Record<string, string> };
const manifest: (Entry & { sha256: string })[] = [];

async function save(file: string, img: ReturnType<typeof sharp>, entry: Omit<Entry, 'file'>) {
  const buf = file.endsWith('.jpg') ? await img.jpeg({ quality: 85 }).toBuffer() : await img.png().toBuffer();
  writeFileSync(join(out, file), buf);
  manifest.push({ file, sha256: createHash('sha256').update(buf).digest('hex'), ...entry });
}

const loss = page(
  'Crop Loss Assessment Report',
  'వ్యవసాయ శాఖ - పంట నష్ట అంచనా నివేదిక (Agriculture Department)',
  [
    ['Farmer Name', 'Lakshmi Devi'],
    ['Village', 'Peddapur, Siddipet'],
    ['Policy No', 'POL001'],
    ['Crop', 'Paddy'],
    ['Cause', 'Heavy rain'],
    ['Date of loss', '05/12/2026'],
    ['Area affected', '2 acres'],
    ['Ref No', 'AO-2026-1123'],
    ['Assessed by', 'Agriculture Officer, Siddipet'],
  ],
  '#1F2A6B',
);
await save('loss_assessment_lakshmi.png', sharp(loss), {
  docType: 'LOSS_ASSESSMENT',
  family: 'F1',
  note: 'Good scan; fills the missing loss assessment for Lakshmi (3/6 -> 4/6)',
  fields: { policyNumber: 'POL001', name: 'Lakshmi Devi', dateOfLoss: '2026-12-05', crop: 'Paddy', cause: 'Heavy rain', referenceNumber: 'AO-2026-1123' },
});

await save('loss_assessment_blurry.jpg', sharp(loss).blur(9).resize(700), {
  docType: 'LOSS_ASSESSMENT',
  family: 'F1',
  note: 'Low-quality photo: must be rejected with a retake tip',
  fields: {},
});

await save(
  'claim_form_lakshmi.png',
  sharp(
    page(
      'Claim Form',
      'Grameen Suraksha Insurance (fictional) - Crop claim',
      [
        ['Claimant Name', 'Lakshmi Devi'],
        ['Policy No', 'POL001'],
        ['Date of loss', '05/12/2026'],
        ['Claimed amount', 'Rs 45,000'],
        ['Bank', 'State Bank, Siddipet'],
        ['Signature', 'Lakshmi'],
      ],
      '#2F7D4E',
    ),
  ),
  {
    docType: 'CLAIM_FORM',
    family: 'F1',
    note: 'Good scan; fills the claim form for Lakshmi',
    fields: { policyNumber: 'POL001', name: 'Lakshmi Devi', dateOfLoss: '2026-12-05', claimedAmount: '45,000' },
  },
);

await save(
  'passbook_ravi.png',
  sharp(
    page(
      'Bank Passbook',
      'Savings Account - first page',
      [
        ['Account Holder', 'Ravi Kumar'],
        ['Account No', 'XXXXXXXX4821'],
        ['IFSC', 'SBIN0001234'],
        ['Branch', 'Kondapur, Medak'],
      ],
      '#7a4b00',
    ),
  ),
  {
    docType: 'BANK_DETAILS',
    family: 'F2',
    note: "Belongs to Ravi: uploading it as Lakshmi must fail NAME_MATCH and cannot be confirmed",
    fields: { name: 'Ravi Kumar', ifsc: 'SBIN0001234', accountLast4: '4821' },
  },
);

const field = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900">
  <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8aa4c8"/><stop offset="1" stop-color="#c9d6e6"/></linearGradient></defs>
  <rect width="1200" height="360" fill="url(#s)"/>
  <rect y="360" width="1200" height="540" fill="#6b7d3a"/>
  ${Array.from({ length: 40 }, (_, i) => `<path d="M${i * 30} 900 L${i * 30 + 40} 520 L${i * 30 + 70} 900" fill="#4f5e27" opacity="0.7"/>`).join('')}
  <ellipse cx="600" cy="700" rx="420" ry="90" fill="#7d8fa3" opacity="0.8"/>
  <text x="40" y="860" font-family="Arial" font-size="28" fill="#fff">SAMPLE - synthetic photo of a flooded paddy field</text>
</svg>`);
await save('field_photo_flooded.jpg', sharp(field), {
  docType: 'SUPPORTING_PHOTOS',
  family: 'F1',
  note: 'Supporting photo; upload with type "Photos of the damage"',
  fields: {},
});

writeFileSync(join(out, 'manifest.json'), JSON.stringify({ synthetic: true, files: manifest }, null, 2));
console.log(`wrote ${manifest.length} synthetic documents to ${out}`);
