// This week's vocal training of the person on this phone.
import { useRows } from './useData.js';
import { authorKey } from './db.js';
import { todayISO } from './dates.js';
import { weekOf } from '../components/SongOfWeek.jsx';

export function useVocalWeek(ctx) {
  const week = weekOf(todayISO());
  const { rows, error, reload } = useRows('vocal_sessions', { week });
  const me = authorKey(ctx);
  const mine = (rows || []).filter((r) => r.member_key === me);
  const done = mine.some((r) => r.done_at);
  const singer = !!ctx.me && ctx.me.active !== false && (ctx.me.roles || []).includes('choir');
  const most = Math.max(0, ...mine.map((r) => r.seconds || 0));
  // While the list can't be read (still loading, or not switched on yet) nobody is asked for anything.
  return { week, rows: rows || [], mine, ready: !!rows && !error, off: !!error, reload, done, singer, due: singer && !!rows && !error && !done, minutes: Math.floor(most / 60) };
}
