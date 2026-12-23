'use strict';

const Speaking = (() => {
  const samples = ['', 'Do you enjoy reading in public places?',
    'Describe a place where you studied. Say where it was, what you did, who joined you and why it helped.',
    'How can cities make quiet study spaces accessible to more people?'];
  const seconds = [0, 30, 120, 60];
  const limits = {ask:1500, thread:3000, transcript:12000, critique:6000};
  function validate(item, { text, check }) {
    check(/^[a-f0-9]{32}$/.test(item.id) && [1,2,3].includes(item.part));
    check(Object.keys(limits).every(k => text(item[k], limits[k])));
    check(typeof item.audio === 'boolean' && Number.isSafeInteger(item.at) && item.at > 0);
  }
  function again(old) {
    return { part:old.part, ask:old.ask, thread:old.thread, transcript:'', critique:'' };
  }
  // Resolve writes on transaction completion. A successful request can still be rolled back.
  async function media(id, blob, db = window.indexedDB) {
    const connection = await new Promise((resolve, reject) => {
      const open = db.open('ielts-study-workbench-audio', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('clips');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = connection.transaction('clips', blob ? 'readwrite' : 'readonly');
        const store = tx.objectStore('clips');
        const request = blob ? store.put(blob, id) : store.get(id);
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      connection.close();
    }
  }
  return { samples, seconds, limits, validate, again, media };
})();

if (typeof module !== 'undefined') module.exports = Speaking;
else {
  Records.register('takes', t => Speaking.validate(t, Records));
  document.addEventListener('workbench-ready', () => {
    const $ = element;
    const takes = data.collections.takes ??= [];
    const memory = new Map();
    const status = message => { $('mic-status').textContent = message; };
    const part = () => Number($('part').value);
    let active, recorder, url, until = 0, busy = false, waiting = false;
    function lock(value) {
      busy = value;
      for (const key of Object.keys(Speaking.limits)) $(key).disabled = value;
      for (const id of ['record','takes','part','retry-talk','text-take','restore','take-file']) $(id).disabled = value;
      $('stop-record').disabled = !value || !recorder;
    }
    function timer() {
      const left = Math.ceil((until - Date.now()) / 1000);
      $('talk-clock').textContent = !until ? Speaking.seconds[part()] + ' 秒' :
        left > 0 ? '剩余 ' + left + ' 秒' : '时间到';
    }
    function start(seconds) {
      until = Date.now() + seconds * 1000;
      timer();
    }
    $('prep').onclick = () => start(60);
    $('time-talk').onclick = () => start(Speaking.seconds[part()]);
    setInterval(timer, 500);

    function clearPlayer() {
      $('listen').pause();
      $('listen').removeAttribute('src');
      $('listen').hidden = $('get-audio').hidden = $('relink').hidden = true;
      if (url) URL.revokeObjectURL(url);
      url = null;
    }
    async function playback(item) {
      clearPlayer();
      if (!item?.audio) {
        status('可直接文字作答。开始录音时才会请求麦克风权限。');
        return;
      }
      let blob = memory.get(item.id);
      if (!blob) {
        try { blob = await Speaking.media(item.id); } catch { /* allow relinking */ }
      }
      if (active !== item || busy || !$('listen')) return;
      if (!blob) {
        status('本机没有录音 ' + item.id + '，可重新选择已下载的文件。');
        $('relink').hidden = false;
        return;
      }
      url = URL.createObjectURL(blob);
      const ext = blob.type.includes('mp4') ? '.m4a' : blob.type.includes('ogg') ? '.ogg' : '.webm';
      $('listen').src = $('get-audio').href = url;
      $('get-audio').download = item.id + ext;
      $('listen').hidden = $('get-audio').hidden = false;
      status(memory.has(item.id) ? '音频仅在本页有效，请立即下载并备份 JSON。' : '可回听，换设备前请下载录音。');
    }
    function open(item) {
      active = item.id ? item : null;
      previousPart = item.part;
      $('part').value = String(item.part);
      $('prep').hidden = item.part !== 2;
      until = 0;
      timer();
      $('takes').replaceChildren();
      for (const take of [null, ...takes.slice().reverse()]) {
        const option = document.createElement('option');
        option.value = take?.id || '';
        option.textContent = take ? 'P' + take.part + ' · ' + new Date(take.at).toLocaleString() +
          ' · ' + take.ask.slice(0,26) : '新回答';
        $('takes').append(option);
      }
      $('takes').value = item.id || '';
      for (const key of Object.keys(Speaking.limits)) $(key).value = item[key] || '';
      $('ask').readOnly = Boolean(active);
      $('text-take').textContent = active ? '保存补充笔记' : '保存文字回答';
      playback(active);
    }
    function snapshot() {
      const item = {part:part()};
      for (const key of Object.keys(Speaking.limits)) item[key] = $(key).value;
      return item;
    }
    function approveChange() {
      return !busy && (active || !['thread','transcript','critique'].some(k => $(k).value) ||
        confirm('当前回答还没保存，确定切换？'));
    }
    function fresh(n, question = Speaking.samples[n]) {
      open({ part:n, ask:question });
    }
    document.addEventListener('practice-topic', event => {
      if (!approveChange()) return notify('请先完成当前口语练习。');
      go('speaking');
      fresh(event.detail.part, event.detail.question);
    });
    $('part').onchange = () => {
      if (approveChange()) fresh(part());
      else $('part').value = String(active?.part || previousPart);
      previousPart = part();
    };
    let previousPart = 1;
    $('takes').onchange = () => {
      const item = takes.find(t => t.id === $('takes').value);
      if (!approveChange()) $('takes').value = active?.id || '';
      else if (item) open(item);
      else fresh(part());
    };
    $('retry-talk').onclick = () => {
      if (approveChange()) open(Speaking.again(snapshot()));
    };
    for (const key of ['transcript','critique','thread']) $(key).oninput = () => {
      if (active) { active[key] = $(key).value; save(); }
    };
    $('text-take').onclick = () => {
      if (!active) {
        const item = snapshot();
        if (!item.ask.trim() || !(item.thread.trim() || item.transcript.trim())) return notify('请填写问题和文字回答或串题线索。');
        Object.assign(item, { id:uid(), at:Date.now(), audio:false });
        takes.push(item);
        open(item);
      }
      if (save()) notify('文字记录已保存。');
    };
    async function storeClip(item, blob) {
      try { await Speaking.media(item.id, blob); }
      catch { memory.set(item.id, blob); }
    }
    $('take-file').onchange = async event => {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file || !active?.audio) return;
      if (!file.type.startsWith('audio/') || file.name.split('.')[0] !== active.id) return notify('请选择与录音编号一致的音频文件。');
      lock(true);
      await storeClip(active, file);
      lock(false);
      playback(active);
    };
    function stop() {
      if (!recorder || recorder.state === 'inactive') return;
      $('stop-record').disabled = true;
      status('正在保存录音…');
      recorder.stop();
    }
    $('stop-record').onclick = stop;
    $('record').onclick = async () => {
      if (!validQuestion()) return;
      $('listen').pause();
      if (active) open(Speaking.again(snapshot()));
      let stream;
      const chunks = [];
      waiting = true;
      lock(true);
      status('等待麦克风权限…');
      try {
        if (!window.MediaRecorder) throw Error();
        stream = await navigator.mediaDevices.getUserMedia({ audio:true });
        if (!waiting) throw Error();
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        recorder.onstop = async () => {
          stream.getTracks().forEach(t => t.stop());
          const blob = new Blob(chunks, {type:recorder.mimeType || chunks[0]?.type || 'audio/webm'});
          recorder = null;
          if (!blob.size) {
            lock(false);
            status('录音为空，请改用文字或重试。');
            return;
          }
          const item = { ...snapshot(), id:uid(), at:Date.now(), audio:true };
          takes.push(item);
          save();
          await storeClip(item, blob);
          lock(false);
          open(item);
        };
        recorder.start();
        lock(true);
        start(Speaking.seconds[part()]);
        status('正在录音 · 结束后点「停止并保存」。');
      } catch {
        stream?.getTracks().forEach(t => t.stop());
        recorder = null;
        lock(false);
        status('未启用麦克风。可以直接输入文字，或在本机地址检查权限。');
      } finally { waiting = false; }
    };
    function validQuestion() {
      if ($('ask').value.trim()) return true;
      notify('先填写问题。');
      return false;
    }
    document.addEventListener('viewchange', event => {
      if (event.detail !== 'speaking') {
        waiting = false;
        stop();
        $('listen').pause();
      }
    });
    window.addEventListener('beforeunload', e => {
      if (busy) { e.preventDefault(); e.returnValue = ''; }
    });
    if (takes.length) open(takes.at(-1));
    else fresh(1);
  });
}
