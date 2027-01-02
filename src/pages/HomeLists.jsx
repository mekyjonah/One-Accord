import { useRows } from '../lib/useData.js';
import { addDays, dayLabel, monthKey, monthName, todayISO } from '../lib/dates.js';
import { defaultSunday } from '../lib/sundays.js';
import { useCalendar } from '../lib/calendar.js';
import TodoCard from '../components/TodoCard.jsx';
import SongOfWeek, { linkKind, weekOf } from '../components/SongOfWeek.jsx';
import { ComingLine } from '../components/ComingUp.jsx';

// The full lists behind the Home headings "To do", "Coming up" and "Song of the week".
const Page = ({ small, title, children }) => (
  <>
    <header className="topbar"><div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>{small}</div><h1>{title}</h1></div></header>
    <div className="content home-list">{children}</div>
  </>
);

export const TodoPage = ({ ctx }) => <Page small="Everything waiting for you" title="To do"><TodoCard ctx={ctx} /></Page>;

// The next twelve months; a weekly or monthly meeting is listed once, with its next date.
export function ComingPage() {
  const today = todayISO();
  const { items } = useCalendar(today, addDays(today, 365), false);
  const seen = new Set();
  const list = (items || []).filter((x) => {
    const id = x.kind === 'rehearsal' ? x.kind : x.entry?.id || x.key;
    if (!['event', 'prayer', 'meeting', 'rehearsal', 'holiday'].includes(x.kind) || x.off || seen.has(id)) return false;
    seen.add(id); return true;
  });
  const months = [...new Set(list.map((x) => monthKey(x.start < today ? today : x.start)))];
  return (
    <Page small="The next twelve months" title="Coming up">
      {!items && <p className="muted">Loading…</p>}
      {items && !list.length && <p className="muted">Nothing planned yet.</p>}
      {months.map((m) => (
        <section key={m} className="todo-card coming-up">
          <h2 className="home-h">{monthName(m)}</h2>
          {list.filter((x) => monthKey(x.start < today ? today : x.start) === m).map((x) => <ComingLine key={x.key} x={x} today={today} />)}
        </section>
      ))}
      <a className="btn" href="#/calendar" style={{ alignSelf: 'flex-start' }}>Church calendar ›</a>
    </Page>
  );
}

export function SongWeekPage({ ctx }) {
  const { rows: songs } = useRows('songs');
  const { rows: sundays } = useRows('sundays');
  const { rows } = useRows('song_week');
  const week = weekOf(defaultSunday(sundays)?.date || todayISO());
  const byId = Object.fromEntries((songs || []).map((s) => [s.id, s]));
  const list = (rows || []).filter((r) => r.status === 'approved' && r.week !== week && byId[r.song_id]).sort((a, b) => b.week.localeCompare(a.week));
  return (
    <Page small="One song for the whole choir" title="Song of the week">
      {sundays && <SongOfWeek ctx={ctx} songs={songs} refDate={week} full />}
      <section className="todo-card">
        <h2 className="home-h">All songs of the week</h2>
        {rows && !list.length && <p className="muted">No other weeks yet. Every song of the week will stay here.</p>}
        {list.map((r) => (
          <div key={r.id} className="sow-row">
            <a href={'#/library/' + r.song_id}><b data-no-translate="">{byId[r.song_id].title}</b><small className="muted"><span>Week of</span> {dayLabel(r.week)} {r.week.slice(0, 4)}{r.author_name && <> · <span data-no-translate="">{r.author_name}</span></>}</small></a>
            {r.link && <a className="btn small" href={r.link} target="_blank" rel="noopener noreferrer">▶ {linkKind(r.link)}</a>}
          </div>
        ))}
      </section>
    </Page>
  );
}
