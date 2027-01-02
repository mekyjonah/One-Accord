import { addDays, dayLabel, todayISO } from '../lib/dates.js';
import { useCalendar } from '../lib/calendar.js';
import { countdown } from '../pages/Events.jsx';
import { Calendar } from './Icons.jsx';

// Home: the next things in the church calendar (the coming service has its own box above).
export default function ComingUp() {
  const today = todayISO();
  const { items } = useCalendar(today, addDays(today, 45), false);
  if (!items) return null;
  const seen = new Set(); let feasts = 0;
  const list = items.filter((x) => {
    if (!['event', 'prayer', 'meeting', 'rehearsal', 'holiday'].includes(x.kind) || x.off) return false;
    if (x.kind === 'holiday' && ++feasts > 2) return false; // leave room for the church's own plans
    const id = x.kind === 'rehearsal' ? x.kind : x.entry?.id || x.key; // a weekly meeting and the rehearsals only once
    if (seen.has(id)) return false;
    seen.add(id); return true;
  }).slice(0, 5);
  return (
    <section className="todo-card coming-up">
      <div className="todo-head"><a className="todo-eyebrow" href="#/coming"><Calendar /><span>COMING UP</span> <b aria-hidden="true">›</b></a><a href="#/calendar">Church calendar ›</a></div>
      {!list.length && <p className="todo-done">Nothing planned in the next weeks.</p>}
      {list.map((x) => <ComingLine key={x.key} x={x} today={today} />)}
    </section>
  );
}

export function ComingLine({ x, today }) {
  return (
        <a className={'cc-line k-' + x.kind} href={x.service ? '#/sunday/' + x.service.id : '#/calendar/' + (x.start < today ? today : x.start)}>
          <i className="cc-dot" /><span><b>{x.title}</b><small className="muted">{x.start <= today ? (x.end > today ? `Until ${dayLabel(x.end)}` : 'Today!') : `${dayLabel(x.start)} · ${countdown(x.start)}`}{x.time && ' · ' + x.time}</small></span>
        </a>
  );
}
