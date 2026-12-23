'use strict';

const Planner = (() => {
  const node = typeof module !== 'undefined';
  const practice = node ? require('./practice') : Practice;
  const records = node ? require('./records') : Records;
  const names = { listening:'听力', reading:'阅读', writing:'写作', speaking:'口语' };
  const skills = Object.keys(names);
  const tasks = {
    listening: ['做一组填空，听到改口后再落笔', '精听一段，写出定位词和答案的单复数', '回听转折前后，合上原文再拼写'],
    reading: ['圈出范围词，再标出支持答案的原句', '找题干与原文的同义替换', '重做判断题，区分相反和未提及'],
    writing: ['写 Task 1 概括，逐项核对单位', '列 Task 2 立场、理由与例子', '对照双稿，重写最含糊的一段'],
    speaking: ['用一个细节回答 Part 1 并重答', '用同一经历串两个 Part 2 话题', '用观点和具体例子回答 Part 3']
  };
  const short = { listening:'听写一个错词', reading:'圈一处限定词', writing:'写一句立场', speaking:'说一句短答' };
  function day(start, i) {
    const date = new Date(start + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + i);
    return date.toISOString().slice(0,10);
  }
  function inspect(cards, goals, previous, today) {
    const personal = cards.filter(c => !records.isDemo(c) && practice.pending(c));
    const missed = previous?.days.filter(d => d.date < today).flatMap(d => d.jobs.filter(j => !j.done)) || [];
    return skills.map(skill => {
      const { target, last } = goals[skill];
      const gap = last === null ? 0 : Math.max(0, target - last);
      const errors = personal.filter(c => c.skill === skill)
        .map(c => ({card:c, wrong:c.history.filter(h => !h.correct).length})).sort((a,b) => b.wrong - a.wrong);
      const repeats = errors.filter(e => e.wrong > 1).length;
      const late = missed.filter(j => j.skill === skill);
      const score = 1 + Math.min(4, gap * 2) + Math.min(3, errors.length) + Math.min(3, repeats * 2) +
        Math.min(4, late.length * 2);
      const reasons = ['目标 ' + target, last === null ? '待诊断' : '差距 ' + gap];
      if (errors.length) reasons.push('待重做 ' + errors.length + ' 题，其中反复答错 ' + repeats + ' 题');
      if (late.length) reasons.push('漏练 ' + late.length + ' 项');
      return { skill, score, late, errors, reason:names[skill] + ' · ' + reasons.join('，') };
    }).sort((a,b) => b.score - a.score);
  }

  function build(config, cards, previous) {
    const { today, exam, limits, goals } = config;
    const order = inspect(cards, goals, previous, today);
    const counts = Object.fromEntries(skills.map(s => [s,0]));
    const days = [];
    for (let i = 0; i < 7; i++) {
      const date = day(today,i);
      if (date >= exam) break;
      const jobs = previous?.days.find(d => d.date === date)?.jobs.filter(j => j.done).map(j => ({...j})) || [];
      const used = jobs.reduce((sum,j) => sum + j.minutes,0);
      for (const job of jobs) counts[job.skill]++;
      const free = limits[i] - used;
      if (free < 0) throw Error(date + ' 已勾选 ' + used + ' 分钟，请先核对已完成的任务。');
      const slots = Math.min(4, Math.max(free > 0 ? 1 : 0, Math.floor(free / 10)));
      const selected = [...order].filter(r => !jobs.some(j => j.skill === r.skill))
        .sort((a,b) => b.score / (1 + counts[b.skill]) - a.score / (1 + counts[a.skill]))
        .slice(0, slots);
      let weight = selected.reduce((sum,r) => sum + r.score,0);
      let extra = free - selected.length * Math.min(free,10);
      for (const info of selected) {
        const {skill,score,errors,late} = info;
        const bonus = Math.floor(extra * score / weight);
        const minutes = Math.min(free,10) + bonus;
        extra -= bonus;
        weight -= score;
        const n = counts[skill]++;
        let task = tasks[skill][n % tasks[skill].length];
        if (errors.length) {
          const card = errors[n % errors.length].card;
          task = '闭卷重做 ' + card.id + '，核对' + (card.tag || card.type) + '，再找一题同类题';
        }
        if (minutes >= 40 && skill === 'writing') task = n % 2 ?
          '限时写一篇 Task 2，再对照提纲自查' : '限时写 Task 1，再核对数据和概括';
        if (minutes >= 40 && skill === 'speaking') task += '，录一轮三部分回答并对照重答';
        if (late[n] && late[n].minutes <= minutes) task = late[n].task;
        if (minutes < 5) task = short[skill];
        else if (minutes < 15 && skill === 'writing') task = '列出一个立场和一个例子';
        else if (minutes < 15 && skill === 'speaking') task = '练一问，回听后删掉重复句重答';
        else if (minutes < 15 && errors.length) task = '闭卷重做 ' + errors[n % errors.length].card.id + '，核对证据';
        jobs.push({skill, task, minutes, done:false});
      }
      days.push({date, jobs, limit:limits[i]});
    }
    const why = order.map(r => r.reason).join('\n');
    return { id:'week', ...config, days, why };
  }

  function briefing(data) {
    const cards = data.cards.filter(c => !records.isDemo(c));
    const lines = [];
    for (const skill of ['listening','reading']) {
      const group = cards.filter(c => c.skill === skill && practice.pending(c));
      const top = group.sort((a,b) => b.history.filter(h => !h.correct).length - a.history.filter(h => !h.correct).length)[0];
      lines.push(names[skill] + ' · ' + (top ? top.id + ' ' + (top.tag || top.type) + ' · ' +
        (top.evidence || '用原文核对答案').slice(0,100) : tasks[skill][0]));
    }
    const essay = data.collections.essays?.at(-1);
    const take = data.collections.takes?.at(-1);
    lines.push('写作 · ' + (essay ? 'Task ' + essay.task + ' 还有 ' + essay.checks.filter(x => !x).length +
      ' 项未自查。' : '') + '先核对题目要求，再核对时态和单位。');
    lines.push('口语 · ' + ((take?.critique || take?.thread || '先回答，再用一个具体细节展开。').slice(0,120)));
    return lines.join('\n');
  }

  function validate(p) {
    const { check, text } = records;
    const date = s => text(s,10) && /^\d{4}-\d{2}-\d{2}$/.test(s) && day(s,0) === s;
    const band = n => typeof n === 'number' && n >= 0 && n <= 9 && Number.isInteger(2*n);
    const budget = n => Number.isInteger(n) && n >= 0 && n <= 1440;
    check(p.id === 'week' && date(p.today) && date(p.exam) && text(p.why,3000));
    check(Array.isArray(p.limits) && p.limits.length === 7 && p.limits.every(budget));
    check(p.goals && skills.every(s => band(p.goals[s]?.target) &&
      (p.goals[s].last === null || band(p.goals[s].last))));
    check(Array.isArray(p.days) && p.days.length <= 7);
    p.days.forEach((d,i) => {
      check(d.date === day(p.today,i) && d.date < p.exam && d.limit === p.limits[i]);
      check(Array.isArray(d.jobs) && d.jobs.length <= 4);
      check(d.jobs.every(j => skills.includes(j.skill) && text(j.task,500) &&
        budget(j.minutes) && j.minutes > 0 && typeof j.done === 'boolean'));
      check(d.jobs.reduce((n,j) => n+j.minutes,0) <= d.limit);
    });
  }
  return { day, names, skills, build, briefing, validate };
})();

if (typeof module !== 'undefined') module.exports = Planner;
else {
  Records.register('plans', Planner.validate);
  document.addEventListener('workbench-ready', () => {
    const $ = element;
    const plans = data.collections.plans ??= [];
    let plan = plans[0];
    let today;
    function field(id, label, value, max, step, required = true) {
      const row = document.createElement('label');
      const input = document.createElement('input');
      Object.assign(input,{id,type:'number',min:'0',max:String(max),step:String(step),required,value:String(value ?? '')});
      row.append(label,input);
      return row;
    }
    function settings() {
      today = dateKey();
      $('exam').value = plan?.exam || Planner.day(today,7);
      $('budgets').replaceChildren();
      for (let i=0;i<7;i++) {
        const date = Planner.day(today,i);
        const limit = plan?.days.find(d => d.date === date)?.limit ?? 60;
        $('budgets').append(field('minutes'+i,date.slice(5),limit,1440,1));
      }
      $('targets').replaceChildren();
      for (const skill of Planner.skills) {
        const pair = document.createElement('div');
        pair.className = 'cols';
        const goal = plan?.goals[skill];
        pair.append(field('target-'+skill,Planner.names[skill]+'目标',goal?.target ?? 6.5,9,0.5),
          field('last-'+skill,'近一次',goal?.last,9,0.5,false));
        $('targets').append(pair);
      }
    }
    function render() {
      $('briefing').textContent = Planner.briefing(data);
      $('days').replaceChildren();
      $('why').textContent = !plan ? '填好时间和目标后生成安排。' :
        (plan.today !== dateKey() ? '这是上次的安排，请按今天的进度重排。\n' : '') +
        (!plan.days.length ? '考试日已到，今天只看速览。\n' : '') + plan.why;
      for (const d of plan?.days || []) {
        const section = document.createElement('section');
        const title = document.createElement('strong');
        title.textContent = d.date + ' · ' + (d.limit ? d.limit + ' 分钟预算' : '休息');
        section.append(title);
        for (const job of d.jobs) {
          const label = document.createElement('label');
          const box = document.createElement('input');
          box.type = 'checkbox';
          box.checked = job.done;
          box.onchange = () => { job.done = box.checked; save(); };
          label.append(box, Planner.names[job.skill] + ' ' + job.minutes + ' 分钟 · ' + job.task);
          section.append(label);
        }
        $('days').append(section);
      }
    }
    $('settings').onsubmit = event => {
      event.preventDefault();
      if (today !== dateKey()) { settings(); return notify('日期已变化，请核对新的预算日期。'); }
      const goals = {};
      for (const skill of Planner.skills) {
        const last = $('last-'+skill).value;
        goals[skill] = { target:Number($('target-'+skill).value), last:last ? Number(last) : null };
      }
      try {
        const next = Planner.build({ today, exam:$('exam').value, goals,
          limits:Array.from({length:7},(_,i) => Number($('minutes'+i).value)) },data.cards,plan);
        Planner.validate(next);
        plan = plans[0] = next;
        notify();
        render();
        save();
      } catch (error) { notify(error.message); }
    };
    $('plan-export').onclick = () => {
      const rows = [$('why').textContent];
      for (const d of plan?.days || []) {
        rows.push(d.date + ' · ' + d.limit + ' 分钟');
        for (const j of d.jobs) rows.push((j.done ? '[✓] ' : '[ ] ') + Planner.names[j.skill] + ' ' + j.minutes + ' 分钟 · ' + j.task);
      }
      rows.push('考前速览',Planner.briefing(data));
      download(rows.join('\n'),datedFile('week','.txt'),'text/plain;charset=utf-8');
    };
    document.addEventListener('viewchange', e => {
      if (e.detail !== 'plan') return;
      if (dateKey() !== today) settings();
      render();
    });
    settings();
    render();
  });
}
