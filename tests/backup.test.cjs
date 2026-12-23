const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const records = require('../app/records');
const words = require('../app/words');
const writing = require('../app/writing');
const speaking = require('../app/speaking');
const topics = require('../app/topics');
const plan = require('../app/plan');

for (const [name, api] of Object.entries({words,essays:writing,takes:speaking,topics,plans:plan})) {
  records.register(name, row => api.validate(row,records));
}
const sample = () => ({
  words:[{id:'word',skill:'reading',english:'fee',meaning:'费用',source:'R1',due:'2026-12-01',failed:'',hits:1,tries:1}],
  essays:[writing.create(1,'essay')],
  takes:[{id:'a'.repeat(32),part:1,ask:'Where?',thread:'home',transcript:'At home.',critique:'',audio:true,at:1}],
  topics:topics.parse(fs.readFileSync(__dirname + '/../app/topics.csv','utf8'),[]),
  plans:[plan.build({today:'2026-12-01',exam:'2026-12-04',limits:Array(7).fill(60),
    goals:Object.fromEntries(plan.skills.map(s=>[s,{target:6.5,last:null}]))},[])]
});

test('a fresh profile restores each successive collection without duplicating data', () => {
  const previous = records.empty();
  for (const [key,rows] of Object.entries(sample())) {
    previous.collections[key] = rows;
    const backup = JSON.stringify(previous);
    const restored = records.merge(records.empty(),records.parse(backup)).data;
    assert.deepEqual(restored,previous);
    assert.equal(records.merge(restored,records.parse(backup)).added,0);
    assert.equal(records.merge(restored,records.parse(backup)).conflicts,0);
  }
});
test('conflicting draft stays local, invalid imported data leaves base intact', () => {
  const local = {...records.empty(),collections:sample()};
  const original = JSON.stringify(local);
  const imported = records.parse(original);
  imported.collections.essays[0].draft = 'external change';
  const result = records.merge(local,imported);
  assert.equal(result.conflicts,1);
  assert.equal(result.data.collections.essays[0].draft,'');
  imported.collections.plans[0].days[0].jobs[0].minutes = 120;
  assert.throws(()=>records.merge(local,imported));
  assert.equal(JSON.stringify(local),original);
});
