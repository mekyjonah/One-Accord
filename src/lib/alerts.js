import { useRows } from './useData.js';
import { todayISO, addDays, parseDate } from './dates.js';
import { fold } from './sheet.js';

// Split first: fold() turns "," and "&" into spaces, so "Joshua, Dabi" would become one unknown name.
export const splitNames = (singer) => (singer || '').split(/\s*(?:,|&|\/|\band\b)\s*/i).map(fold).filter(Boolean);
export const isMine = (singer, me) => !!me && splitNames(singer).includes(fold(me.name));
// Who may change the songs and audio of a part: the person planned there, the admin and people with the right.
export const canList = (ctx, part) => ctx.can('lists') || isMine(part?.singer, ctx.me);

// Monday of the week (Mon–Sun) that contains the date
export function weekStart(iso) { const d = parseDate(iso); const back = (d.getDay() + 6) % 7; return addDays(iso, -back); }

// Effective answer: "always there" members count as coming unless they said otherwise.
// A planned absence (holiday, travel…) that covers this date.
export const absenceOf = (member, date, absences = []) => (member && date ? absences.find((x) => x.member_id === member.id && x.start_date <= date && x.end_date >= date) : null);

// ev = { id, date }. An absence period always counts as "not coming".
export function statusOf(member, ev, attendance, absences = []) {
  if (absenceOf(member, ev.date, absences)) return 'no';
  const a = attendance.find((x) => x.member_id === member.id && x.event_id === ev.id);
  if (a) return a.status;
  return member.reliable ? 'yes' : null;
}

// A swap request only counts while the person who asked is still planned on that part (a leader may have changed it).
export const swapOpen = (w, part) => w.status === 'pending' && !!part && splitNames(part.singer).includes(fold(w.from_name));

// Everything the reminders and admin alerts need, live.
export function useAlerts(ctx) {
  const { rows: sundays } = useRows('sundays');
  const today = todayISO();
  const soon = (sundays || []).filter((s) => s.date >= today && s.date <= addDays(today, 42));
  const ids = soon.map((s) => s.id);
  const { rows: parts } = useRows('sunday_parts', { sunday_id: ids.length ? ids : ['__none__'] }, ['sunday_parts', 'sundays']);
  const { rows: att } = useRows('attendance');
  const { rows: songs } = useRows('songs');
  const { rows: allSwaps } = useRows('swap_requests');
  const { rows: abs } = useRows('absences');
  const swaps = (allSwaps || []).filter((w) => w.status === 'pending');
  if (!sundays || !parts || !att || !allSwaps || !abs) return null;
  const noteOf = (m, s) => { const a = absenceOf(m, s.date, abs); return a ? 'Away' + (a.note ? ': ' + a.note : '') : att.find((x) => x.member_id === m.id && x.event_id === s.id)?.note || ''; };
  const byId = Object.fromEntries(soon.map((s) => [s.id, s]));
  const thisWeek = weekStart(today);

  // Me: turns in this week (Mon–Sun)
  const myWeek = parts.filter((p) => isMine(p.singer, ctx.me) && weekStart(byId[p.sunday_id].date) === thisWeek)
    .map((p) => ({ part: p, service: byId[p.sunday_id] }));
  const myClashes = ctx.me ? parts.filter((p) => isMine(p.singer, ctx.me)).filter((p) => statusOf(ctx.me, byId[p.sunday_id], att, abs) === 'no')
    .map((p) => ({ part: p, service: byId[p.sunday_id], note: noteOf(ctx.me, byId[p.sunday_id]) })) : [];

  // Admin: same person twice in one service, scheduled people not coming
  const doubles = [];
  soon.forEach((s) => {
    const count = {};
    parts.filter((p) => p.sunday_id === s.id).forEach((p) => splitNames(p.singer).forEach((n) => { (count[n] = count[n] || []).push(p); }));
    Object.entries(count).forEach(([n, ps]) => { if (ps.length > 1) doubles.push({ service: s, name: ps[0].singer.split(/,|&|\/| and /i).find((x) => fold(x) === n)?.trim() || n, parts: ps }); });
  });
  const notComing = [];
  parts.forEach((p) => splitNames(p.singer).forEach((n) => {
    const m = ctx.members.find((x) => fold(x.name) === n);
    if (m && statusOf(m, byId[p.sunday_id], att, abs) === 'no') notComing.push({ member: m, part: p, service: byId[p.sunday_id], note: noteOf(m, byId[p.sunday_id]) });
  }));
  const pending = (songs || []).filter((s) => s.status === 'pending' && !s.archived).length;
  const incoming = ctx.me ? swaps.filter((w) => w.to_member_id === ctx.me.id).map((w) => { const p = parts.find((x) => x.id === w.part_id); return swapOpen(w, p) && { swap: w, part: p, service: byId[p.sunday_id] }; }).filter(Boolean) : [];
  const openSwaps = swaps.filter((w) => parts.some((p) => p.id === w.part_id && swapOpen(w, p))).length; // only coming services: old requests expire
  const declined = ctx.me ? allSwaps.filter((w) => w.status === 'declined' && fold(w.from_name) === fold(ctx.me.name)).map((w) => { const p = parts.find((x) => x.id === w.part_id); return p && isMine(p.singer, ctx.me) && { swap: w, part: p, service: byId[p.sunday_id], to: ctx.members.find((m) => m.id === w.to_member_id) }; }).filter(Boolean) : [];
  return { myWeek, myClashes, doubles, notComing, pending, incoming, openSwaps, declined };
}

// Members who lead songs. "Band", "Media" and "Not singing" members are left out of singer and swap lists.
export const NON_SINGING = ['Band', 'Media', 'Not singing'];
export const singers = (members = []) => members.filter((m) => m.active !== false && !NON_SINGING.includes(m.section)).sort((a, b) => a.name.localeCompare(b.name));
// Who does the weekly vocal training: people with the Choir role who sing. The same rule is in the reminder function.
export const doesVocal = (m) => !!m && m.active !== false && (m.roles || []).includes('choir') && !NON_SINGING.includes(m.section);
// Everyone active, e.g. for the Moderator row (moderators don't have to sing).
export const activeMembers = (members = []) => members.filter((m) => m.active !== false).sort((a, b) => a.name.localeCompare(b.name));
