'use strict';

const Vocabulary = (() => {
  function grade(word, answer, today, tomorrow, later) {
    const correct = word.skill === 'reading' ? answer === word.meaning :
      answer.trim().toLowerCase() === word.english.toLowerCase();
    word.tries++;
    if (correct) word.hits++;
    else word.failed = today;
    word.due = word.failed === today ? tomorrow : later;
    return correct;
  }

  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function options(word, list) {
    const rest = [...new Set(list.filter(w => w.skill === 'reading' &&
      w.english.toLowerCase() !== word.english.toLowerCase()).map(w => w.meaning))].filter(x => x !== word.meaning);
    return rest.length < 3 ? [] : shuffle([word.meaning, ...shuffle(rest).slice(0, 3)]);
  }

  function validate(w, { check, text }) {
    check(['reading','listening'].includes(w.skill) && text(w.english,80) && w.english.trim() &&
      text(w.meaning,100) && w.meaning.trim() && text(w.source,48) && text(w.due,10) && text(w.failed,10));
    check(Number.isSafeInteger(w.tries) && Number.isSafeInteger(w.hits) && w.hits >= 0 && w.tries >= w.hits);
  }
  return { grade, options, validate };
})();

if (typeof module !== 'undefined') module.exports = Vocabulary;
else {
  Records.register('words', w => Vocabulary.validate(w, Records));
  document.addEventListener('workbench-ready', () => {
    const $ = element;
    const words = data.collections.words ??= [];
    let source = '';
    let queue = [];
    const selected = () => words.filter(x => x.skill === $('mode').value);
    function render() {
      const items = selected();
      const sum = key => items.reduce((acc, w) => acc + w[key], 0);
      $('word-summary').textContent = items.length + ' 词 · 到期 ' +
        items.filter(w => w.due <= dateKey()).length + ' · 累计答对 ' + sum('hits') + ' / ' + sum('tries');
      $('lexicon').replaceChildren();
      for (const item of items) {
        const li = document.createElement('li');
        li.textContent = [item.english, item.meaning, item.source, item.due].filter(Boolean).join(' · ');
        $('lexicon').append(li);
      }
    }
    function reset() {
      source = '';
      $('source').textContent = '';
      queue = [];
      $('quiz').hidden = true;
      render();
    }
    $('mode').onchange = reset;
    $('collect').onclick = () => {
      go('words');
      $('mode').value = current.skill;
      reset();
      source = current.id;
      $('source').textContent = '来自 ' + source;
      $('english').value = current.expected.split('|')[0].slice(0,80);
      $('meaning').value = '';
      $('english').select();
    };
    $('add-word').onsubmit = event => {
      event.preventDefault();
      const english = $('english').value.trim();
      const meaning = $('meaning').value.trim();
      if (!english || !meaning) return notify('请补全单词和释义。');
      if (selected().some(w => w.english.toLowerCase() === english.toLowerCase())) return notify('这个词已收录。');
      words.push({ id: uid(), english, meaning, source, skill: $('mode').value,
        due: dateKey(), tries: 0, hits: 0, failed: '' });
      $('english').value = $('meaning').value = '';
      notify();
      reset();
      save();
    };

    const voice = () => window.speechSynthesis?.getVoices().find(v => v.localService && /^en[-_]/i.test(v.lang));
    voice();
    $('speak').onclick = () => {
      const v = voice();
      if (!v) return notify('未找到本机英语语音，可以看中文拼写。');
      const utterance = new SpeechSynthesisUtterance(queue[0].english);
      utterance.voice = v;
      utterance.lang = v.lang;
      utterance.onerror = () => notify('朗读失败，可以看中文拼写。');
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    };

    function next() {
      $('quiz').hidden = !queue.length;
      if (!queue.length) return notify('这轮已经完成。');
      notify();
      const word = queue[0];
      const read = word.skill === 'reading';
      $('cue').textContent = read ? word.english : '拼写 · ' + word.meaning;
      $('typed').value = $('feedback').textContent = '';
      $('spell').hidden = $('speak').hidden = read;
      $('advance').hidden = true;
      $('options').replaceChildren();
      const choices = read ? Vocabulary.options(word, words) : [];
      $('reveal').hidden = !read || choices.length > 0;
      for (const choice of choices) {
        const button = document.createElement('button');
        button.textContent = choice;
        button.onclick = () => answer(choice);
        $('options').append(button);
      }
    }

    function answer(value) {
      if (!$('advance').hidden || !queue.length) return;
      const word = queue.shift();
      let note = '补齐四种释义后开启选择题';
      if (value != null) {
        const correct = Vocabulary.grade(word, value, dateKey(), dateKey(new Date(), 1), dateKey(new Date(), 3));
        if (!correct) queue.push(word);
        note = correct ? '答对了' : '本轮再练一次';
        save();
        render();
      }
      $('feedback').textContent = word.english + ' · ' + word.meaning + '　' + note;
      $('advance').hidden = false;
      $('spell').hidden = $('speak').hidden = $('reveal').hidden = true;
      $('options').replaceChildren();
    }
    $('advance').onclick = next;
    $('reveal').onclick = () => answer(null);
    $('spell').onsubmit = e => { e.preventDefault(); answer($('typed').value); };
    for (const id of ['due','all-words']) $(id).onclick = () => {
      queue = selected().filter(w => id === 'all-words' || w.due <= dateKey());
      $('vocab-list').open = false;
      if (!queue.length) {
        $('quiz').hidden = true;
        return notify('当前没有符合条件的词。');
      }
      next();
    };
    reset();
  });
}
