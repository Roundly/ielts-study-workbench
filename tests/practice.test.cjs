const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const practice = require('../app/practice.js');

const csv = fs.readFileSync(path.join(__dirname, '../app/template.csv'), 'utf8');

test('first attempt is preserved when a blind retry succeeds', () => {
  const cards = practice.examples();
  const first = cards[0];
  first.history.push(practice.attempt('true', first.expected));
  assert.equal(practice.summary(cards).misses.length, 1);
  first.history.push(practice.attempt(' false ', first.expected));
  const restored = JSON.parse(JSON.stringify(cards));
  const report = practice.summary(restored);
  assert.equal(report.firstRight, 0);
  assert.equal(report.done, 1);
  assert.equal(report.misses.length, 0);
  const markdown = practice.markdown(restored);
  assert.match(markdown, /首次  true  ×/);
  assert.match(markdown, /重做 1  false  ✓/);
});

test('only documented normalization and explicit alternatives are accepted', () => {
  assert.ok(practice.attempt('Not   Given', 'NOT GIVEN').correct);
  assert.ok(practice.attempt('Nine', 'nine|9').correct);
  assert.ok(!practice.attempt('pencil', 'pencils').correct);
  assert.ok(!practice.attempt('pencils.', 'pencils').correct);
});

test('CSV supports BOM, CRLF, quoted commas, doubled quotes and line breaks', () => {
  const data = csv.replace('the garden', '""the""\ngarden').replaceAll('\n', '\r\n');
  const cards = practice.importCards('\uFEFF' + data, practice.examples());
  assert.equal(cards.length, 2);
  assert.match(cards[0].context, /Friday, "the"\ngarden/);
  assert.equal(practice.summary(cards).misses.length, 2);
  assert.equal(practice.importCards(csv.replace(',10,,', ',,,'), [])[1].history.length, 0);
});

test('invalid rows and duplicate IDs leave the original set intact', () => {
  const cards = practice.examples();
  const before = JSON.stringify(cards);
  for (const invalid of ['', 'id,skill\nX,reading', csv.replace('studio-01', 'R1'),
    csv.replace('studio-01', 'garden-01'), csv.replace('S1', 'P3'),
    csv.replace('FALSE,NOT GIVEN', ',NOT GIVEN'), csv + '"', csv.replace('更正。,', '更正。,-1')]) {
    assert.throws(() => practice.importCards(invalid, cards), invalid);
  }
  assert.equal(JSON.stringify(cards), before);
});

test('Markdown groups unresolved issues without exposing unanswered solutions', () => {
  const cards = practice.examples().concat(practice.importCards(csv, []));
  const report = practice.markdown(cards);
  assert.match(report, /范围 × 1/);
  assert.doesNotMatch(report, /pencils|museum/);
  assert.throws(() => practice.importCards(csv, cards), /已存在/);
});
