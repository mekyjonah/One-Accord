import { useRef, useState } from 'react';
import { insert, uploadAudio, deleteAudio, authorKey } from '../lib/db.js';
import { Audio, Plus, X } from './Icons.jsx';

// Audio under a song list (Chargeup, Opening…): rehearsal takes or how a song goes.
// Anyone signed in can add; the person who added it, the admin and leaders with the services right can delete.
export default function PartAudio({ ctx, part, rows }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const me = authorKey(ctx);
  const canDelete = (r) => ctx.admin || ctx.can('services') || r.author === me;
  const pick = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    setBusy(true); setErr('');
    try {
      for (const file of files) {
        const up = await uploadAudio(file);
        await insert('part_audio', { part_id: part.id, sunday_id: part.sunday_id, title: file.name.replace(/\.[^.]+$/, ''), ...up, author: me, author_name: ctx.me?.name || 'Admin' });
      }
    } catch (er) { setErr(er.message || String(er)); }
    setBusy(false);
  };
  const del = async (r) => {
    if (!window.confirm(`Delete the audio “${r.title}”? This can’t be undone.`)) return;
    try { await deleteAudio([r]); } catch (er) { setErr(er.message || String(er)); }
  };
  return (
    <div className="part-audio">
      {rows.map((r) => (
        <div key={r.id} className="part-audio-row">
          <div className="row"><span><Audio width={14} /> <b>{r.title || 'Audio'}</b> <span className="muted">· {r.author_name}</span></span>
            {canDelete(r) && <button className="tiny" aria-label={'Delete audio ' + r.title} onClick={() => del(r)}><X width={16} /></button>}</div>
          <audio controls preload="none" src={r.url} />
        </div>
      ))}
      <input ref={fileRef} type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.opus,.amr" multiple hidden onChange={pick} />
      <button className="btn small add-audio" disabled={busy} onClick={() => fileRef.current?.click()}><Plus width={16} />{busy ? 'Uploading…' : 'Add audio'}</button>
      {err && <div className="small" style={{ color: 'var(--danger)' }} role="alert">{err}</div>}
    </div>
  );
}
