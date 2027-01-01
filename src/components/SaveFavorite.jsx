import { useState } from 'react';
import { insert, authorKey } from '../lib/db.js';
import { longLabel } from '../lib/dates.js';

// Keep the song lists of a day (or only some of its parts) for another time.
export default function SaveFavorite({ ctx, sunday, parts, byPart, songById, onDone }) {
  const filled = parts.filter((p) => byPart[p.id].length);
  const [name, setName] = useState(sunday.title || longLabel(sunday.date));
  const [on, setOn] = useState(() => new Set(filled.map((p) => p.id)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toggle = (id) => { const n = new Set(on); if (n.has(id)) n.delete(id); else n.add(id); setOn(n); };
  const save = async () => {
    setBusy(true); setErr('');
    try {
      await insert('favorite_lists', {
        name: name.trim(), from_date: sunday.date, author: authorKey(ctx), author_name: ctx.myName || 'Admin',
        parts: filled.filter((p) => on.has(p.id)).map((p) => ({ name: p.name, color: p.color, key: p.band_key || '', notes: p.notes || '', songs: byPart[p.id].map((e) => songById[e.song_id]).filter(Boolean).map((s) => ({ id: s.id, title: s.title })) })),
      });
      onDone('Saved. You find it in the menu under “Favourite lists”, and everyone can use it.');
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <div className="fav-save">
      <label className="field">Name of this list<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Summer praise" /></label>
      <div className="fav-ticks">
        {filled.map((p) => <label key={p.id} className="row"><input type="checkbox" checked={on.has(p.id)} onChange={() => toggle(p.id)} /><span style={{ color: p.color, fontWeight: 600 }}>{p.name}</span> <span className="muted">({byPart[p.id].length})</span></label>)}
      </div>
      <div className="row"><button className="btn primary small" disabled={busy || !name.trim() || !on.size} onClick={save}>Save favourite</button><button className="btn ghost small" onClick={() => onDone('')}>Cancel</button></div>
      {err && <div className="small" role="alert" style={{ color: 'var(--danger)' }}>{err}</div>}
    </div>
  );
}
