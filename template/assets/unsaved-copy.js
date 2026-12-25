/* Edits that GitHub does not have yet, kept on this device: a page closed or discarded by the phone before its save went through
   lost them without a word (2026-12-24). For apps that hold unsaved edits only in the page. Several apps carry this file; the
   source is kept outside them, and a check there names every copy that differs.
     keep(file, base, data)  the page has edits on top of base. The first is written at once, then at most four times a second,
                             and what still waits when the page is put away or closed is written at that moment.
     drop(file)              GitHub has them all.
     left(file)              { base, data } of a page that is gone, or null. It belongs to this page from then on, and a
                             second call (Retry after a failed first read) returns it again.
   file names the place, connection included. IndexedDB, because localStorage is small and shared by every app on one address, and
   has been full to the last character.
   A browser may end the connection to IndexedDB in the middle of a session (an iPhone does that to a page in the background). From
   then on a copy whose words were saved long ago cannot be deleted, and at the next start it brought back what had been taken out
   since. So drop() leaves a short note in localStorage, the number from which this page's copies count again, until the copy is
   really gone. Only if that storage is full at that moment too can such a copy come back.
   A tab that is still open keeps its copy to itself: every page holds a lock while it lives. A write that fails is only logged;
   the page goes on. Storage that does not answer must not keep the app from starting: left() waits two seconds, and the copy
   stays for next time. */
globalThis.UnsavedCopy = (() => {
  const page = Math.random().toString(36).slice(2) + Date.now().toString(36), LOCK = 'unsaved-copy ';
  const waiting = new Map(), kept = new Map();   // kept: file → what this page's last written copy is on top of, null before the first
  const locks = globalThis.navigator?.locks;
  locks?.request(LOCK + page, () => new Promise(() => {})).catch(() => {});
  let db, opening, timer, last = 0, copies = 0;
  const open = () => opening ||= new Promise((ok, no) => {
    const r = indexedDB.open('unsaved-copies', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('copies', { keyPath: ['file', 'page'] });
    r.onsuccess = () => ok(db = r.result); r.onerror = () => no(r.error);
  }).catch((e) => { opening = null; throw e; });
  const run = async (mode, work) => {
    let t;
    try { t = (db || await open()).transaction('copies', mode); }
    catch (e) {
      if (!db) throw e;
      db = opening = null;                     // the browser has closed the connection: once more with a new one
      t = (await open()).transaction('copies', mode);
    }
    return new Promise((ok, no) => {
      const q = work(t.objectStore('copies'));
      t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error);
      if (mode === 'readwrite') t.commit?.();   // without it a page that is closed now takes its last write with it
    });
  };
  const soon = (p) => Promise.race([p, new Promise((_, no) => { setTimeout(no, 2000, new Error('storage did not answer')); })]);
  const quiet = (p) => p.catch((e) => { console.warn('Unsaved copy:', e); return null; });
  const noteOf = (file, of) => LOCK + of + ' ' + file;
  /** This page's copies of the file count from this number on. */
  const from = (file, number) => { try { localStorage.setItem(noteOf(file, page), number); } catch (e) { console.warn('Unsaved copy:', e); } };
  const counts = (r) => r.number >= (localStorage.getItem(noteOf(r.file, r.page)) ?? 0);
  function write() {
    clearTimeout(timer); timer = null; last = Date.now();
    const rows = [...waiting.values()]; waiting.clear();
    if (!rows.length) return;
    quiet(run('readwrite', (s) => { rows.forEach((r) => s.put(r)); }).then(() => rows.forEach((r) => { if (kept.has(r.file)) kept.set(r.file, r.base); }), (e) => {
      // On a new base: a save has arrived since the copy before, which is out of date although this one could not take its place.
      rows.forEach((r) => { if (kept.get(r.file) && kept.get(r.file) !== r.base) from(r.file, r.number); });
      throw e;
    }));
  }
  addEventListener('pagehide', write);
  document.addEventListener('visibilitychange', () => { if (document.hidden) write(); });
  return {
    keep(file, base, data) {
      if (base == null) return;                // never read: there is nothing to put the edits on top of
      if (!kept.has(file)) kept.set(file, null);
      waiting.set(file, { file, page, number: ++copies, at: Date.now(), base, data });
      timer ||= setTimeout(write, Math.max(0, last + 250 - Date.now()));
    },
    drop(file) {
      waiting.delete(file);
      if (!kept.delete(file)) return Promise.resolve(null);   // no copy of this page
      const key = noteOf(file, page), number = String(copies + 1);
      from(file, number);
      return quiet(run('readwrite', (s) => { s.delete([file, page]); }).then(() => { if (localStorage.getItem(key) === number) localStorage.removeItem(key); }));
    },
    left: (file) => quiet((async () => {
      const all = await soon(run('readonly', (s) => s.getAll()));
      const alive = new Set(locks ? (await locks.query()).held.map((l) => l.name) : []), gone = (of) => of !== page && !alive.has(LOCK + of);
      const named = new Set(all.map((r) => noteOf(r.file, r.page)));   // the note of a page that is gone, and no copy to it: away
      for (const key of Object.keys(localStorage)) if (key.startsWith(LOCK) && !named.has(key) && gone(key.split(' ')[1])) localStorage.removeItem(key);
      const free = all.filter((r) => r.file === file && (r.page === page || gone(r.page))).sort((a, b) => b.at - a.at), old = free.filter((r) => !counts(r));
      if (old.length) quiet(run('readwrite', (s) => { old.forEach((r) => s.delete([file, r.page])); }));
      const row = free.find((r) => r.page === page && counts(r)) || free.find(counts);
      if (!row) return null;
      if (row.page !== page) {
        await run('readwrite', (s) => { s.put({ ...row, page, number: ++copies }); s.delete([file, row.page]); });
        kept.set(file, row.base);
      }
      return { base: row.base, data: row.data };
    })()),
  };
})();
