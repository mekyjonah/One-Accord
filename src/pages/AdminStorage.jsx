import { useState, useEffect } from 'react';
import { useRows } from '../lib/useData.js';
import { insert, update, deleteAudio, select, DEMO } from '../lib/db.js';
import { todayISO } from '../lib/dates.js';

// Admin › Free space: see how full the file storage is, delete old recordings by hand,
// or let the server delete them automatically (after every service / every new month).
const mb = (n) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
const FREE_MB = 1024; // default storage per church (churches.storage_limit_mb)
export const CLEANUP = [
  ['off', 'Keep recordings', 'Nothing is deleted automatically.'],
  ['service', 'Delete after every service', 'The day after a service, its song list recordings are deleted.'],
  ['month', 'Delete every new month', 'On the 1st of each month, recordings of services in earlier months are deleted.'],
];

export default function AdminStorage({ ctx }) {
  const { rows: audio } = useRows('part_audio');
  const { rows: sundays } = useRows('sundays');
  const { rows: settings } = useRows('settings');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [limitMb, setLimitMb] = useState(FREE_MB);
  useEffect(() => { if (!DEMO) select('churches').then((r) => r[0] && setLimitMb(r[0].storage_limit_mb)).catch(() => {}); }, []);
  if (!audio || !sundays || !settings) return <p className="muted">Loading…</p>;
  const saved = settings.find((r) => r.id === 'storage_cleanup');
  const mode = saved?.value || 'off';
  const date = Object.fromEntries(sundays.map((s) => [s.id, s.date]));
  const today = todayISO();
  const monthStart = today.slice(0, 8) + '01';
  const total = audio.reduce((n, a) => n + (a.size || 0), 0);
  const pct = Math.min(100, Math.round((total / 1048576 / limitMb) * 100));
  const past = audio.filter((a) => (date[a.sunday_id] || '') < today);
  const oldMonths = audio.filter((a) => (date[a.sunday_id] || '') < monthStart);
  const videos = audio.filter((a) => /^video\//.test(a.mime));
  const size = (rows) => mb(rows.reduce((n, a) => n + (a.size || 0), 0));

  const setMode = async (v) => {
    setMsg('');
    try { if (saved) await update('settings', 'storage_cleanup', { value: v }); else await insert('settings', { id: 'storage_cleanup', value: v }); setMsg('Saved.'); }
    catch (e) { setMsg(e.message); }
  };
  const del = async (rows, what) => {
    if (!rows.length) return;
    if (!window.confirm(`Delete ${rows.length} ${rows.length === 1 ? 'file' : 'files'} (${size(rows)}) ${what}? This can’t be undone.`)) return;
    setBusy(true); setMsg('');
    try { await deleteAudio(rows); setMsg(`${rows.length} ${rows.length === 1 ? 'file' : 'files'} deleted.`); } catch (e) { setMsg(e.message || String(e)); }
    setBusy(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 720 }}>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b>Storage used by recordings</b>
        <div className="storage-bar" aria-label={`${pct}% used`}><span style={{ width: Math.max(pct, 1) + '%', background: pct > 80 ? 'var(--danger)' : 'var(--accent)' }} /></div>
        <div>{mb(total)} of {Math.round(limitMb / 1024 * 10) / 10} GB used · {audio.length} {audio.length === 1 ? 'recording' : 'recordings'}{videos.length ? ` (${videos.length} old ${videos.length === 1 ? 'video' : 'videos'})` : ''}</div>
        <div className="muted" style={{ fontSize: 13 }}>Song words and chords take almost no space. Private voice notes in “My notes” are not counted here.</div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b>Delete automatically</b>
        {CLEANUP.map(([v, title, help]) => (
          <label key={v} className={'export-format' + (mode === v ? ' on' : '')}>
            <input type="radio" name="cleanup" checked={mode === v} onChange={() => setMode(v)} />
            <span><b>{title}</b><small>{help}</small></span>
          </label>
        ))}
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b>Free space now</b>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button className="btn" disabled={busy || !past.length} onClick={() => del(past, 'of services that are over')}>Delete recordings of past services ({past.length} · {size(past)})</button>
          <button className="btn" disabled={busy || !oldMonths.length} onClick={() => del(oldMonths, 'from earlier months')}>Delete recordings of earlier months ({oldMonths.length} · {size(oldMonths)})</button>
          {!!videos.length && <button className="btn" disabled={busy} onClick={() => del(videos, '(all videos)')}>Delete all videos ({videos.length} · {size(videos)})</button>}
        </div>
        <div className="muted" style={{ fontSize: 13 }}>To delete single files, open <a href="#/audio">My audio</a>.</div>
      </div>
      {msg && <div className="card" role="status">{msg}</div>}
    </div>
  );
}
