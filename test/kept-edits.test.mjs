// Settings survive a closed page, a save whose answer got lost, and a connection that never answers. The page's own code in a
// stand-in page: SafeMerge, reading and saving cut out of index.html, made-up data, no network.
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
const text = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), html = text('index.html');
const between = (a, b) => html.slice(html.indexOf(a), html.indexOf(b, html.indexOf(a)));
const library = between('const SafeMerge = (() => {', '\n})();') + '\n})();';
const io = between('async function ghGet(', '/* ============ settings ============ */') + between('let LOADED=false', 'function loadErrorCard(){');
const copy = v => JSON.parse(JSON.stringify(v)), CONFIG = 'mail/config.json';

/** The name git gives a version, as it comes with the file when it is read. */
const gitName = body => createHash('sha1').update(`blob ${body.length}\0`).update(body).digest('hex');
/** One open page. device: the edits kept in this browser; file: what GitHub holds; answer(n): what happens to save number n. */
function page(device, file, answer) {
  let puts = 0;
  const reply = (status, body) => new Response(JSON.stringify(body), { status }), sha = () => (file.savedAs?.[file.version] ?? 's' + file.version);
  const read = (data, sha) => reply(200, { content: Buffer.from(JSON.stringify(data)).toString('base64'), encoding: 'base64', sha, size: 1 });
  const fetch = async (url, init = {}) => {
    if (init.method !== 'PUT') return url.includes(CONFIG) ? read(file.conf, sha()) : read({}, 'm1');
    const body = JSON.parse(init.body), how = answer?.(++puts) || '';
    if (how === 'never arrives') throw new TypeError('Failed to fetch');
    if (body.sha !== sha()) return reply(409, { message: 'does not match' });
    const bytes = Buffer.from(body.content, 'base64'); file.conf = JSON.parse(bytes.toString('utf8')); file.version++; (file.savedAs ??= {})[file.version] = gitName(bytes);
    if (how === 'answer lost') throw new TypeError('Failed to fetch');
    return reply(200, { content: { sha: sha() } });
  };
  const c = vm.createContext({ console, Map, Set, Promise, JSON, Response, Error, TypeError, TextEncoder, Uint8Array, crypto: webcrypto, fetch, DEMO: false, configured: () => true, cfg: () => ({ owner: 'o', repo: 'r', token: 'made-up' }), render() {}, T: (zh, en) => en,
    HubSettingsRuntime: { track: f => f(), fileRead() {} }, HubSettingsContract: { SettingsError: Error }, appSave: { key: () => 'o/r', pending: () => 1, start: () => 1, succeed() {}, fail() {} },
    b64decode: s => Buffer.from(s, 'base64').toString('utf8'), b64encode: s => Buffer.from(s, 'utf8').toString('base64'),
    UnsavedCopy: { keep: (k, base, data, sent) => { if (base != null) device.set(k, copy({ base, data, sent })); }, drop: k => { device.delete(k); }, left: async k => copy(device.get(k) ?? null) } });
  vm.runInContext('let MAIL=null,CONF=null,SHA_CONF=null,BASE_CONF=null;\n' + library + '\n' + io + '\nglobalThis.page={loadAll,saveConf,get conf(){return CONF},set conf(v){CONF=v},SafeMerge};', c);
  c.page.SafeMerge.ask = async () => { throw new Error('asked to choose between two versions of the same words'); };
  return c.page;
}
const start = () => ({ version: 1, conf: { enabled: false, note: '', schedule: 'daily' } });
const settled = () => new Promise(r => setTimeout(r, 30));

test('settings whose save never arrived are there, and are saved, when the page is opened again', async () => {
  const device = new Map(), file = start(), p = page(device, file, () => 'never arrives');
  assert.equal(await p.loadAll(), true); p.conf.note = 'mine'; await assert.rejects(p.saveConf('test')); assert.equal(file.conf.note, '');
  file.conf.schedule = 'weekly'; file.version++;
  const later = page(device, file); assert.equal(await later.loadAll(), true); await settled();
  assert.deepEqual(copy(later.conf), { enabled: false, note: 'mine', schedule: 'weekly' }); assert.deepEqual(file.conf, copy(later.conf)); assert.equal(device.size, 0);
});
test('a change taken back after a save whose answer got lost stays taken back', async () => {
  const file = start(), p = page(new Map(), file, n => (n === 1 ? 'answer lost' : ''));
  await p.loadAll(); p.conf.enabled = true; await assert.rejects(p.saveConf('test')); assert.equal(file.conf.enabled, true);
  p.conf.enabled = false; await p.saveConf('test');
  assert.equal(file.conf.enabled, false);
});
test('typing on after a save whose answer got lost asks nothing', async () => {
  const file = start(), p = page(new Map(), file, n => (n === 1 ? 'answer lost' : ''));
  await p.loadAll(); p.conf.note = 'call'; await assert.rejects(p.saveConf('test'));
  p.conf.note = 'call Ann'; await p.saveConf('test');
  assert.equal(file.conf.note, 'call Ann');
});
test('a save arrived, its answer was lost, more was typed and the page closed: the last words come back without a question', async () => {
  const run = async elsewhere => {
    const device = new Map(), file = start(), p = page(device, file, n => (n === 1 ? 'answer lost' : 'never arrives'));
    await p.loadAll(); p.conf.note = 'call'; await assert.rejects(p.saveConf('test')); await settled(); assert.equal(file.conf.note, 'call');
    p.conf.note = 'call Ann'; await assert.rejects(p.saveConf('test'));
    if (elsewhere) { file.conf.note = elsewhere; file.version++; }
    const later = page(device, file); let asked = 0; later.SafeMerge.ask = async () => { asked++; return 'mine'; };
    assert.equal(await later.loadAll(), true); await settled(); assert.equal(device.size, 0); assert.deepEqual(copy(later.conf), file.conf); return [asked, file.conf.note];
  };
  assert.deepEqual(await run(), [0, 'call Ann']); assert.deepEqual(await run('from the phone'), [1, 'call Ann'], 'another device changed the same words: a question is asked');
});
test('a request that gets no answer ends', async () => {
  const waits = [], c = vm.createContext({ AbortController, AbortSignal, Response, TypeError, Promise, clearTimeout() {}, setTimeout: (f, ms) => { waits.push(ms); setImmediate(f); }, window: { fetch: () => new Promise(() => {}) } });
  assert.match(html, /<script src="assets\/github-request-limit\.js/);
  vm.runInContext(text('assets/github-request-limit.js'), c);
  await assert.rejects(c.window.fetch('https://api.github.com/repos/o/r/contents/' + CONFIG, { method: 'PUT' }), /network timeout/);
  assert.deepEqual(waits, [120000]);
});
