import { useEffect, useRef, useState } from 'react';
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
  // Record with the microphone (up to 15 minutes), then upload like a chosen file.
  const [rec, setRec] = useState(null); // { mr, stream, t0 }
  const [ask, setAsk] = useState(false); // first tap asks, so nobody records by mistake
  const [secs, setSecs] = useState(0);
  const chunks = useRef([]);
  useEffect(() => { if (!rec) return; const t = setInterval(() => { const s = Math.round((Date.now() - rec.t0) / 1000); setSecs(s); if (s >= 900) rec.mr.stop(); }, 500); return () => clearInterval(t); }, [rec]);
  useEffect(() => () => { if (rec) { try { rec.mr.stop(); } catch { /* already stopped */ } rec.stream.getTracks().forEach((t) => t.stop()); } }, [rec]);
  const startRec = async () => {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { audioBitsPerSecond: 64000 });
      chunks.current = [];
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRec(null); setSecs(0);
        const type = mr.mimeType || 'audio/webm';
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        const when = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        const file = new File(chunks.current, `${part.name} recording ${when}.${ext}`.replace(/[/:]/g, '-'), { type });
        setBusy(true);
        try {
          const up = await uploadAudio(file);
          await insert('part_audio', { part_id: part.id, sunday_id: part.sunday_id, title: `${part.name} · recording ${when}`, ...up, author: me, author_name: ctx.me?.name || 'Admin' });
        } catch (er) { setErr(er.message || String(er)); }
        setBusy(false);
      };
      mr.start(1000);
      setRec({ mr, stream, t0: Date.now() });
    } catch { setErr('The microphone could not be opened. Please allow the microphone for this app and try again.'); }
  };
  const mmss = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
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
          {/^video\//.test(r.mime) ? <video controls preload="metadata" playsInline src={r.url} /> : <audio controls preload="none" src={r.url} />}
        </div>
      ))}
      <input ref={fileRef} type="file" accept="audio/*,video/*,.mp3,.m4a,.wav,.ogg,.opus,.amr,.mp4,.mov" multiple hidden onChange={pick} />
      <div className="row" style={{ gap: 8 }}>
        {rec
          ? <button className="btn small rec-on" onClick={() => rec.mr.stop()}><span className="rec-dot" />Stop recording · {mmss(secs)}</button>
          : <>
            <button className="btn small add-audio" disabled={busy} onClick={() => fileRef.current?.click()}><Plus width={16} />{busy ? 'Uploading…' : 'Add audio or video'}</button>
            {!ask && <button className="btn small" disabled={busy || typeof MediaRecorder === 'undefined'} onClick={() => setAsk(true)}><span className="rec-dot" />Record</button>}
          </>}
      </div>
      {ask && !rec && (
        <div className="rec-ask" role="alertdialog" aria-label="Start recording?">
          <span>Start recording for <b>{part.name}</b>? The microphone will record until you press Stop.</span>
          <span className="row" style={{ gap: 6 }}>
            <button className="btn small rec-on" onClick={() => { setAsk(false); startRec(); }}><span className="rec-dot" />Yes, record now</button>
            <button className="btn small ghost" onClick={() => setAsk(false)}>Cancel</button>
          </span>
        </div>
      )}
      {err && <div className="small" style={{ color: 'var(--danger)' }} role="alert">{err}</div>}
    </div>
  );
}
