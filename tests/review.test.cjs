const { test } = require('node:test');
const assert = require('node:assert/strict');
const p = require('../app/practice');
const r = require('../app/records');
const csv = require('node:fs').readFileSync(__dirname + '/../app/extended.csv', 'utf8');

test('unordered sets preserve spelling and disallow duplicates', () => {
  for (const answer of ['C A', 'c+a', 'A，C']) assert(p.attempt(answer, 'A+C', '多选').correct);
  for (const answer of ['A', 'A+A+C', 'A+B+C']) assert(!p.attempt(answer, 'A+C', '多选').correct);
  assert(!p.attempt('towel','towels').correct);
  assert.throws(() => p.importCards(csv.replace('A+C','A+A'), []));
});

test('optional media is local, clip end within duration', () => {
  const [a,b] = p.importCards(csv, []);
  assert.equal(a.paragraph,'B');
  assert.equal(b.figure,'map.png');
  assert.deepEqual(p.interval(b,4), [1,4]);
  for (const len of [1,3,NaN]) assert.equal(p.interval(b,len), null);
  assert.throws(() => p.importCards(csv.replace('map.png','../map.png'), []));
  assert.throws(() => p.importCards(csv.replace(',,4,',',,1,'), []));
  const data = r.empty();
  data.cards.push(a,b);
  assert.deepEqual(r.parse(JSON.stringify(data)), data);
});

test('first tries only, no made-up durations', () => {
  const [a,b] = p.importCards(csv, []);
  a.history.push(p.attempt('C A','A+C','多选',9), p.attempt('A','A+C','多选',5));
  assert.equal(p.breakdown([a,b]).length,1);
  assert.match(p.markdown([a,b]), /1\/1（100%）.*9 秒/);
  b.history.push(p.attempt('north','north'));
  assert.match(p.breakdown([a,b])[1], /无计时/);
});
