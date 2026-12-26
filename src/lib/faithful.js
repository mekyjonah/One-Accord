import { addDays, todayISO } from './dates.js';
import { absenceOf, statusOf, isMine, weekStart } from './alerts.js';
import { isSongPart, choirEvent } from './sundays.js';

// The numbers behind the faithfulness report (Admin › Faithfulness).
// A song list is on time when its first song was in at least this many days before the service.
// 4 = the day of the third reminder (Wednesday for a Sunday). The admin can change it on the report page.
export const LIST_DAYS = 4;

const localDay = (ts) => { const d = new Date(ts); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
export const comesToRehearsal = (m) => !(m.roles || []).length || m.roles.includes('choir') || m.roles.includes('band');

// Services (also events where the choir sings) and rehearsals, oldest first.
export function dayList(sundays, rehearsals) {
  return [
    ...sundays.filter(choirEvent).map((s) => ({ id: s.id, date: s.date, kind: 'service', title: s.kind === 'event' ? s.title || '' : s.subtitle || '' })),
    ...rehearsals.map((r) => ({ id: r.id, date: r.date, kind: 'rehearsal', title: '' })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
}

// Was this person there? The names a leader ticked win. Without ticks, the person's own answer counts.
export function wasThere(m, ev, { attendance, absences, roll }) {
  const tick = roll.find((r) => r.member_id === m.id && r.event_id === ev.id);
  const away = !!absenceOf(m, ev.date, absences);
  if (tick) return { status: tick.present ? 'yes' : away ? 'away' : 'no', checked: true };
  const st = statusOf(m, ev, attendance, absences);
  return { status: st === 'yes' ? 'yes' : away ? 'away' : st === 'no' ? 'no' : 'none', checked: false };
}

// from / to: first and last day of the month or year.
export function buildReport({ members, sundays, rehearsals, parts, entries, attendance, absences, roll, listTimes, swaps, vocal = [], from, to, today = todayISO(), listDays = LIST_DAYS }) {
  const ticked = new Set(roll.map((r) => r.event_id));
  const over = (e) => e.date < today || (e.date === today && ticked.has(e.id));
  const days = dayList(sundays, rehearsals).filter((e) => e.date >= from && e.date <= to && over(e));
  const service = Object.fromEntries(sundays.map((s) => [s.id, s]));
  const filled = new Set(entries.map((e) => e.part_id));
  const firstAt = Object.fromEntries(listTimes.map((t) => [t.part_id, localDay(t.first_at)]));
  const due = parts.filter((p) => isSongPart(p) && (p.singer || '').trim() && choirEvent(service[p.sunday_id]))
    .map((p) => ({ part: p, date: service[p.sunday_id].date, deadline: addDays(service[p.sunday_id].date, -listDays) }))
    .filter((x) => x.date >= from && x.date <= to && x.deadline < today)
    .sort((a, b) => a.date.localeCompare(b.date));
  // Vocal training: every full week since the training started in this church. A week belongs to the month of its Monday.
  // The very first week can have started in the middle, so it only counts for those who did it.
  const firstWeek = vocal.reduce((min, v) => (!min || v.week < min ? v.week : min), '');
  const doneWeeks = new Set(vocal.filter((v) => v.done_at).map((v) => v.member_key + '|' + v.week));
  const weeks = [];
  if (firstWeek) {
    let w = weekStart(from) < from ? addDays(weekStart(from), 7) : from;
    if (w < firstWeek) w = firstWeek;
    for (; w <= to && w <= today; w = addDays(w, 7)) weeks.push(w);
  }

  return members.filter((m) => m.active !== false).map((m) => {
    const joined = m.created_at ? localDay(m.created_at) : '';
    const mine = days.filter((e) => e.date >= joined).map((e) => ({ ...e, ...wasThere(m, e, { attendance, absences, roll }) }));
    const services = mine.filter((e) => e.kind === 'service');
    const rehearsalRows = comesToRehearsal(m) ? mine.filter((e) => e.kind === 'rehearsal') : [];
    const lists = due.filter((x) => isMine(x.part.singer, m)).map((x) => {
      const at = firstAt[x.part.id];
      const has = filled.has(x.part.id);
      // Someone who took the part over at the last moment has until the service itself.
      const tookOver = swaps.some((w) => w.part_id === x.part.id && w.to_member_id === m.id && w.status === 'accepted' && localDay(w.created_at) > addDays(x.deadline, -2));
      const until = tookOver ? x.date : x.deadline;
      if (!has && until >= today) return null;
      return { id: x.part.id, date: x.date, part: x.part.name, at, status: !has ? 'missing' : !at ? 'unknown' : at <= until ? 'ontime' : 'late' };
    }).filter(Boolean);
    const training = (m.roles || []).includes('choir')
      ? weeks.filter((w) => addDays(w, 6) >= joined).map((w) => ({ week: w, status: doneWeeks.has(m.id + '|' + w) ? 'done' : addDays(w, 6) < today ? 'missed' : 'open' })).filter((w) => w.status === 'done' || (w.status === 'missed' && w.week > firstWeek))
      : [];
    const count = (rows, ok) => ({ done: rows.filter((r) => r.status === ok).length, all: rows.length });
    const totals = {
      services: count(services, 'yes'),
      rehearsals: count(rehearsalRows, 'yes'),
      lists: count(lists.filter((l) => l.status !== 'unknown'), 'ontime'),
      training: count(training, 'done'),
    };
    const all = Object.values(totals).reduce((n, t) => n + t.all, 0);
    const done = Object.values(totals).reduce((n, t) => n + t.done, 0);
    return { member: m, services, rehearsals: rehearsalRows, lists, training, totals, done, all, pct: all ? Math.round((done / all) * 100) : null };
  }).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || b.all - a.all || a.member.name.localeCompare(b.member.name));
}
