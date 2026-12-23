const { test } = require('node:test');
const assert = require('node:assert/strict');
const w = require('../app/writing');

test('Task 1 example has two years, two rows and correct units', () => {
  const item = w.create(1,'a');
  assert.match(item.brief,/number of loans/);
  assert.match(item.brief,/2020 +8,000 +2,000/);
  assert.match(item.brief,/2025 +6,000 +6,000/);
});
test('outline and draft stay separate, timer uses an absolute deadline', () => {
  const item = w.create(2,'b');
  item.outline = '自己想 a well-known fact';
  item.draft = "It's 1,000.";
  assert.equal(w.count(item.outline),3);
  assert.equal(w.count(item.draft),2);
  assert.equal(w.remaining(14001,13000),2);
  assert.equal(w.remaining(14001,15000),0);
  w.validate(item,require('../app/records'));
});
