'use strict';

const Writing = (() => {
  const fields = ['brief', 'outline', 'draft', 'revision'];
  const tasks = {
    1: {
      prompt: 'The table shows the number of loans at a library in two years. Summarise the information and make relevant comparisons.\nYear   Print books   E-books\n2020       8,000       2,000\n2025       6,000       6,000',
      checks: ['核对时间、类别、单位和每个数字', '概括最明显的趋势', '分组对比并给出数据', '核对时态、单复数和词数']
    },
    2: {
      prompt: 'Some people want libraries to open for longer hours. Others prefer investment in digital materials. Discuss both views and give your opinion.',
      checks: ['回应每项要求', '明确自己的立场', '每段有解释和具体例子', '结论呼应立场，核对词数']
    }
  };
  const count = s => (s.match(/[A-Za-z0-9]+(?:[-'’][A-Za-z0-9]+|[.,](?=\d)\d+)*/g) || []).length;
  const remaining = (deadline, now) => Math.max(0, Math.ceil((deadline - now) / 1000));
  function create(task, id) {
    return { id, task, brief: tasks[task].prompt, outline: '', draft: '', revision: '', chart: '',
      deadline: 0, checks: tasks[task].checks.map(() => false) };
  }
  function validate(e, { text, check }) {
    check([1,2].includes(e.task) && fields.every((k, i) => text(e[k],[6000,8000,30000,30000][i])));
    check(text(e.chart, 255) && Number.isSafeInteger(e.deadline) && e.deadline >= 0);
    check(Array.isArray(e.checks) && e.checks.length === 4 && e.checks.every(c => typeof c === 'boolean'));
  }
  return { fields, tasks, count, remaining, create, validate };
})();

if (typeof module !== 'undefined') module.exports = Writing;
else {
  Records.register('essays', item => Writing.validate(item, Records));
  document.addEventListener('workbench-ready', () => {
    const $ = element;
    const essays = data.collections.essays ??= [];
    const charts = new Map();
    let active;

    function sizes() {
      for (const field of Writing.fields.slice(1)) {
        $(field + '-size').textContent = Writing.count(active[field]) + ' 词' +
          (field === 'outline' ? '' : ' · 练习目标 ' + (active.task === 1 ? 150 : 250));
      }
    }
    function tick() {
      if (!active) return;
      const secs = active.deadline ? Writing.remaining(active.deadline, Date.now()) : active.task * 1200;
      $('clock').textContent = secs ? Math.floor(secs / 60) + ' 分 ' + secs % 60 + ' 秒' : '时间到 · 开始自查';
      $('countdown').textContent = active.deadline ? '重新计时' : '开始计时';
    }
    $('countdown').onclick = () => {
      if (active.deadline && !confirm('重新开始本篇计时？文稿会保留。')) return;
      active.deadline = Date.now() + active.task * 1200000;
      save();
      tick();
    };
    setInterval(tick, 1000);

    function image() {
      $('chart-img').hidden = !charts.has(active.id);
      if (charts.has(active.id)) $('chart-img').src = charts.get(active.id);
      else $('chart-img').removeAttribute('src');
      $('chart-note').textContent = active.chart && !charts.has(active.id) ? '请重新选择 ' + active.chart : '';
    }
    $('chart').onchange = e => {
      const file = e.target.files[0];
      if (!file) return;
      if (!Practice.validImage(file.name)) return notify('请选择 PNG、JPEG 或 WebP 图片。');
      if (charts.has(active.id)) URL.revokeObjectURL(charts.get(active.id));
      charts.set(active.id, URL.createObjectURL(file));
      active.chart = file.name;
      image();
      save();
    };
    const caption = e => 'Task ' + e.task + ' · ' + (e.brief.trim().slice(0,24) || '未命名');
    function open(item) {
      active = item;
      $('drafts').hidden = $('writing-tools').hidden = !active;
      $('writing-start').hidden = Boolean(active);
      if (!item) return;
      $('essays').replaceChildren();
      for (const essay of [...essays].reverse()) {
        const option = document.createElement('option');
        option.textContent = caption(essay);
        option.value = essay.id;
        $('essays').append(option);
      }
      $('essays').value = item.id;
      $('chart').value = '';
      image();
      for (const field of Writing.fields) {
        $(field).value = item[field];
        $(field).oninput = () => {
          item[field] = $(field).value;
          $('essays').selectedOptions[0].textContent = caption(item);
          sizes();
          save();
        };
      }
      $('checklist').replaceChildren();
      Writing.tasks[item.task].checks.forEach((label, i) => {
        const row = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = item.checks[i];
        box.onchange = () => { item.checks[i] = box.checked; save(); };
        row.append(box, label);
        $('checklist').append(row);
      });
      sizes();
      tick();
    }
    $('copy-draft').onclick = () => {
      if (active.revision && !confirm('用初稿替换当前修订稿？')) return;
      $('revision').value = active.draft;
      $('revision').oninput();
    };
    $('essay-export').onclick = () => download(Writing.fields.map(k => k + '\n' + active[k]).join('\n\n'),
      datedFile('task-' + active.task, '.txt'), 'text/plain;charset=utf-8');
    $('essays').onchange = () => open(essays.find(e => e.id === $('essays').value));
    for (const task of [1,2]) $('task' + task).onclick = () => {
      const item = Writing.create(task, uid());
      essays.push(item);
      open(item);
      save();
    };
    open(essays.at(-1));
  });
}
