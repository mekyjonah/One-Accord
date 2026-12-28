// The last answer of every list, kept on this phone, so the songs and the roster can still be read without internet.
// Only for reading: changes always need the internet. Emptied when the person signs out.
const NAME = 'oa-offline';
let opening = null;
const open = () => (opening ||= new Promise((ok, bad) => {
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('lists', { keyPath: 'key' }).createIndex('table', 'table');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => bad(r.error);
}).catch((e) => { opening = null; throw e; }));
const run = async (mode, work) => {
  const db = await open();
  return new Promise((ok, bad) => {
    const tx = db.transaction('lists', mode);
    const req = work(tx.objectStore('lists'));
    tx.oncomplete = () => ok(req?.result);
    tx.onerror = tx.onabort = () => bad(tx.error);
  });
};

// A phone that can't store anything (private mode, full) simply has no offline copy.
export const keep = (table, match, rows) => run('readwrite', (s) => s.put({ key: table + JSON.stringify(match), table, match, rows, at: Date.now() })).catch(() => {});
export const forget = () => run('readwrite', (s) => s.clear()).catch(() => {});

const list = (v) => (Array.isArray(v) ? v : [v]);
// May this stored answer be used for that question? It must hold everything asked for.
export const covers = (stored, wanted) => Object.entries(stored).every(([k, v]) => k in wanted && list(wanted[k]).every((x) => list(v).includes(x)));
export async function recall(table, match) {
  const all = await run('readonly', (s) => s.index('table').getAll(table)).catch(() => []);
  const hit = (all || []).filter((e) => covers(e.match, match)).sort((a, b) => b.at - a.at)[0];
  return hit ? hit.rows.filter((r) => Object.entries(match).every(([k, v]) => list(v).includes(r[k]))) : null;
}
