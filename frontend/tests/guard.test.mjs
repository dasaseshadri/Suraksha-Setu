// node --test tests/guard.test.mjs   (Node 24 strips the types from guard.ts itself; no framework needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../src/live/guard.ts';

test('ASCII digit runs trip, a single digit does not', () => {
  assert.equal(check('మీ బీమా 5000 రూపాయలు'), 'digits');
  assert.equal(check('72 గంటలు'), 'digits');
  assert.equal(check('ఒక్క 7 మాత్రమే'), null);
});
test('Telugu digits trip', () => assert.equal(check('గడువు ౭౨ గంటలు'), 'telugu_digits'));
test('Telugu number words trip next to money or date words', () => {
  assert.equal(check('మీ బీమా మొత్తం రెండు లక్షల రూపాయలు'), 'number_words');
  assert.equal(check('జనవరి పద్నాలుగు న రెన్యువల్'), 'number_words');
});
test('forbidden phrases trip, Telugu and English', () => {
  assert.match(check('మీ క్లెయిమ్ మంజూరు అవుతుంది') ?? '', /^forbidden:/);
  assert.match(check('ఈ పాలసీ కొనండి') ?? '', /^forbidden:/);
  assert.match(check('Your claim WILL BE APPROVED soon') ?? '', /^forbidden:/);
});
test('a normal Telugu sentence passes', () => {
  assert.equal(check('నమస్కారం! ఈ రోజు మీకు ఏమి కావాలి?'), null);
  assert.equal(check('ఆ వివరం కార్డులో ఉంది. బ్యాంకులో ఒకసారి నిర్ధారించుకోండి.'), null);
  assert.equal(check('మీ పంట బీమా అమలులో ఉంది. కార్డు చూపిస్తున్నాను.'), null);
  assert.equal(check('మీకు అర్హత ఉండవచ్చు, ఆఫీసులో ఒకసారి నిర్ధారించుకోండి.'), null);
});

test('English number words trip next to money or date words without false positives', () => {
  assert.equal(check('Your cover is fifty thousand rupees.'), 'number_words');
  assert.equal(check('Last date is thirty-one december.'), 'number_words');
  assert.equal(check('Listen carefully for days and confirm at the bank.'), null);
  assert.equal(check('You may be eligible, please confirm with the office.'), null);
});
