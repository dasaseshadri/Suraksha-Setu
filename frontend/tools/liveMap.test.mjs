// node --test tools/liveMap.test.mjs   (Node 24 strips the types from liveMap.ts itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viewFor } from '../src/demo/liveMap.ts';

test('card tokens pick the hand-built answer', () => {
  assert.equal(viewFor({ name: 'show_card', card: '⟦card:policy.crop⟧' }), 'covered');
  assert.equal(viewFor({ name: 'show_card', card: '⟦card:deadline⟧' }), 'deadline');
  assert.equal(viewFor({ name: 'show_card', card: '⟦card:checklist⟧' }), 'deadline');
});

test('pages pick the hand-built answer', () => {
  assert.equal(viewFor({ name: 'open_page', page: 'covered' }), 'covered');
  assert.equal(viewFor({ name: 'open_page', page: 'policies' }), 'covered');
  assert.equal(viewFor({ name: 'open_page', page: 'dates' }), 'dates');
});

test('show_ui goes to the generated panel', () => {
  assert.equal(viewFor({ name: 'show_ui', what: 'documents for a hospital claim', facts: [] }), 'ui');
});

test('anything without a picture is ignored', () => {
  assert.equal(viewFor({ name: 'open_page', page: 'sos' }), null);
  assert.equal(viewFor({ name: 'show_card', card: '⟦card:policy.cattle⟧' }), null);
  assert.equal(viewFor({ name: 'show_card', card: 'nonsense' }), null);
});
