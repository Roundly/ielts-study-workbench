const { test } = require('node:test');
const assert = require('node:assert/strict');
const p = require('../app/plan');

const records = require('../app/records');
const practice = require('../app/practice');
const goals = Object.fromEntries(p.skills.map(s => [s,{target:6.5,last:null}]));
const config = {today:'2026-12-28',exam:'2027-01-06',goals,limits:[60,0,4,37,45,300,5]};
const history = [1,2].map(() => practice.attempt('pencil','pencils'));
const card = {...practice.examples()[3],id:'own',audio:undefined,history};

test('daily limits, rest, year boundary, revision after partial completion', () => {
  const result = p.build(config,[card]);
  assert.equal(result.days.length,7);
  assert.equal(result.days[4].date,'2027-01-01');
  assert.equal(result.days[1].jobs.length,0);
  assert.match(result.why,/反复答错 1/);
  assert.equal(result.days[0].jobs[0].skill,'listening');
  assert.match(result.days[0].jobs[0].task,/own/);
  result.days[0].jobs[0].done = true;
  const revised = p.build(config,[card],result);
  p.validate(revised);
  assert.deepEqual(revised.days[0].jobs[0],result.days[0].jobs[0]);
  assert.throws(()=>p.build({...config,limits:Array(7).fill(0)},[],result));
});
test('missed sessions moved, exam skipped, examples ignored', () => {
  const before = p.build(config,[card]);
  const revised = p.build({...config,today:'2026-12-29',exam:'2026-12-30'},[card],before);
  assert.equal(revised.days.length,1);
  assert.match(revised.why,/漏练/);
  assert.equal(revised.days[0].jobs[0].task,before.days[0].jobs[0].task);
  assert.equal(p.build({...config,exam:config.today},[]).days.length,0);
  const demo = {...practice.examples()[3],history};
  const changed = p.build({...config,goals:{...goals,speaking:{target:7,last:5}}},[demo]);
  assert.doesNotMatch(changed.why,/反复答错/);
  assert.equal(changed.days[0].jobs[0].skill,'speaking');
});
test('seven simulated days with fresh or migrated records and changing budgets', () => {
  for (const initial of [records.empty(),records.parse(JSON.stringify([...practice.examples(),card]))]) {
    let prev;
    for (let i=0;i<7;i++) {
      const today = p.day(config.today,i);
      const limits = config.limits.map((_,j)=>config.limits[(i+j)%7]);
      prev = p.build({...config,today,limits},initial.cards,prev);
      p.validate(prev);
      for (const d of prev.days) assert(d.jobs.reduce((sum,j)=>sum+j.minutes,0) <= d.limit);
      if (i % 2 === 0) prev.days[0].jobs.forEach(j=>{j.done=true;});
      prev = JSON.parse(JSON.stringify(prev));
    }
  }
});
test('all daily budgets stay bounded, even at zero or one minute', () => {
  for (let n=0;n<=1440;n++) {
    const result = p.build({...config,limits:Array(7).fill(n)},[card]);
    p.validate(result);
    assert.equal(result.days[0].jobs.reduce((sum,j)=>sum+j.minutes,0),n);
  }
});
