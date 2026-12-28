import { useEffect, useMemo, useState } from 'react';
import { useRows } from '../lib/useData.js';
import { deleteAudio, authorKey, select, DEMO } from '../lib/db.js';
import { dayLabel, todayISO } from '../lib/dates.js';
import { LoopPanel } from '../components/LoopShelf.jsx';

// Every audio file of every song list in one place, so storage can be freed without opening each Sunday.
const mb = (n) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
const FREE_MB = 1024; // until the church's own limit is read

export default function AudioPage({ ctx, openLoops }) {
  const { rows: audio } = useRows('part_audio');
  const { rows: sundays } = useRows('sundays');
  const ids = useMemo(() => [...new Set((audio || []).map((a) => a.part_id))], [audio]);
  const { rows: parts } = useRows('sunday_parts', { id: ids.length ? ids : ['__none__'] }, ['sunday_parts', 'part_audio']);
  const [sel, setSel] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [limitMb, setLimitMb] = useState(FREE_MB);
  useEffect(() => { if (!DEMO) select('churches').then((r) => r[0] && setLimitMb(r[0].storage_limit_mb)).catch(() => {}); }, []);
  const me = authorKey(ctx);
  const canDelete = (r) => ctx.admin || ctx.can('services') || r.author === me;
  if (!audio || !sundays || !parts) return <div className="content muted">Loading…</div>;
  const sById = Object.fromEntries(sundays.map((s) => [s.id, s]));
  const pById = Object.fromEntries(parts.map((p) => [p.id, p]));
  const today = todayISO();
  const total = audio.reduce((n, a) => n + (a.size || 0), 0);
  const groups = Object.values(audio.reduce((g, a) => { const s = sById[a.sunday_id]; const k = a.sunday_id; (g[k] ||= { s, items: [] }).items.push(a); return g; }, {}))
    .sort((a, b) => (b.s?.date || '').localeCompare(a.s?.date || ''));
  const mine = audio.filter(canDelete);
  const pastMine = mine.filter((a) => (sById[a.sunday_id]?.date || '') < today);
  const toggle = (id) => setSel((x) => { const n = new Set(x); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const chosen = audio.filter((a) => sel.has(a.id));
  const run = async (rows, what) => {
    if (!rows.length) return;
    if (!window.confirm(`Delete ${rows.length} audio ${rows.length === 1 ? 'file' : 'files'} (${mb(rows.reduce((n, a) => n + (a.size || 0), 0))})${what}? This can’t be undone.`)) return;
    setBusy(true); setMsg('');
    try { await deleteAudio(rows); setSel(new Set()); setMsg(`${rows.length} ${rows.length === 1 ? 'file' : 'files'} deleted.`); } catch (er) { setMsg(er.message || String(er)); }
    setBusy(false);
  };
  return (
    <>
      <header className="topbar"><div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>All recordings from the song lists</div><h1>My audio</h1></div></header>
      <div className="content audio-page" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 860 }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="aud-total"><b>{audio.length}</b> {audio.length === 1 ? 'file' : 'files'} · <b>{mb(total)}</b> used of {Math.round(limitMb / 1024 * 10) / 10} GB</div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn small" disabled={!mine.length} onClick={() => setSel(new Set(mine.map((a) => a.id)))}>Select all{ctx.admin || ctx.can('services') ? '' : ' of mine'}</button>
            {!!sel.size && <button className="btn small ghost" onClick={() => setSel(new Set())}>Clear selection</button>}
            <button className="btn small danger" disabled={busy || !chosen.length} onClick={() => run(chosen, '')}>Delete selected ({chosen.length})</button>
            <button className="btn small danger" disabled={busy || !pastMine.length} onClick={() => run(pastMine, ' from past services')}>Delete all from past services ({pastMine.length})</button>
          </div>
          {msg && <div className="my-msg" role="status">{msg}</div>}
        </div>
        <details className="card aud-loops" open={openLoops || undefined}>
          <summary><b>Loop library</b> <span className="muted small">· rhythms with kick and piano{ctx.admin ? '' : ' (only the admin can remove loops)'}</span></summary>
          <LoopPanel ctx={ctx} />
        </details>
        {!audio.length && <div className="card muted">Nothing here yet. Add or record audio under any song list of a service (Chargeup, Opening, Worship…).</div>}
        {groups.map(({ s, items }) => (
          <section key={s?.id || 'x'} className="card aud-group">
            <div className="row" style={{ justifyContent: 'space-between' }}><b>{s ? dayLabel(s.date) + (s.kind === 'event' && s.title ? ' · ' + s.title : '') : 'Service removed'}</b>{s && <a className="small" href={'#/sunday/' + s.id}>Open the service ›</a>}</div>
            {items.map((a) => (
              <div key={a.id} className="aud-item">
                {canDelete(a) ? <input type="checkbox" checked={sel.has(a.id)} onChange={() => toggle(a.id)} aria-label={'Select ' + a.title} /> : <span />}
                <div><b>{a.title || 'Audio'}</b><div className="aud-meta">{pById[a.part_id]?.name || 'Song list'} · {a.author_name} · {mb(a.size || 0)}</div></div>
                {/^video\//.test(a.mime) ? <video controls preload="metadata" playsInline src={a.url} /> : <audio controls preload="none" src={a.url} />}
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
