'use strict';

const Practice = (() => {
  const reading = 'At first, the riverside garden opened only on Saturdays. Since April, ' +
    'visitors have also been welcome on Wednesday afternoons. Volunteers record the ' +
    'number of visitors each week, but the garden has never charged for entry.';

  function examples() {
    return [
      {
        id: 'R1', skill: 'reading', section: 'P1', type: '判断题', context: reading,
        prompt: 'The garden began charging visitors in April. (TRUE / FALSE / NOT GIVEN)',
        expected: 'FALSE', evidence: '“never charged for entry” 直接否定收费。四月变动的是开放时间。',
        tag: '变化对象', history: []
      },
      {
        id: 'R2', skill: 'reading', section: 'P1', type: '判断题', context: reading,
        prompt: 'More visitors come on Saturdays than on Wednesdays. (TRUE / FALSE / NOT GIVEN)',
        expected: 'NOT GIVEN', evidence: '只有每周总人数的记录，缺少两个开放日之间的比较。',
        tag: '比较依据', history: []
      },
      {
        id: 'L1', skill: 'listening', section: 'S1', type: '地点填空',
        prompt: 'Meeting place for the workshop: the _____. Write ONE WORD.',
        expected: 'museum', audio: 'workshop.wav', seconds: 6,
        evidence: '“Please meet at the museum instead.” 图书馆是原计划，听到 but 后继续听。',
        tag: '更正信息', history: []
      },
      {
        id: 'L2', skill: 'listening', section: 'S1', type: '物品填空',
        prompt: 'Participants should bring two _____. Write ONE WORD.',
        expected: 'pencils', audio: 'workshop.wav', seconds: 12,
        evidence: '“Please bring two pencils for the sketching activity.” two 后的可数名词用复数。',
        tag: '单复数', history: []
      }
    ];
  }

  function normal(text) {
    return text.trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function score(answer, expected) {
    return expected.split('|').some(value => normal(value) === normal(answer) && normal(value) !== '');
  }

  function attempt(answer, expected) {
    return { answer: answer.trim(), correct: score(answer, expected), at: new Date().toISOString() };
  }

  function latest(card) {
    return card.history[card.history.length - 1];
  }

  function pending(card) {
    const last = latest(card);
    return Boolean(last && !last.correct);
  }

  function label(card) {
    return (card.skill === 'reading' ? '阅读 ' : '听力 ') + card.section + ' · ' + card.id;
  }

  function summary(cards) {
    const done = cards.filter(card => card.history.length);
    const misses = done.filter(pending);
    const tags = new Map();
    for (const card of misses) {
      const tag = card.tag || '未分类';
      tags.set(tag, (tags.get(tag) || 0) + 1);
    }
    return {
      done: done.length,
      firstRight: done.filter(card => card.history[0].correct).length,
      misses,
      tags: [...tags].sort((a, b) => b[1] - a[1])
    };
  }

  // Quoted cells may contain commas, line breaks and doubled quotes.
  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    let closing = false;
    text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (quoted) {
        if (char !== '"') cell += char;
        else if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closing = true;
        }
      } else if (char === ',' || char === '\n') {
        row.push(cell.trim());
        cell = '';
        closing = false;
        if (char === '\n') {
          if (row.length > 1 || row[0]) rows.push(row);
          row = [];
        }
      } else if (char === '"' && !cell && !closing) {
        quoted = true;
      } else if (closing || char === '"') {
        throw new Error('CSV 引号格式有误，请检查第 ' + (rows.length + 1) + ' 条记录。');
      } else {
        cell += char;
      }
    }
    if (quoted) throw new Error('CSV 有未闭合的引号。');
    return rows;
  }

  const columns = ['id', 'skill', 'section', 'type', 'prompt', 'expected', 'answer',
    'context', 'tag', 'evidence', 'seconds'];

  function importCards(text, current) {
    const [header, ...rows] = parseCSV(text);
    if (!header || !rows.length) throw new Error('没有有效记录，请参考导入示例。');
    if (header.join(',') !== columns.join(',') || header.length !== columns.length) {
      throw new Error('表头与示例不符。请保留示例的列名与顺序。');
    }
    if (rows.length > 500) throw new Error('每次最多导入 500 题。');
    const ids = new Set(current.map(card => card.id));
    return rows.map((row, i) => {
      const fail = message => { throw new Error('数据第 ' + (i + 1) + ' 行' + message); };
      if (row.length !== columns.length) fail('列数有误。英文逗号所在的单元格须加双引号。');
      const [id, skill, section, type, prompt, expected, answer, context, tag, evidence, time] = row;
      if (!/^[A-Za-z0-9_-]{1,48}$/.test(id)) fail('需要 1–48 位英文、数字、下划线或短横线组成的题号。');
      if (ids.has(id)) fail('题号 ' + id + ' 已存在，整批取消导入。');
      ids.add(id);
      const reading = skill === 'reading' && /^P[1-3]$/.test(section);
      const listening = skill === 'listening' && /^S[1-4]$/.test(section);
      if (!reading && !listening) fail('科目和分段请用 reading/P1–P3 或 listening/S1–S4。');
      if (!type || !prompt || !expected || expected.split('|').some(s => !s.trim())) {
        fail('缺少题型、题目或有效参考答案。');
      }
      if (type.length > 60 || answer.length > 240 || expected.split('|').some(s => s.trim().length > 240)
          || tag.length > 60 || evidence.length > 1000) fail('题型、答案、错因或证据过长。');
      if (time && (!listening || !/^\d{1,5}$/.test(time))) fail('回听时间仅用于听力，请填 0–99999 的整数秒。');
      return {
        id, skill, section, type, prompt, expected, context, tag, evidence,
        seconds: time ? Number(time) : null,
        history: answer ? [attempt(answer, expected)] : []
      };
    });
  }

  function markdown(cards) {
    const { done, firstRight, misses, tags } = summary(cards);
    const lines = ['# 雅思听读复盘', '', '已答 ' + done + '/' + cards.length +
      ' 题，首次答对 ' + firstRight + ' 题，待重做 ' + misses.length + ' 题。', ''];
    // Render user text as indented code to keep Markdown links and HTML inert.
    const note = text => lines.push(...String(text).split(/\r?\n/).map(s => '    ' + s));
    if (misses.length) {
      lines.push('## 下次先练', '');
      for (const [tag, count] of tags) {
        const group = misses.filter(card => (card.tag || '未分类') === tag);
        note(tag + ' × ' + count + '  ·  ' + group.map(card => card.id).join('、'));
      }
      lines.push('');
    }
    for (const card of cards.filter(c => c.history.length)) {
      lines.push('## ' + label(card), '');
      note(card.type + '  ' + card.prompt);
      if (card.context) note(card.context);
      note('参考答案  ' + card.expected);
      card.history.forEach((entry, i) => {
        note((i ? '重做 ' + i : '首次') + '  ' + entry.answer + (entry.correct ? '  ✓' : '  ×'));
      });
      if (card.tag) note('提醒  ' + card.tag);
      if (card.evidence) note('证据  ' + card.evidence);
      if (card.seconds != null) note('回听位置  ' + card.seconds + ' 秒');
      lines.push('');
    }
    return lines.join('\n');
  }

  return { examples, latest, pending, label, summary, attempt, importCards, markdown };
})();

if (typeof module !== 'undefined') module.exports = Practice;
