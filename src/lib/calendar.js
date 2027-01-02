// Church calendar: puts services, sermons, moderators, events, holidays and the calendar's own
// entries together, keeps announcements in step with the services, and exports to phone calendars.
import { useMemo } from 'react';
import { useRows } from './useData.js';
import { insert, update, remove, select } from './db.js';
import { addDays, dayLabel } from './dates.js';
import { isOff } from './rehearsals.js';
import { occurrences } from './recur.js';
import { isEvent, isModPart, isPastorPart, choirEvent } from './sundays.js';

export const KINDS = {
  event: { label: 'Event', many: 'Events' },
  service: { label: 'Service', many: 'Services' },
  sermon: { label: 'Sermon', many: 'Sermons' },
  moderation: { label: 'Moderation', many: 'Moderation' },
  rehearsal: { label: 'Rehearsal', many: 'Rehearsals' },
  announcement: { label: 'Announcement', many: 'Announcements' },
  prayer: { label: 'Prayer & fasting', many: 'Prayer & fasting' },
  meeting: { label: 'Meeting or Bible study', many: 'Meetings' },
  holiday: { label: 'Holiday', many: 'Holidays' },
};
export const KIND_IDS = Object.keys(KINDS);
export const REPEATS = { none: 'Does not repeat', weekly: 'Every week', biweekly: 'Every 2 weeks', monthly: 'Every month on the same weekday (e.g. every first Friday)', yearly: 'Every year' };

// Easter Sunday (Gregorian calendar)
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${y}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
}
export function holidays(y) {
  const E = easter(y);
  const xmas = new Date(Date.UTC(y, 11, 25)).getUTCDay();
  const advent = addDays(`${y}-12-25`, -(xmas || 7) - 21); // fourth Sunday before Christmas
  return [
    [`${y}-01-01`, 'New Year'], [addDays(E, -7), 'Palm Sunday'], [addDays(E, -2), 'Good Friday'], [E, 'Easter Sunday'], [addDays(E, 1), 'Easter Monday'],
    [addDays(E, 39), 'Ascension Day'], [addDays(E, 49), 'Pentecost'], [addDays(E, 50), 'Whit Monday'],
    [advent, 'First Advent'], [`${y}-12-24`, 'Christmas Eve'], [`${y}-12-25`, 'Christmas Day'], [`${y}-12-26`, 'Second day of Christmas'],
  ].map(([date, title]) => ({ key: 'h' + date + title, kind: 'holiday', start: date, end: date, title }));
}

// Everything between two dates, one item per occurrence.
export function buildItems({ sundays, parts, sermons, entries, announcements, rehearsals }, from, to, canEdit) {
  const out = [];
  const of = (rows) => { const m = {}; (rows || []).forEach((r) => { (m[r.sunday_id] = m[r.sunday_id] || []).push(r); }); return m; };
  const partsOf = of(parts); const sermonOf = of(sermons); const annOf = of(announcements);
  for (const s of sundays || []) {
    if (s.date < from || s.date > to) continue;
    const base = { start: s.date, end: s.date, service: s };
    const ps = partsOf[s.id] || [];
    if (isEvent(s)) out.push({ ...base, key: 'e' + s.id, kind: 'event', title: s.title || 'Event', time: s.time, place: s.place, details: s.description });
    else out.push({ ...base, key: 's' + s.id, kind: 'service', title: s.subtitle || 'Sunday service', plain: !s.subtitle });
    const pastor = ps.find(isPastorPart); const mod = ps.find(isModPart); const sermon = sermonOf[s.id]?.[0];
    if (pastor || sermon) out.push({ ...base, key: 'p' + s.id, kind: 'sermon', title: sermon?.title || '', person: pastor?.singer || '', details: sermon?.main_text || '' });
    if (mod) out.push({ ...base, key: 'm' + s.id, kind: 'moderation', title: mod.singer || '', person: mod.singer || '' });
    // Notices the moderator typed for one service only: shown to people who may edit the calendar
    if (canEdit) (annOf[s.id] || []).filter((a) => !a.calendar_id && a.title).forEach((a) => out.push({ ...base, key: 'a' + a.id, kind: 'announcement', title: a.title, details: a.body, fromModerator: true }));
  }
  // Rehearsals for choir, band and media. A postponed one also leaves a note on its old day.
  for (const r of rehearsals || []) {
    const base = { kind: 'rehearsal', rehearsal: r };
    if (r.date >= from && r.date <= to) out.push({ ...base, key: 'r' + r.id, start: r.date, end: r.date, time: r.time, place: r.place, off: isOff(r), title: isOff(r) ? 'Rehearsal cancelled' : 'Rehearsal', details: [r.notes, r.reason, !isOff(r) && r.moved_from && `Postponed from ${dayLabel(r.moved_from)}`].filter(Boolean).join('\n') });
    if (r.moved_from && r.moved_from >= from && r.moved_from <= to) out.push({ ...base, key: 'm' + r.id, start: r.moved_from, end: r.moved_from, off: true, gone: true, title: 'Rehearsal postponed', details: isOff(r) ? '' : `New day: ${dayLabel(r.date)}${r.time ? ' · ' + r.time : ''}` });
  }
  for (const e of entries || []) {
    if (e.kind === 'theme') continue;
    if (e.kind === 'announcement') {
      // Read out in every service of its period
      (sundays || []).filter((s) => choirEvent(s) && s.date >= from && s.date <= to && s.date >= e.start_date && s.date <= (e.end_date || e.start_date))
        .forEach((s) => out.push({ key: e.id + s.date, kind: e.kind, start: s.date, end: s.date, title: e.title, details: e.details, entry: e }));
      continue;
    }
    occurrences(e, from, to).forEach((o) => out.push({ key: e.id + o.start, kind: e.kind, ...o, title: e.title, time: e.time, endTime: e.end_time, place: e.place, details: e.details, entry: e }));
  }
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) out.push(...holidays(y).filter((h) => h.start >= from && h.start <= to));
  return out.sort((a, b) => a.start.localeCompare(b.start) || KIND_IDS.indexOf(a.kind) - KIND_IDS.indexOf(b.kind) || (a.time || '').localeCompare(b.time || ''));
}
export const onDay = (items, date) => items.filter((x) => x.start <= date && x.end >= date);
// Something still to be filled in
export const isGap = (x) => (x.kind === 'sermon' || x.kind === 'moderation') && !x.title;

export function useCalendar(from, to, canEdit) {
  const { rows: sundays } = useRows('sundays');
  const { rows: parts } = useRows('sunday_parts', { kind: ['pastor', 'moderator'] });
  const { rows: sermons } = useRows('sermons');
  const { rows: announcements } = useRows('announcements');
  const { rows: entries, error } = useRows('calendar_entries');
  const { rows: rehearsals } = useRows('rehearsals');
  const items = useMemo(() => (sundays && parts ? buildItems({ sundays, parts, sermons, entries, announcements, rehearsals }, from, to, canEdit) : null),
    [sundays, parts, sermons, entries, announcements, rehearsals, from, to, canEdit]);
  const themes = useMemo(() => Object.fromEntries((entries || []).filter((e) => e.kind === 'theme').map((e) => [e.start_date.slice(0, 7), e])), [entries]);
  return { items, themes, sundays, parts, sermons, error };
}

// Announcements also go into the moderator's list (and teleprompter) of every service in their period.
export async function syncAnnouncement(entry) {
  const [sundays, copies] = [await select('sundays'), await select('announcements', { calendar_id: entry.id })];
  const inPeriod = entry.kind === 'announcement' ? sundays.filter((s) => choirEvent(s) && s.date >= entry.start_date && s.date <= (entry.end_date || entry.start_date)) : [];
  for (const c of copies) {
    if (!inPeriod.some((s) => s.id === c.sunday_id)) await remove('announcements', c.id);
    else if (c.title !== entry.title || c.body !== entry.details) await update('announcements', c.id, { title: entry.title, body: entry.details });
  }
  const missing = inPeriod.filter((s) => !copies.some((c) => c.sunday_id === s.id));
  if (!missing.length) return;
  const existing = await select('announcements', { sunday_id: missing.map((s) => s.id) });
  await insert('announcements', missing.map((s) => ({
    sunday_id: s.id, calendar_id: entry.id, title: entry.title, body: entry.details, done: false,
    position: Math.max(0, ...existing.filter((a) => a.sunday_id === s.id).map((a) => a.position)) + 1,
  })));
}

// ---------- To the person's own phone calendar ----------
const compact = (iso) => iso.replaceAll('-', '');
const clock = (t) => t.replace(':', '') + '00';
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
function when(x) {
  if (!/^\d{2}:\d{2}$/.test(x.time || '')) return { allDay: true, from: compact(x.start), to: compact(addDays(x.end, 1)) };
  let endDay = x.end; let end = x.endTime;
  if (!end) { // no end given: two hours
    const m = Number(x.time.slice(0, 2)) * 60 + Number(x.time.slice(3)) + 120;
    end = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }
  if (x.end === x.start && end <= x.time) endDay = addDays(x.end, 1); // past midnight
  return { allDay: false, from: `${compact(x.start)}T${clock(x.time)}`, to: `${compact(endDay)}T${clock(end)}` };
}
function rrule(x, w) {
  const e = x.entry;
  if (!e || !e.repeat || e.repeat === 'none') return '';
  const until = e.repeat_until ? `;UNTIL=${compact(e.repeat_until)}${w.allDay ? '' : 'T235959'}` : '';
  if (e.repeat === 'weekly') return 'FREQ=WEEKLY' + until;
  if (e.repeat === 'biweekly') return 'FREQ=WEEKLY;INTERVAL=2' + until;
  if (e.repeat === 'yearly') return 'FREQ=YEARLY' + until;
  const d = new Date(e.start_date + 'T12:00:00Z');
  return `FREQ=MONTHLY;BYDAY=${Math.floor((d.getUTCDate() - 1) / 7) + 1}${WEEKDAYS[d.getUTCDay()]}${until}`;
}
export const exportTitle = (x) => (x.kind === 'sermon' ? 'Sermon' + (x.title ? ': ' + x.title : '') : x.kind === 'moderation' ? 'Moderation' + (x.title ? ': ' + x.title : '') : x.title);
export function googleLink(x) {
  const w = when(x); const r = rrule(x, w);
  const p = new URLSearchParams({ action: 'TEMPLATE', text: exportTitle(x), dates: `${w.from}/${w.to}`, details: x.details || '', location: x.place || '' });
  if (r) p.set('recur', 'RRULE:' + r);
  return 'https://calendar.google.com/calendar/render?' + p;
}
const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
// Calendar files allow 75 bytes per line; longer lines continue after a space.
function fold75(line) {
  const enc = new TextEncoder(); let out = ''; let n = 0;
  for (const ch of line) { const b = enc.encode(ch).length; if (n + b > 74) { out += '\r\n '; n = 1; } out += ch; n += b; }
  return out;
}
export function icsText(items) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//One Accord//Church calendar//EN'];
  for (const x of items) {
    const w = when(x); const r = rrule(x, w); const v = w.allDay ? ';VALUE=DATE' : '';
    lines.push('BEGIN:VEVENT', `UID:${(r ? x.entry.id : x.key).replace(/[^\w-]/g, '')}@one-accord`, `DTSTAMP:${stamp}`, `DTSTART${v}:${w.from}`, `DTEND${v}:${w.to}`, `SUMMARY:${esc(exportTitle(x))}`);
    if (x.place) lines.push(`LOCATION:${esc(x.place)}`);
    if (x.details) lines.push(`DESCRIPTION:${esc(x.details)}`);
    if (r) lines.push('RRULE:' + r);
    if (r) (x.entry.skip_dates || []).forEach((d) => lines.push(`EXDATE${v}:${compact(d)}${w.allDay ? '' : 'T' + clock(x.time)}`));
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR', '');
  return lines.map(fold75).join('\r\n');
}
export function downloadIcs(items, name) {
  const url = URL.createObjectURL(new Blob([icsText(items)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = (name || 'church').replace(/[^\p{L}\p{N}]+/gu, '-') + '.ics'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
