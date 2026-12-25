// Dates of repeating calendar entries. Plain functions without imports:
// the reminder job (supabase/functions/send-reminders) holds a copy of this file.
const DAY = 864e5;
const ms = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const isoOf = (t) => new Date(t).toISOString().slice(0, 10);
const plus = (iso, n) => isoOf(ms(iso) + n * DAY);

// First days of an entry that touch from..to: [{ start, end }]. "monthly" keeps the weekday
// (e.g. every first Friday); months without a fifth one are left out.
export function occurrences(e, from, to) {
  const length = e.end_date && e.end_date > e.start_date ? Math.round((ms(e.end_date) - ms(e.start_date)) / DAY) : 0;
  const last = e.repeat_until && e.repeat !== 'none' && e.repeat_until < to ? e.repeat_until : to;
  const skip = e.skip_dates || [];
  const out = [];
  const add = (start) => {
    const end = plus(start, length);
    if (start >= e.start_date && start <= last && end >= from && !skip.includes(start)) out.push({ start, end });
  };
  if (e.repeat === 'weekly' || e.repeat === 'biweekly') {
    const step = e.repeat === 'weekly' ? 7 : 14;
    const behind = Math.floor((ms(from) - length * DAY - ms(e.start_date)) / (step * DAY));
    for (let d = plus(e.start_date, Math.max(0, behind) * step); d <= last; d = plus(d, step)) add(d);
  } else if (e.repeat === 'monthly') {
    const first = new Date(ms(e.start_date));
    const nth = Math.floor((first.getUTCDate() - 1) / 7);
    const [fy, fm] = plus(from, -length).split('-').map(Number);
    let month = Math.max(first.getUTCFullYear() * 12 + first.getUTCMonth(), fy * 12 + fm - 1);
    for (;; month++) {
      const y = Math.floor(month / 12); const m = month % 12;
      if (isoOf(Date.UTC(y, m, 1)) > last) break;
      const day = 1 + ((first.getUTCDay() - new Date(Date.UTC(y, m, 1)).getUTCDay() + 7) % 7) + nth * 7;
      const t = Date.UTC(y, m, day);
      if (new Date(t).getUTCMonth() === m) add(isoOf(t));
    }
  } else if (e.repeat === 'yearly') {
    for (let y = Math.max(Number(e.start_date.slice(0, 4)), Number(from.slice(0, 4)) - 1); y <= Number(last.slice(0, 4)); y++) {
      const d = y + e.start_date.slice(4);
      if (isoOf(ms(d)) === d) add(d); // 29 February only in leap years
    }
  } else add(e.start_date);
  return out;
}
