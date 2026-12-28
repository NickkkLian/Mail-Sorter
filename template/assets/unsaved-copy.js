/* Edits that GitHub does not have yet, kept on this device: a page closed or discarded by the phone before its save went through
   lost them without a word (2026-12-24). For apps that hold unsaved edits only in the page. Several apps carry this file; the
   source is kept outside them, and a check there names every copy that differs.
     keep(file, base, data, sent)  the page has edits on top of base. The first is written at once, then at most four times
                             a second, and what still waits when the page is put away or closed is written at that moment.
                             sent: the names of versions that went out without an answer (SafeMerge.sent), or nothing.
     drop(file)              GitHub has them all.
     left(file)              { base, data, sent } of a page that is gone, or null. It belongs to this page from then on, and
                             a second call (Retry after a failed first read) returns it again.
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
    const rows = [...waiting.values()];
    if (!rows.length) return;
    quiet(run('readwrite', (s) => { rows.forEach((r) => s.put(r)); }).then(() => rows.forEach((r) => {
      if (waiting.get(r.file) === r) waiting.delete(r.file);
      if (kept.has(r.file)) kept.set(r.file, r.base);
    }), (e) => {
      // On a new base: a save has arrived since the copy before, which is out of date although this one could not take its place.
      rows.forEach((r) => { if (kept.get(r.file) && kept.get(r.file) !== r.base) from(r.file, r.number); });
      throw e;
    }));
  }
  /* Apple's engine sends a write only after the script that began it has ended, and a page that is left gets no such moment: what he
     had typed in the last quarter of a second was gone there (2026-12-25). localStorage is written at once, but it is small and
     shared. So what has not arrived when the page goes stands there as well, only as far as it differs from the base, which the copy
     before it holds. That is one stretch, and between two edits far apart it can be the whole file: above 100,000 characters it stays
     away, and the copy before counts. */
  const wordsOf = (r) => noteOf('words ' + r.file, r.page);
  function lastWords() {
    for (const r of waiting.values()) if (kept.get(r.file) === r.base) try {
      const a = JSON.stringify(r.base), b = JSON.stringify(r.data), most = Math.min(a.length, b.length);
      let from = 0, end = 0;
      while (from < most && a[from] === b[from]) from++;
      while (end < most - from && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
      if (b.length - end - from > 1e5) continue;
      localStorage.setItem(wordsOf(r), JSON.stringify({ number: r.number, at: r.at, sent: r.sent, from, end, text: b.slice(from, b.length - end) }));
    } catch (e) { console.warn('Unsaved copy:', e); }
  }
  /** The copy of a page that is gone, with its last words if they are newer. */
  function whole(r) {
    try {
      const words = JSON.parse(localStorage.getItem(wordsOf(r)));
      if (!(words?.number > r.number)) return r;
      const { from: start, end, text, ...rest } = words, a = JSON.stringify(r.base);
      return { ...r, ...rest, data: JSON.parse(a.slice(0, start) + text + a.slice(a.length - end)) };
    } catch (e) { console.warn('Unsaved copy:', e); return r; }
  }
  addEventListener('pagehide', () => { write(); lastWords(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) write(); });
  return {
    keep(file, base, data, sent) {
      if (base == null) return;                // never read: there is nothing to put the edits on top of
      if (!kept.has(file)) kept.set(file, null);
      waiting.set(file, { file, page, number: ++copies, at: Date.now(), base, data, sent });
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
      let all = await soon(run('readonly', (s) => s.getAll()));
      const alive = new Set(locks ? (await locks.query()).held.map((l) => l.name) : []), gone = (of) => of !== page && !alive.has(LOCK + of);
      all = all.map((r) => (r.file === file && gone(r.page) ? whole(r) : r));
      const named = new Set(all.flatMap((r) => [noteOf(r.file, r.page), wordsOf(r)]));   // the note of a page that is gone, and no copy to it: away
      for (const key of Object.keys(localStorage)) if (key.startsWith(LOCK) && !named.has(key) && gone(key.split(' ')[1])) localStorage.removeItem(key);
      const free = all.filter((r) => r.file === file && (r.page === page || gone(r.page))).sort((a, b) => b.at - a.at), old = free.filter((r) => !counts(r));
      if (old.length) quiet(run('readwrite', (s) => { old.forEach((r) => s.delete([file, r.page])); }));
      const row = free.find((r) => r.page === page && counts(r)) || free.find(counts);
      if (!row) return null;
      if (row.page !== page) {
        await run('readwrite', (s) => { s.put({ ...row, page, number: ++copies }); s.delete([file, row.page]); });
        kept.set(file, row.base);
      }
      return { base: row.base, data: row.data, sent: row.sent };
    })()),
  };
})();
