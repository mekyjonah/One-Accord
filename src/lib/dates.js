import { getLocale } from './i18n.js';
export const MONTH_COLORS = ['#C9A7C9', '#A9C7B6', '#E2B99A', '#9FB8D3', '#D7C38F', '#C7B2D9', '#B5CFA0', '#E3A9A9', '#A8C4C9', '#D9BFA0', '#B9B5D9', '#C9C9A0'];
export const parseDate = (d) => new Date(d + 'T12:00:00');
export const monthKey = (d) => d.slice(0, 7);
export const monthName = (key) => parseDate(key + '-01').toLocaleDateString(getLocale(), { month: 'long', year: 'numeric' });
export const dayLabel = (d) => parseDate(d).toLocaleDateString(getLocale(), { weekday: 'short', day: 'numeric', month: 'long' }).replace(',', '');
export const longLabel = (d) => parseDate(d).toLocaleDateString(getLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const todayISO = () => { const t = new Date(); t.setMinutes(t.getMinutes() - t.getTimezoneOffset()); return t.toISOString().slice(0, 10); };
export const serviceName = (d) => (parseDate(d).getDay() === 0 ? 'Sunday service' : 'Service');
export function nextSundayISO(from = todayISO()) {
  const d = parseDate(from); d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return d.toISOString().slice(0, 10);
}
export function addDays(iso, n) { const d = parseDate(iso); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
