import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useRows } from '../lib/useData.js';
import { addDays, dayLabel, longLabel, todayISO } from '../lib/dates.js';
import { changeRehearsal, isOff } from '../lib/rehearsals.js';

// Cancel / Postpone for the admin and leaders with the rehearsal right. Everyone invited gets a message in the Inbox.
export default function RehearsalActions({ ctx, r }) {
  const [ask, setAsk] = useState(null);
  if (!ctx.can('rehearsals') || r.date < todayISO()) return null;
  return (
    <span className="row" style={{ gap: 6 }}>
      {isOff(r)
        ? <button className="btn small" onClick={() => setAsk('restore')}>Bring it back</button>
        : <button className="btn small danger" onClick={() => setAsk('cancel')}>Cancel rehearsal</button>}
      <button className="btn small" onClick={() => setAsk('postpone')}>Postpone</button>
      {ask && createPortal(<Ask ctx={ctx} r={r} action={ask} onClose={() => setAsk(null)} />, document.body)}
    </span>
  );
}

const TITLE = { cancel: 'Cancel this rehearsal?', postpone: 'Postpone this rehearsal', restore: 'Bring this rehearsal back?' };
const GO = { cancel: 'Yes, cancel it', postpone: 'Postpone it', restore: 'Yes, bring it back' };
function Ask({ ctx, r, action, onClose }) {
  const { rows } = useRows('rehearsals');
  const [f, setF] = useState({ date: addDays(r.date, 1), time: r.time || '', place: r.place || '', reason: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => { setErr(''); setF({ ...f, [k]: e.target.value }); };
  const other = action === 'postpone' && (rows || []).find((x) => x.id !== r.id && x.date === f.date && !isOff(x));
  const save = async (e) => {
    e.preventDefault();
    if (busy) return; // a double tap must not send two messages
    if (action === 'postpone' && f.date === r.date && f.time === (r.time || '')) { setErr('Please choose a new day or a new time.'); return; }
    setBusy(true); setErr('');
    try { await changeRehearsal(ctx, r, action, { ...f, place: f.place.trim(), reason: f.reason.trim() }); onClose(); }
    catch (x) { setErr(x.message || String(x)); setBusy(false); }
  };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="reh-ask" className="overlay">
      <form className="login" style={{ maxWidth: 460 }} onSubmit={save}>
        <h2 id="reh-ask" style={{ margin: 0, fontSize: 20 }}>{TITLE[action]}</h2>
        <b>{longLabel(r.date)}{r.time && ' · ' + r.time}</b>
        {action === 'postpone' && <>
          <div className="cc-two">
            <label className="field">New day<input type="date" className="input" required min={todayISO()} value={f.date} onChange={set('date')} /></label>
            <label className="field">Time<input type="time" className="input" required value={f.time} onChange={set('time')} /></label>
          </div>
          <label className="field">Place<input className="input" value={f.place} onChange={set('place')} placeholder="e.g. Church hall" /></label>
          {other && <div style={{ fontSize: 14, color: 'var(--danger)' }}><span>There is already a rehearsal on this day:</span> {dayLabel(other.date)} {other.time}</div>}
        </>}
        {action !== 'restore' && <label className="field">Reason (optional)<input className="input" value={f.reason} onChange={set('reason')} placeholder="e.g. The church hall is not free" /></label>}
        <div className="muted" style={{ fontSize: 14 }}>Choir, band and media get a message in their Inbox and on their phone.</div>
        {action === 'postpone' && <div className="muted" style={{ fontSize: 14 }}>Everyone is asked again if they are coming.</div>}
        {err && <div role="alert" style={{ color: 'var(--danger)' }}>{err}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Close</button>
          <button className="btn primary" disabled={busy}>{GO[action]}</button>
        </div>
      </form>
    </div>
  );
}

// Small line under the date: cancelled or moved.
export function RehearsalNews({ r }) {
  if (r.kind === 'sunday') return null;
  return <>
    {isOff(r) && <div style={{ color: 'var(--danger)', fontWeight: 700, fontSize: 14 }}><span>Cancelled</span>{r.reason && <span style={{ fontWeight: 400 }}> · {r.reason}</span>}</div>}
    {!isOff(r) && r.moved_from && <div style={{ color: 'var(--blue)', fontSize: 14 }}><span>Postponed, it was planned for</span> {dayLabel(r.moved_from)}{r.reason && ' · ' + r.reason}</div>}
  </>;
}
