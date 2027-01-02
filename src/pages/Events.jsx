import { isOff } from '../lib/rehearsals.js';
import { RehearsalNews } from '../components/RehearsalActions.jsx';
import { useState } from 'react';
import { useRows, go } from '../lib/useData.js';
import { update, remove, insert, select, uploadFlyer, deleteFlyer, upsertAttendance } from '../lib/db.js';
import { createEvent, partFromTemplate } from '../lib/sundays.js';
import { statusOf, absenceOf, isMine } from '../lib/alerts.js';
import { longLabel, dayLabel, todayISO, parseDate, addDays } from '../lib/dates.js';
import { Plus, Share, Star } from '../components/Icons.jsx';

const LABEL = { yes: 'Coming', maybe: 'Maybe', no: 'Not coming' };
const COLOR = { yes: '#2D7A5C', maybe: '#9A6B12', no: '#A3262A' };

export function daysUntil(date) { return Math.round((parseDate(date) - parseDate(todayISO())) / 864e5); }
export function countdown(date) {
  const n = daysUntil(date);
  return n === 0 ? 'Today!' : n === 1 ? 'Tomorrow' : n > 1 ? `In ${n} days` : n === -1 ? 'Yesterday' : `${-n} days ago`;
}

// Share on WhatsApp & co: on phones the flyer picture goes along; otherwise the text opens in WhatsApp.
export async function shareEvent(ev) {
  const text = [ev.title, longLabel(ev.date) + (ev.time ? ', ' + ev.time : ''), ev.place, ev.description].filter(Boolean).join('\n');
  try {
    if (ev.flyer_url && navigator.canShare) {
      const blob = await (await fetch(ev.flyer_url)).blob();
      const file = new File([blob], (ev.title || 'flyer').replace(/[^\w-]+/g, '-') + '.jpg', { type: blob.type || 'image/jpeg' });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text, title: ev.title }); return; }
    }
    if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) { await navigator.share({ text, title: ev.title }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}

export default function EventsPage({ ctx }) {
  const { rows: sundays } = useRows('sundays');
  const [past, setPast] = useState(false);
  const [adding, setAdding] = useState(false);
  if (!sundays) return <div className="content muted">Loading…</div>;
  const today = todayISO();
  const events = sundays.filter((s) => s.kind === 'event' && (past ? s.date < today : s.date >= today)).sort((a, b) => (past ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Concerts, weddings and church events</div><h1>{past ? 'Past events' : 'Upcoming events'}</h1></div>
        <div className="row">
          <div className="seg"><button className={!past ? 'on' : ''} onClick={() => setPast(false)}>Upcoming</button><button className={past ? 'on' : ''} onClick={() => setPast(true)}>Past</button></div>
          {ctx.can('services') && <button className="btn primary" onClick={() => setAdding(true)}><Plus width={16} />Add an event</button>}
        </div>
      </header>
      <div className="content">
        {!events.length && <div className="card muted">{past ? 'No past events.' : 'No upcoming events yet.'}</div>}
        <div className="event-grid">
          {events.map((ev) => (
            <button key={ev.id} className="event-card" onClick={() => go('sunday/' + ev.id)}>
              {ev.flyer_url ? <img src={ev.flyer_url} alt={'Flyer: ' + ev.title} /> : <div className="event-noflyer"><Star width={34} height={34} /></div>}
              <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)' }}>{countdown(ev.date)}{ev.choir_sings === false ? ' · Church event' : ' · Choir sings'}</span>
                <b style={{ fontSize: 17 }}>{ev.title || 'Event'}</b>
                <span className="muted" style={{ fontSize: 14 }}>{longLabel(ev.date)}{ev.time && ' · ' + ev.time}</span>
                {ev.place && <span className="muted" style={{ fontSize: 14 }}>{ev.place}</span>}
              </div>
            </button>
          ))}
        </div>
      </div>
      {adding && <EventForm ctx={ctx} onClose={(id) => { setAdding(false); if (id) go('sunday/' + id); }} />}
    </>
  );
}

export function EventForm({ ctx, event, onClose }) {
  const [f, setF] = useState(event || { title: '', date: addDays(todayISO(), 7), time: '18:00', place: '', description: '', flyer_url: '', choir_sings: true });
  const [rehearse, setRehearse] = useState({ weeks: 0, day: 5, time: '19:00' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setErr(''); setBusy(true);
    try { setF((x) => ({ ...x, flyer_url: '' })); const url = await uploadFlyer(file); setF((x) => ({ ...x, flyer_url: url })); } catch (er) { setErr(er.message || String(er)); }
    setBusy(false);
  };
  const save = async () => {
    if (!f.title.trim() || !f.date) { setErr('Please give the event a name and a date.'); return; }
    setBusy(true);
    const data = { title: f.title.trim(), date: f.date, time: f.time, place: f.place, description: f.description, flyer_url: f.flyer_url, choir_sings: !!f.choir_sings };
    try {
      if (event) {
        // New date: move the event's rehearsals by the same number of days (only those still to come)
        if (data.date !== event.date) {
          const shift = Math.round((parseDate(data.date) - parseDate(event.date)) / 864e5);
          const linked = (await select('rehearsals', { event_id: event.id })).filter((r) => r.date >= todayISO());
          if (linked.length && window.confirm(`Move the ${linked.length} rehearsal${linked.length === 1 ? '' : 's'} for this event by ${Math.abs(shift)} day${Math.abs(shift) === 1 ? '' : 's'} ${shift > 0 ? 'later' : 'earlier'} too?`)) {
            for (const r of linked) await update('rehearsals', r.id, { date: addDays(r.date, shift) });
          }
        }
        if (event.flyer_url && event.flyer_url !== data.flyer_url) deleteFlyer(event.flyer_url);
        await update('sundays', event.id, data);
        if (data.choir_sings && event.choir_sings === false && !(await select('sunday_parts', { sunday_id: event.id })).length) {
          const template = (await select('template_parts')).sort((a, b) => a.position - b.position);
          if (template.length) await insert('sunday_parts', template.map((t) => partFromTemplate(t, event.id)));
        }
        onClose(event.id); return;
      }
      const ev = await createEvent(data);
      // Rehearsals on a weekday in the weeks before the event
      if (f.choir_sings && Number(rehearse.weeks) > 0) {
        const rows = [];
        for (let w = Number(rehearse.weeks); w >= 1; w--) {
          let d = addDays(f.date, -7 * w);
          const back = (parseDate(d).getDay() - Number(rehearse.day) + 7) % 7; d = addDays(d, (7 - back) % 7);
          if (d < f.date && d >= todayISO()) rows.push({ date: d, time: rehearse.time, place: f.place, notes: 'For ' + data.title, event_id: ev.id });
        }
        if (rows.length) await insert('rehearsals', rows);
      }
      onClose(ev.id);
    } catch (er) { setErr(er.message || String(er)); setBusy(false); }
  };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="ev-title" className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="login" style={{ maxWidth: 560, width: '100%', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 id="ev-title" style={{ margin: 0, fontSize: 20 }}>{event ? 'Edit event' : 'Add an event'}</h2>
          <button className="btn small" onClick={() => onClose()}>Close</button>
        </div>
        <label className="field">Name<input className="input" placeholder="e.g. Christmas Concert" value={f.title} onChange={set('title')} /></label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
          <label className="field">Date<input type="date" className="input" value={f.date} onChange={set('date')} /></label>
          <label className="field">Time<input type="time" className="input" value={f.time} onChange={set('time')} /></label>
        </div>
        <label className="field">Place<input className="input" placeholder="e.g. Church hall" value={f.place} onChange={set('place')} /></label>
        <label className="field">Description<textarea className="textarea" style={{ minHeight: 80 }} placeholder="What it is, dress code, who is invited…" value={f.description} onChange={set('description')} /></label>
        <div className="field">Flyer
          <div className="row">
            {f.flyer_url && <img src={f.flyer_url} alt="Flyer preview" style={{ width: 90, borderRadius: 8, border: '1px solid var(--line)' }} />}
            <label className="btn small" style={{ cursor: 'pointer' }}>{f.flyer_url ? 'Change picture' : 'Choose a picture'}<input type="file" accept="image/*" onChange={pick} style={{ display: 'none' }} aria-label="Flyer picture" /></label>
            {f.flyer_url && <button className="btn ghost small danger" onClick={() => setF({ ...f, flyer_url: '' })}>Remove</button>}
            {busy && <span className="muted" style={{ fontSize: 13 }}>Please wait…</span>}
          </div>
        </div>
        <label className="row" style={{ fontSize: 15 }}><input type="checkbox" checked={!!f.choir_sings} onChange={set('choir_sings')} style={{ width: 22, height: 22 }} />The choir sings at this event</label>
        <div className="muted" style={{ fontSize: 13, marginTop: -6 }}>{f.choir_sings ? 'It gets a programme (who sings what, songs) and shows up in attendance and the roster.' : 'Only shown as a church event with its flyer.'}</div>
        {!event && f.choir_sings && (
          <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <b style={{ fontSize: 14 }}>Rehearsals before the event</b>
            <div className="row">
              <select className="input" style={{ width: 'auto' }} value={rehearse.weeks} onChange={(e) => setRehearse({ ...rehearse, weeks: e.target.value })} aria-label="How many weeks">
                {[0, 1, 2, 3, 4, 6, 8].map((n) => <option key={n} value={n}>{n === 0 ? 'No extra rehearsals' : `${n} ${n === 1 ? 'week' : 'weeks'} before`}</option>)}
              </select>
              {Number(rehearse.weeks) > 0 && <>
                <select className="input" style={{ width: 'auto' }} value={rehearse.day} onChange={(e) => setRehearse({ ...rehearse, day: e.target.value })} aria-label="Weekday">
                  {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => <option key={d} value={i}>every {d}</option>)}
                </select>
                <input type="time" className="input" style={{ width: 'auto' }} value={rehearse.time} onChange={(e) => setRehearse({ ...rehearse, time: e.target.value })} aria-label="Rehearsal time" />
              </>}
            </div>
          </div>
        )}
        {err && <div style={{ color: 'var(--danger)', fontSize: 14 }} role="alert">{err}</div>}
        <div className="row" style={{ justifyContent: 'space-between' }}>
          {event ? <button className="btn ghost danger" onClick={async () => {
            if (!window.confirm(`Delete “${event.title}” with its programme?`)) return;
            const linked = (await select('rehearsals', { event_id: event.id })).filter((r) => r.date >= todayISO());
            if (linked.length && window.confirm(`Also delete its ${linked.length} coming rehearsal${linked.length === 1 ? '' : 's'}?\n\nOK = delete them · Cancel = keep them as normal rehearsals`)) {
              for (const r of linked) await remove('rehearsals', r.id);
            }
            if (event.flyer_url) deleteFlyer(event.flyer_url);
            await remove('sundays', event.id); onClose(); go('events');
          }}>Delete event</button> : <span />}
          <button className="btn primary" disabled={busy} onClick={save}>{event ? 'Save' : 'Create event'}</button>
        </div>
      </div>
    </div>
  );
}

// Top of an event page: flyer, details, share, rehearsals for it, who's coming.
export function EventHeader({ ctx, ev }) {
  const { rows: rehearsals } = useRows('rehearsals');
  const { rows: att } = useRows('attendance');
  const { rows: abs } = useRows('absences');
  const [editing, setEditing] = useState(false);
  const [showNames, setShowNames] = useState(false);
  const [big, setBig] = useState(false);
  const { rows: evParts } = useRows('sunday_parts', { sunday_id: ev.id });
  const today = todayISO();
  const mine = (rehearsals || []).filter((r) => r.event_id === ev.id).sort((a, b) => a.date.localeCompare(b.date));
  const active = ctx.members.filter((m) => m.active !== false);
  const st = (m, e) => (att && abs ? statusOf(m, e, att, abs) : null);
  const answer = (e, x) => {
    const turns = e.id === ev.id ? (evParts || []).filter((p) => isMine(p.singer, ctx.me)) : [];
    let note = '';
    if (x === 'no' && turns.length) {
      if (!window.confirm(`You’re scheduled for ${turns.map((p) => p.name).join(' and ')} at this event. Please tell the choir leader and ask someone to take over in the Roster.\n\nSave “Not coming” anyway?`)) return;
      note = 'Scheduled for ' + turns.map((p) => p.name).join(', ') + ': needs someone to take over';
    }
    upsertAttendance({ member_id: ctx.me.id, event_id: e.id, status: x, note });
  };
  const answerRow = (e) => {
    const my = ctx.me ? st(ctx.me, e) : null;
    const away = ctx.me && abs && absenceOf(ctx.me, e.date, abs);
    const count = (x) => active.filter((m) => st(m, e) === x).length;
    return (
      <div className="row" style={{ justifyContent: 'space-between', fontSize: 14 }}>
        <span><b style={{ color: COLOR.yes }}>{count('yes')}</b> coming · <b style={{ color: COLOR.maybe }}>{count('maybe')}</b> maybe · <b style={{ color: COLOR.no }}>{count('no')}</b> not</span>
        {ctx.me && e.date >= today && (away
          ? <span style={{ color: COLOR.no }}>You’re away</span>
          : <span className="row" style={{ gap: 4 }}>{['yes', 'maybe', 'no'].map((x) => <button key={x} className="btn small" aria-pressed={my === x} onClick={() => answer(e, x)} style={my === x ? { background: COLOR[x], borderColor: COLOR[x], color: '#fff' } : null}>{LABEL[x]}</button>)}</span>)}
      </div>
    );
  };
  return (
    <div className="event-head">
      <div className="event-flyer">{ev.flyer_url ? <button className="flyer-btn" onClick={() => setBig(true)} aria-label="Show the flyer big"><img src={ev.flyer_url} alt={'Flyer: ' + ev.title} /></button> : <div className="event-noflyer" style={{ height: 220 }}><Star width={40} height={40} /></div>}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>{countdown(ev.date)}</span>
          <b style={{ fontSize: 18 }}>{longLabel(ev.date)}{ev.time && ' · ' + ev.time}</b>
          {ev.place && <span>{ev.place}</span>}
          {ev.description && <p style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap', fontSize: 15 }}>{ev.description}</p>}
          <div className="row" style={{ marginTop: 6 }}>
            <button className="btn primary small" onClick={() => shareEvent(ev)}><Share width={16} />Share (WhatsApp…)</button>
            {ev.flyer_url && <a className="btn small" href={ev.flyer_url} download={(ev.title || 'flyer') + '.jpg'}>Download flyer</a>}
            {ctx.can('services') && <button className="btn small" onClick={() => setEditing(true)}>Edit event</button>}
          </div>
        </div>
        {ev.choir_sings !== false && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <b>Rehearsals for this event</b>
            {!mine.length && <span className="muted" style={{ fontSize: 14 }}>No rehearsals linked yet.{ctx.can('rehearsals') && ' Plan them in Roster › Rehearsals & attendance and choose this event.'}</span>}
            {mine.map((r) => (
              <div key={r.id} style={{ borderTop: '1px solid var(--line2)', paddingTop: 8, opacity: r.date < today ? 0.6 : 1 }}>
                <div style={{ fontWeight: 600, fontSize: 15 }}>{dayLabel(r.date)}{r.time && ' · ' + r.time}{r.place && <span className="muted" style={{ fontWeight: 400 }}> · {r.place}</span>}</div>
                <RehearsalNews r={r} />
                {!isOff(r) && answerRow({ ...r, kind: 'rehearsal' })}
              </div>
            ))}
            <div style={{ borderTop: '1px solid var(--line2)', paddingTop: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--accent)' }}>On the day</div>
              {answerRow(ev)}
              <button className="btn ghost small" style={{ marginTop: 4 }} onClick={() => setShowNames(!showNames)}>{showNames ? 'Hide names' : 'Show who’s coming'}</button>
              {showNames && att && abs && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, fontSize: 14, marginTop: 6 }}>
                  {['yes', 'maybe', 'no'].map((x) => <div key={x}><b style={{ color: COLOR[x] }}>{LABEL[x]}</b>{active.filter((m) => st(m, ev) === x).map((m) => <div key={m.id}>{m.name}</div>)}</div>)}
                  <div><b className="muted">No answer</b>{active.filter((m) => !st(m, ev)).map((m) => <div key={m.id}>{m.name}</div>)}</div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      {editing && <EventForm ctx={ctx} event={ev} onClose={() => setEditing(false)} />}
      {big && <div role="dialog" aria-modal="true" aria-label="Flyer" className="overlay" onClick={() => setBig(false)} style={{ cursor: 'zoom-out' }}><img src={ev.flyer_url} alt={'Flyer: ' + ev.title} style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 12 }} /></div>}
    </div>
  );
}
