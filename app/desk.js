'use strict';

const element = id => document.getElementById(id);
const storageKey = 'ielts-study-workbench.records';
const legacyKey = 'ielts-study-workbench.v1';
const player = element('player');
const localAudio = new Map();
const blind = new Set();
const drafts = new Map();
const images = new Map();
let started;
let current;
let onlyMisses = false;
let persistent = true;

function notify(message = '') {
  element('notice').textContent = message;
  element('notice').hidden = !message;
}

function storageWarning() {
  element('storage').textContent = '浏览器存储不可用，本轮记录只在当前页面有效。请在关闭前导出复盘。';
}

function restore() {
  try {
    const saved = localStorage.getItem(storageKey) ?? localStorage.getItem(legacyKey);
    if (saved) return Records.parse(saved);
  } catch {
    persistent = false;
    storageWarning();
  }
  return Records.empty();
}

const data = restore();
let cards = [];

function save(next = data) {
  if (!persistent) {
    notify('浏览器存储不可用或已有记录无法读取，本次更改仅在页面内。请先导出 JSON。');
    return false;
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
    return true;
  } catch {
    storageWarning();
    notify('浏览器存储空间不足，请先备份 JSON。');
    return false;
  }
}

function scope(personal) {
  element('scope').value = personal ? 'personal' : 'examples';
  cards = data.cards.filter(card => Records.isDemo(card) !== personal);
  onlyMisses = false;
  show(cards.find(card => !card.history.length) || cards.find(Practice.pending) || cards[0]);
}

element('scope').onchange = event => scope(event.target.value === 'personal');

function visibleCards() {
  return onlyMisses ? cards.filter(Practice.pending) : cards;
}

function updateList() {
  const stats = Practice.summary(cards);
  element('breakdown').textContent = Practice.breakdown(cards).join('\n') || '提交答案后显示。';
  element('summary').textContent = '已答 ' + stats.done + ' / ' + cards.length +
    '　首次答对 ' + stats.firstRight + '　待重做 ' + stats.misses.length;
  element('export').disabled = stats.done === 0;
  element('pending').disabled = !stats.misses.length;
  element('everything').setAttribute('aria-pressed', String(!onlyMisses));
  element('pending').setAttribute('aria-pressed', String(onlyMisses));
  const list = element('list');
  list.replaceChildren();
  for (const card of visibleCards()) {
    const button = document.createElement('button');
    const name = document.createElement('span');
    const state = document.createElement('small');
    name.textContent = Practice.label(card);
    if (blind.has(card.id)) state.textContent = '重做中';
    else if (!card.history.length) state.textContent = '未作答';
    else state.textContent = Practice.pending(card) ? '待重做' : '已答对';
    button.setAttribute('aria-current', String(card === current));
    button.append(name, state);
    button.addEventListener('click', () => show(card));
    list.append(button);
  }
}

function configureAudio() {
  player.pause();
  player.ontimeupdate = null;
  player.removeAttribute('src');
  player.load();
  element('sound').hidden = current.skill !== 'listening';
  if (element('sound').hidden) return;
  const source = current.audio || localAudio.get(current.id);
  element('attach').hidden = Boolean(current.audio);
  element('media').value = '';
  player.hidden = !source;
  if (source) player.src = source;
  element('audio-note').textContent = current.audio ? '自编听力 · 合成语音' :
    source ? '音频仅关联本题，本次打开期间可用。' : '尚未关联音频，请选择本机文件或先跳过。';
}

function show(card) {
  current = card;
  updateList();
  element('empty').hidden = Boolean(card);
  element('exercise').hidden = !card;
  element('remove').hidden = !card || Records.isDemo(card);
  if (!card) {
    player.pause();
    return;
  }
  const last = Practice.latest(card);
  const checking = Boolean(last && !blind.has(card.id));
  element('section').textContent = Practice.label(card) + ' · ' + card.type;
  element('round').textContent = checking ? '已核对' : last ? '第 ' + card.history.length + ' 次重做' : '首次作答';
  element('passage').hidden = !card.context;
  element('passage').textContent = card.context || '';
  element('question').textContent = card.prompt;
  element('respond').hidden = checking;
  element('review').hidden = !checking;
  element('answer').value = drafts.get(card.id) || '';
  element('answer').placeholder = card.type === '多选' ? '例如 A+C，顺序不限' : '';
  element('illustration').hidden = !card.figure;
  element('picture').value = '';
  element('image').hidden = !images.has(card.id);
  element('image').removeAttribute('src');
  if (images.has(card.id)) element('image').src = images.get(card.id);
  element('missing').textContent = (images.has(card.id) ? '已关联 ' : '缺少题图，请选择 ') + (card.figure || '');
  configureAudio();
  started = performance.now();
  if (!checking) return;

  element('verdict').textContent = last.correct ? '回答正确' : '再看看证据';
  element('verdict').classList.toggle('missed', !last.correct);
  element('correction').textContent = '你的答案　' + last.answer + '　·　参考答案　' +
    card.expected.split('|').join(' / ');
  element('explanation').textContent = card.paragraph ? '证据段落　' + card.paragraph :
    card.seconds == null ? '' : '回听位置　' + card.seconds + (card.endSeconds ? '–' + card.endSeconds : '') + ' 秒';
  element('replay').hidden = card.seconds == null || player.hidden;
  element('tag').value = card.tag || '';
  element('evidence').value = card.evidence || '';
  element('history').replaceChildren();
  card.history.forEach((entry, i) => {
    const item = document.createElement('li');
    item.textContent = (i ? '重做 ' + i : '首次') + '　' + entry.answer + (entry.correct ? '　✓' : '　×');
    element('history').append(item);
  });
}

function filter(misses) {
  notify();
  onlyMisses = misses;
  const list = visibleCards();
  show(list.includes(current) ? current : list[0]);
}

element('everything').onclick = () => filter(false);
element('pending').onclick = () => filter(true);

element('answer').oninput = event => {
  drafts.set(current.id, event.target.value);
};

element('respond').onsubmit = event => {
  event.preventDefault();
  const value = element('answer').value.trim();
  if (!value) return notify('请先填写答案。');
  notify();
  current.history.push(Practice.attempt(value, current.expected, current.type, Math.round((performance.now() - started) / 1000)));
  drafts.delete(current.id);
  blind.delete(current.id);
  if (onlyMisses && !Practice.pending(current)) onlyMisses = false;
  save();
  show(current);
};

function keepNotes() {
  current.tag = element('tag').value.trim();
  current.evidence = element('evidence').value.trim();
  save();
}

element('notes').oninput = keepNotes;
element('notes').onsubmit = event => {
  event.preventDefault();
  notify(persistent ? '笔记已保存。' : '笔记已更新，请在关闭页面前导出。');
  keepNotes();
};

element('retry').onclick = () => {
  notify();
  blind.add(current.id);
  show(current);
  element('answer').focus();
};

element('next').onclick = () => {
  notify();
  const list = visibleCards();
  show(list[(list.indexOf(current) + 1) % list.length]);
  element('question').focus();
};

element('picture').onchange = event => {
  const file = event.target.files[0];
  if (!file) return;
  if (file.name !== current.figure || !Practice.validImage(file.name)) return notify('文件名与题图不符。');
  if (images.has(current.id)) URL.revokeObjectURL(images.get(current.id));
  images.set(current.id, URL.createObjectURL(file));
  element('image').src = images.get(current.id);
  element('image').hidden = false;
  element('missing').textContent = '已关联 ' + file.name;
  notify();
};

element('media').onchange = event => {
  const file = event.target.files[0];
  if (!file) return;
  if (localAudio.has(current.id)) URL.revokeObjectURL(localAudio.get(current.id));
  localAudio.set(current.id, URL.createObjectURL(file));
  configureAudio();
  element('replay').hidden = current.seconds == null;
};

element('replay').onclick = async () => {
  try {
    const range = Practice.interval(current, player.duration);
    if (!range) return notify('请等待音频加载，或检查回听区间是否超出长度。');
    player.currentTime = range[0];
    player.ontimeupdate = () => {
      if (player.currentTime >= range[1]) {
        player.pause();
        player.ontimeupdate = null;
      }
    };
    await player.play();
  } catch {
    notify('请检查音频格式，并尝试在播放器内播放。');
  }
};

element('import').onclick = () => element('file').click();
element('file').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  try {
    if (file.size > 1024 * 1024) throw new Error('CSV 大于 1 MiB，请分批导入。');
    const content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    const added = Practice.importCards(content, data.cards);
    data.cards.push(...added);
    scope(true);
    notify('已导入 ' + added.length + ' 题。');
    save();
    show(added[0]);
  } catch (error) {
    notify(error instanceof TypeError ? '请使用 UTF-8 编码的 CSV。' : error.message);
  }
};

function download(text, name, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function datedFile(prefix, ext) {
  return prefix + '-' + new Date().toISOString().slice(0, 10) + ext;
}

element('export').onclick = () => download(Practice.markdown(cards), datedFile('study-review', '.md'), 'text/markdown;charset=utf-8');
element('backup').onclick = () => download(JSON.stringify(data), datedFile('study-backup', '.json'), 'application/json');
element('restore').onclick = () => element('json').click();
element('cancel').onclick = () => element('preview').close();

function applyBackup(next) {
  if (!save(next)) {
    element('preview').close();
    notify('未能写入备份。请检查浏览器的存储权限或可用空间。');
    return;
  }
  location.reload();
}

element('json').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 32 * 1024 * 1024) throw new Error('备份超过 32 MiB。');
    const incoming = Records.parse(new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer()));
    const report = Records.merge(data, incoming);
    const count = incoming.cards.reduce((total, card) => total + card.history.length, 0);
    const other = Object.values(incoming.collections).reduce((n, rows) => n + rows.length, 0);
    element('counts').textContent = '备份中有 ' + incoming.cards.length + ' 题（含示例）、' + count + ' 次作答、' + other + ' 条其他记录。';
    element('changes').textContent = '合并将新增 ' + report.added + ' 条、更新 ' + report.extended +
      ' 条、保留本地冲突项 ' + report.conflicts + ' 条。替换会覆盖当前全部记录。';
    element('merge').onclick = () => applyBackup(report.data);
    element('replace').onclick = () => {
      if (confirm('确定用备份覆盖全部本地记录？')) applyBackup(incoming);
    };
    element('preview').showModal();
  } catch (error) {
    notify(error.message);
  }
};

element('remove').onclick = () => {
  if (!current || Records.isDemo(current) || !confirm('删除 ' + current.id + ' 的题目、笔记和全部作答？')) return;
  const remaining = data.cards.filter(item => item !== current);
  if (!save({ ...data, cards: remaining })) return;
  data.cards = remaining;
  if (localAudio.has(current.id)) URL.revokeObjectURL(localAudio.get(current.id));
  localAudio.delete(current.id);
  if (images.has(current.id)) URL.revokeObjectURL(images.get(current.id));
  images.delete(current.id);
  drafts.delete(current.id);
  blind.delete(current.id);
  scope(true);
};

scope(data.cards.some(card => !Records.isDemo(card)));

function go(view) {
  notify();
  player.pause();
  if (view === 'practice') started = performance.now();
  for (const tab of document.querySelectorAll('[data-view]')) {
    const active = tab.dataset.view === view;
    element(tab.dataset.view).hidden = !active;
    tab.setAttribute('aria-pressed', String(active));
  }
  for (const id of ['import', 'export']) element(id).hidden = view !== 'practice';
  document.dispatchEvent(new CustomEvent('viewchange', { detail: view }));
}

function dateKey(date = new Date(), offset = 0) {
  const value = new Date(date);
  value.setDate(value.getDate() + offset);
  return [value.getFullYear(), String(value.getMonth() + 1).padStart(2, '0'),
    String(value.getDate()).padStart(2, '0')].join('-');
}

function uid() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8,'0')).join('');
}

for (const tab of document.querySelectorAll('[data-view]')) tab.onclick = () => go(tab.dataset.view);
document.dispatchEvent(new Event('workbench-ready'));
