const { test } = require('node:test');
const assert = require('node:assert/strict');
const Records = require('../app/records.js');
const Practice = require('../app/practice.js');

test('legacy cards migrate without losing attempts and notes, then merge idempotently', () => {
  const cards = Practice.examples();
  const sample = cards[0];
  sample.history.push(Practice.attempt('true', sample.expected), Practice.attempt('false', sample.expected));
  sample.evidence = '我的笔记';
  const backup = Records.parse(JSON.stringify(cards));
  const recovered = Records.merge(Records.empty(), backup);
  assert.deepEqual(recovered.data.cards, cards);
  assert.deepEqual(Records.merge(recovered.data, backup).data, recovered.data);
  assert.equal(recovered.extended, 1);
});

test('longer matching histories extend, conflicting notes keep the local version', () => {
  const base = Records.empty();
  const incoming = Records.empty();
  base.cards[0].history.push(Practice.attempt('true', 'false'));
  incoming.cards[0].history.push(...base.cards[0].history, Practice.attempt('false','false'));
  const report = Records.merge(base, incoming);
  assert.equal(report.data.cards[0].history.length, 2);
  assert.equal(base.cards[0].history.length, 1);
  incoming.cards[0].tag = 'different';
  assert.equal(Records.merge(base, incoming).conflicts, 1);
});

test('reject damaged backups, unknown versions, duplicate IDs and remote media', () => {
  assert.throws(() => Records.parse('{'));
  for (const change of [
    d => d.version++,
    d => d.cards.pop(),
    d => d.cards.push(d.cards[0]),
    d => d.cards[0].history.push({ answer: 'true' }),
    d => d.cards[2].audio = 'https://example.org/demo.wav',
    d => d.collections.future = []
  ]) {
    const backup = Records.empty();
    change(backup);
    assert.throws(() => Records.parse(JSON.stringify(backup)));
  }
});
