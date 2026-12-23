'use strict';

const Records = (() => {
  const practice = typeof module === 'undefined' ? Practice : require('./practice.js');
  const demo = new Map(practice.examples().map(card => [card.id, card]));
  const format = 'ielts-study-workbench';
  const validators = new Map();

  function check(condition, message = '记录格式错误，已取消导入。') {
    if (!condition) throw new Error(message);
  }

  function text(value, max = Infinity) {
    return typeof value === 'string' && value.length <= max;
  }

  function validateCard(card) {
    check(card && text(card.id) && /^[A-Za-z0-9_-]{1,48}$/.test(card.id));
    const reading = card.skill === 'reading' && /^P[1-3]$/.test(card.section);
    const listening = card.skill === 'listening' && /^S[1-4]$/.test(card.section);
    check(text(card.section) && (reading || listening));
    check(text(card.prompt) && card.prompt.trim() && text(card.type, 60) && card.type.trim());
    check(text(card.expected) && card.expected.split('|').every(v => v.trim() && v.trim().length <= 240));
    check(text(card.tag, 60) && text(card.evidence, 1000));
    check(card.context === undefined || text(card.context));
    check(card.seconds == null || (listening && Number.isInteger(card.seconds) && card.seconds >= 0 && card.seconds <= 99999));
    check(card.endSeconds == null || (card.seconds != null && Number.isInteger(card.endSeconds) &&
      card.endSeconds > card.seconds && card.endSeconds <= 99999));
    check(card.paragraph == null || (reading && text(card.paragraph, 80)));
    check(card.figure == null || (text(card.figure) && practice.validImage(card.figure)));
    const original = demo.get(card.id);
    check(card.audio === original?.audio, '备份中的音频路径无效。');
    if (original) {
      check(['skill', 'section', 'prompt', 'expected', 'context', 'type'].every(k => original[k] === card[k]),
        '内置示例与备份中的题目不一致。');
    }
    check(Array.isArray(card.history));
    for (const entry of card.history) {
      check(entry && text(entry.answer, 240) && entry.answer.trim());
      check(text(entry.at) && Number.isFinite(Date.parse(entry.at)));
      check(typeof entry.correct === 'boolean');
      check(entry.elapsed == null || (Number.isSafeInteger(entry.elapsed) && entry.elapsed >= 0));
    }
    return card;
  }

  function validate(data) {
    check(data && data.format === format && data.version === 1, '无法识别备份格式或版本，请使用对应版本的工作台。');
    check(Array.isArray(data.cards));
    const seen = new Set();
    for (const card of data.cards) {
      validateCard(card);
      check(!seen.has(card.id), '备份中有重复题号。');
      seen.add(card.id);
    }
    check([...demo.keys()].every(id => seen.has(id)), '备份缺少内置示例。');
    check(data.collections && typeof data.collections === 'object' && !Array.isArray(data.collections));
    for (const [name, entries] of Object.entries(data.collections)) {
      check(validators.has(name), '该备份含有更新版本的项目，请升级工作台。');
      check(Array.isArray(entries));
      const unique = new Set();
      for (const item of entries) {
        check(item && text(item.id, 128) && item.id.trim() && !unique.has(item.id));
        validators.get(name)(item);
        unique.add(item.id);
      }
    }
    return data;
  }

  function empty() {
    return { format, version: 1, cards: practice.examples(), collections: {} };
  }

  function parse(raw) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error('JSON 文件不完整或格式错误。');
    }
    if (Array.isArray(data)) data = { ...empty(), cards: data };
    return validate(data);
  }

  function merge(base, incoming) {
    const data = parse(JSON.stringify(base));
    validate(incoming);
    let added = 0;
    let extended = 0;
    let conflicts = 0;
    function combine(existing, updates, isPractice) {
      const index = new Map(existing.map(item => [item.id, item]));
      for (const next of updates) {
        const prev = index.get(next.id);
        if (!prev) {
          existing.push(next);
          added++;
          continue;
        }
        if (JSON.stringify(prev) === JSON.stringify(next)) continue;
        const blankDemo = demo.get(prev.id);
        if (isPractice && blankDemo && JSON.stringify(prev) === JSON.stringify(blankDemo)) {
          existing[existing.indexOf(prev)] = next;
          extended++;
          continue;
        }
        if (isPractice && next.history.length > prev.history.length &&
            ['skill', 'section', 'prompt', 'expected', 'type', 'context', 'tag', 'evidence', 'seconds', 'endSeconds', 'paragraph', 'figure']
              .every(key => next[key] === prev[key]) &&
            prev.history.every((answer, i) => JSON.stringify(answer) === JSON.stringify(next.history[i]))) {
          prev.history = next.history;
          extended++;
        } else {
          conflicts++;
        }
      }
    }
    combine(data.cards, incoming.cards, true);
    for (const [name, items] of Object.entries(incoming.collections)) {
      data.collections[name] ??= [];
      combine(data.collections[name], items, false);
    }
    return { data, added, extended, conflicts };
  }

  function register(name, validator) {
    validators.set(name, validator);
  }

  return { check, text, empty, parse, merge, register, isDemo: card => demo.has(card.id) };
})();

if (typeof module !== 'undefined') module.exports = Records;
