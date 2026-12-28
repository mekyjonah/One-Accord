import { todayISO } from './dates.js';
export function defaultSunday(sundays) {
  if (!sundays || !sundays.length) return null;
  // Services, and events where the choir sings (e.g. Crossover, First Sunday Service)
  const services = sundays.filter((s) => s.kind !== 'event' || s.choir_sings !== false);
  const sorted = [...(services.length ? services : sundays)].sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'event') - (b.kind === 'event') || (a.time || '').localeCompare(b.time || ''));
  return sorted.find((s) => s.date >= todayISO()) || sorted[sorted.length - 1];
}

import { useRows } from './useData.js';

// Everything for one Sunday, kept live.
export function useSunday(sundayId) {
  const { rows: sundays } = useRows('sundays');
  const sunday = sundayId ? sundays?.find((s) => s.id === sundayId) : defaultSunday(sundays);
  const sid = sunday?.id || '__none__';
  const { rows: parts } = useRows('sunday_parts', { sunday_id: sid });
  const partIds = (parts || []).map((p) => p.id);
  const { rows: entries } = useRows('sunday_songs', { part_id: partIds.length ? partIds : ['__none__'] }, ['sunday_songs', 'sunday_parts']);
  const { rows: songs } = useRows('songs');
  const loading = !sundays || (sunday && (!parts || !entries || !songs));
  const sortedParts = [...(parts || [])].sort((a, b) => a.position - b.position);
  const songById = Object.fromEntries((songs || []).map((s) => [s.id, s]));
  const byPart = Object.fromEntries(sortedParts.map((p) => [p.id, (entries || []).filter((e) => e.part_id === p.id).sort((a, b) => a.position - b.position)]));
  const order = sortedParts.flatMap((p) => byPart[p.id].map((e) => ({ entry: e, part: p, song: songById[e.song_id] })).filter((x) => x.song));
  return { sundays, sunday, parts: sortedParts, byPart, songs: songs || [], songById, order, loading };
}

import { insert, select } from './db.js';
// A new part of a day, copied from the template. "kind" is 'moderator' for the Moderator row.
export const partFromTemplate = (t, sundayId) => ({ sunday_id: sundayId, name: t.name, color: t.color, position: t.position, singer: '', band_key: '', notes: '', ...(t.kind ? { kind: t.kind } : null) });
export const isModPart = (p) => p?.kind === 'moderator';
export const isPastorPart = (p) => p?.kind === 'pastor';
export const isMediaPart = (p) => p?.kind === 'media';
// "Mixer: Name" kept in the notes of the Media team row
export const mixerOf = (p) => ((p?.notes || '').replace(/<[^>]+>/g, ' ').match(/Mixer:\s*([^\n<]+?)\s*$/im) || [])[1] || '';
// Rows with songs (choir parts). Moderator and Pastor rows are roster rows without songs.
export const isSongPart = (p) => !p?.kind || p.kind === 'choir';
// Which roster rows belong to which role.
export const KIND_OF_ROLE = { choir: 'choir', moderator: 'moderator', pastor: 'pastor', media: 'media' };
// Creates a service day (any weekday) with the service parts from the template.
export async function createService(date, subtitle = '') {
  // Thanksgiving is only on the first Sunday of the month (Bea, Dec 2026).
  const firstSunday = Number(date.slice(8, 10)) <= 7;
  const template = (await select('template_parts')).filter((t) => firstSunday || !/thanksgiving/i.test(t.name)).sort((a, b) => a.position - b.position);
  const [s] = await insert('sundays', { date, subtitle });
  if (template.length) await insert('sunday_parts', template.map((t) => partFromTemplate(t, s.id)));
  return s;
}

// Creates an event. With the choir singing, it gets the usual service parts to start from.
export async function createEvent(data) {
  const [s] = await insert('sundays', { kind: 'event', subtitle: '', ...data });
  if (data.choir_sings) {
    const template = (await select('template_parts')).sort((a, b) => a.position - b.position);
    if (template.length) await insert('sunday_parts', template.map((t) => partFromTemplate(t, s.id)));
  }
  return s;
}
export const isEvent = (s) => s?.kind === 'event';
export const choirEvent = (s) => s && (s.kind !== 'event' || s.choir_sings !== false);

// Which roster rows a person sees: the rows of their own role(s) (choir parts, Moderator, Pastor).
// The admin and roster planners can switch to the full roster.
export function rosterScope(ctx, full) {
  const kinds = (ctx.roles || []).map((r) => KIND_OF_ROLE[r]).filter(Boolean);
  const canToggle = !!(ctx.admin || ctx.can?.('roster'));
  const showAll = !kinds.length || (canToggle && full);
  return { canToggle, showAll, keep: (p) => showAll || kinds.includes(p.kind || 'choir') };
}
