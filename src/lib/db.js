import { store } from './store.js';
import { keep, recall, forget } from './offline.js';
import { fold } from './sheet.js';
// Small data layer. Uses Supabase when configured, otherwise a local demo store in the browser.
import { createClient } from '@supabase/supabase-js';

// The project's public address and public "anon" key (safe to ship: the database rules decide what anyone may do).
// Hosting can override them with VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY; VITE_DEMO=1 builds the demo.
const PUBLIC_URL = 'https://uwivbetcjvpaedqngpvn.supabase.co';
const PUBLIC_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV3aXZiZXRjanZwYWVkcW5ncHZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMDE1NDQsImV4cCI6MjExMjY3NzU0NH0.8TdqBvaINbR6XVfbQfNuXp213LxU4juA3O1NZfq6yNM';
const isDemo = import.meta.env.VITE_DEMO === '1';
const URL = isDemo ? '' : import.meta.env.VITE_SUPABASE_URL || PUBLIC_URL;
const KEY = isDemo ? '' : import.meta.env.VITE_SUPABASE_ANON_KEY || PUBLIC_KEY;
export const ADMIN_EMAIL = 'admin@newlife-choir.app';
export const CHOIR_EMAIL = 'choir@newlife-choir.app';
export const DEMO = !URL || !KEY;
export const FUNCTIONS_URL = URL ? URL + '/functions/v1' : '';

const TABLES = ['songs', 'template_parts', 'sundays', 'sunday_parts', 'sunday_songs', 'members', 'rehearsals', 'attendance', 'swap_requests', 'absences', 'settings', 'programme_items', 'programme_scripts', 'moderator_notes', 'announcements', 'live_notes', 'service_live', 'sermons', 'bible_marks', 'my_items', 'part_audio', 'song_week', 'song_week_learned', 'inbox_messages', 'inbox_reads', 'vocal_sessions', 'roll_call', 'list_times', 'calendar_entries', 'favorite_lists', 'swap_log'];
const late = new Map(); // answers that came after the copy on this phone was shown (see readList)
const listeners = new Set();
// Changes are announced in small batches, so adding a whole year doesn't reload the lists hundreds of times.
const pendingTables = new Set(); let emitTimer = null;
const emit = (table) => {
  for (const key of late.keys()) if (key.startsWith(table + '{')) late.delete(key);
  pendingTables.add(table);
  if (emitTimer) return;
  emitTimer = setTimeout(() => { const ts = [...pendingTables]; pendingTables.clear(); emitTimer = null; ts.forEach((t) => listeners.forEach((fn) => fn(t))); }, 120);
};
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// ---------- Supabase backend ----------
const supa = DEMO ? null : createClient(URL, KEY, { auth: { persistSession: true } });
// Live updates from other phones. The channel is (re)joined with the signed-in login,
// because the database only shares changes with signed-in people.
let liveChannel = null;
function joinLive(session) {
  if (liveChannel) { supa.removeChannel(liveChannel); liveChannel = null; }
  if (!session) return;
  supa.realtime.setAuth(session.access_token);
  liveChannel = supa.channel('all-changes');
  TABLES.forEach((t) => liveChannel.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => emit(t)));
  liveChannel.subscribe();
}
if (supa) {
  supa.auth.getSession().then(({ data }) => joinLive(data.session));
  supa.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') joinLive(session);
    else if (event === 'TOKEN_REFRESHED' && session) supa.realtime.setAuth(session.access_token);
    if (event === 'SIGNED_IN') TABLES.forEach(emit);
  });
}

// ---------- When something goes wrong ----------
// Every failed save gets a sentence people understand. "notSaved" lets the app show it by itself (see Notices.jsx)
// on pages that don't show the error next to the button.
const OFFLINE = /failed to fetch|load failed|networkerror|network request failed|fetch failed|^No internet/i;
export const isOffline = (e) => navigator.onLine === false || e?.name === 'AuthRetryableFetchError' || OFFLINE.test(e?.message || String(e || ''));
const NO_RIGHT = 'You don’t have the right to change this, so it was not saved. Ask the admin.';
const DAY_TAKEN = 'There is already a service or event on this day. Choose another day, or put it in the Church calendar.';
const SERVICE_TAKEN = 'There is already a service on this day. A second meeting on the same day can be added as an event.';
function notSaved(error) {
  let msg = error?.message || String(error);
  if (isOffline(error)) msg = 'No internet, so this was not saved. Please try again when you are online.';
  else if (error?.code === '23505' && /sundays_church_date_key/.test(msg)) msg = DAY_TAKEN;
  else if (error?.code === '23505' && /sundays_one_service_a_day/.test(msg)) msg = SERVICE_TAKEN;
  else if (error?.code === '42501' || /row-level security/i.test(msg)) msg = NO_RIGHT;
  return Object.assign(new Error(msg), { notSaved: true, code: error?.code });
}
// The database answers "fine, 0 rows changed" when a rule refuses a change or the row is gone. Say so instead of nothing.
async function checkChanged(table, id, data, gone) {
  if (data?.length) return;
  const { data: still, error } = await supa.from(table).select('id').eq('id', id);
  if (error) throw notSaved(error);
  if (still.length) throw notSaved({ message: NO_RIGHT });
  if (gone) throw notSaved({ message: 'Someone else has deleted this in the meantime, so your change was not saved.' });
}
// Phones miss live changes while they sleep or have no internet: read everything again when they are back.
if (supa) {
  let hiddenAt = 0;
  const reloadAll = () => TABLES.forEach(emit);
  window.addEventListener('online', reloadAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 15000) reloadAll();
  });
}
export const reloadEverything = () => TABLES.forEach(emit);

// ---------- Local demo backend ----------
// Same empty values the real database fills in, so the demo behaves the same.
const DEFAULTS = {
  songs: { version_label: '', language: 'English', default_key: '', sheet: '', notes: '', status: 'ready', archived: false },
  sundays: { subtitle: '', kind: 'service', title: '', time: '', place: '', description: '', flyer_url: '', choir_sings: true },
  sunday_parts: { singer: '', band_key: '', notes: '', kind: 'choir', locked_at: null, locked_by: '' },
  members: { section: '', active: true, reliable: false, permissions: [] },
  rehearsals: { time: '', place: '', notes: '', event_id: null, status: 'planned', moved_from: null, reason: '' },
  absences: { note: '' },
  template_parts: { color: '#6B2E6B', kind: 'choir' },
  programme_items: { title: '', kind: 'item', part_id: null, person: '', start_time: '', minutes: 5 },
  programme_scripts: { script: '', people: [] },
  moderator_notes: { text: '' },
  announcements: { title: '', body: '', done: false, event_id: null, calendar_id: null },
  calendar_entries: { title: '', details: '', place: '', time: '', end_time: '', end_date: null, repeat: 'none', repeat_until: null, skip_dates: [], visible_from: null, remind: false, author: '' },
  live_notes: { from_name: '' },
  sermons: { title: '', main_text: '', readings: [], outline: '' },
  bible_marks: { version: '', style: 'yellow', note: '' },
  song_week: { note: '', link: '', status: 'pending', author: '', author_name: '' },
  part_audio: { title: '', url: '', path: '', size: 0, mime: '', author: '', author_name: '' },
  my_items: { title: '', note: '', song_key: '', link: '', song_id: null, part_id: null, song_ids: [], audio: '', status: '' },
  service_live: { timers: {} },
  favorite_lists: { name: '', from_date: null, parts: [], author: '', author_name: '' },
  vocal_sessions: { voice: '', seconds: 0, notes: 0, heard: 0, hits: 0, done_at: null },
};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
const LS = 'choir-demo-db-v7';
function loadLocal() {
  try { const d = JSON.parse(store.get(LS)); if (d) return d; } catch { /* empty */ }
  return null;
}
let local = DEMO ? loadLocal() : null;
let warnedFull = false;
function saveLocal() {
  if (!store.set(LS, JSON.stringify(local)) && !warnedFull) {
    warnedFull = true;
    setTimeout(() => window.alert('This device’s demo storage is full, so the last change will be lost when you close the app. Remove a flyer or two. (Once the app is hosted this limit is gone.)'), 0);
  }
}
if (DEMO) {
  window.addEventListener('storage', (e) => { if (e.key === LS) { local = loadLocal(); TABLES.forEach(emit); } });
}

// Reading lists: from the internet; when that fails or takes very long, the copy on this phone.
const SLOW = 5000;
let netFailed = false;
const tellNet = (ok) => { if (ok && !netFailed) return; netFailed = !ok; window.dispatchEvent(new Event(ok ? 'oa-net-ok' : 'oa-net-failed')); };
async function readList(table, match) {
  const key = table + JSON.stringify(match);
  if (late.has(key)) return late.get(key);
  const copy = async (e) => { const rows = await recall(table, match); if (!rows) throw e; return rows; };
  if (navigator.onLine === false) { tellNet(false); return copy(notSaved(new Error('No internet'))); }
  let shown = false; // the copy is on the screen already
  const net = fetchList(table, match).then((rows) => {
    keep(table, match, rows); tellNet(true);
    if (shown) { late.set(key, rows); listeners.forEach((fn) => fn(table, key)); setTimeout(() => late.delete(key), 3000); } // only the list that asked, otherwise the lists of one table keep waking each other
    return rows;
  });
  const slow = new Promise((ok) => { setTimeout(ok, netFailed ? 250 : SLOW, 'slow'); }); // once it is slow, the next lists don't wait again
  try {
    const first = await Promise.race([net, slow]);
    if (first !== 'slow') return first;
    const rows = await recall(table, match);
    if (!rows) return await net;
    shown = true; tellNet(false); net.catch(() => tellNet(false));
    return rows;
  } catch (e) {
    if (!isOffline(e)) throw e;
    tellNet(false);
    return copy(e);
  }
}

// Save the songs and every song list on this phone a moment after opening, also those the person has not looked at yet.
let gathered = false;
export function gatherForOffline() {
  if (!supa || gathered) return;
  gathered = true;
  setTimeout(async () => {
    for (const table of ['sundays', 'sunday_parts', 'sunday_songs', 'songs', 'programme_items']) {
      try { keep(table, {}, await fetchList(table, {})); } catch { gathered = false; return; } // next time
    }
  }, 4000);
}

// fresh: never the copy on this phone (for the backup and before saving)
export async function select(table, match = {}, { fresh = false } = {}) {
  if (supa) {
    // '__none__' is a stand-in for "nothing yet" (not a real id): ask the database nothing for it.
    const m = {};
    for (const [k, v] of Object.entries(match)) {
      const vv = Array.isArray(v) ? v.filter((x) => x !== '__none__' && x != null) : v;
      if (vv === '__none__' || vv == null || (Array.isArray(vv) && !vv.length)) return [];
      m[k] = vv;
    }
    return fresh ? fetchList(table, m) : readList(table, m);
  }
  if (!local[table]) local[table] = [];
  return (local[table] || []).filter((r) => Object.entries(match).every(([k, v]) => (Array.isArray(v) ? v.includes(r[k]) : r[k] === v)));
}
// The database hands out at most 1000 rows per request, so bigger tables are read page by page.
async function fetchList(table, m) {
  const PAGE = 1000;
  const out = [];
  for (let from = 0; ; from += PAGE) {
    let q = supa.from(table).select('*');
    Object.entries(m).forEach(([k, v]) => { q = Array.isArray(v) ? q.in(k, v) : q.eq(k, v); });
    const { data, error } = await q.order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

// The demo keeps the swap history like the database does.
function demoLogSwap(w) {
  const p = local.sunday_parts.find((x) => x.id === w.part_id), s = local.sundays.find((x) => x.id === p?.sunday_id);
  const who = (f) => (local.members || []).find(f);
  local.swap_log = [...(local.swap_log || []), { id: w.id, from_member: who((m) => m.name === w.from_name)?.id || null, to_member: w.to_member_id, from_name: w.from_name, to_name: who((m) => m.id === w.to_member_id)?.name || '', service_date: s?.date, service_name: s?.title || s?.subtitle || '', part_name: p?.name || '', status: w.status, created_at: w.created_at, answered_at: null }];
  emit('swap_log');
}
function demoSwapStatus(id, status) {
  local.swap_log = (local.swap_log || []).map((x) => (x.id === id && (status !== 'cancelled' || x.status === 'pending') ? { ...x, status, answered_at: new Date().toISOString() } : x));
  emit('swap_log');
}

async function rawInsert(table, rows) {
  const arr = Array.isArray(rows) ? rows : [rows];
  if (supa) {
    const { data, error } = await supa.from(table).insert(arr).select();
    if (error) throw notSaved(error);
    emit(table);
    return data;
  }
  if (table === 'sundays' && arr.some((r) => (r.kind || 'service') === 'service' && local.sundays.some((x) => x.date === r.date && (x.kind || 'service') === 'service'))) throw notSaved({ message: SERVICE_TAKEN });
  const now = new Date().toISOString();
  const made = arr.map((r) => ({ id: uid(), created_at: now, ...(DEFAULTS[table] || {}), ...r }));
  local[table] = [...(local[table] || []), ...made];
  // The database notes by itself when a song list gets its first song.
  if (table === 'sunday_songs') made.forEach((r) => { if (!(local.list_times || []).some((x) => x.part_id === r.part_id)) local.list_times = [...(local.list_times || []), { id: uid(), part_id: r.part_id, first_at: now }]; });
  if (table === 'swap_requests') made.forEach(demoLogSwap);
  saveLocal(); emit(table);
  return made;
}

async function rawUpdate(table, id, patch) {
  if (supa) {
    const { data, error } = await supa.from(table).update(patch).eq('id', id).select('id');
    if (error) throw notSaved(error);
    await checkChanged(table, id, data, true);
    emit(table);
    return;
  }
  local[table] = (local[table] || []).map((r) => (r.id === id ? { ...r, ...patch } : r));
  if (table === 'swap_requests' && patch.status) demoSwapStatus(id, patch.status);
  saveLocal(); emit(table);
}

async function rawUpsertAttendance(row) {
  if (supa) {
    const { error } = await supa.from('attendance').upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'member_id,event_id' });
    if (error) throw notSaved(error);
    emit('attendance');
    return;
  }
  const list = local.attendance || [];
  const ex = list.find((a) => a.member_id === row.member_id && a.event_id === row.event_id);
  local.attendance = ex ? list.map((a) => (a === ex ? { ...a, ...row } : a)) : [...list, { id: uid(), ...row }];
  saveLocal(); emit('attendance');
}

async function rawRemove(table, id) {
  if (supa) {
    const { data, error } = await supa.from(table).delete().eq('id', id).select('id');
    if (error) throw notSaved(error);
    await checkChanged(table, id, data, false);
    TABLES.forEach(emit);
    return;
  }
  local[table] = (local[table] || []).filter((r) => r.id !== id);
  if (table === 'swap_requests') demoSwapStatus(id, 'cancelled');
  // cascade like the database does
  if (table === 'sundays') { const ids = local.sunday_parts.filter((p) => p.sunday_id === id).map((p) => p.id); local.sunday_parts = local.sunday_parts.filter((p) => p.sunday_id !== id); local.sunday_songs = local.sunday_songs.filter((s) => !ids.includes(s.part_id)); }
  if (table === 'sunday_parts') { local.sunday_songs = local.sunday_songs.filter((s) => s.part_id !== id); local.programme_items = (local.programme_items || []).map((x) => (x.part_id === id ? { ...x, part_id: null } : x)); }
  if (table === 'programme_items') local.programme_scripts = (local.programme_scripts || []).filter((x) => x.item_id !== id);
  if (table === 'sundays') ['programme_items', 'programme_scripts', 'moderator_notes', 'announcements', 'live_notes', 'service_live', 'sermons'].forEach((t) => { local[t] = (local[t] || []).filter((x) => x.sunday_id !== id); });
  if (table === 'members' || table === 'rehearsals' || table === 'sundays') { local.attendance = (local.attendance || []).filter((a) => a.member_id !== id && a.event_id !== id); local.absences = (local.absences || []).filter((a) => a.member_id !== id); }
  if (table === 'calendar_entries') local.announcements = (local.announcements || []).filter((a) => a.calendar_id !== id);
  if (table === 'songs') local.sunday_songs = local.sunday_songs.filter((s) => s.song_id !== id);
  if (table === 'sundays') local.rehearsals = (local.rehearsals || []).map((r) => (r.event_id === id ? { ...r, event_id: null } : r));
  saveLocal(); TABLES.forEach(emit);
}

// ---------- Undo / redo (this phone, since the app was opened) ----------
// Every change made through insert/update/remove is remembered with a way to take it back.
// Changes made within a moment of each other (one tap that saves several rows) undo together.
const NO_UNDO = new Set(['service_live', 'part_audio', 'song_week_learned', 'inbox_reads', 'vocal_sessions']); // audio: the file itself is gone after a delete
const NO_UNDO_REMOVE = new Set(['sundays', 'members', 'songs']); // big deletes: they ask first and cascade widely
const CHILDREN = { calendar_entries: [['announcements', 'calendar_id']], sunday_parts: [['sunday_songs', 'part_id']], programme_items: [['programme_scripts', 'item_id']], rehearsals: [['attendance', 'event_id']] };
const NULLED = { sunday_parts: [['programme_items', 'part_id']] };
const undoStack = []; const redoStack = [];
const historyListeners = new Set();
let replaying = false; let lastAt = 0;
let changedAt = 0; // when something was last saved on this phone
export const lastSaved = () => changedAt;
const MAX_HISTORY = 50;
function tellHistory() { const st = historyState(); historyListeners.forEach((f) => f(st)); }
export function historyState() { return { canUndo: undoStack.length > 0, canRedo: redoStack.length > 0 }; }
export function onHistory(fn) { historyListeners.add(fn); return () => historyListeners.delete(fn); }
export function clearHistory() { undoStack.length = 0; redoStack.length = 0; tellHistory(); }
function record(op) {
  if (replaying) return;
  const now = Date.now();
  if (undoStack.length && now - lastAt < 800) undoStack[undoStack.length - 1].push(op);
  else { undoStack.push([op]); if (undoStack.length > MAX_HISTORY) undoStack.shift(); }
  lastAt = now; changedAt = now;
  redoStack.length = 0;
  tellHistory();
}
async function replay(from, to, kind) {
  const group = from.pop();
  if (!group) return false;
  replaying = true;
  try {
    const ops = kind === 'undo' ? [...group].reverse() : group;
    for (const op of ops) await op[kind]();
    to.push(group);
    return true;
  } catch (e) {
    from.push(group); // e.g. no internet: it can be tried again
    throw e;
  } finally { replaying = false; lastAt = 0; tellHistory(); }
}
export const undo = () => replay(undoStack, redoStack, 'undo');
export const redo = () => replay(redoStack, undoStack, 'redo');
const pick = (row, keys) => Object.fromEntries(keys.map((k) => [k, row ? row[k] ?? null : null]));

export async function insert(table, rows) {
  const made = await rawInsert(table, rows);
  if (!NO_UNDO.has(table) && made?.length) {
    const ids = made.map((r) => r.id);
    record({ undo: async () => { for (const id of ids) await rawRemove(table, id); }, redo: () => rawInsert(table, made) });
  }
  return made;
}

export async function update(table, id, patch) {
  let before = null;
  if (!NO_UNDO.has(table) && !replaying) { try { [before] = await select(table, { id }); } catch { before = null; } }
  await rawUpdate(table, id, patch);
  if (before) {
    const old = pick(before, Object.keys(patch));
    if (Object.keys(patch).some((k) => JSON.stringify(old[k]) !== JSON.stringify(patch[k] ?? null))) {
      record({ undo: () => rawUpdate(table, id, old), redo: () => rawUpdate(table, id, patch) });
    }
  }
}

export async function upsertAttendance(row) {
  let before = null;
  if (!replaying) { try { [before] = (await select('attendance', { member_id: row.member_id, event_id: row.event_id })); } catch { before = null; } }
  await rawUpsertAttendance(row);
  if (replaying) return;
  record({
    undo: async () => {
      if (before) await rawUpsertAttendance({ ...pick(before, Object.keys(row)), member_id: row.member_id, event_id: row.event_id });
      else { const [now] = await select('attendance', { member_id: row.member_id, event_id: row.event_id }); if (now) await rawRemove('attendance', now.id); }
    },
    redo: () => rawUpsertAttendance(row),
  });
}

// Who was really there: one row per person and day, saved together (Admin › Faithfulness).
export async function saveRollCall(rows) {
  if (supa) {
    const { error } = await supa.from('roll_call').upsert(rows.map((r) => ({ ...r, marked_at: new Date().toISOString() })), { onConflict: 'member_id,event_id' });
    if (error) throw notSaved(error);
  } else {
    const same = (a, b) => a.member_id === b.member_id && a.event_id === b.event_id;
    local.roll_call = [...(local.roll_call || []).filter((x) => !rows.some((r) => same(r, x))), ...rows.map((r) => ({ id: uid(), ...r }))];
    saveLocal();
  }
  emit('roll_call');
}

export async function remove(table, id) {
  let snap = null;
  if (!NO_UNDO.has(table) && !NO_UNDO_REMOVE.has(table) && !replaying) {
    try {
      const [row] = await select(table, { id });
      if (row) {
        snap = { row, kids: [], nulled: [] };
        for (const [t, col] of CHILDREN[table] || []) snap.kids.push([t, await select(t, { [col]: id })]);
        for (const [t, col] of NULLED[table] || []) snap.nulled.push([t, col, (await select(t, { [col]: id })).map((r) => r.id)]);
      }
    } catch { snap = null; }
  }
  await rawRemove(table, id);
  if (snap) {
    record({
      undo: async () => {
        await rawInsert(table, [snap.row]);
        for (const [t, rows] of snap.kids) if (rows.length) await rawInsert(t, rows);
        for (const [t, col, ids] of snap.nulled) for (const rid of ids) await rawUpdate(t, rid, { [col]: id });
      },
      redo: () => rawRemove(table, id),
    });
  }
}

// ---------- Server functions (leaders, swaps) ----------
export async function rpc(fn, args) {
  if (supa) {
    const { data, error } = await supa.rpc(fn, args);
    if (error) throw notSaved(error);
    if (fn !== 'my_member') TABLES.forEach(emit);
    return data;
  }
  const members = local.members || [];
  if (fn === 'set_leader_pin') { local.members = members.map((m) => (m.id === args.p_member ? { ...m, demo_pin: args.p_pin } : m)); saveLocal(); emit('members'); return null; }
  if (fn === 'unlock_leader') { const m = members.find((x) => x.id === args.p_member); if (!m || !m.demo_pin || m.demo_pin !== args.p_pin) throw new Error('Wrong PIN'); return m.permissions || []; }
  if (fn === 'lock_leader') return null;
  if (fn === 'generate_member_code') {
    const code = String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
    local.member_codes = { ...(local.member_codes || {}), [args.p_member]: { code, expires: Date.now() + 7 * 864e5 } };
    saveLocal(); return code;
  }
  if (fn === 'redeem_member_code') {
    const c = (local.member_codes || {})[args.p_member];
    if (!c || c.expires < Date.now() || (c.tries || 0) >= 5) throw new Error('Wrong or expired code');
    if (c.code !== String(args.p_code).trim()) { c.tries = (c.tries || 0) + 1; saveLocal(); throw new Error('Wrong or expired code'); }
    delete local.member_codes[args.p_member];
    const token = uid(); store.set('choir-device', token);
    local.member_sessions = { ...(local.member_sessions || {}), [token]: args.p_member };
    saveLocal(); return true;
  }
  if (fn === 'my_member') {
    const id = (local.member_sessions || {})[store.get('choir-device')];
    const m = members.find((x) => x.id === id);
    return m && m.active !== false ? id : null;
  }
  if (fn === 'sign_out_member') {
    local.member_sessions = Object.fromEntries(Object.entries(local.member_sessions || {}).filter(([, v]) => v !== args.p_member));
    if (local.member_codes) delete local.member_codes[args.p_member];
    saveLocal(); emit('members'); return null;
  }
  if (fn === 'accept_swap') {
    const r = (local.swap_requests || []).find((x) => x.id === args.p_id && x.status === 'pending');
    if (!r) throw new Error('This request is no longer open');
    const to = members.find((m) => m.id === r.to_member_id);
    local.sunday_parts = local.sunday_parts.map((p) => (p.id === r.part_id ? { ...p, singer: p.singer.split(/(\s*(?:,|&|\/|\band\b)\s*)/i).map((x) => (fold(x) === fold(r.from_name) ? to.name : x)).join('').trim() } : p));
    local.swap_requests = local.swap_requests.map((x) => (x.id === r.id ? { ...x, status: 'accepted' } : x)); demoSwapStatus(r.id, 'accepted');
    saveLocal(); emit('sunday_parts'); emit('swap_requests'); return null;
  }
  if (fn === 'set_part_lock') { local.sunday_parts = local.sunday_parts.map((p) => (p.id === args.p_part ? { ...p, locked_at: args.p_on ? new Date().toISOString() : null, locked_by: args.p_on ? 'Admin' : '' } : p)); saveLocal(); emit('sunday_parts'); return null; }
  if (fn === 'set_calendar_person') { local.sunday_parts = local.sunday_parts.map((p) => (p.id === args.p_part ? { ...p, singer: args.p_name } : p)); saveLocal(); emit('sunday_parts'); return null; }
  if (fn === 'change_rehearsal') {
    const r = (local.rehearsals || []).find((x) => x.id === args.p_id);
    if (!r) throw new Error('This rehearsal is no longer there');
    const was = r.moved_from || r.date;
    const patch = args.p_action === 'cancel' ? { status: 'cancelled', reason: args.p_reason } : args.p_action === 'restore' ? { status: 'planned', reason: '' }
      : { status: 'planned', date: args.p_date, time: args.p_time, place: args.p_place, reason: args.p_reason, moved_from: was === args.p_date ? null : was };
    local.rehearsals = local.rehearsals.map((x) => (x.id === r.id ? { ...x, ...patch } : x));
    if (args.p_action === 'postpone') local.attendance = (local.attendance || []).filter((a) => a.event_id !== r.id);
    const now = new Date().toISOString();
    local.inbox_messages = [...(local.inbox_messages || []), { id: uid(), created_at: now, send_at: now, kind: 'message', title: args.p_title, body: args.p_body, roles: ['choir', 'band', 'media'], author_name: args.p_author, to_member: null }];
    saveLocal(); ['rehearsals', 'attendance', 'inbox_messages'].forEach(emit); return null;
  }
  throw new Error('Unknown function ' + fn);
}

// ---------- Sign-in ----------
// One account per church: each church has a code; its admin and its members each have one sign-in.
// Newlife (the first church) keeps its original two sign-ins.
export const churchCode = () => store.get('oa-church') || '';
const loginEmail = (code, admin) => (code === 'newlife' ? (admin ? ADMIN_EMAIL : CHOIR_EMAIL) : `${admin ? 'admin' : 'members'}.${code}@church.one-accord.app`);
let myChurchId = null;
async function churchId() {
  if (!myChurchId && supa) myChurchId = await supa.rpc('my_church').then((r) => r.data).catch(() => null);
  return myChurchId;
}
// ---------- Who is in the app right now ----------
// Every open app says "I'm here" on a live channel of its own church (only the member's id, never a name) and stops when
// it is closed or in the background. Nothing is stored. watch(keys) is only given by those who may see the list.
let leaving = Promise.resolve();
export function joinOnline(key, watch) {
  if (!supa) { watch?.([key]); return () => {}; }
  let ch = null, off = false, ready = false;
  const here = () => { if (ch && ready) (document.hidden ? ch.untrack() : ch.track({ at: Date.now() })).catch(() => {}); };
  leaving.then(churchId).then((church) => {
    if (off || !church) return;
    ch = supa.channel('online-' + church, { config: { presence: { key } } });
    if (watch) ch.on('presence', { event: 'sync' }, () => watch(Object.keys(ch.presenceState())));
    ch.subscribe((status) => {
      ready = status === 'SUBSCRIBED';
      if (ready) here(); else if (!off) watch?.(null); // no connection: better no number than a wrong one
    });
  }).catch(() => {});
  document.addEventListener('visibilitychange', here);
  return () => {
    off = true; document.removeEventListener('visibilitychange', here);
    if (ch) leaving = supa.removeChannel(ch).catch(() => {});
  };
}

export async function signIn(isAdmin, password, code = '') {
  code = (code || 'newlife').trim().toLowerCase();
  if (supa) {
    const { error } = await supa.auth.signInWithPassword({ email: loginEmail(code, isAdmin), password });
    if (error && isOffline(error)) throw new Error('No internet. Please check your connection and try again.');
    if (error) throw new Error('That church code or password is not right.');
    store.set('oa-church', code); myChurchId = null;
    return;
  }
  if (password !== (isAdmin ? 'admin' : 'choir')) throw new Error('That password is not right. (Demo: "choir" or "admin")');
  store.set('choir-demo-session', isAdmin ? 'admin' : 'choir');
}

// Register a new church (server function makes the church and its two sign-ins), then sign in as its admin.
export async function registerChurch({ name, code, email, adminPassword, membersPassword }) {
  if (!supa) throw new Error('Not available in the demo.');
  const { data, error } = await supa.functions.invoke('create-church', { body: { name, code, email, adminPassword, membersPassword } });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); if (j?.error) msg = j.error; } catch { /* keep message */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  await signIn(true, adminPassword, data.code || code);
}

// The sign-in kept on this phone. Only used to show the saved lists; the database checks every real request itself.
function storedUser() {
  try { return JSON.parse(localStorage.getItem(`sb-${new window.URL(URL).hostname.split('.')[0]}-auth-token`)).user; } catch { return null; }
}
export async function currentSession() {
  if (supa) {
    // Very slow internet: don't keep people waiting in front of an empty page
    const { data, error } = await Promise.race([supa.auth.getSession(), new Promise((ok) => { setTimeout(ok, SLOW, { data: { session: { user: storedUser() } } }); })]);
    const email = (error && isOffline(error) ? storedUser() : data.session?.user)?.email; // no internet: still signed in
    if (!email && error && isOffline(error)) throw error;
    if (!email) return null;
    if (email === ADMIN_EMAIL) return { admin: true };
    if (email === CHOIR_EMAIL) return { admin: false };
    return { admin: email.startsWith('admin.') };
  }
  const s = store.get('choir-demo-session');
  return s ? { admin: s === 'admin' } : null;
}

export const forgetSavedLists = () => { gathered = false; return forget(); };
export async function signOut() {
  myChurchId = null;
  // "local" = only this phone. Without it, one person signing out would sign out everybody,
  // because all members of a church share one sign-in.
  if (supa) await supa.auth.signOut({ scope: 'local' });
  store.del('choir-demo-session');
  await forgetSavedLists();
}

// The password all members share. Phones that are signed in stay signed in.
export const changeMembersPassword = (pw) => rpc('set_members_password', { p_password: pw });

export async function changeOwnPassword(pw) {
  if (!supa) return;
  const { error } = await supa.auth.updateUser({ password: pw });
  if (error) throw error;
}

// Personal notes belong to one person: the member on this phone, or 'admin'.
export const authorKey = (ctx) => (ctx.admin ? 'admin' : ctx.me?.id || '');

export function seedDemo(seed) {
  if (!DEMO || local) return;
  local = seed();
  saveLocal();
}

// Save one box, but first check that nobody else changed it while you were typing.
const plain = (v) => String(v || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
export async function saveField(table, id, field, orig, value) {
  if (navigator.onLine === false) throw notSaved(new Error('No internet'));
  const [row] = await select(table, { id }, { fresh: true }).catch((e) => { throw notSaved(e); });
  const cur = row ? row[field] ?? '' : '';
  if ((cur || '') !== (orig || '') && (cur || '') !== (value || '')) {
    const keepMine = window.confirm(`Someone else changed this box while you were typing.\n\nTheir version: “${plain(cur) || '(empty)'}”\nYour version: “${plain(value) || '(empty)'}”\n\nOK = keep yours · Cancel = keep theirs`);
    if (!keepMine) { emit(table); return false; }
  }
  await update(table, id, { [field]: value });
  return true;
}

// Load a backup file back in. Everything in the file comes back as it was then;
// things added after the backup are kept.
// People write these only for themselves, so the database has its own function to bring them back.
const EXTRA = ['list_times', 'inbox_messages', 'inbox_reads', 'song_week_learned', 'vocal_sessions', 'swap_log'];
const RESTORE_ORDER = ['settings', 'members', 'songs', 'template_parts', 'sundays', 'sunday_parts', 'list_times', 'sunday_songs', 'rehearsals', 'attendance', 'absences', 'swap_requests', 'programme_items', 'programme_scripts', 'calendar_entries', 'announcements', 'sermons', 'moderator_notes', 'song_week', 'song_week_learned', 'part_audio', 'roll_call', 'inbox_messages', 'inbox_reads', 'vocal_sessions', 'favorite_lists', 'swap_log'];
export const BACKUP_TABLES = RESTORE_ORDER;
export async function restoreBackup(data) {
  let n = 0;
  for (const t of RESTORE_ORDER) {
    const rows = Array.isArray(data[t]) ? data[t] : [];
    if (!rows.length) continue;
    if (supa) {
      for (let i = 0; i < rows.length; i += 200) {
        if (EXTRA.includes(t)) { await rpc('restore_extra', { p_table: t, p_rows: rows.slice(i, i + 200) }); continue; }
        const { error } = await supa.from(t).upsert(rows.slice(i, i + 200), { onConflict: t === 'attendance' || t === 'roll_call' ? 'member_id,event_id' : t === 'settings' ? 'church_id,id' : 'id' });
        if (error) throw new Error(`${t}: ${error.message}`);
      }
    } else {
      const ids = new Set(rows.map((r) => r.id));
      local[t] = [...(local[t] || []).filter((r) => !ids.has(r.id)), ...rows];
    }
    n += rows.length;
  }
  if (!supa) saveLocal();
  RESTORE_ORDER.forEach(emit);
  return n;
}

// Flyers: pictures are made smaller first (max 1400 px) so they load fast on phones.
async function shrinkImage(file) {
  const url = window.URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('This picture can’t be opened here (iPhone HEIC photos sometimes). Please take a screenshot of it and choose that.')); i.src = url; });
    const scale = Math.min(1, (supa ? 1400 : 1000) / Math.max(img.width, img.height)); // smaller in the demo (phone storage)
    const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
  } finally { window.URL.revokeObjectURL(url); }
}
export async function uploadFlyer(file) {
  if (!file.type.startsWith('image/')) throw new Error('Please choose a picture (JPG or PNG). For a PDF, take a screenshot of it first.');
  const blob = await shrinkImage(file);
  if (supa) {
    const path = `${uid()}.jpg`;
    const { error } = await supa.storage.from('flyers').upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw new Error(error.message);
    return supa.storage.from('flyers').getPublicUrl(path).data.publicUrl;
  }
  return await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
}
// Audio for a song list (rehearsal takes, how a song goes). Hosted: Supabase storage bucket 'audio'.
export const AUDIO_MAX_MB = 50;
export async function uploadAudio(file) {
  if (/^video\//.test(file.type) || /\.(mp4|mov|avi|mkv|3gp)$/i.test(file.name)) throw new Error('Videos can’t be uploaded (they fill the storage too fast). Share a YouTube link in the notes instead.');
  if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|aac|wav|ogg|opus|amr|webm)$/i.test(file.name)) throw new Error('Please choose an audio file (MP3, M4A, WhatsApp audio…).');
  if (file.size > AUDIO_MAX_MB * 1024 * 1024) throw new Error(`This file is ${(file.size / 1048576).toFixed(0)} MB. The limit is ${AUDIO_MAX_MB} MB per file.`);
  const ext = (file.name.match(/\.([a-z0-9]{2,5})$/i) || [, 'mp3'])[1].toLowerCase();
  const mime = file.type || 'audio/mpeg';
  if (supa) {
    const path = `${(await churchId()) || 'shared'}/${uid()}.${ext}`;
    const { error } = await supa.storage.from('audio').upload(path, file, { contentType: mime });
    if (error) throw new Error(error.message);
    return { path, url: supa.storage.from('audio').getPublicUrl(path).data.publicUrl, size: file.size, mime };
  }
  if (file.size > 2 * 1024 * 1024) throw new Error('In the demo only small audio files (up to 2 MB) can be kept.');
  const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(file); });
  return { path: '', url, size: file.size, mime };
}
// Delete audio rows and their files.
export async function deleteAudio(rows) {
  const paths = rows.map((r) => r.path).filter(Boolean);
  if (supa && paths.length) {
    for (let i = 0; i < paths.length; i += 100) { const { error } = await supa.storage.from('audio').remove(paths.slice(i, i + 100)); if (error) throw new Error(error.message); }
  }
  for (const r of rows) await remove('part_audio', r.id);
}
// Delete a voice note and its file, so the space is really free again.
export async function deleteVoice(row) {
  const path = supa && (row.audio || '').split('/object/public/audio/')[1];
  if (path) { const { error } = await supa.storage.from('audio').remove([decodeURIComponent(path)]); if (error) throw notSaved(error); }
  await rawRemove('my_items', row.id); // no undo: the file is gone
}
// Remove an old flyer file from storage (hosted version only; in the demo it lives inside the event).
export async function deleteFlyer(url) {
  if (!supa || !url) return;
  const path = url.split('/flyers/')[1];
  if (path) await supa.storage.from('flyers').remove([decodeURIComponent(path)]).catch(() => {});
}
