// Drives the demo journey in a phone-sized browser and saves screenshots (npm run shots; needs agent + vite running).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const OUT = join(import.meta.dirname, '..', 'screenshots');
const DOCS = join(import.meta.dirname, '..', '..', 'agent', 'demo-docs');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const errors = [];
const shot = (page, name) => page.screenshot({ path: join(OUT, `${name}.png`), fullPage: true });

const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
phone.on('pageerror', (e) => errors.push(e.message));
phone.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

await phone.goto(BASE + '/#/home');
await phone.getByRole('heading', { level: 1 }).waitFor();
await shot(phone, '01-home-te');

await phone.getByRole('button', { name: /ఏదో జరిగింది/ }).click();
await phone.getByRole('dialog').waitFor();
await shot(phone, '02-incident-sheet');
await phone.getByRole('dialog').getByRole('button', { name: /పంట నష్టం/ }).click();
await phone.locator('p[lang="te"]').first().waitFor({ timeout: 30000 });
await shot(phone, '03-chat-crop-loss-te');

await phone.goto(BASE + '/#/documents');
await phone.getByText('నష్ట అంచనా నివేదిక').first().click();
await phone.locator('input[type=file]').nth(1).setInputFiles(join(DOCS, 'loss_assessment_lakshmi.png'));
await phone.getByRole('button', { name: /పత్రం సేవ్ చేయండి/ }).waitFor({ timeout: 60000 });
await shot(phone, '04-document-review');
await phone.getByRole('button', { name: /పత్రం సేవ్ చేయండి/ }).click();
await phone.getByText(/సేవ్ అయింది/).waitFor({ timeout: 30000 });
await shot(phone, '05-document-saved');

await phone.goto(BASE + '/#/home');
await phone.goto(BASE + '/#/documents');
await phone.locator('input[type=file]').nth(1).setInputFiles(join(DOCS, 'passbook_ravi.png'));
await phone.getByRole('alert').first().waitFor({ timeout: 60000 });
await shot(phone, '06-document-wrong-person');

await phone.getByRole('button', { name: 'اردو' }).click();
await phone.goto(BASE + '/#/home');
await phone.getByRole('heading', { level: 1 }).waitFor();
await shot(phone, '07-home-urdu-rtl');

await phone.getByRole('button', { name: 'English' }).click();
await phone.locator('select').selectOption('anitha');
await phone.goto(BASE + '/#/families');
await phone.getByRole('link', { name: /Open claim packet/ }).first().waitFor({ timeout: 30000 });
await shot(phone, '08-field-worker-families');
await phone.getByRole('link', { name: /Open claim packet/ }).first().click();
await phone.getByRole('button', { name: /Copy as text/ }).waitFor();
await shot(phone, '09-claim-packet');

const desk = await browser.newPage({ viewport: { width: 1280, height: 860 } });
desk.on('pageerror', (e) => errors.push(e.message));
await desk.goto(BASE + '/#/chat');
await desk.evaluate(() => {
  localStorage.setItem('ss.user', 'lakshmi');
  localStorage.setItem('ss.lang', 'te');
});
await desk.reload();
await desk.getByRole('button', { name: /నాకు ఇంకా ఏ పత్రాలు/ }).click();
await desk.locator('p[lang="te"]').first().waitFor({ timeout: 30000 });
await shot(desk, '10-desktop-chat');

await browser.close();
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors');
