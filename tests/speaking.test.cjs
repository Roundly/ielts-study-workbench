const { test } = require('node:test');
const assert = require('node:assert/strict');
const s = require('../app/speaking');

test('a new take only keeps prompt, part and shared story', () => {
  assert.deepEqual(s.again({id:'past',part:2,ask:'why',thread:'books',transcript:'answer',critique:'note'}),
    {part:2,ask:'why',thread:'books',transcript:'',critique:''});
  assert.deepEqual(s.seconds.slice(1),[30,120,60]);
});
test('mock IndexedDB round-trip and abort both close connection', async () => {
  const rows = new Map();
  let closed = 0, abort = false;
  const db = {open() {
    const request = {result:{
      close() { closed++; },
      transaction() {
        const tx = {objectStore:() => ({
          put(value,key) { rows.set(key,value); return {result:key}; },
          get(key) { return {result:rows.get(key)}; }
        })};
        queueMicrotask(() => abort ? tx.onabort() : tx.oncomplete());
        return tx;
      }
    }};
    queueMicrotask(() => request.onsuccess());
    return request;
  }};
  const clip = new Blob(['demo']);
  await s.media('take',clip,db);
  assert.equal(await s.media('take',null,db),clip);
  abort = true;
  await assert.rejects(s.media('take',null,db));
  assert.equal(closed,3);
});
