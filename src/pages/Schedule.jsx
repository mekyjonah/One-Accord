import { useState } from 'react';
import { useRows, useYear } from '../lib/useData.js';
import { insert, remove, update, upsertAttendance } from '../lib/db.js';
import { statusOf, isMine, absenceOf, singers } from '../lib/alerts.js';
import AbsenceCalendar, { shiftMonth, rangeLabel, dayCount } from '../components/AbsenceCalendar.jsx';
import { dayLabel } from '../lib/dates.js';
import { longLabel, todayISO, addDays, monthName, monthKey } from '../lib/dates.js';
import { Plus } from '../components/Icons.jsx';
import { comesToRehearsal, isOff } from '../lib/rehearsals.js';
import RehearsalActions, { RehearsalNews } from '../components/RehearsalActions.jsx';

export const LABEL = { yes: 'Coming', maybe: 'Maybe', no: 'Not coming' };
export const COLOR = { yes: '#2D7A5C', maybe: '#9A6B12', no: '#A3262A' };

export default function Schedule({ ctx, tabs }) {
  const { rows: rehearsals } = useRows('rehearsals');
  const { rows: sundays } = useRows('sundays');
  const { rows: att } = useRows('attendance');
  const { rows: abs } = useRows('absences');
  const today = todayISO();
  const futureIds = (sundays || []).filter((s) => s.date >= today).map((s) => s.id);
  const { rows: parts } = useRows('sunday_parts', { sunday_id: futureIds.length ? futureIds : ['__none__'] }, ['sunday_parts', 'sundays']);
  const [tab, setTab] = useState('up');
  const [year] = useYear();
  const past = tab === 'past';
  // #/roster/attend/away (Home › My absence) opens the calendar straight away.
  const [cal, setCal] = useState(() => (/\/away$/.test(window.location.hash) ? todayISO().slice(0, 7) : null));
  const [open, setOpen] = useState(null);
  const [warn, setWarn] = useState(null);
  if (!rehearsals || !sundays || !att || !parts || !abs) return <div className="content muted">Loading…</div>;
  const events = [
    ...rehearsals.map((r) => ({ ...r, kind: 'rehearsal' })),
    ...sundays.filter((s) => s.kind !== 'event' || s.choir_sings !== false).map((s) => ({ id: s.id, date: s.date, time: s.time || '', place: s.place || '', notes: s.kind === 'event' ? '' : s.subtitle, kind: 'sunday', title: s.kind === 'event' ? s.title : '' })),
  ].filter((e) => (past ? e.date < today : e.date >= today)).sort((a, b) => (past ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  const everyone = ctx.members.filter((m) => m.active !== false);
  let lastMonth = '';
  const sundayDate = Object.fromEntries(sundays.map((s) => [s.id, s.date]));
  const datedParts = parts.map((p) => ({ ...p, date: sundayDate[p.sunday_id] }));
  const allEvents = [...rehearsals.filter((r) => !isOff(r)).map((r) => ({ ...r, kind: 'rehearsal' })), ...sundays.filter((s) => s.kind !== 'event' || s.choir_sings !== false).map((s) => ({ id: s.id, date: s.date, kind: 'sunday' }))];
  const st = (m, e) => statusOf(m, e, att, abs);
  const thisMonth = today.slice(0, 7);
  const myAway = ctx.me ? abs.filter((a) => a.member_id === ctx.me.id && a.end_date >= today).sort((a, b) => a.start_date.localeCompare(b.start_date)) : [];

  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>{ctx.me ? `Rehearsals & attendance · answering as ${ctx.me.name}` : 'Rehearsals & attendance · as admin you can answer for people under “Show who’s coming”'}</div><h1>Roster</h1></div>
        {tabs}
      </header>
      <nav aria-label="Attendance view" className="monthbar">
        <div className="seg"><button className={tab === 'up' ? 'on' : ''} onClick={() => setTab('up')}>Coming up</button><button className={past ? 'on' : ''} onClick={() => setTab('past')}>Past</button>{ctx.can('rehearsals') && <button className={tab === 'away' ? 'on' : ''} onClick={() => setTab('away')}>Who’s away</button>}</div>
      </nav>
      {tab === 'away' ? <AwayView ctx={ctx} abs={abs} parts={datedParts} events={allEvents} att={att} openCal={(mk) => setCal(mk)} /> : (
      <div className="content" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 860 }}>
        {(ctx.me || ctx.can('rehearsals')) && !past && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b>{ctx.me ? 'Away for a while?' : 'Absences'}</b>
              <button className="btn small primary" onClick={() => setCal(thisMonth)}>{ctx.me ? 'Mark days I’m away' : 'Add an absence'}</button>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <span className="muted" style={{ fontSize: 13 }}>Pick a month:</span>
              <b style={{ fontSize: 13 }}>{year}</b>
              {Array.from({ length: 12 }, (_, i) => { const mk = `${year}-${String(i + 1).padStart(2, '0')}`; return <button key={mk} className="btn small" style={mk < thisMonth ? { color: 'var(--faint)' } : null} onClick={() => setCal(mk)}>{monthName(mk).split(' ')[0].slice(0, 3)}</button>; })}
            </div>
            {myAway.map((a) => <div key={a.id} style={{ fontSize: 14, color: 'var(--danger)' }}>Away {rangeLabel(a)}{a.note && <span className="muted"> · {a.note}</span>}</div>)}
          </div>
        )}
        {ctx.me && (
          <label className="card row" style={{ fontSize: 14, cursor: 'pointer' }}>
            <input type="checkbox" checked={!!ctx.me.reliable} onChange={(ev) => update('members', ctx.me.id, { reliable: ev.target.checked })} style={{ width: 22, height: 22 }} />
            <span><b>I’m almost always there</b><br /><span className="muted">You’re counted as coming automatically. Only tap “Not coming” when you can’t make it.</span></span>
          </label>
        )}
        {ctx.can('rehearsals') && !past && <AddRehearsal events={sundays.filter((s) => s.kind === 'event' && s.choir_sings !== false && s.date >= today)} />}
        {!events.length && <div className="card muted">Nothing planned yet.</div>}
        {events.map((e) => {
          const answers = att.filter((a) => a.event_id === e.id);
          const off = isOff(e);
          const active = e.kind === 'rehearsal' ? everyone.filter(comesToRehearsal) : everyone; // rehearsals are for choir, band and media
          const asked = ctx.me && !past && !off && (e.kind === 'sunday' || comesToRehearsal(ctx.me));
          const myStatus = ctx.me ? st(ctx.me, e) : null;
          const myAbs = ctx.me && absenceOf(ctx.me, e.date, abs);
          const myAnswer = ctx.me && answers.find((a) => a.member_id === ctx.me.id);
          const count = (x) => active.filter((m) => st(m, e) === x).length;
          const unanswered = active.filter((m) => !st(m, e));
          const myParts = e.kind === 'sunday' ? parts.filter((p) => p.sunday_id === e.id && isMine(p.singer, ctx.me)) : [];
          const answer = (st) => (st === 'no' && myParts.length ? setWarn({ event: e, parts: myParts }) : upsertAttendance({ member_id: ctx.me.id, event_id: e.id, status: st, note: '' }));
          const mk = monthKey(e.date); const header = mk !== lastMonth; lastMonth = mk;
          return (
            <div key={e.id}>
              {header && <div className="row" style={{ justifyContent: 'space-between', padding: '10px 0 8px' }}><span className="eyebrow" style={{ padding: 0 }}>{monthName(mk)}</span>{!past && (ctx.me || ctx.can('rehearsals')) && <button className="btn ghost small" onClick={() => setCal(mk)}>Away in {monthName(mk).split(' ')[0]}?</button>}</div>}
              <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: e.kind === 'sunday' ? 'var(--accent)' : 'var(--blue)', marginBottom: 2 }}>{e.kind === 'sunday' ? (e.title ? '★ Event: ' + e.title : new Date(e.date + 'T12:00:00').getDay() === 0 ? 'Sunday service' : 'Service') : 'Rehearsal' + (e.event_id ? ' for ' + (sundays.find((s) => s.id === e.event_id)?.title || 'an event') : '')}</div>
                    <div style={{ fontWeight: 700, fontSize: 17, textDecoration: off ? 'line-through' : 'none' }}>{longLabel(e.date)}{e.time && ` · ${e.time}`}</div>
                    {(e.place || e.notes) && <div className="muted" style={{ fontSize: 14 }}>{[e.place, e.notes].filter(Boolean).join(' · ')}</div>}
                    <RehearsalNews r={e} />
                  </div>
                  <div className="row" style={{ gap: 14, fontSize: 14, display: off ? 'none' : undefined }}>
                    <span><b style={{ color: COLOR.yes }}>{count('yes')}</b> coming</span>
                    <span><b style={{ color: COLOR.maybe }}>{count('maybe')}</b> maybe</span>
                    <span><b style={{ color: COLOR.no }}>{count('no')}</b> not</span>
                  </div>
                </div>
                {!!myParts.length && <div style={{ fontSize: 14, color: myParts[0].color, fontWeight: 600 }}>You’re ministering: {myParts.map((p) => p.name).join(', ')}</div>}
                {asked && myAbs && <div style={{ fontSize: 14, color: 'var(--danger)' }}>You’re away ({rangeLabel(myAbs)}{myAbs.note ? ', ' + myAbs.note : ''}), so you count as not coming. <button className="btn ghost small" onClick={() => setCal(mk)}>Change</button></div>}
                {asked && !myAbs && (
                  <div className="row">
                    <span style={{ fontSize: 14 }}>Are you coming?</span>
                    {['yes', 'maybe', 'no'].map((st) => (
                      <button key={st} className="btn small" aria-pressed={myStatus === st} onClick={() => answer(st)}
                        style={myStatus === st ? { background: COLOR[st], borderColor: COLOR[st], color: '#fff' } : null}>{LABEL[st]}</button>
                    ))}
                    {ctx.me.reliable && !myAnswer && myStatus === 'yes' && <span className="muted" style={{ fontSize: 12 }}>(automatic, you’re “always there”)</span>}
                  </div>
                )}
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <button className="btn ghost small" onClick={() => setOpen(open === e.id ? null : e.id)}>{open === e.id ? 'Hide names' : 'Show who’s coming'}</button>
                  {e.kind === 'rehearsal' && <RehearsalActions ctx={ctx} r={e} />}
                  {ctx.can('rehearsals') && e.kind === 'rehearsal' && <button className="btn ghost small danger" onClick={() => window.confirm('Delete this rehearsal?') && remove('rehearsals', e.id)}>Delete</button>}
                </div>
                {open === e.id && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, fontSize: 14 }}>
                    {['yes', 'maybe', 'no'].map((st) => (
                      <div key={st}><b style={{ color: COLOR[st] }}>{LABEL[st]}</b>
                        {active.filter((m) => statusOf(m, e, att, abs) === st).map((m) => {
                          const away = absenceOf(m, e.date, abs);
                          const note = away ? 'Away' + (away.note ? ': ' + away.note : '') + ` (${rangeLabel(away)})` : answers.find((a) => a.member_id === m.id)?.note;
                          return <div key={m.id}><div className="row" style={{ gap: 6 }}>{m.name}{ctx.can('rehearsals') && <AdminSet member={m} eventId={e.id} />}</div>{note && <div className="muted" style={{ fontSize: 12 }}>{note}</div>}</div>;
                        })}
                      </div>
                    ))}
                    <div><b className="muted">No answer yet</b>{unanswered.map((m) => <div key={m.id} className="row" style={{ gap: 6 }}>{m.name}{ctx.can('rehearsals') && <AdminSet member={m} eventId={e.id} />}</div>)}</div>
                  </div>
                )}
              </section>
            </div>
          );
        })}
      </div>
      )}
      {cal && <AbsenceCalendar ctx={ctx} absences={abs} events={allEvents} parts={datedParts} startMonth={cal} onClose={() => setCal(null)} />}
      {warn && <NotComingDialog ctx={ctx} warn={warn} onClose={() => setWarn(null)} />}
    </>
  );
}

export function NotComingDialog({ ctx, warn, onClose }) {
  const [told, setTold] = useState(false);
  const [handed, setHanded] = useState(false);
  const [who, setWho] = useState('');
  const save = async () => {
    const note = [told ? 'Told the choir leader' : 'Has NOT told the choir leader yet', handed ? `Handed over to ${who || 'someone'}` : 'No replacement yet'].join(' · ');
    await upsertAttendance({ member_id: ctx.me.id, event_id: warn.event.id, status: 'no', note });
    onClose();
  };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="nc-title" style={{ position: 'fixed', inset: 0, background: 'rgba(30,20,30,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50 }}>
      <div className="login" style={{ maxWidth: 460 }}>
        <h2 id="nc-title" style={{ margin: 0, fontSize: 20 }}>You’re meant to minister</h2>
        <p style={{ margin: 0, fontSize: 15 }}>On <b>{longLabel(warn.event.date)}</b> you’re scheduled for <b>{warn.parts.map((p) => p.name).join(' and ')}</b>.</p>
        <label className="row" style={{ fontSize: 15 }}><input type="checkbox" checked={told} onChange={(e) => setTold(e.target.checked)} style={{ width: 22, height: 22 }} />I’ve told the choir leader</label>
        <label className="row" style={{ fontSize: 15 }}><input type="checkbox" checked={handed} onChange={(e) => setHanded(e.target.checked)} style={{ width: 22, height: 22 }} />I’ve given my part to someone else</label>
        {handed && <input className="input" list="member-names-dlg" placeholder="Who takes over?" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Who takes over" />}
        <datalist id="member-names-dlg">{singers(ctx.members).map((m) => <option key={m.id} value={m.name} />)}</datalist>
        {!told && <div style={{ fontSize: 14, color: 'var(--danger)' }}>Please let your choir leader know as soon as you can.</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onClose}>I’ll come after all</button>
          <button className="btn primary" onClick={save}>Save “Not coming”</button>
        </div>
      </div>
    </div>
  );
}

// Admin / leader overview: who is away, month by month, and which turns it hits.
function AwayView({ ctx, abs, parts, events, att, openCal }) {
  const today = todayISO();
  const [month, setMonth] = useState(today.slice(0, 7));
  const mStart = month + '-01'; const mEnd = month + '-31';
  const byName = (id) => ctx.members.find((m) => m.id === id);
  const list = abs.filter((a) => a.start_date <= mEnd && a.end_date >= mStart && byName(a.member_id)).sort((a, b) => a.start_date.localeCompare(b.start_date));
  const inMonth = events.filter((e) => e.date >= mStart && e.date <= mEnd).sort((a, b) => a.date.localeCompare(b.date));
  const everyone = ctx.members.filter((m) => m.active !== false);
  return (
    <div className="content" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 860 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <button className="btn small" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
          <b style={{ minWidth: 140, textAlign: 'center' }}>{monthName(month)}</b>
          <button className="btn small" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
        </div>
        <button className="btn small" onClick={() => openCal(month)}>Add an absence for someone</button>
      </div>
      <section className="card">
        <b>Who’s away in {monthName(month).split(' ')[0]}</b>
        {!list.length && <p className="muted" style={{ margin: '8px 0 0' }}>Nobody has marked an absence.</p>}
        {list.map((a, i) => {
          const m = byName(a.member_id);
          const hits = parts.filter((p) => isMine(p.singer, m) && p.date >= a.start_date && p.date <= a.end_date && p.date >= today);
          return (
            <div key={a.id} style={{ padding: '10px 8px', background: i % 2 ? 'var(--line2)' : 'transparent', borderRadius: 8 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span><b>{m.name}</b> · {rangeLabel(a)} <span className="muted">({dayCount(a)} {dayCount(a) === 1 ? 'day' : 'days'})</span></span>
                <button className="btn ghost small danger" onClick={() => window.confirm(`Remove ${m.name}’s absence?`) && remove('absences', a.id)}>Remove</button>
              </div>
              {a.note && <div className="muted" style={{ fontSize: 13 }}>{a.note}</div>}
              {hits.map((p) => <div key={p.id} style={{ fontSize: 13, color: 'var(--danger)', fontWeight: 600 }}>Scheduled for {p.name} on {dayLabel(p.date)}: needs someone to take over</div>)}
            </div>
          );
        })}
      </section>
      <section className="card">
        <b>Numbers per day</b>
        {!inMonth.length && <p className="muted" style={{ margin: '8px 0 0' }}>No services or rehearsals this month.</p>}
        {inMonth.map((e) => {
          const active = e.kind === 'rehearsal' ? everyone.filter(comesToRehearsal) : everyone;
          const away = active.filter((m) => absenceOf(m, e.date, abs));
          const coming = active.filter((m) => statusOf(m, e, att, abs) === 'yes').length;
          return (
            <div key={e.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--line2)', fontSize: 14 }}>
              <span><b style={{ color: e.kind === 'sunday' ? 'var(--accent)' : 'var(--blue)' }}>{e.kind === 'sunday' ? 'Service' : 'Rehearsal'}</b> · {dayLabel(e.date)}</span>
              <span><b style={{ color: COLOR.yes }}>{coming}</b> coming · <b style={{ color: COLOR.no }}>{away.length}</b> away{away.length ? ': ' + away.map((m) => m.name).join(', ') : ''}</span>
            </div>
          );
        })}
      </section>
    </div>
  );
}

// Admin can fill in for someone (e.g. after a phone call).
function AdminSet({ member, eventId }) {
  return (
    <select aria-label={`Set answer for ${member.name}`} value="" onChange={(e) => e.target.value && upsertAttendance({ member_id: member.id, event_id: eventId, status: e.target.value })} style={{ fontSize: 12, border: 0, background: 'transparent', color: 'var(--muted)' }}>
      <option value="">change</option><option value="yes">Coming</option><option value="maybe">Maybe</option><option value="no">Not coming</option>
    </select>
  );
}

function AddRehearsal({ events = [] }) {
  const [f, setF] = useState({ date: addDays(todayISO(), 1), time: '16:30', place: '', notes: '', weeks: 1, event_id: '' });
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const add = async () => {
    const rows = Array.from({ length: Number(f.weeks) || 1 }, (_, i) => ({ date: addDays(f.date, 7 * i), time: f.time, place: f.place, notes: f.notes, ...(f.event_id ? { event_id: f.event_id } : {}) }));
    await insert('rehearsals', rows);
    setMsg(rows.length === 1 ? 'Rehearsal added.' : `${rows.length} rehearsals added.`);
  };
  return (
    <details className="card">
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}><Plus width={16} style={{ verticalAlign: -3 }} /> Plan a rehearsal</summary>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginTop: 14 }}>
        <label className="field">Date<input type="date" className="input" value={f.date} onChange={set('date')} /></label>
        <label className="field">Time<input type="time" className="input" value={f.time} onChange={set('time')} /></label>
        <label className="field">Place<input className="input" placeholder="Church hall" value={f.place} onChange={set('place')} /></label>
        <label className="field">Repeat weekly<select className="input" value={f.weeks} onChange={set('weeks')}>{[1, 2, 4, 8, 12].map((n) => <option key={n} value={n}>{n === 1 ? 'Just once' : `${n} weeks`}</option>)}</select></label>
      </div>
      {!!events.length && <label className="field" style={{ marginTop: 10 }}>For an event?<select className="input" value={f.event_id} onChange={set('event_id')}><option value="">No, a normal rehearsal</option>{events.map((ev) => <option key={ev.id} value={ev.id}>★ {ev.title} ({longLabel(ev.date)})</option>)}</select></label>}
      <label className="field" style={{ marginTop: 10 }}>Note<input className="input" placeholder="e.g. Christmas songs, bring your folder" value={f.notes} onChange={set('notes')} /></label>
      <div className="row" style={{ marginTop: 12 }}><button className="btn primary" onClick={add}>Add</button>{msg && <span className="muted" role="status">{msg}</span>}</div>
    </details>
  );
}


