import { useState } from 'react';
import { useRows } from '../lib/useData.js';
import { insert, update, remove, authorKey } from '../lib/db.js';
import { firstTwoLines } from '../lib/sheet.js';
import SongPicker from './SongPicker.jsx';
import { Music } from './Icons.jsx';

// Song of the week: anyone may suggest one; the admin and leaders approve. One song per week (Monday to Sunday).
export function weekOf(dateISO) {
  const d = new Date(dateISO + 'T12:00:00');
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

// A YouTube or Spotify link (or any web link) to listen to the song.
const cleanLink = (v) => { const t = (v || '').trim(); if (!t) return ''; const u = /^https?:\/\//i.test(t) ? t : 'https://' + t; try { return new URL(u).protocol.startsWith('http') ? u : ''; } catch { return ''; } };
export const linkKind = (u) => (/youtu\.?be/i.test(u) ? 'YouTube' : /spotify/i.test(u) ? 'Spotify' : 'the web');

export default function SongOfWeek({ ctx, songs, refDate, full }) {
  const week = weekOf(refDate);
  const { rows } = useRows('song_week', { week });
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [editLink, setEditLink] = useState(null);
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
    await insert('song_week', { week, song_id: s.id, note: note.trim(), link: cleanLink(link), status: approver ? 'approved' : 'pending', author: me, author_name: ctx.myName || 'Admin' });
    if (approver) for (const r of list.filter((x) => x.status === 'approved')) await update('song_week', r.id, { status: 'replaced' });
    setOpen(false); setNote(''); setLink('');
    setMsg(approver ? `“${s.title}” is now the song of the week.` : `Thank you! “${s.title}” was sent to the leaders for approval.`);
  };
  const approve = async (r) => {
    for (const x of list.filter((x) => x.status === 'approved')) await update('song_week', x.id, { status: 'replaced' });
    await update('song_week', r.id, { status: 'approved' });
  };
  return (
    <section className="sow">
      <div className="sow-head">{full ? <span /> : <a className="sow-eyebrow" href="#/songweek"><Music width={14} /> <span>SONG OF THE WEEK</span> <b aria-hidden="true">›</b></a>}{!open && <button className="sow-link" onClick={() => setOpen(true)}>{approver ? 'Choose a song' : 'Suggest a song'}</button>}</div>
      {song ? (
        <a className="sow-song" href={'#/library/' + song.id}>
          <b>{song.title}</b>
          <small>{firstTwoLines(song.sheet) || 'No words yet'}</small>
          {current.note && <em>“{current.note}”</em>}
          <span className="sow-by">Suggested by {current.author_name}</span>
        </a>
      ) : null}
      {song && current.link && <a className={'sow-listen ' + linkKind(current.link).toLowerCase()} href={current.link} target="_blank" rel="noopener noreferrer">▶ Listen on {linkKind(current.link)}</a>}
      {song && approver && editLink === null && <button className="sow-link small" onClick={() => setEditLink(current.link || '')}>{current.link ? 'Change the YouTube / Spotify link' : '+ Add a YouTube or Spotify link'}</button>}
      {song && approver && editLink !== null && (
        <div className="sow-form row" style={{ gap: 6 }}>
          <input className="input" style={{ flex: 1, minWidth: 180 }} placeholder="Paste a YouTube or Spotify link" value={editLink} onChange={(e) => setEditLink(e.target.value)} aria-label="YouTube or Spotify link" />
          <button className="btn small primary" onClick={async () => { await update('song_week', current.id, { link: cleanLink(editLink) }); setEditLink(null); }}>Save</button>
          <button className="btn small ghost" onClick={() => setEditLink(null)}>Cancel</button>
        </div>
      )}
      {song && <Learned ctx={ctx} pick={current} me={me} showNames={approver} />}
      {!song ? <p className="sow-empty">No song of the week yet. {approver ? 'Choose one for the choir.' : 'Suggest one, and a leader will pick it.'}</p> : null}
      {open && (
        <div className="sow-form">
          <input className="input" placeholder="Why this song? (optional)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Why this song" />
          <input className="input" placeholder="YouTube or Spotify link (optional)" value={link} onChange={(e) => setLink(e.target.value)} aria-label="YouTube or Spotify link" inputMode="url" />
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
              <span><b>{byId[r.song_id].title}</b><small> · {r.author_name}{r.note ? ` · “${r.note}”` : ''}</small>{r.link && <> · <a href={r.link} target="_blank" rel="noopener noreferrer" className="small">{linkKind(r.link)}</a></>}</span>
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

// "I listened and learned it": people tick it, so the reminders on Wednesday and Friday skip them.
function Learned({ ctx, pick, me, showNames }) {
  const { rows } = useRows('song_week_learned', { song_week_id: pick.id });
  const [busy, setBusy] = useState(false);
  if (!rows) return null;
  const mine = rows.find((r) => r.member_key === me);
  const toggle = async () => {
    setBusy(true);
    try { if (mine) await remove('song_week_learned', mine.id); else await insert('song_week_learned', { song_week_id: pick.id, member_key: me, name: ctx.myName || 'Admin' }); }
    finally { setBusy(false); }
  };
  return (
    <div className="sow-learned">
      {me && <button className={'sow-learn' + (mine ? ' on' : '')} aria-pressed={!!mine} disabled={busy} onClick={toggle}>{mine ? '✓ I listened and learned it' : 'Tap when you have listened and learned it'}</button>}
      <small className="muted">{rows.length ? `${rows.length} ${rows.length === 1 ? 'person has' : 'people have'} learned it` : 'Nobody has ticked it yet'}{showNames && rows.length ? ': ' + rows.map((r) => r.name).join(', ') : ''}</small>
    </div>
  );
}
