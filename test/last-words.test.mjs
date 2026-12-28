// Typed on within a quarter of a second, then the page is left: the next page gets every word. Apple's engine sends a write only after the
// script that began it has ended, and a page that is left gets no such moment; the storage here does the same. Made-up data.
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const code = fs.readFileSync(new URL('../assets/unsaved-copy.js', import.meta.url), 'utf8'), wait = ms => new Promise(r => setTimeout(r, ms));
function device() {
  const disk = new Map(), local = new Map();
  const localStorage = new Proxy({ getItem: k => local.get(k) ?? null, setItem: (k, v) => { local.set(k, String(v)); }, removeItem: k => { local.delete(k); } },
    { ownKeys: () => [...local.keys()], getOwnPropertyDescriptor: (t, k) => (local.has(k) ? { value: local.get(k), enumerable: true, configurable: true } : undefined) });
  return { local, page() {
    let alive = true; const listeners = {}, on = (type, run) => (listeners[type] ??= []).push(run), later = run => setTimeout(() => { if (alive) run(); }, 1);
    const store = steps => ({ put: r => { steps.push(() => disk.set(r.file + '|' + r.page, structuredClone(r))); }, delete: k => { steps.push(() => disk.delete(k.join('|'))); }, getAll: () => { const q = {}; steps.push(() => { q.result = [...disk.values()].map(v => structuredClone(v)); }); return q; } });
    const db = { transaction() { const steps = [], t = { objectStore: () => store(steps), commit() {} }; later(() => { steps.forEach(run => run()); t.oncomplete?.(); }); return t; } };
    const c = vm.createContext({ indexedDB: { open() { const r = {}; later(() => { r.result = db; r.onsuccess?.(); }); return r; } }, localStorage, navigator: {}, addEventListener: on, document: { addEventListener: on, hidden: false },
      setTimeout: (run, ms, ...a) => setTimeout(() => { if (alive) run(...a); }, ms), clearTimeout, console: { warn() {} } });
    vm.runInContext(code, c);
    return { copy: c.UnsavedCopy, leave() { listeners.pagehide.forEach(run => run({})); alive = false; } };
  } };
}
test('the words of the last quarter of a second are there on the next page', async () => {
  const here = device(), base = { note: '' }, first = here.page();
  first.copy.keep('file', base, { note: 'I will call' }); await wait(60);
  first.copy.keep('file', base, { note: 'I will call on Tuesday at 9' }, ['name-1']); await wait(50); first.leave(); await wait(30);
  const next = here.page(), left = await next.copy.left('file');
  assert.equal(left.data.note, 'I will call on Tuesday at 9'); assert.deepEqual([...left.sent], ['name-1']);
  await next.copy.drop('file'); next.leave(); assert.equal(await here.page().copy.left('file'), null); assert.equal(here.local.size, 0, 'nothing stays behind');
});
