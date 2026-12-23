const { test } = require('node:test');
const assert = require('node:assert/strict');
const v = require('../app/words');

test('misses remain due tomorrow after successful retry', () => {
  const w = { skill:'listening', english:'pencils', tries:0, hits:0 };
  assert.equal(v.grade(w,'pencil','01','02','04'),false);
  assert(v.grade(w,'Pencils','01','02','04'));
  assert.equal(w.due,'02');
  assert.equal(w.tries,2);
  assert.equal(w.hits,1);
  assert(v.grade(w,'pencils','02','03','05'));
  assert.equal(w.due,'05');
});
test('recognition needs four different meanings and stays separate', () => {
  const rows = ['猫','狗','鱼','虾'].map((meaning,i) => ({skill:'reading',english:String(i),meaning,tries:0,hits:0}));
  assert.deepEqual(v.options(rows[0],rows.slice(0,3)),[]);
  assert.equal(new Set(v.options(rows[0],rows)).size,4);
  assert(v.grade(rows[0],'猫','01','02','04'));
  assert.equal(rows[1].tries,0);
});
