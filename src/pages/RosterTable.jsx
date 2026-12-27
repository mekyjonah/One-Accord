import { rosterScope } from '../lib/sundays.js';
import { NameBox } from '../components/NamePicker.jsx';
import { Fragment, useState } from 'react';
import { useRows, useYear, useLocal } from '../lib/useData.js';
import { dayLabel, todayISO, MONTH_COLORS } from '../lib/dates.js';
import { createService } from '../lib/sundays.js';
import { Plus } from '../components/Icons.jsx';

const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
import { fold } from '../lib/sheet.js';

const isMine = (singer, me) => !!me && fold(singer).split(/\s*(?:,|&|\/|\band\b)\s*/).some((n) => n && n === fold(me.name));

export default function RosterTable({ ctx, tabs }) {
  const today = todayISO();
  const [year, setYear] = useYear();
  const [month, setMonth] = useState(0); // 0 = the whole year
  const [newDate, setNewDate] = useState(today);
  const [newLabel, setNewLabel] = useState('');
  const { rows: sundays } = useRows('sundays');
  const key = month ? `${year}-${String(month).padStart(2, '0')}` : `${year}-`;
  const sorted = (sundays || []).filter((s) => s.kind !== 'event' || s.choir_sings !== false).sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = sorted.filter((s) => s.date.startsWith(key));
  const nextOnes = sorted.filter((s) => s.date >= today).slice(0, 12);
  const ids = [...new Set([...upcoming, ...nextOnes].map((s) => s.id))];
  const { rows: allParts } = useRows('sunday_parts', { sunday_id: ids.length ? ids : ['__none__'] }, ['sunday_parts', 'sundays']);
  const [full, setFull] = useLocal('choir-roster-full', true);
  const scope = rosterScope(ctx, full);
  const parts = allParts?.filter(scope.keep);
  if (!sundays || !parts) return <div className="content muted">Loading…</div>;
  const hasMonth = (m) => sorted.some((s) => s.date.startsWith(`${year}-${String(m).padStart(2, '0')}`));
  const names = [...new Set(parts.slice().sort((a, b) => a.position - b.position).map((p) => p.name))];
  const cell = (sid, name) => parts.find((p) => p.sunday_id === sid && p.name === name);
  const dayParts = (sid) => allParts.filter((p) => p.sunday_id === sid);
  const myTurns = nextOnes.flatMap((s) => parts.filter((p) => p.sunday_id === s.id && isMine(p.singer, ctx.me)).map((p) => ({ s, p }))).slice(0, 1);

  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Who serves when</div><h1>Roster</h1></div>
        <div className="row" style={{ gap: 6 }}>
          {tabs}
          <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
            <button className="btn icon-btn" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>
            <b style={{ fontSize: 16, minWidth: 48, textAlign: 'center' }}>{year}</b>
            <button className="btn icon-btn" aria-label="Next year" onClick={() => setYear(year + 1)}>›</button>
          </span>
        </div>
      </header>
      <nav aria-label="Months" className="monthbar">
        <button onClick={() => setMonth(0)} aria-pressed={!month} className="btn small" style={!month ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--on-accent)' } : null}>Whole year</button>
        {MONTHS.map((m, i) => {
          const on = month === i + 1;
          return (
            <button key={m} onClick={() => setMonth(i + 1)} aria-pressed={on} className="btn small" style={on ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--on-accent)' } : { color: hasMonth(i + 1) ? 'var(--ink)' : 'var(--faint)' }}>
              <span className="pip" style={{ background: MONTH_COLORS[i], width: 8, height: 8 }} />{m}
            </button>
          );
        })}
      </nav>
      <div className="content" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {scope.canToggle && (
          <div className="seg" role="group" aria-label="Roster view" style={{ alignSelf: 'flex-start' }}>
            <button className={!full ? 'on' : ''} aria-pressed={!full} onClick={() => setFull(false)}>My part</button>
            <button className={full ? 'on' : ''} aria-pressed={full} onClick={() => setFull(true)}>Full roster</button>
          </div>
        )}
        {ctx.me && (
          <div className="card">
            <b>Your next turn, {ctx.me.name}</b>
            {!myTurns.length && <div className="muted" style={{ fontSize: 14, marginTop: 6 }}>You’re not leading any songs in the coming services.</div>}
            <div className="row" style={{ marginTop: 10 }}>
              {myTurns.map(({ s, p }) => (
                <a key={p.id} href={'#/sunday/' + s.id} className="btn small" style={{ borderColor: p.color, color: p.color }}>{dayLabel(s.date)} · {p.name}</a>
              ))}
            </div>
          </div>
        )}
        {!upcoming.length && <div className="card muted">No services planned {month ? 'in this month' : 'in ' + year} yet.</div>}
        {!!upcoming.length && <button className="btn small no-print" style={{ alignSelf: 'flex-start' }} onClick={() => window.print()}>Print this table</button>}
        {!!upcoming.length && (
          <div className="card rtable-wrap" style={{ padding: 0 }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 14 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: '14px 16px', borderBottom: '1px solid var(--line)', position: 'sticky', left: 0, top: 0, zIndex: 3, background: 'var(--card)' }}>Day</th>
                  {names.map((n) => {
                    const c = parts.find((p) => p.name === n)?.color;
                    return <th key={n} style={{ textAlign: 'left', padding: '14px 12px', borderBottom: '1px solid var(--line)', color: c, whiteSpace: 'nowrap', fontWeight: 700, position: 'sticky', top: 0, zIndex: 2, background: 'var(--card)' }}>{n.replace(/ songs$/i, '')}</th>;
                  })}
                </tr>
              </thead>
              <tbody>
                {upcoming.map((s, i) => (
                  <Fragment key={s.id}>
                  {!month && s.date.slice(5, 7) !== upcoming[i - 1]?.date.slice(5, 7) && (
                    <tr className="month-row"><td colSpan={names.length + 1} style={{ padding: '12px 16px 6px', fontWeight: 700, fontSize: 13, letterSpacing: '.06em', textTransform: 'uppercase', color: MONTH_COLORS[Number(s.date.slice(5, 7)) - 1], borderBottom: '1px solid var(--line)', background: 'var(--zebra)' }}>{FULL_MONTHS[Number(s.date.slice(5, 7)) - 1]}</td></tr>
                  )}
                  <tr>
                    <td style={{ padding: '10px 16px', borderBottom: '1px solid var(--line2)', whiteSpace: 'nowrap', position: 'sticky', left: 0, zIndex: 1, background: 'var(--card)' }}><a href={'#/sunday/' + s.id} style={{ fontWeight: 600, textDecoration: 'none' }}>{dayLabel(s.date)}</a>{s.subtitle && <div className="sub">{s.subtitle}</div>}</td>
                    {names.map((n) => {
                      const p = cell(s.id, n);
                      // Not on this day yet (e.g. Thanksgiving on a second Sunday): whoever may change the parts can still add a name.
                      if (!p) {
                        const like = parts.find((x) => x.name === n);
                        return (
                          <td key={n} style={{ padding: '6px 8px', borderBottom: '1px solid var(--line2)' }}>
                            {ctx.can('roster') && ctx.can('parts') && <NameBox part={{ name: n, color: like.color, position: like.position, kind: like.kind, singer: '' }} service={s} dayParts={dayParts(s.id)} members={ctx.members} />}
                          </td>
                        );
                      }
                      const mine = isMine(p.singer, ctx.me);
                      return (
                        <td key={n} style={{ padding: '6px 8px', borderBottom: '1px solid var(--line2)', minWidth: 130, background: mine ? 'var(--accent-soft)' : undefined }}>
                          {ctx.can('roster')
                            ? <NameBox part={p} service={s} dayParts={dayParts(s.id)} members={ctx.members} />
                            : <span style={{ fontWeight: mine ? 700 : 400, color: p.singer ? 'var(--ink)' : 'var(--faint)' }}>{p.singer || '—'}</span>}
                        </td>
                      );
                    })}
                  </tr>
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {ctx.can('services') && (
          <div className="card row no-print">
            <b style={{ fontSize: 14 }}>Add a service day</b>
            <input type="date" className="input" style={{ width: 180 }} value={newDate} onChange={(e) => setNewDate(e.target.value)} aria-label="Date" />
            <input className="input" style={{ width: 220 }} placeholder="Name, e.g. Good Friday" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} aria-label="Name of the service" />
            <button className="btn primary small" onClick={async () => { if (sorted.some((s) => s.date === newDate)) return; await createService(newDate, newLabel); setNewLabel(''); setYear(Number(newDate.slice(0, 4))); setMonth(Number(newDate.slice(5, 7))); }}><Plus width={16} />Add</button>
            <span className="muted" style={{ fontSize: 13 }}>Any day of the week. It also gets its own song list page.</span>
          </div>
        )}
        {ctx.can('roster') && <div className="muted no-print" style={{ fontSize: 13 }}>Tap a name to change it, or “Add name” where nobody is planned.</div>}
      </div>
    </>
  );
}
