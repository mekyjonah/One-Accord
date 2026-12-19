import { useState } from 'react';
import { RHYTHMS, KEYS } from '../lib/loops.js';
import { LOOP_DEFAULT, useHiddenLoops, setHiddenLoops, useLoopPlayer } from './Recorder.jsx';
import { useLocal } from '../lib/useData.js';

// All loops, grouped by rhythm: play any of them, choose one for recording.
// Only the admin can remove a loop (it is hidden for everyone and can be brought back), so nobody deletes one by mistake.
export default function LoopShelf({ ctx }) {
  const [cfg, setCfg] = useLocal('choir-loop', LOOP_DEFAULT);
  const hidden = useHiddenLoops();
  const player = useLoopPlayer();
  const [err, setErr] = useState('');
  const admin = !!ctx?.admin;
  const hide = async (key, name) => {
    if (!window.confirm(`Remove “${name}” from the loop library for everyone? You can bring it back later.`)) return;
    if (player.playingKey === key) player.stop();
    try { await setHiddenLoops([...hidden, key]); } catch (e) { setErr(e.message || String(e)); }
  };
  const restore = async () => { try { await setHiddenLoops([]); } catch (e) { setErr(e.message || String(e)); } };
  const play = (r, n, key) => player.toggle({ id: r.id, n, bpm: cfg.id === r.id ? cfg.bpm : r.bpm, key: cfg.key, volume: cfg.volume }, key);
  const use = (r, n) => setCfg({ ...cfg, id: r.id, n, bpm: cfg.id === r.id ? cfg.bpm : r.bpm });
  return (
    <div className="loop-shelf">
      <div className="row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <label className="loop-key"><span>Pick a key</span>
          <select className="input" value={cfg.key} onChange={(e) => { setCfg({ ...cfg, key: e.target.value }); player.set({ key: e.target.value }); }} aria-label="Pick a key">{KEYS.map((k) => <option key={k}>{k}</option>)}</select>
        </label>
        <span className="muted small">The loop marked ✓ is ready when you press Record.</span>
      </div>
      {err && <p className="error">{err}</p>}
      {RHYTHMS.map((r) => {
        const items = (r.loops ? r.loops.map((_, i) => ({ n: i + 1, key: `${r.id}-${i + 1}`, label: `Loop ${i + 1}` })) : [{ n: 1, key: r.id, label: r.name }])
          .filter((x) => !hidden.includes(x.key));
        if (!items.length) return null;
        return (
          <section key={r.id} className="loop-group">
            <h3>{r.name} <span className="muted small">· {r.bpm} BPM</span></h3>
            <div className="muted small">{r.desc}</div>
            <div className="loop-items">
              {items.map((x) => {
                const on = cfg.id === r.id && (r.loops ? (cfg.n || 1) === x.n : true);
                const name = r.loops ? `${r.name} · ${x.label}` : r.name;
                return (
                  <div key={x.key} className={'loop-item' + (on ? ' on' : '')}>
                    <button className="loop-play" aria-label={(player.playingKey === x.key ? 'Stop ' : 'Play ') + name} onClick={() => play(r, x.n, x.key)}>{player.playingKey === x.key ? '■' : '▶'}</button>
                    <button className="loop-use" onClick={() => use(r, x.n)} aria-pressed={on}>{x.label}{on && ' ✓'}</button>
                    {admin && <button className="tiny" aria-label={'Remove ' + name} onClick={() => hide(x.key, name)}>✕</button>}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      {admin && hidden.length > 0 && <button className="btn small" onClick={restore}>Bring back removed loops ({hidden.length})</button>}
    </div>
  );
}
