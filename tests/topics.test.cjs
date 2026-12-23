const { test } = require('node:test');
const assert = require('node:assert/strict');
const t = require('../app/topics');

const csv = require('node:fs').readFileSync(__dirname + '/../app/topics.csv','utf8');
test('cross-source duplicates, unknowns and dates are visible', () => {
  const row = t.parse(csv,[])[0];
  const b = {...row,id:'b',kind:'回忆',question:row.question.toUpperCase().slice(0,-1),verdict:'存疑'};
  const c = {...b,id:'c',region:'区域二',url:'https://example.org',published:'2026-10-01',checked:'2026-10-02',verdict:'收录'};
  const results = t.classify([row,b,c],'2027-01-01');
  assert.deepEqual(results.map(x=>x.flags),[
    ['自编练习','已过期','重复','存疑或有分歧'],
    ['待核对','已过期','重复','存疑或有分歧'],
    ['字段齐全','已过期']
  ]);
  assert(t.classify([c],'2026-08-01')[0].flags.includes('未开始'));
});
test('import is atomic and rejects unsafe links and imaginary dates', () => {
  const rows = t.parse(csv,[]);
  assert.throws(()=>t.parse(csv,rows));
  assert.equal(rows.length,3);
  assert.throws(()=>t.validate({...rows[0],url:'javascript:alert(1)'}));
  assert.throws(()=>t.validate({...rows[0],checked:'2026-02-29'}));
});
