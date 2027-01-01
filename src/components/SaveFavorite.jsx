import { useState } from 'react';
import { insert, authorKey } from '../lib/db.js';
import { dayLabel } from '../lib/dates.js';

// Keep the song list of one part (Chargeup, Opening…) for another time.
export default function SaveFavorite({ ctx, sunday, part, list, songById, onDone }) {
  const [name, setName] = useState(`${part.name} · ${sunday.title || dayLabel(sunday.date)}`);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setBusy(true); setErr('');
    try {
      await insert('favorite_lists', {
        name: name.trim(), from_date: sunday.date, author: authorKey(ctx), author_name: ctx.myName || 'Admin',
        parts: [{ name: part.name, color: part.color, key: part.band_key || '', notes: part.notes || '', songs: list.map((e) => songById[e.song_id]).filter(Boolean).map((s) => ({ id: s.id, title: s.title })) }],
      });
      onDone('Saved. You find it in My notes under “Favourite lists”, and the whole choir can use it.');
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <div className="fav-save">
      <label className="field">Name of this list<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Summer praise" /></label>
      <div className="row"><button className="btn primary small" disabled={busy || !name.trim()} onClick={save}>Save favourite</button><button className="btn ghost small" onClick={() => onDone('')}>Cancel</button></div>
      {err && <div className="small" role="alert" style={{ color: 'var(--danger)' }}>{err}</div>}
    </div>
  );
}
