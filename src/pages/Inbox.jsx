import { useState } from 'react';
import { useRows } from '../lib/useData.js';
import { insert, remove } from '../lib/db.js';
import { useInbox, markRead, canWriteInbox, nextMonday } from '../lib/inbox.js';
import { ROLE_NAMES, ALL_ROLES } from '../lib/perms.js';
import SwapHistory from '../components/SwapHistory.jsx';
import { go } from '../lib/useData.js';

const when = (iso) => new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function Inbox({ ctx, sub }) {
  const swaps = sub === 'swaps';
  const box = useInbox(ctx);
  const [open, setOpen] = useState(null);
  const [writing, setWriting] = useState(false);
  const writer = canWriteInbox(ctx);
  const tabs = (
    <div className="seg" role="group" aria-label="Inbox">
      <button className={swaps ? '' : 'on'} aria-pressed={!swaps} onClick={() => go('inbox')}>Messages</button>
      <button className={swaps ? 'on' : ''} aria-pressed={swaps} onClick={() => go('inbox/swaps')}>Swaps</button>
    </div>
  );
  if (swaps) return <><div className="topbar"><h1>Inbox</h1>{tabs}</div><div className="content inbox"><SwapHistory ctx={ctx} /></div></>;
  if (!box) return <div className="content muted">Loading…</div>;
  const toggle = (m) => { setOpen(open === m.id ? null : m.id); if (!box.isRead(m)) markRead(ctx, m); };
  return (
    <>
      <div className="topbar"><h1>Inbox</h1>{tabs}{writer && !writing && <button className="btn primary" onClick={() => setWriting(true)}>Write a message</button>}</div>
      <div className="content inbox">
        {writer && writing && <Compose ctx={ctx} onDone={() => setWriting(false)} />}
        {writer && !!box.planned.length && (
          <section className="card">
            <b>Planned</b>
            {box.planned.map((m) => (
              <div key={m.id} className="inbox-planned">
                <span><span className={'inbox-kind ' + m.kind}>{m.kind === 'encourage' ? 'Encouragement' : 'Message'}</span> {when(m.send_at)}<br /><small>{m.title || m.body.slice(0, 80)}</small></span>
                <button className="btn small ghost danger" onClick={() => confirm('Delete this planned message?') && remove('inbox_messages', m.id)}>Delete</button>
              </div>
            ))}
          </section>
        )}
        {!box.messages.length && <p className="muted">No messages yet.</p>}
        {box.messages.map((m) => {
          const unread = !box.isRead(m);
          return (
            <article key={m.id} className={'inbox-msg' + (unread ? ' unread' : '') + (m.kind === 'encourage' ? ' encourage' : '')}>
              <button className="inbox-head" onClick={() => toggle(m)} aria-expanded={open === m.id}>
                {unread && <i className="inbox-dot" aria-label="New" />}
                <span><b>{m.title || (m.kind === 'encourage' ? 'A word for your week' : 'Message')}</b><small>{m.author_name || 'Admin'} · {when(m.send_at)}</small></span>
              </button>
              {(open === m.id || unread) && <div className="inbox-body">{m.body}</div>}
              {open === m.id && writer && <ReadBy m={m} />}
              {open === m.id && writer && <button className="btn small ghost danger" onClick={() => confirm('Delete this message for everyone?') && remove('inbox_messages', m.id)}>Delete</button>}
            </article>
          );
        })}
      </div>
    </>
  );
}

function ReadBy({ m }) {
  const { rows } = useRows('inbox_reads', { message_id: m.id });
  if (!rows) return null;
  return <small className="muted">Read by {rows.length}{rows.length ? ': ' + rows.map((r) => r.name).join(', ') : ''}</small>;
}

function Compose({ ctx, onDone }) {
  const [kind, setKind] = useState('encourage');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [roles, setRoles] = useState([]);
  const [later, setLater] = useState(true);
  const [date, setDate] = useState(nextMonday('07:00'));
  const [time, setTime] = useState('07:00');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (busy) return; // a double tap must not send it twice
    setBusy(true);
    const at = later ? new Date(`${date}T${time}:00`) : new Date();
    try {
      await insert('inbox_messages', { kind, title: title.trim(), body: body.trim(), roles, send_at: at.toISOString(), author_name: ctx.myName });
      setMsg(later ? `Planned for ${when(at.toISOString())}.` : 'Sent.'); setTitle(''); setBody('');
      setTimeout(onDone, 1200);
    } catch (e) { setMsg(e.message); setBusy(false); }
  };
  return (
    <section className="card inbox-compose">
      <div className="seg" role="tablist">
        <button className={kind === 'encourage' ? 'on' : ''} onClick={() => { setKind('encourage'); setLater(true); }}>Monday encouragement</button>
        <button className={kind === 'message' ? 'on' : ''} onClick={() => { setKind('message'); setLater(false); }}>Message</button>
      </div>
      <input className="input" placeholder={kind === 'encourage' ? 'Title, e.g. “Be strong and courageous”' : 'Title (optional)'} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
      <textarea className="input" rows={5} placeholder={kind === 'encourage' ? 'Your encouraging word for the week (a Bible verse, a thought, a prayer)…' : 'Your message…'} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Message" />
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span className="muted">To:</span>
        <button type="button" className={'chip' + (!roles.length ? ' on' : '')} onClick={() => setRoles([])}>Everyone</button>
        {ALL_ROLES.map((r) => { const on = roles.includes(r); return <button key={r} type="button" className={'chip' + (on ? ' on' : '')} onClick={() => setRoles(on ? roles.filter((x) => x !== r) : [...roles, r])}>{ROLE_NAMES[r]}</button>; })}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <label className="row" style={{ gap: 6 }}><input type="radio" checked={!later} onChange={() => setLater(false)} /> Send now</label>
        <label className="row" style={{ gap: 6 }}><input type="radio" checked={later} onChange={() => setLater(true)} /> Send on</label>
        {later && <><input className="input" type="date" style={{ width: 'auto' }} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" /><input className="input" type="time" style={{ width: 'auto' }} value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time" /></>}
      </div>
      <small className="muted">People get it as a phone notification, as a pop-up when they open the app, and it stays in their Inbox. You can plan several Mondays ahead.</small>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn primary" disabled={busy || !body.trim()} onClick={send}>{later ? 'Plan it' : 'Send'}</button>
        <button className="btn ghost" onClick={onDone}>Cancel</button>
        {msg && <span role="status">{msg}</span>}
      </div>
    </section>
  );
}
