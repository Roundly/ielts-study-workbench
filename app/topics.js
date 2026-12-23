'use strict';

const Topics = (() => {
  const node = typeof module !== 'undefined';
  const practice = node ? require('./practice') : Practice;
  const { check, text } = node ? require('./records') : Records;
  const fields = 'id,start,end,region,part,topic,question,kind,url,published,checked,verdict'.split(',');
  const date = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10) === s;
  const season = row => row.start + ' 至 ' + row.end;
  const region = row => row.region || '未标地区';
  function validate(row) {
    check(fields.every(k => k === 'part' || text(row[k],1500)));
    check(/^[A-Za-z0-9_-]{1,64}$/.test(row.id) && [1,2,3].includes(row.part), '请检查话题编号与 Part。');
    check(row.question.trim() && row.topic.trim(), '请填写主题和问题。');
    check(date(row.start) && date(row.end) && row.start <= row.end, '请检查题季起止日。');
    check((!row.published || date(row.published)) && (!row.checked || date(row.checked)), '日期无效。');
    check(['自编','回忆','预测',''].includes(row.kind) && ['','收录','存疑'].includes(row.verdict), '来源类别或结论无效。');
    if (row.url) {
      let url;
      try { url = new URL(row.url); } catch { throw Error('来源网址格式无效。'); }
      check(['https:','http:'].includes(url.protocol) && !url.username && !url.password, '来源限普通网页链接。');
    }
  }

  function parse(csv, existing) {
    const [header, ...lines] = practice.parseCSV(csv);
    check(header?.length === fields.length && fields.every((k,i) => header[i] === k), '请按示例填写话题表表头。');
    check(lines.length > 0 && lines.length <= 500, '每批导入 1–500 行。');
    const ids = new Set(existing.map(row => row.id));
    return lines.map((cells,i) => {
      try {
        check(cells.length === fields.length, '列数有误。');
        const row = Object.fromEntries(fields.map((k,j) => [k,cells[j]]));
        check(/^[1-3]$/.test(row.part), 'Part 应填 1、2 或 3。');
        row.part = Number(row.part);
        validate(row);
        check(!ids.has(row.id), '话题编号重复，已取消本批导入。');
        ids.add(row.id);
        return row;
      } catch (e) { throw Error('数据第 ' + (i + 1) + ' 行 · ' + e.message); }
    });
  }

  function classify(rows, today) {
    const groups = new Map();
    const key = r => JSON.stringify([season(r), region(r), r.part,
      r.question.trim().toLowerCase().replace(/\s+/g,' ').replace(/[?.!？！。]+$/,'')]);
    for (const row of rows) {
      const k = key(row);
      const group = groups.get(k) || {count:0, disputed:false};
      group.count++;
      if (row.verdict === '存疑') group.disputed = true;
      groups.set(k, group);
    }
    return rows.map(row => {
      const group = groups.get(key(row));
      const flags = [];
      if (row.kind === '自编') flags.push('自编练习');
      else if (!row.url || !row.kind || !row.region || !row.published || !row.checked ||
          row.checked < row.published || row.checked > today) flags.push('待核对');
      else flags.push('字段齐全');
      if (row.end < today) flags.push('已过期');
      if (row.start > today) flags.push('未开始');
      if (group.count > 1) flags.push('重复');
      if (group.disputed) flags.push('存疑或有分歧');
      return { row, flags };
    });
  }
  return { validate, parse, season, region, classify };
})();

if (typeof module !== 'undefined') module.exports = Topics;
else {
  Records.register('topics', Topics.validate);
  document.addEventListener('workbench-ready', () => {
    const $ = element;
    const rows = data.collections.topics ??= [];
    let limit = 30;
    function filter(id, values) {
      $(id).replaceChildren();
      for (const value of ['', ...new Set(values.sort().reverse())]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value || '全部';
        $(id).append(option);
      }
      $(id).value = '';
    }
    function render() {
      const phrase = $('topic-search').value.trim().toLowerCase();
      const results = Topics.classify(rows, dateKey()).filter(({ row }) =>
        (!$('season').value || $('season').value === Topics.season(row)) &&
        (!$('area').value || $('area').value === Topics.region(row)) &&
        (row.question + ' ' + row.topic).toLowerCase().includes(phrase));
      $('topic-count').textContent = '筛选出 ' + results.length + ' / ' + rows.length + ' 条';
      $('more-topics').hidden = results.length <= limit;
      $('topics-list').replaceChildren();
      for (const {row,flags} of results.slice(0,limit)) {
        const box = document.createElement('section');
        const title = document.createElement('strong');
        title.className = 'accent';
        title.textContent = ['Part ' + row.part, row.topic, ...flags].join(' · ');
        const question = document.createElement('p');
        question.textContent = row.question;
        const info = document.createElement('p');
        info.className = 'muted';
        info.textContent = [Topics.season(row), Topics.region(row), row.kind || '未知来源',
          '发布 ' + (row.published || '—'), '核对 ' + (row.checked || '—'), row.verdict].filter(Boolean).join(' · ');
        if (row.url) {
          const link = document.createElement('a');
          link.href = row.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = ' 查看来源 ' + new URL(row.url).hostname;
          info.append(link);
        }
        const button = document.createElement('button');
        button.textContent = '练这道题 →';
        button.onclick = () => document.dispatchEvent(new CustomEvent('practice-topic',{ detail:row }));
        box.append(title,question,info,button);
        $('topics-list').append(box);
      }
    }
    function refresh() {
      limit = 30;
      filter('season', rows.map(Topics.season));
      filter('area', rows.map(Topics.region));
      $('topic-search').value = '';
      render();
    }
    $('topic-file').onchange = async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        if (file.size > 1024 * 1024) throw Error('文件超过 1 MiB。');
        const incoming = Topics.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()), rows);
        rows.push(...incoming);
        refresh();
        notify('新增 ' + incoming.length + ' 条话题。');
        save();
      } catch (error) { notify(error.message); }
    };
    for (const id of ['topic-search','season','area']) $(id).oninput = () => { limit = 30; render(); };
    $('more-topics').onclick = () => { limit += 30; render(); };
    document.addEventListener('viewchange', e => { if (e.detail === 'topics') render(); });
    refresh();
  });
}
