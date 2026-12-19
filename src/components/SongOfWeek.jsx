import { useState } from 'react';
import { useRows } from '../lib/useData.js';
import { insert, update, authorKey } from '../lib/db.js';
import { firstTwoLines } from '../lib/sheet.js';
import SongPicker from './SongPicker.jsx';
import { Music } from './Icons.jsx';

// Song of the week: anyone may suggest one; the admin and leaders approve. One song per week (Monday to Sunday).
export function weekOf(dateISO) {
  const d = new Date(dateISO + 'T12:00:00');
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export default function SongOfWeek({ ctx, songs, refDate }) {
  const week = weekOf(refDate);
  const { rows } = useRows('song_week', { week });
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const me = authorKey(ctx);
  const approver = ctx.admin || ctx.staff;
  const byId = Object.fromEntries((songs || []).map((s) => [s.id, s]));
  const list = (rows || []).slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
  const current = list.find((r) => r.status === 'approved' && byId[r.song_id]);
  const pending = list.filter((r) => r.status === 'pending' && byId[r.song_id]);
  const minePending = pending.filter((r) => r.author === me);
  const song = current && byId[current.song_id];

  const suggest = async (s) => {
    await insert('song_week', { week, song_id: s.id, note: note.trim(), status: approver ? 'approved' : 'pending', author: me, author_name: ctx.me?.name || 'Admin' });
    if (approver) for (const r of list.filter((x) => x.status === 'approved')) await update('song_week', r.id, { status: 'replaced' });
    setOpen(false); setNote('');
    setMsg(approver ? `“${s.title}” is now the song of the week.` : `Thank you! “${s.title}” was sent to the leaders for approval.`);
  };
  const approve = async (r) => {
    for (const x of list.filter((x) => x.status === 'approved')) await update('song_week', x.id, { status: 'replaced' });
    await update('song_week', r.id, { status: 'approved' });
  };
  return (
    <section className="sow">
      <div className="sow-head"><span className="sow-eyebrow"><Music width={14} /> SONG OF THE WEEK</span>{!open && <button className="sow-link" onClick={() => setOpen(true)}>{approver ? 'Choose a song' : 'Suggest a song'}</button>}</div>
      {song ? (
        <a className="sow-song" href={'#/library/' + song.id}>
          <b>{song.title}</b>
          <small>{firstTwoLines(song.sheet) || 'No words yet'}</small>
          {current.note && <em>“{current.note}”</em>}
          <span className="sow-by">Suggested by {current.author_name}</span>
        </a>
      ) : <p className="sow-empty">No song of the week yet. {approver ? 'Choose one for the choir.' : 'Suggest one, and a leader will pick it.'}</p>}
      {open && (
        <div className="sow-form">
          <input className="input" placeholder="Why this song? (optional)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Why this song" />
          <SongPicker songs={songs || []} onPick={suggest} />
          <button className="btn small ghost" onClick={() => setOpen(false)}>Cancel</button>
        </div>
      )}
      {msg && <p className="sow-msg" role="status">{msg}</p>}
      {!approver && minePending.map((r) => <p key={r.id} className="sow-msg">Waiting for approval: “{byId[r.song_id].title}”</p>)}
      {approver && !!pending.length && (
        <div className="sow-pending">
          <div className="sow-eyebrow">SUGGESTIONS TO APPROVE</div>
          {pending.map((r) => (
            <div key={r.id} className="sow-sug">
              <span><b>{byId[r.song_id].title}</b><small> · {r.author_name}{r.note ? ` · “${r.note}”` : ''}</small></span>
              <span className="row" style={{ gap: 6 }}>
                <button className="btn small primary" onClick={() => approve(r)}>Approve</button>
                <button className="btn small" onClick={() => update('song_week', r.id, { status: 'declined' })}>Decline</button>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
