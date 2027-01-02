// Rehearsals: who they are for, and cancelling or postponing one with a message to everybody.
import { rpc } from './db.js';
import { parseDate } from './dates.js';

// Choir, band and media (Bea, Jan 2027). Someone without any role yet is asked too.
export const REHEARSAL_ROLES = ['choir', 'band', 'media'];
export const comesToRehearsal = (m) => !!m && (!(m.roles || []).length || m.roles.some((r) => REHEARSAL_ROLES.includes(r)));
export const isOff = (r) => r.status === 'cancelled';
export const nextRehearsal = (rows, today) => (rows || []).filter((r) => r.date >= today && !isOff(r)).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))[0] || null;

// The message goes to everybody, so it does not follow the language of the phone it is written on.
const day = (d) => parseDate(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const short = (d) => parseDate(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' }).replace(',', '');
const at = (time) => (time ? ' at ' + time : '');
export function rehearsalMessage(action, r, to = {}) {
  const why = to.reason ? `\nReason: ${to.reason}` : '';
  if (action === 'cancel') return { title: `Rehearsal cancelled: ${short(r.date)}`, body: `There is no rehearsal on ${day(r.date)}${at(r.time)}.${why}` };
  if (action === 'restore') return { title: `Rehearsal is on again: ${short(r.date)}`, body: `The rehearsal on ${day(r.date)}${at(r.time)} takes place after all.` };
  return {
    title: `Rehearsal moved to ${short(to.date)}${at(to.time)}`,
    body: `The rehearsal on ${day(r.date)}${at(r.time)} is moved to ${day(to.date)}${at(to.time)}${to.place ? ', ' + to.place : ''}.${why}\nPlease answer again if you are coming.`,
  };
}

// action: cancel | postpone | restore
export function changeRehearsal(ctx, r, action, to = {}) {
  const msg = rehearsalMessage(action, r, to);
  return rpc('change_rehearsal', {
    p_id: r.id, p_action: action, p_date: to.date || null, p_time: to.time || '', p_place: to.place || '', p_reason: to.reason || '',
    p_title: msg.title, p_body: msg.body, p_author: ctx.myName || '',
  });
}
