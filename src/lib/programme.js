// Running order (programme) of a service: helpers shared by the Moderator view, the teleprompter
// and the small running order that media and band see.
import { useRows } from './useData.js';
import { insert, update, select } from './db.js';
import { fold } from './sheet.js';
import { isModPart, isSongPart } from './sundays.js';
import { isMine } from './alerts.js';

// The usual order of a Sunday. The admin can save another one ("Save as the usual order").
// part: the choir part whose singer and songs this item shows.
export const DEFAULT_TEMPLATE = {
  start: '10:00',
  items: [
    { title: 'Opening prayer', minutes: 5 },
    { title: 'Chargeup songs', minutes: 10, kind: 'part', part: 'Chargeup songs' },
    { title: 'Opening speech & welcome address', minutes: 5 },
    { title: 'Opening songs', minutes: 10, kind: 'part', part: 'Opening songs' },
    { title: 'Worship songs', minutes: 15, kind: 'part', part: 'Worship songs' },
    { title: 'Introduction of ministers', minutes: 3 },
    { title: 'Special song', minutes: 5, kind: 'part', part: 'Special song' },
    { title: 'Praise songs', minutes: 15, kind: 'part', part: 'Praise songs' },
    { title: 'Thanksgiving praise', minutes: 10, kind: 'part', part: 'Thanksgiving praise' },
    { title: 'Offering & exhortation', minutes: 10 },
    { title: 'Announcements', minutes: 5, kind: 'announcements' },
    { title: 'Guest introductions', minutes: 3 },
    { title: 'Sermon', minutes: 40 },
    { title: 'Closing remarks & prayer', minutes: 5 },
  ],
};

// The usual start of a service ('11:00'), set in Admin › Services. Empty = nobody set it yet.
export function useServiceTime() {
  const { rows } = useRows('settings');
  return rows?.find((r) => r.id === 'service_time')?.value || '';
}
export const startOfDay = (s, usual) => s?.time || (s?.kind === 'event' ? '' : usual);
export function useTemplate(day) {
  const { rows } = useRows('settings');
  const start = startOfDay(day, rows?.find((r) => r.id === 'service_time')?.value);
  const raw = rows?.find((r) => r.id === 'programme_template')?.value;
  try { if (raw) { const tpl = JSON.parse(raw); return start ? { ...tpl, start } : tpl; } } catch { /* use the default */ }
  return start ? { ...DEFAULT_TEMPLATE, start } : DEFAULT_TEMPLATE;
}
export async function saveTemplate(tpl) {
  const value = JSON.stringify(tpl);
  const [row] = await select('settings', { id: 'programme_template' });
  if (row) await update('settings', 'programme_template', { value });
  else await insert('settings', { id: 'programme_template', value });
}

// 'HH:MM' <-> minutes after midnight
export const toMin = (t) => { const m = /^(\d{1,2})[:.](\d{2})/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const hhmm = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

// Planned start of every item: the first item's time (or 10:00), then one after the other,
// unless an item has its own fixed time.
export function plannedTimes(items, fallbackStart = '10:00') {
  let t = toMin(items[0]?.start_time) ?? toMin(fallbackStart) ?? 600;
  return items.map((it) => {
    const fixed = toMin(it.start_time);
    if (fixed !== null) t = fixed;
    const start = t;
    t += Math.max(0, Number(it.minutes) || 0);
    return { start, end: t };
  });
}

const sameName = (a, b) => { const x = fold(a).replace(/ songs?$/, ''); const y = fold(b).replace(/ songs?$/, ''); return x === y || x.startsWith(y) || y.startsWith(x); };

// Builds the running order of one day from the usual order. Choir parts that the day doesn't
// have are left out (e.g. Thanksgiving on other Sundays); parts the template doesn't know are added after the last song part.
export async function fillFromTemplate(sundayId, parts, tpl) {
  const choirParts = parts.filter(isSongPart);
  const used = new Set();
  const rows = [];
  tpl.items.forEach((t) => {
    if (t.kind === 'part') {
      const p = choirParts.find((x) => !used.has(x.id) && sameName(x.name, t.part || t.title));
      if (!p) return;
      used.add(p.id);
      rows.push({ title: p.name, kind: 'part', part_id: p.id, minutes: t.minutes ?? 10 });
    } else rows.push({ title: t.title, kind: t.kind || 'item', minutes: t.minutes ?? 5, person: t.person || '' });
  });
  const rest = choirParts.filter((p) => !used.has(p.id)).map((p) => ({ title: p.name, kind: 'part', part_id: p.id, minutes: 10 }));
  if (rest.length) {
    const lastPart = rows.map((r) => r.kind).lastIndexOf('part');
    rows.splice(lastPart + 1, 0, ...rest);
  }
  if (rows.length) rows[0].start_time = tpl.start || '10:00';
  await insert('programme_items', rows.map((r, i) => ({ sunday_id: sundayId, position: i + 1, person: '', start_time: '', ...r })));
}

// The day's running order as a template (titles, kinds, minutes; no names or scripts).
export const toTemplate = (items, partsById) => ({
  start: items[0]?.start_time || DEFAULT_TEMPLATE.start,
  items: items.map((it) => (it.kind === 'part'
    ? { title: partsById[it.part_id]?.name || it.title, kind: 'part', part: partsById[it.part_id]?.name || it.title, minutes: it.minutes }
    : { title: it.title, kind: it.kind, minutes: it.minutes })),
});

// Everything for the running order of one day, live.
export function useProgramme(sundayId) {
  const sid = sundayId || '__none__';
  const { rows: items } = useRows('programme_items', { sunday_id: sid });
  const { rows: scripts } = useRows('programme_scripts', { sunday_id: sid });
  const { rows: ann } = useRows('announcements', { sunday_id: sid });
  const { rows: live } = useRows('service_live', { sunday_id: sid });
  const { rows: notes } = useRows('live_notes', { sunday_id: sid });
  const sorted = [...(items || [])].sort((a, b) => a.position - b.position);
  return {
    loading: !items,
    items: sorted,
    scriptOf: Object.fromEntries((scripts || []).map((s) => [s.item_id, s])),
    announcements: [...(ann || [])].sort((a, b) => a.position - b.position),
    live: live?.[0] || null,
    notes: [...(notes || [])].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    // Scripts are hidden by the database from people who may not see them; null = not allowed / not loaded.
    scriptsLoaded: !!scripts,
  };
}

export const modPartOf = (parts) => parts.find(isModPart) || null;
// May this person change the running order, scripts and announcements of this day?
export const canPrep = (ctx, parts) => ctx.prepAll || (!!ctx.me && isMine(modPartOf(parts)?.singer, ctx.me));

// Save one script (creates the row the first time).
export async function saveScript(item, existing, patch) {
  if (existing) await update('programme_scripts', existing.id, patch);
  else await insert('programme_scripts', { item_id: item.id, sunday_id: item.sunday_id, script: '', people: [], ...patch });
  return true;
}

// Moderator timers per item: { [itemId]: { ms: elapsed before the last start, since: ISO or null } }.
export const useTimersOn = () => { const { rows } = useRows('settings'); return rows?.find((r) => r.id === 'moderator_timers')?.value === 'on'; };
export async function setTimersOn(on) {
  const [row] = await select('settings', { id: 'moderator_timers' });
  if (row) await update('settings', 'moderator_timers', { value: on ? 'on' : 'off' });
  else await insert('settings', { id: 'moderator_timers', value: on ? 'on' : 'off' });
}
export const timerMs = (t, now = Date.now()) => (t?.ms || 0) + (t?.since ? now - Date.parse(t.since) : 0);
export async function setTimer(sundayId, live, itemId, action) {
  const timers = { ...(live?.timers || {}) };
  const t = timers[itemId] || { ms: 0, since: null };
  const now = Date.now();
  if (action === 'start' && !t.since) timers[itemId] = { ms: t.ms, since: new Date(now).toISOString() };
  if (action === 'pause' && t.since) timers[itemId] = { ms: timerMs(t, now), since: null };
  if (action === 'stop') timers[itemId] = { ms: 0, since: null };
  if (live) await update('service_live', live.id, { timers });
  else await insert('service_live', { sunday_id: sundayId, item_id: null, timers });
}

// Which item is running now (shared, so media and band can see it).
export async function setLive(sundayId, live, itemId) {
  const row = { item_id: itemId, started_at: new Date().toISOString() };
  if (live) await update('service_live', live.id, row);
  else await insert('service_live', { sunday_id: sundayId, ...row });
}
