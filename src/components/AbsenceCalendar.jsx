import { useState } from 'react';
import { insert, remove } from '../lib/db.js';
import { isMine } from '../lib/alerts.js';
import { parseDate, todayISO, dayLabel, monthName } from '../lib/dates.js';

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export function shiftMonth(key, n) { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; }
// Shows the year when the absence crosses into a new year or isn't this year.
export const rangeLabel = (a) => {
  const y1 = a.start_date.slice(0, 4), y2 = a.end_date.slice(0, 4), now = todayISO().slice(0, 4);
  const withYear = y1 !== y2 || y1 !== now;
  const lbl = (d) => dayLabel(d) + (withYear ? ' ' + d.slice(0, 4) : '');
  return a.start_date === a.end_date ? lbl(a.start_date) : `${lbl(a.start_date)} – ${lbl(a.end_date)}`;
};
export const dayCount = (a) => Math.round((parseDate(a.end_date) - parseDate(a.start_date)) / 864e5) + 1;

// Pop-up calendar: tap the first and the last day you're away, then save.
export default function AbsenceCalendar({ ctx, absences, events, parts, startMonth, onClose }) {
  const canOthers = ctx.can('rehearsals');
  const people = ctx.members.filter((m) => m.active !== false).sort((a, b) => a.name.localeCompare(b.name));
  const [who, setWho] = useState(ctx.me?.id || (canOthers ? people[0]?.id : ''));
  const member = ctx.members.find((m) => m.id === who);
  const [month, setMonth] = useState(startMonth || todayISO().slice(0, 7));
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(null);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(null);
  const today = todayISO();
  const mine = absences.filter((a) => a.member_id === who).sort((a, b) => a.start_date.localeCompare(b.start_date));
  const upcoming = mine.filter((a) => a.end_date >= today);

  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const days = new Date(y, m, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => iso(y, m, i + 1))];
  const evOn = (d) => events.filter((e) => e.date === d);
  const awayOn = (d) => mine.some((a) => a.start_date <= d && a.end_date >= d);
  const lo = start; const hi = end || start;
  const tap = (d) => {
    setSaved(null);
    if (!start || end) { setStart(d); setEnd(null); }
    else if (d < start) { setStart(d); }
    else setEnd(d);
  };
  const clashesIn = (a, b) => parts.filter((p) => member && isMine(p.singer, member) && p.date >= a && p.date <= b);
  const save = async () => {
    if (!member || !start) return;
    const row = { member_id: member.id, start_date: start, end_date: end || start, note: note.trim() };
    await insert('absences', row);
    setSaved({ ...row, clashes: clashesIn(row.start_date, row.end_date) });
    setStart(null); setEnd(null); setNote('');
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="abs-title" className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="login cal-dialog">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 id="abs-title" style={{ margin: 0, fontSize: 20 }}>{member && member.id !== ctx.me?.id ? `Days ${member.name} is away` : "Days I’m away"}</h2>
          <button className="btn small" onClick={onClose}>Close</button>
        </div>
        {canOthers && (
          <label className="field">For
            <select className="input" value={who} onChange={(e) => { setWho(e.target.value); setSaved(null); }}>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.id === ctx.me?.id ? ' (me)' : ''}</option>)}
            </select>
          </label>
        )}
        <div className="muted" style={{ fontSize: 14 }}>Tap the first day, then the last day. You can go to the next months with the arrows.</div>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <button className="btn small" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
          <b>{monthName(month)}</b>
          <button className="btn small" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
        </div>
        <div className="cal">
          {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <div key={d} className="cal-head">{d}</div>)}
          {cells.map((d, i) => {
            if (!d) return <div key={'x' + i} />;
            const sel = lo && d >= lo && d <= hi;
            const ev = evOn(d);
            const cls = ['cal-day', sel && 'sel', (d === lo || d === hi) && sel && 'edge', !sel && awayOn(d) && 'away', d === today && 'today', d < today && 'past'].filter(Boolean).join(' ');
            return (
              <button key={d} className={cls} disabled={d < today} onClick={() => tap(d)} aria-pressed={!!sel} aria-label={dayLabel(d) + (awayOn(d) ? ', away' : '') + (ev.length ? ', ' + ev.map((e) => e.kind === 'sunday' ? 'service' : 'rehearsal').join(' and ') : '')}>
                {Number(d.slice(8))}
                {!!ev.length && <span className="cal-dots">{ev.map((e) => <i key={e.id} style={{ background: e.kind === 'sunday' ? 'var(--accent)' : 'var(--blue)' }} />)}</span>}
              </button>
            );
          })}
        </div>
        <div className="row muted" style={{ fontSize: 12, gap: 12 }}>
          <span><i className="dot" style={{ background: 'var(--accent)' }} /> service</span>
          <span><i className="dot" style={{ background: 'var(--blue)' }} /> rehearsal</span>
          <span><i className="dot" style={{ background: 'var(--danger-soft)' }} /> already away</span>
        </div>
        {start && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12 }}>
            <b>{rangeLabel({ start_date: lo, end_date: hi })}{!end && <span className="muted" style={{ fontWeight: 400 }}> · tap the last day, or save just this day</span>}</b>
            <input className="input" placeholder="Reason (optional), e.g. holiday, travelling" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Reason" />
            {!!clashesIn(lo, hi).length && <div style={{ fontSize: 14, color: 'var(--danger)' }}>You’re scheduled to minister on {clashesIn(lo, hi).map((p) => `${dayLabel(p.date)} (${p.name})`).join(', ')}.</div>}
            <div className="row"><button className="btn primary" onClick={save}>Save absence</button><button className="btn ghost" onClick={() => { setStart(null); setEnd(null); }}>Clear</button></div>
          </div>
        )}
        {saved && (
          <div role="status" style={{ fontSize: 14 }}>
            Saved: away {rangeLabel(saved)}. You’ll show as “Not coming” for everything in that time.
            {!!saved.clashes.length && <div style={{ color: 'var(--danger)', marginTop: 4 }}>Please tell the choir leader and ask someone to take over {saved.clashes.map((p) => `${p.name} on ${dayLabel(p.date)}`).join(', ')} (in the Roster).</div>}
          </div>
        )}
        {!!upcoming.length && (
          <div>
            <b style={{ fontSize: 14 }}>{member?.id === ctx.me?.id ? 'My planned absences' : `${member?.name}’s planned absences`}</b>
            {upcoming.map((a) => (
              <div key={a.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--line2)', fontSize: 14 }}>
                <span>{rangeLabel(a)}{a.note && <span className="muted"> · {a.note}</span>}</span>
                <button className="btn ghost small danger" onClick={() => remove('absences', a.id)}>Remove</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
