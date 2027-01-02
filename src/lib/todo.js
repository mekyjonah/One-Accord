// The Home "To do" list. Items that the app can check stay until they are really done
// (they cannot be ticked away); items only the person can judge ("prepare…") get a tick.
import { useRows } from './useData.js';
import { todayISO, addDays, dayLabel } from './dates.js';
import { fold } from './sheet.js';
import { isMine, absenceOf, statusOf, splitNames, swapOpen } from './alerts.js';
import { authorKey } from './db.js';
import { weekOf } from '../components/SongOfWeek.jsx';
import { useVocalWeek } from './vocalWeek.js';
import { useInbox } from './inbox.js';
import { comesToRehearsal, nextRehearsal } from './rehearsals.js';

const C = { blue: 'var(--blue)', red: 'var(--danger)', gold: 'var(--gold)', green: '#1F8A6B', plum: 'var(--accent)' };

export function useTodo(ctx) {
  const today = todayISO();
  const { rows: sundays } = useRows('sundays');
  const soon = (sundays || []).filter((s) => s.date >= today && s.date <= addDays(today, 42));
  const ids = soon.map((s) => s.id);
  const { rows: parts } = useRows('sunday_parts', { sunday_id: ids.length ? ids : ['__none__'] }, ['sunday_parts', 'sundays']);
  const partIds = (parts || []).map((p) => p.id);
  const { rows: songs } = useRows('sunday_songs', { part_id: partIds.length ? partIds : ['__none__'] }, ['sunday_songs', 'sunday_parts']);
  const { rows: att } = useRows('attendance');
  const { rows: abs } = useRows('absences');
  const { rows: swaps } = useRows('swap_requests');
  const { rows: rehearsals } = useRows('rehearsals');
  const { rows: sermons } = useRows('sermons', { sunday_id: ids.length ? ids : ['__none__'] }, ['sermons', 'sundays']);
  const week = weekOf(today);
  const { rows: sow } = useRows('song_week', { week });
  const pick = (sow || []).find((r) => r.status === 'approved');
  const { rows: learned } = useRows('song_week_learned', { song_week_id: pick?.id || '__none__' });
  const { rows: library } = useRows('songs');
  const inbox = useInbox(ctx);
  const vocal = useVocalWeek(ctx);
  if (!sundays || !parts || !songs || !att || !abs || !swaps || !rehearsals || !sermons || !sow || !learned) return null;

  const me = ctx.me;
  const roles = me?.roles || [];
  const byId = Object.fromEntries(soon.map((s) => [s.id, s]));
  const count = (pid) => songs.filter((x) => x.part_id === pid).length;
  const kind = (p) => p.kind || 'choir';
  const mine = me ? parts.filter((p) => isMine(p.singer, me)).map((p) => ({ part: p, s: byId[p.sunday_id] })).sort((a, b) => a.s.date.localeCompare(b.s.date)) : [];
  const items = [];
  const add = (key, color, text, href, auto = true) => items.push({ key, color, text, href, auto });

  if (me) {
    // 1. Someone asks me to swap
    swaps.filter((w) => w.status === 'pending' && w.to_member_id === me.id).forEach((w) => {
      const p = parts.find((x) => x.id === w.part_id); const s = p && byId[p.sunday_id];
      if (s && swapOpen(w, p)) add('sw' + w.id, C.blue, `Answer ${w.from_name}: can you take ${p.name} on ${dayLabel(s.date)}?`, '#/roster');
    });
    // 2. Planned on a day I'm away: swap needed (all jobs: singing, moderating, media, pastor)
    mine.forEach(({ part, s }) => {
      if (statusOf(me, s, att, abs) !== 'no') return;
      const asked = swaps.filter((w) => w.part_id === part.id && fold(w.from_name) === fold(me.name));
      if (asked.some((w) => w.status === 'pending' || w.status === 'accepted')) return;
      const job = { moderator: 'moderate', pastor: 'preach', media: 'serve on media' }[kind(part)] || `lead ${part.name}`;
      const declined = asked.some((w) => w.status === 'declined');
      add('cl' + part.id, C.red, `You're away on ${dayLabel(s.date)} but planned to ${job}. ${declined ? 'Your swap was declined, ask someone else' : 'Ask someone to swap'}`, '#/roster');
    });
    // 3. Song list still empty (my choir parts in the next 14 days)
    mine.filter(({ part, s }) => kind(part) === 'choir' && s.date <= addDays(today, 14) && !count(part.id) && statusOf(me, s, att, abs) !== 'no')
      .forEach(({ part, s }) => add('ls' + part.id, C.gold, `Put your song list in: ${part.name} on ${dayLabel(s.date)}`, '#/sunday/' + s.id));
    // 4. Rehearsal: will you come?
    const nextReh = comesToRehearsal(me) && nextRehearsal(rehearsals, today);
    if (nextReh && !absenceOf(me, nextReh.date, abs) && !att.some((a) => a.member_id === me.id && a.event_id === nextReh.id) && !me.reliable)
      add('reh' + nextReh.id, C.blue, `Will you come to the rehearsal on ${dayLabel(nextReh.date)}${nextReh.time ? ' at ' + nextReh.time : ''}?`, '#/roster/attend');
    // 5. Song of the week: listened and learned?
    const songOfWeek = pick && (library || []).find((x) => x.id === pick.song_id);
    if (songOfWeek && (roles.includes('choir') || roles.includes('band')) && !learned.some((l) => l.member_key === authorKey(ctx)))
      add('sow' + pick.id, C.green, `Listen and learn the song of the week: ${songOfWeek.title}`, '#/songweek');
    // 5b. Weekly vocal training: stays here until a lesson is really finished
    if (vocal.due) add('voc' + week, C.red, vocal.minutes ? `Finish your vocal training for this week (${vocal.minutes} of 20 minutes done)` : 'Do your vocal training for this week (20 minutes)', '#/vocal');
    // 6. Moderator, pastor, media: prepare (next turn within 7 days)
    mine.filter(({ s }) => s.date <= addDays(today, 7)).forEach(({ part, s }) => {
      if (statusOf(me, s, att, abs) === 'no') return;
      const k = kind(part);
      if (k === 'moderator') add('mod' + part.id, C.plum, `Prepare your moderation for ${dayLabel(s.date)} (running order, announcements)`, '#/moderator', false);
      if (k === 'media') add('med' + part.id, C.plum, `Media on ${dayLabel(s.date)}: check the service plan, songs and slides`, '#/sunday/' + s.id, false);
      if (k === 'pastor') {
        const sermon = sermons.find((x) => x.sunday_id === s.id);
        if (!sermon?.title?.trim()) add('ser' + part.id, C.plum, `Add your sermon title and Bible readings for ${dayLabel(s.date)}`, '#/pastor');
      }
      if (k === 'choir' && count(part.id)) add('chk' + part.id, C.gold, `Practise your songs for ${part.name} on ${dayLabel(s.date)}`, '#/sunday/' + s.id, false);
    });
    // 7. Band: learn the songs and keys for the next service
    if (roles.includes('band')) {
      const next = soon.filter((s) => (s.kind || 'service') === 'service' || s.choir_sings).sort((a, b) => a.date.localeCompare(b.date))[0];
      const n = next ? parts.filter((p) => p.sunday_id === next.id).reduce((t, p) => t + count(p.id), 0) : 0;
      if (next && n && next.date <= addDays(today, 7) && statusOf(me, next, att, abs) !== 'no') add('band' + next.id, C.plum, `Band: go through the ${n} songs and keys for ${dayLabel(next.date)}`, '#/sunday/' + next.id, false);
    }
  }
  // 8. Leaders and admin
  if (ctx.admin || ctx.staff) {
    const next = soon.filter((s) => (s.kind || 'service') === 'service' || s.choir_sings).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (next && next.date <= addDays(today, 7)) {
      const empty = parts.filter((p) => p.sunday_id === next.id && kind(p) === 'choir' && !count(p.id));
      if (empty.length) add('empty' + next.id, C.red, `${empty.length} song ${empty.length === 1 ? 'list is' : 'lists are'} still empty for ${dayLabel(next.date)}`, '#/sunday/' + next.id);
      const noOne = parts.filter((p) => p.sunday_id === next.id && !splitNames(p.singer).length && kind(p) !== 'media');
      if (noOne.length) add('nobody' + next.id, C.red, `Nobody planned yet for ${noOne.map((p) => p.name).join(', ')} on ${dayLabel(next.date)}`, '#/sunday/' + next.id);
    }
    const sugg = sow.filter((r) => r.status === 'pending').length;
    if (sugg) add('sowp' + week, C.green, `${sugg} song of the week ${sugg === 1 ? 'suggestion' : 'suggestions'} to approve`, '#/songweek');
    const newSongs = (library || []).filter((s) => s.status === 'pending' && !s.archived).length;
    if (newSongs && (ctx.admin || ctx.can('songs'))) add('songsp', C.gold, `${newSongs} new ${newSongs === 1 ? 'song' : 'songs'} waiting in Admin › New songs`, '#/admin/pending');
  }
  // 9. Unread messages, after the things that have to be done
  (inbox?.unread || []).forEach((m) => add('msg' + m.id, C.plum, `Read the message: ${m.title || (m.kind === 'encourage' ? 'A word for your week' : 'from ' + (m.author_name || 'the admin'))}`, '#/inbox'));
  return items;
}
