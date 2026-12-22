import { useEffect, useState } from 'react';
import { useRows } from '../lib/useData.js';
import { insert, update, select, DEMO } from '../lib/db.js';
import { mergeRules, PLACEHOLDERS, DAYS } from '../lib/notifyRules.js';
import { ROLE_NAMES, ALL_ROLES } from '../lib/perms.js';
import NotifyCard from '../components/NotifyCard.jsx';

// Admin › Notifications: which reminders go out, to whom, when, and the words.
export default function AdminNotify({ ctx }) {
  const { rows } = useRows('settings');
  const saved = rows?.find((r) => r.id === 'notifications');
  const [rules, setRules] = useState(null);
  const [msg, setMsg] = useState('');
  const [phones, setPhones] = useState(null);
  useEffect(() => { if (rows && !rules) setRules(mergeRules(saved?.value)); }, [rows]); // eslint-disable-line
  useEffect(() => { if (!DEMO) select('push_subs').then(setPhones).catch(() => setPhones([])); }, []);
  if (!rules) return null;

  const set = (id, patch) => { setMsg(''); setRules(rules.map((r) => (r.id === id ? { ...r, ...patch, when: { ...r.when, ...(patch.when || {}) } } : r))); };
  const save = async () => {
    const value = JSON.stringify(Object.fromEntries(rules.map((r) => [r.id, { on: r.on, roles: r.roles, when: r.when, text: r.text }])));
    try { if (saved) await update('settings', 'notifications', { value }); else await insert('settings', { id: 'notifications', value }); setMsg('Saved. The next reminders follow these settings.'); }
    catch (e) { setMsg(e.message); }
  };
  const nameOf = (k) => (k === 'admin' ? 'Admin' : ctx.members.find((m) => m.id === k)?.name || 'Unknown');
  const withPhone = phones ? [...new Set(phones.map((p) => p.member_key))].map(nameOf).sort() : [];
  const without = phones ? ctx.members.filter((m) => m.active !== false && !phones.some((p) => p.member_key === m.id)).map((m) => m.name).sort() : [];

  const rule = (r) => (
    <div key={r.id} className={"notify-rule" + (r.on ? " on" : "")}>
      <label className="notify-top">
        <input type="checkbox" checked={r.on} onChange={(e) => set(r.id, { on: e.target.checked })} />
        <span><b>{r.title}</b><small>To: {r.group}</small></span>
      </label>
      {r.on && (
        <div className="notify-body">
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="muted">When:</span>
            {r.when.mode === 'weekly' && <>
              <select className="input" value={r.when.day} onChange={(e) => set(r.id, { when: { day: +e.target.value } })} aria-label="Day of the week">{DAYS.map((d, i) => <option key={d} value={i}>every {d}</option>)}</select>
              <input className="input" type="time" value={r.when.time} onChange={(e) => set(r.id, { when: { time: e.target.value } })} aria-label="Time" />
            </>}
            {r.when.mode === 'before' && <>
              <select className="input" value={r.when.days} onChange={(e) => set(r.id, { when: { days: +e.target.value } })} aria-label="Days before">
                {[0, 1, 2, 3, 4, 5, 6, 7, 10, 14].map((n) => <option key={n} value={n}>{n === 0 ? 'on the day' : `${n} day${n > 1 ? 's' : ''} before`}</option>)}
              </select>
              <span className="muted">at</span>
              <input className="input" type="time" value={r.when.time} onChange={(e) => set(r.id, { when: { time: e.target.value } })} aria-label="Time" />
            </>}
            {r.when.mode === 'daily' && <>
              <span>for services in the next</span>
              <select className="input" value={r.when.days} onChange={(e) => set(r.id, { when: { days: +e.target.value } })} aria-label="Days ahead">{[7, 14, 21, 28].map((n) => <option key={n} value={n}>{n} days</option>)}</select>
              <span className="muted">checked daily at</span>
              <input className="input" type="time" value={r.when.time} onChange={(e) => set(r.id, { when: { time: e.target.value } })} aria-label="Time" />
            </>}
            {r.when.mode === 'hours' && <>
              <select className="input" value={r.when.hours} onChange={(e) => set(r.id, { when: { hours: +e.target.value } })} aria-label="Hours before">{[1, 2, 3, 4, 6].map((n) => <option key={n} value={n}>{n} hour{n > 1 ? 's' : ''} before</option>)}</select>
            </>}
            {r.when.mode === 'instant' && <span>right away (within 10 minutes)</span>}
          </div>
          {r.roles && (
            <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="muted">Who:</span>
              {ALL_ROLES.map((x) => { const on = r.roles.includes(x); return <button key={x} type="button" className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => set(r.id, { roles: on ? r.roles.filter((y) => y !== x) : [...r.roles, x] })}>{ROLE_NAMES[x]}</button>; })}
              {!r.roles.length && <small className="muted">(nobody ticked = everyone)</small>}
            </div>
          )}
          {r.id !== 'inbox' && r.id !== 'auto_encourage' && <textarea className="input" rows={2} value={r.text} onChange={(e) => set(r.id, { text: e.target.value })} aria-label={'Message for ' + r.title} />}
          <small className="muted">{r.help}</small>
        </div>
      )}
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 760 }}>
      <NotifyCard />
      <section className="card">
        <b>Who has notifications on</b>
        {DEMO ? <p className="muted">Not available in the demo.</p> : !phones ? <p className="muted">Loading…</p> : <>
          <p>{withPhone.length ? withPhone.join(', ') : 'Nobody yet.'}</p>
          {!!without.length && <p className="muted" style={{ fontSize: 14 }}>Not yet: {without.join(', ')}. Each person opens Settings › Reminders on this phone › Turn on notifications.</p>}
        </>}
      </section>
      <section className="card notify-list">
        <b>Your reminders</b>
        {rules.filter((r) => !r.extra).map(rule)}
        <b style={{ marginTop: 12 }}>More reminders</b>
        {rules.filter((r) => r.extra).map(rule)}
        <small className="muted">Words in curly brackets are filled in by the app: {Object.entries(PLACEHOLDERS).map(([k, v]) => `{${k}} = ${v}`).join(', ')}. All times are German time.</small>
        <div className="row" style={{ gap: 8, position: 'sticky', bottom: 8 }}>
          <button className="btn primary" onClick={save}>Save reminders</button>
          {msg && <span role="status">{msg}</span>}
        </div>
      </section>
    </div>
  );
}
