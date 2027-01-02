
// ---- server job ----------------------------------------------------------
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as webpush from 'jsr:@negrel/webpush@0.5.0';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const WINDOW = 360; // minutes: a reminder that is late (e.g. server paused) still goes out up to 6 hours later
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Content-Type': 'application/json' };

const fold = (s = '') => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const splitNames = (singer = '') => (singer || '').split(/\s*(?:,|&|\/|\band\b)\s*/i).map((x) => fold(x)).filter(Boolean);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const toMin = (iso: string, hm = '00:00') => { const [y, m, d] = iso.split('-').map(Number); const [h, mi] = (hm || '00:00').split(':').map(Number); return Date.UTC(y, m - 1, d, h || 0, mi || 0) / 60000; };
const addDays = (iso: string, n: number) => new Date(toMin(iso) * 60000 + n * 864e5).toISOString().slice(0, 10);
const dow = (iso: string) => new Date(toMin(iso) * 60000).getUTCDay();
const dayLabel = (iso: string) => { const d = new Date(toMin(iso) * 60000); return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const fill = (t: string, v: Record<string, unknown>) => t.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? '') + '');

function berlinNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, min: toMin(date, `${p.hour}:${p.minute}`) };
}

async function getKeys() {
  const { data } = await db.from('push_keys').select('keys').eq('id', 1).maybeSingle();
  let exported = data?.keys;
  if (!exported) {
    const pair = await webpush.generateVapidKeys({ extractable: true });
    exported = await webpush.exportVapidKeys(pair);
    await db.from('push_keys').upsert({ id: 1, keys: exported });
  }
  const keys = await webpush.importVapidKeys(exported, { extractable: false });
  const pub = await webpush.exportApplicationServerKey(keys);
  const server = await webpush.ApplicationServer.new({ contactInformation: 'mailto:noreply@one-accord.app', vapidKeys: keys });
  return { server, pub };
}

async function pushTo(server: webpush.ApplicationServer, sub: { endpoint: string; p256dh: string; auth: string }, payload: Record<string, unknown>) {
  try {
    await server.subscribe({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } })
      .pushTextMessage(JSON.stringify(payload), { ttl: 6 * 3600, urgency: webpush.Urgency.High });
    return 'ok';
  } catch (e) {
    if (e instanceof webpush.PushMessageError && e.isGone()) { await db.from('push_subs').delete().eq('endpoint', sub.endpoint); return 'gone'; }
    console.error('push failed', String(e));
    return 'fail';
  }
}

async function all(table: string, build?: (q: any) => any) {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(table).select('*').eq('church_id', CHURCH);
    if (build) q = build(q);
    const { data, error } = await q.range(from, from + 999);
    if (error) throw new Error(table + ': ' + error.message);
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

// Every church on its own: all() and the inserts below use CHURCH.
let CHURCH = '';
async function run() {
  const { server } = await getKeys();
  const now = berlinNow();
  const { data: churches } = await db.from('churches').select('id');
  let sent = 0; let phones = 0;
  for (const c of churches || []) {
    CHURCH = c.id;
    try { const r = await runChurch(server, now); sent += r.sent; phones += r.phones; } catch (e) { console.error('church', c.id, String(e)); }
  }
  return { at: now.date, churches: (churches || []).length, sent, phones };
}
async function runChurch(server: webpush.ApplicationServer, now: ReturnType<typeof berlinNow>) {
  const today = now.date;
  const [inboxAll, inboxReads, settings, subs, members, sundays, calendar, rehearsals, absences, attendance, swaps, log] = await Promise.all([
    all('inbox_messages', (q) => q.gte('send_at', new Date(Date.now() - 60 * 864e5).toISOString())), all('inbox_reads'),
    all('settings'), all('push_subs'), all('members', (q) => q.eq('active', true)),
    all('sundays', (q) => q.gte('date', addDays(today, -1)).lte('date', addDays(today, 30))),
    db.from('calendar_entries').select('*').eq('church_id', CHURCH).eq('remind', true).then((r) => r.data || []),
    all('rehearsals', (q) => q.gte('date', addDays(today, -1)).lte('date', addDays(today, 14))),
    all('absences', (q) => q.gte('end_date', today)), all('attendance'),
    all('swap_requests', (q) => q.gte('created_at', new Date(Date.now() - 30 * 864e5).toISOString())),
    all('notif_log', (q) => q.gte('sent_at', new Date(Date.now() - 60 * 864e5).toISOString())),
  ]);
  const rules = mergeRules(settings.find((s) => s.id === 'notifications')?.value);
  const R = Object.fromEntries(rules.map((r) => [r.id, r]));
  const parts = sundays.length ? await all('sunday_parts', (q) => q.in('sunday_id', sundays.map((s) => s.id))) : [];
  const songs = parts.length ? await all('sunday_songs', (q) => q.in('part_id', parts.map((p) => p.id))) : [];
  const songCount = (pid: string) => songs.filter((x) => x.part_id === pid).length;
  const svc = Object.fromEntries(sundays.map((s) => [s.id, s]));
  const byName = (n: string) => members.find((m) => fold(m.name) === n);
  const leaders = members.filter((m) => (m.permissions || []).length > 0);
  const subsOf = (key: string) => subs.filter((s) => s.member_key === key);
  const done = new Set(log.map((l) => `${l.rule}|${l.member_key}|${l.ref}`));
  const kindOf = (p: any) => p.kind || 'choir';
  const away = (m: any, s: any) => absences.some((a) => a.member_id === m.id && a.start_date <= s.date && a.end_date >= s.date)
    || attendance.some((a) => a.member_id === m.id && a.event_id === s.id && a.status === 'no');
  const isService = (s: any) => (s.kind || 'service') === 'service' || s.choir_sings;
  const withRoles = (roles: string[]) => members.filter((m) => !roles?.length || (m.roles || []).some((r: string) => roles.includes(r)));
  const due = (iso: string, hm: string) => { const d = now.min - toMin(iso, hm); return d >= 0 && d < WINDOW; };
  const nowIso = new Date().toISOString();
  const inboxFor = (m: any, key: string) => { if (m.to_member) return m.to_member === key; if (key === 'admin') return true; const mem = members.find((x) => x.id === key); return !m.roles?.length || (mem?.roles || []).some((r: string) => m.roles.includes(r)); };
  const unreadCount = (key: string) => inboxAll.filter((m) => m.send_at <= nowIso && inboxFor(m, key) && !inboxReads.some((r) => r.message_id === m.id && r.member_key === key)).length;
  const sent: string[] = [];
  const logRows: any[] = [];

  async function send(rule: string, key: string, ref: string, body: string, url: string, title?: string) {
    const id = `${rule}|${key}|${ref}`;
    if (done.has(id)) return;
    const mine = subsOf(key);
    if (!mine.length) return; // no phone with notifications: try again next run (only inside the time window)
    done.add(id);
    const badge = unreadCount(key) + (rule === 'inbox' ? 0 : 1);
    const res = await Promise.all(mine.map((s) => pushTo(server, s, { title: title || 'One Accord', body, url, tag: rule + ref, badge })));
    if (res.includes('ok')) { logRows.push({ church_id: CHURCH, rule, member_key: key, ref }); sent.push(id); }
  }
  // "seen" markers for instant rules: on the very first run, mark everything as already known
  async function seenOnce(rule: string, ref: string) {
    const id = `${rule}|*|${ref}`;
    if (done.has(id)) return false;
    done.add(id); logRows.push({ church_id: CHURCH, rule, member_key: '*', ref });
    return log.some((l) => l.rule === rule && l.member_key === '*') || logRows.some((l) => l.rule === rule && l.member_key === '*' && l.ref === '__start');
  }
  for (const rule of ['swap_asked', 'swap_answer', 'new_event']) {
    if (!log.some((l) => l.rule === rule && l.member_key === '*')) {
      logRows.push({ church_id: CHURCH, rule, member_key: '*', ref: '__start' }); done.add(`${rule}|*|__start`);
      if (rule === 'new_event') sundays.forEach((s) => { done.add(`new_event|*|${s.id}`); logRows.push({ church_id: CHURCH, rule, member_key: '*', ref: s.id }); });
      else swaps.forEach((w) => { const ref = rule === 'swap_asked' ? w.id : w.id + w.status; done.add(`${rule}|*|${ref}`); logRows.push({ church_id: CHURCH, rule, member_key: '*', ref }); });
    }
  }

  // Service-based reminders
  for (const s of sundays) {
    if (!isService(s)) continue;
    const sp = parts.filter((p) => p.sunday_id === s.id);
    const link = `#/sunday/${s.id}`;
    const day = dayLabel(s.date);
    for (const id of ['list', 'list_again', 'list_third']) {
      const r = R[id];
      if (!r.on || !due(addDays(s.date, -r.when.days), r.when.time)) continue;
      for (const p of sp.filter((p) => kindOf(p) === 'choir' && p.singer && !songCount(p.id)))
        for (const n of splitNames(p.singer)) { const m = byName(n); if (m) await send(id, m.id, p.id, fill(r.text, { part: p.name, day }), link); }
    }
    const r = R.serve_today;
    if (r.on && due(addDays(s.date, -r.when.days), r.when.time)) {
      const mine: Record<string, string[]> = {};
      sp.forEach((p) => splitNames(p.singer).forEach((n) => { const m = byName(n); if (m && !away(m, s)) (mine[m.id] = mine[m.id] || []).push(p.name); }));
      for (const [mid, names] of Object.entries(mine)) await send('serve_today', mid, s.id, fill(r.text, { parts: names.join(', '), day }), link);
    }
    for (const [id, kind] of [['mod_prepare', 'moderator'], ['pastor_prepare', 'pastor']]) {
      const r = R[id];
      if (!r.on || !due(addDays(s.date, -r.when.days), r.when.time)) continue;
      for (const p of sp.filter((p) => kindOf(p) === kind))
        for (const n of splitNames(p.singer)) { const m = byName(n); if (m && !away(m, s)) await send(id, m.id, p.id, fill(r.text, { day }), kind === 'pastor' ? '#/pastor' : '#/moderator'); }
    }
    const b = R.band_ready;
    if (b.on && due(addDays(s.date, -b.when.days), b.when.time)) {
      const count = sp.reduce((n, p) => n + songCount(p.id), 0);
      if (count) for (const m of withRoles(b.roles)) await send('band_ready', m.id, s.id, fill(b.text, { day, count }), link);
    }
    for (const [id, mods] of [['absent_swap', false], ['mod_swap', true]] as const) {
      const r = R[id];
      if (!r.on || s.date < today || s.date > addDays(today, r.when.days)) continue;
      if (now.min < toMin(today, r.when.time)) continue; // once a day, from the chosen time on
      for (const p of sp.filter((p) => (kindOf(p) === 'moderator') === mods))
        for (const n of splitNames(p.singer)) {
          const m = byName(n);
          if (!m || !away(m, s)) continue;
          if (swaps.some((w) => w.part_id === p.id && fold(w.from_name) === n && w.status !== 'declined')) continue;
          await send(id, m.id, p.id, fill(r.text, { part: p.name, day }), link);
        }
    }
  }

  // Leaders: empty lists for the next service (weekly)
  const le = R.leader_empty;
  if (le.on) {
    const last = addDays(today, -((dow(today) - le.when.day + 7) % 7));
    const next = sundays.filter((s) => isService(s) && s.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (next && due(last, le.when.time)) {
      const empty = parts.filter((p) => p.sunday_id === next.id && kindOf(p) === 'choir' && !songCount(p.id));
      if (empty.length) {
        const body = fill(le.text, { count: empty.length, day: dayLabel(next.date), parts: empty.map((p) => p.name + (p.singer ? ` (${p.singer})` : '')).join(', ') });
        for (const key of ['admin', ...leaders.map((m) => m.id)]) await send('leader_empty', key, last, body, `#/sunday/${next.id}`);
      }
    }
  }

  // Song of the week (weekly; 2nd and 3rd only to people who have not ticked "listened and learned")
  const monday = addDays(today, -((dow(today) + 6) % 7));
  for (const id of ['song_week', 'song_week_2', 'song_week_3']) {
    const sw = R[id];
    if (!sw.on) continue;
    const last = addDays(today, -((dow(today) - sw.when.day + 7) % 7));
    if (last < monday || !due(last, sw.when.time)) continue; // only inside the current week
    const { data: pick } = await db.from('song_week').select('id, song_id').eq('church_id', CHURCH).eq('week', monday).eq('status', 'approved').limit(1).maybeSingle();
    if (!pick) continue;
    const { data: song } = await db.from('songs').select('title').eq('id', pick.song_id).maybeSingle();
    const { data: learned } = await db.from('song_week_learned').select('member_key').eq('song_week_id', pick.id);
    const done2 = new Set((learned || []).map((x: any) => x.member_key));
    const body = fill(sw.text, { song: song?.title || '' });
    for (const m of withRoles(sw.roles)) if (id === 'song_week' || !done2.has(m.id)) await send(id, m.id, monday, body, '#/');
    if (id === 'song_week') await send(id, 'admin', monday, body, '#/');
  }

  // Weekly vocal training: only to singers who have not finished a lesson this week
  const singers = members.filter((m) => (m.roles || []).includes('choir') && !['Band', 'Media', 'Not singing'].includes(m.section)); // same as doesVocal in src/lib/alerts.js
  for (const id of ['vocal', 'vocal_2', 'vocal_3']) {
    const v = R[id];
    if (!v.on) continue;
    const last = addDays(today, -((dow(today) - v.when.day + 7) % 7));
    if (last < monday || !due(last, v.when.time)) continue;
    const { data: finished, error } = await db.from('vocal_sessions').select('member_key').eq('church_id', CHURCH).eq('week', monday).not('done_at', 'is', null);
    if (error) { console.error('vocal', error.message); continue; }
    const ok = new Set((finished || []).map((x: any) => x.member_key));
    const lesson = ['Breath and warm-up', 'Five-note scale', 'Full scale', 'Jumps', 'Hit the note'][(Math.floor(toMin(monday) / 10080) + 2) % 5]; // same as lessonOfWeek in src/lib/vocal.js
    for (const m of singers) if (!ok.has(m.id)) await send(id, m.id, monday, fill(v.text, { title: lesson }), '#/vocal');
  }

  // Rehearsals
  for (const h of rehearsals) {
    if (h.status === 'cancelled') continue;
    const r = R.rehearsal;
    const ref = `${h.id}|${h.date}`; // a postponed rehearsal is a new day, so its reminders go out again
    const day = dayLabel(h.date);
    if (r.on && due(addDays(h.date, -r.when.days), r.when.time))
      for (const m of withRoles(r.roles)) {
        if (attendance.some((a) => a.member_id === m.id && a.event_id === h.id) || absences.some((a) => a.member_id === m.id && a.start_date <= h.date && a.end_date >= h.date)) continue;
        await send('rehearsal', m.id, ref, fill(r.text, { day, time: h.time || '' }), '#/roster/attend');
      }
    const t = R.rehearsal_today;
    if (t.on && h.time && /^\d{1,2}:\d{2}/.test(h.time) && due(h.date, new Date((toMin(h.date, h.time) - t.when.hours * 60) * 60000).toISOString().slice(11, 16))
      && toMin(h.date, h.time) - t.when.hours * 60 >= toMin(h.date)) {
      for (const m of withRoles(r.roles)) {
        const a = attendance.find((x) => x.member_id === m.id && x.event_id === h.id);
        if (a?.status === 'no' || absences.some((x) => x.member_id === m.id && x.start_date <= h.date && x.end_date >= h.date)) continue;
        const place = h.place ? ', ' + h.place : '';
        const body = a || m.reliable ? fill(t.text, { time: h.time, place }) : `Rehearsal today at ${h.time}${place}. Will you come? Tap to answer.`;
        await send('rehearsal_today', m.id, ref, body, '#/roster/attend');
      }
    }
  }

  // Church calendar: entries with "Remind everyone", and upcoming events
  const cal = R.calendar;
  if (cal.on) {
    const date = [0, 1].map((n) => addDays(today, cal.when.days - n)).find((d) => due(addDays(d, -cal.when.days), cal.when.time));
    if (date) {
      const coming = sundays.filter((s) => s.kind === 'event' && s.date === date).map((s) => ({ ref: s.id, title: s.title || 'Event', time: s.time, place: s.place, url: `#/sunday/${s.id}` }));
      for (const e of calendar)
        if (!(e.visible_from && e.visible_from > today) && occurrences(e, date, date).some((o) => o.start === date))
          coming.push({ ref: e.id + date, title: e.title, time: e.time, place: e.place, url: `#/calendar/${date}` });
      for (const c of coming) {
        const body = fill(cal.text, { title: c.title, day: dayLabel(date), time: c.time ? ', ' + c.time : '', place: c.place ? ', ' + c.place : '' });
        for (const key of ['admin', ...withRoles(cal.roles).map((m) => m.id)]) await send('calendar', key, c.ref, body, c.url);
      }
    }
  }

  // Instant: swaps
  for (const w of swaps) {
    const p = parts.find((x) => x.id === w.part_id);
    const s = p && svc[p.sunday_id];
    if (!p || !s || s.date < today) continue;
    const day = dayLabel(s.date);
    if (w.status === 'pending' && w.to_member_id && await seenOnce('swap_asked', w.id) && R.swap_asked.on)
      await send('swap_asked', w.to_member_id, w.id, fill(R.swap_asked.text, { from: w.from_name, part: p.name, day }), '#/');
    if (w.status !== 'pending' && await seenOnce('swap_answer', w.id + w.status) && R.swap_answer.on) {
      const asker = byName(fold(w.from_name));
      const to = members.find((m) => m.id === w.to_member_id);
      if (asker) await send('swap_answer', asker.id, w.id + w.status, fill(R.swap_answer.text, { to: to?.name || 'Someone', answer: w.status, part: p.name, day }), `#/sunday/${s.id}`);
    }
  }
  // Instant: new events
  const ne = R.new_event;
  for (const s of sundays) {
    if ((s.kind || 'service') !== 'event' || s.date < today) continue;
    if (!(await seenOnce('new_event', s.id)) || !ne.on) continue;
    const body = fill(ne.text, { title: s.title || 'Event', day: dayLabel(s.date) });
    for (const m of withRoles(ne.roles)) await send('new_event', m.id, s.id, body, '#/events');
    await send('new_event', 'admin', s.id, body, '#/events');
  }

  // Inbox: messages whose time has come
  for (const m of inboxAll.filter((x) => !x.pushed && x.send_at <= nowIso)) {
    if (R.inbox.on && Date.now() - Date.parse(m.send_at) < 2 * 864e5) {
      const title = m.kind === 'encourage' ? '✦ ' + (m.title || 'A word for your week') : (m.title || 'New message');
      const body = (m.body || '').slice(0, 180);
      for (const key of ['admin', ...members.map((x) => x.id)]) if (inboxFor(m, key)) await send('inbox', key, m.id, body, '#/inbox', title);
    }
    await db.from('inbox_messages').update({ pushed: true }).eq('id', m.id);
  }
  // Automatic personal Monday encouragement
  const ae = R.auto_encourage;
  if (ae.on) {
    const last = addDays(today, -((dow(today) - ae.when.day + 7) % 7));
    if (due(last, ae.when.time)) {
      const week = Math.floor(toMin(last) / (7 * 1440));
      const people = members.slice().sort((a, b) => String(a.created_at || a.id).localeCompare(String(b.created_at || b.id)));
      const rows: any[] = [];
      people.forEach((m, i) => {
        const id = `auto_encourage_row|${m.id}|${last}`;
        if (done.has(id)) return;
        done.add(id); logRows.push({ church_id: CHURCH, rule: 'auto_encourage_row', member_key: m.id, ref: last });
        const first = (m.name || '').trim().split(/\s+/)[0] || 'friend';
        const [t, b] = ENCOURAGEMENTS[(week + i * 7) % ENCOURAGEMENTS.length];
        rows.push({ church_id: CHURCH, kind: 'encourage', title: t.replaceAll('{name}', first), body: b.replaceAll('{name}', first), to_member: m.id, send_at: nowIso, author_name: 'One Accord', pushed: true });
      });
      if (rows.length) {
        const { data: made } = await db.from('inbox_messages').insert(rows).select();
        for (const msg of made || []) { inboxAll.push(msg); await send('auto_encourage', msg.to_member, last, msg.body, '#/inbox', '✦ ' + msg.title); }
      }
    }
  }
  // Admin: nothing planned for Monday?
  const em = R.encourage_missing;
  if (em.on && !ae.on) { // not needed while automatic encouragements are on
    const last = addDays(today, -((dow(today) - em.when.day + 7) % 7));
    if (due(last, em.when.time)) {
      const mon = addDays(last, ((1 - dow(last)) + 7) % 7 || 7);
      const planned = inboxAll.some((m) => m.kind === 'encourage' && m.send_at.slice(0, 10) >= addDays(mon, -1) && m.send_at.slice(0, 10) <= mon);
      if (!planned) for (const key of ['admin', ...leaders.map((x) => x.id)]) await send('encourage_missing', key, last, em.text, '#/inbox');
    }
  }

  // Free space (Admin › Free space): delete old song list recordings automatically
  const cleanup = settings.find((s) => s.id === 'storage_cleanup')?.value || 'off';
  if (cleanup === 'service' || cleanup === 'month') {
    const before = cleanup === 'service' ? today : today.slice(0, 8) + '01';
    const { data: rec } = await db.from('part_audio').select('id, path, sunday_id').eq('church_id', CHURCH).limit(1000);
    const sids = [...new Set((rec || []).map((r) => r.sunday_id))];
    const { data: sd } = sids.length ? await db.from('sundays').select('id, date').in('id', sids) : { data: [] };
    const dateOf = new Map((sd || []).map((s) => [s.id, s.date]));
    const old = (rec || []).filter((r) => (dateOf.get(r.sunday_id) || '9999') < before);
    if (old.length) {
      const paths = old.map((r) => r.path).filter(Boolean);
      for (let i = 0; i < paths.length; i += 100) await db.storage.from('audio').remove(paths.slice(i, i + 100));
      for (let i = 0; i < old.length; i += 100) await db.from('part_audio').delete().in('id', old.slice(i, i + 100).map((r) => r.id));
    }
  }

  if (logRows.length) await db.from('notif_log').upsert(logRows, { onConflict: 'church_id,rule,member_key,ref', ignoreDuplicates: true });
  return { at: today, sent: sent.length, phones: subs.length };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    if (body.test) {
      const { server } = await getKeys();
      const { data: sub } = await db.from('push_subs').select('*').eq('endpoint', body.test).maybeSingle();
      if (!sub) return new Response(JSON.stringify({ ok: false, error: 'This phone is not registered yet' }), { headers: CORS });
      const r = await pushTo(server, sub, { title: 'One Accord', body: 'Notifications work on this phone. 🎶', url: '#/', tag: 'test' });
      return new Response(JSON.stringify({ ok: r === 'ok', result: r }), { headers: CORS });
    }
    if (body.key) { const { pub } = await getKeys(); return new Response(JSON.stringify({ key: pub }), { headers: CORS }); }
    return new Response(JSON.stringify(await run()), { headers: CORS });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: CORS });
  }
});
