-- SYNTHETIC DEMO DATA. Every person, policy, insurer and number below is fictional.
-- Re-runnable: npm run db:seed wipes demo rows and inserts them again.

TRUNCATE claim_draft, incident, family_document, document_upload, agent_thread, policy, claim_requirement,
         policy_product, field_worker_assignment, beneficiary, family, app_user CASCADE;

INSERT INTO app_user (id, role, name, preferred_language) VALUES
  ('lakshmi', 'BENEFICIARY', 'Lakshmi Devi', 'te'),
  ('ravi', 'BENEFICIARY', 'Ravi Kumar', 'hi'),
  ('salma', 'BENEFICIARY', 'Salma Begum', 'ur'),
  ('anitha', 'FIELD_WORKER', 'Anitha (field worker)', 'en');

INSERT INTO family (id, head_name, village, district, state) VALUES
  ('F1', 'Lakshmi Devi', 'Peddapur', 'Siddipet', 'Telangana'),
  ('F2', 'Ravi Kumar', 'Kondapur', 'Medak', 'Telangana'),
  ('F3', 'Salma Begum', 'Chandrayangutta', 'Hyderabad', 'Telangana');

INSERT INTO beneficiary (id, family_id, user_id, name, relation, dob) VALUES
  ('B1', 'F1', 'lakshmi', 'Lakshmi Devi', 'SELF', '1985-04-12'),
  ('B2', 'F1', NULL, 'Ramesh', 'SPOUSE', '1981-09-03'),
  ('B3', 'F2', 'ravi', 'Ravi Kumar', 'SELF', '1979-01-20'),
  ('B4', 'F3', 'salma', 'Salma Begum', 'SELF', '1990-07-08');

INSERT INTO field_worker_assignment (user_id, family_id) VALUES
  ('anitha', 'F1'), ('anitha', 'F2'), ('anitha', 'F3');

INSERT INTO policy_product (id, type, insurer, names_i18n, coverage, exclusions, claim_intimation_days) VALUES
  ('PRD-CROP', 'CROP', 'Grameen Suraksha Insurance (fictional)',
   '{"en":"Crop Insurance","te":"పంట బీమా","hi":"फसल बीमा","ur":"فصل بیمہ"}',
   '[{"en":"Crop loss from heavy rain, flood or drought","te":"భారీ వర్షం, వరద లేదా కరువు వల్ల పంట నష్టం","hi":"भारी बारिश, बाढ़ या सूखे से फसल का नुकसान","ur":"شدید بارش، سیلاب یا خشک سالی سے فصل کا نقصان"},
     {"en":"Pest attack on the insured crop","te":"బీమా చేసిన పంటపై చీడపీడల దాడి","hi":"बीमित फसल पर कीटों का हमला","ur":"بیمہ شدہ فصل پر کیڑوں کا حملہ"}]',
   '[{"en":"Loss from deliberate burning or neglect","te":"కావాలని కాల్చడం లేదా నిర్లక్ష్యం వల్ల నష్టం","hi":"जानबूझकर जलाने या लापरवाही से नुकसान","ur":"جان بوجھ کر جلانے یا لاپرواہی سے نقصان"}]',
   7),
  ('PRD-LIVE', 'LIVESTOCK', 'Grameen Suraksha Insurance (fictional)',
   '{"en":"Livestock Insurance","te":"పశువుల బీమా","hi":"पशुधन बीमा","ur":"مویشی بیمہ"}',
   '[{"en":"Death of insured animal from disease or accident","te":"వ్యాధి లేదా ప్రమాదం వల్ల బీమా చేసిన పశువు మరణం","hi":"बीमारी या दुर्घटना से बीमित पशु की मृत्यु","ur":"بیماری یا حادثے سے بیمہ شدہ جانور کی موت"}]',
   '[{"en":"Theft of the animal","te":"పశువు దొంగతనం","hi":"पशु की चोरी","ur":"جانور کی چوری"}]',
   2),
  ('PRD-HEALTH', 'HEALTH', 'Arogya Mitra Health Cover (fictional)',
   '{"en":"Family Health Cover","te":"కుటుంబ ఆరోగ్య బీమా","hi":"परिवार स्वास्थ्य बीमा","ur":"خاندانی صحت بیمہ"}',
   '[{"en":"Hospital stay and surgery in network hospitals","te":"నెట్‌వర్క్ ఆసుపత్రుల్లో చికిత్స మరియు శస్త్రచికిత్స","hi":"नेटवर्क अस्पतालों में भर्ती और सर्जरी","ur":"نیٹ ورک ہسپتالوں میں داخلہ اور آپریشن"}]',
   '[{"en":"Cosmetic treatment","te":"సౌందర్య చికిత్స","hi":"सौंदर्य उपचार","ur":"کاسمیٹک علاج"}]',
   1),
  ('PRD-ACC', 'ACCIDENT', 'Jan Raksha Accident Cover (fictional)',
   '{"en":"Accident Insurance","te":"ప్రమాద బీమా","hi":"दुर्घटना बीमा","ur":"حادثہ بیمہ"}',
   '[{"en":"Accidental death or disability","te":"ప్రమాద మరణం లేదా వైకల్యం","hi":"दुर्घटना में मृत्यु या विकलांगता","ur":"حادثاتی موت یا معذوری"}]',
   '[{"en":"Self-inflicted injury","te":"స్వయంగా చేసుకున్న గాయం","hi":"खुद को पहुंचाई गई चोट","ur":"خود کو پہنچائی گئی چوٹ"}]',
   30);

-- Lakshmi: crop policy POL001 valid till 2027-03-31 (matches the architecture diagram) and an accident policy.
-- Ravi: livestock policy due for renewal in 20 days. Salma: health policy due in 5 days.
INSERT INTO policy (id, code, family_id, product_id, status, valid_from, valid_till, sum_insured_paise, premium_paise, nominee) VALUES
  ('P1', 'POL001', 'F1', 'PRD-CROP', 'ACTIVE', '2026-04-01', '2027-03-31', 5000000, 120000, 'Ramesh'),
  ('P2', 'POL002', 'F1', 'PRD-ACC', 'ACTIVE', '2026-06-01', '2027-05-31', 20000000, 2000, 'Ramesh'),
  ('P3', 'POL003', 'F2', 'PRD-LIVE', 'ACTIVE', current_date - 345, current_date + 20, 4000000, 90000, NULL),
  ('P4', 'POL004', 'F3', 'PRD-HEALTH', 'ACTIVE', current_date - 360, current_date + 5, 50000000, 0, NULL);

-- Claim checklists. Crop loss has the six documents shown in the diagram's sample output.
INSERT INTO claim_requirement (policy_type, incident_type, doc_type, mandatory, label_i18n, sort_order) VALUES
  ('CROP', 'CROP_LOSS', 'POLICY_DOCUMENT', true, '{"en":"Policy document","te":"పాలసీ పత్రం","hi":"पॉलिसी दस्तावेज़","ur":"پالیسی دستاویز"}', 1),
  ('CROP', 'CROP_LOSS', 'ID_PROOF', true, '{"en":"Identity proof","te":"గుర్తింపు పత్రం","hi":"पहचान प्रमाण","ur":"شناختی ثبوت"}', 2),
  ('CROP', 'CROP_LOSS', 'BANK_DETAILS', true, '{"en":"Bank details","te":"బ్యాంకు వివరాలు","hi":"बैंक विवरण","ur":"بینک کی تفصیلات"}', 3),
  ('CROP', 'CROP_LOSS', 'LOSS_ASSESSMENT', true, '{"en":"Loss assessment report","te":"నష్ట అంచనా నివేదిక","hi":"नुकसान आकलन रिपोर्ट","ur":"نقصان کی تشخیصی رپورٹ"}', 4),
  ('CROP', 'CROP_LOSS', 'SUPPORTING_PHOTOS', true, '{"en":"Photos of the damage","te":"నష్టం ఫోటోలు","hi":"नुकसान की तस्वीरें","ur":"نقصان کی تصاویر"}', 5),
  ('CROP', 'CROP_LOSS', 'CLAIM_FORM', true, '{"en":"Claim form","te":"క్లెయిమ్ ఫారం","hi":"दावा फॉर्म","ur":"دعویٰ فارم"}', 6),
  ('LIVESTOCK', 'LIVESTOCK_DEATH', 'POLICY_DOCUMENT', true, '{"en":"Policy document","te":"పాలసీ పత్రం","hi":"पॉलिसी दस्तावेज़","ur":"پالیسی دستاویز"}', 1),
  ('LIVESTOCK', 'LIVESTOCK_DEATH', 'ID_PROOF', true, '{"en":"Identity proof","te":"గుర్తింపు పత్రం","hi":"पहचान प्रमाण","ur":"شناختی ثبوت"}', 2),
  ('LIVESTOCK', 'LIVESTOCK_DEATH', 'LOSS_ASSESSMENT', true, '{"en":"Veterinary post-mortem report","te":"పశువైద్య పోస్ట్‌మార్టం నివేదిక","hi":"पशु चिकित्सक पोस्टमार्टम रिपोर्ट","ur":"ویٹرنری پوسٹ مارٹم رپورٹ"}', 3),
  ('LIVESTOCK', 'LIVESTOCK_DEATH', 'SUPPORTING_PHOTOS', true, '{"en":"Photo of the animal with ear tag","te":"చెవి ట్యాగ్‌తో పశువు ఫోటో","hi":"कान टैग के साथ पशु की फोटो","ur":"کان کے ٹیگ کے ساتھ جانور کی تصویر"}', 4),
  ('LIVESTOCK', 'LIVESTOCK_DEATH', 'CLAIM_FORM', true, '{"en":"Claim form","te":"క్లెయిమ్ ఫారం","hi":"दावा फॉर्म","ur":"دعویٰ فارم"}', 5),
  ('HEALTH', 'HOSPITALIZATION', 'POLICY_DOCUMENT', true, '{"en":"Health card","te":"ఆరోగ్య కార్డు","hi":"स्वास्थ्य कार्ड","ur":"ہیلتھ کارڈ"}', 1),
  ('HEALTH', 'HOSPITALIZATION', 'ID_PROOF', true, '{"en":"Identity proof","te":"గుర్తింపు పత్రం","hi":"पहचान प्रमाण","ur":"شناختی ثبوت"}', 2),
  ('HEALTH', 'HOSPITALIZATION', 'LOSS_ASSESSMENT', true, '{"en":"Hospital discharge summary","te":"ఆసుపత్రి డిశ్చార్జ్ సారాంశం","hi":"अस्पताल डिस्चार्ज सारांश","ur":"ہسپتال ڈسچارج خلاصہ"}', 3),
  ('HEALTH', 'HOSPITALIZATION', 'CLAIM_FORM', true, '{"en":"Claim form","te":"క్లెయిమ్ ఫారం","hi":"दावा फॉर्म","ur":"دعویٰ فارم"}', 4),
  ('ACCIDENT', 'ACCIDENT', 'POLICY_DOCUMENT', true, '{"en":"Policy document","te":"పాలసీ పత్రం","hi":"पॉलिसी दस्तावेज़","ur":"پالیسی دستاویز"}', 1),
  ('ACCIDENT', 'ACCIDENT', 'ID_PROOF', true, '{"en":"Identity proof","te":"గుర్తింపు పత్రం","hi":"पहचान प्रमाण","ur":"شناختی ثبوت"}', 2),
  ('ACCIDENT', 'ACCIDENT', 'LOSS_ASSESSMENT', true, '{"en":"Police report (FIR) and medical report","te":"పోలీస్ నివేదిక (FIR) మరియు వైద్య నివేదిక","hi":"पुलिस रिपोर्ट (FIR) और मेडिकल रिपोर्ट","ur":"پولیس رپورٹ (FIR) اور طبی رپورٹ"}', 3),
  ('ACCIDENT', 'ACCIDENT', 'BANK_DETAILS', true, '{"en":"Bank details","te":"బ్యాంకు వివరాలు","hi":"बैंक विवरण","ur":"بینک کی تفصیلات"}', 4),
  ('ACCIDENT', 'ACCIDENT', 'CLAIM_FORM', true, '{"en":"Claim form","te":"క్లెయిమ్ ఫారం","hi":"दावा फॉर्म","ur":"دعویٰ فارم"}', 5);

-- Documents already on file. Lakshmi has 3 of the 6 crop-loss documents (diagram sample: 3/6 = 50%).
INSERT INTO family_document (family_id, doc_type, status, extracted, source, verified_at) VALUES
  ('F1', 'POLICY_DOCUMENT', 'AVAILABLE', '{"policyNumber":"POL001"}', 'seed', now()),
  ('F1', 'ID_PROOF', 'AVAILABLE', '{"idLast4":"7731"}', 'seed', now()),
  ('F1', 'BANK_DETAILS', 'AVAILABLE', '{"ifsc":"SBIN0004567","accountLast4":"2290"}', 'seed', now()),
  ('F2', 'POLICY_DOCUMENT', 'AVAILABLE', '{"policyNumber":"POL003"}', 'seed', now()),
  ('F2', 'ID_PROOF', 'AVAILABLE', '{"idLast4":"1048"}', 'seed', now()),
  ('F3', 'POLICY_DOCUMENT', 'AVAILABLE', '{"policyNumber":"POL004"}', 'seed', now());
