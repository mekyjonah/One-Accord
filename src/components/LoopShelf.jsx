import { useEffect, useRef, useState } from 'react';
import { RHYTHMS, createLoop, rhythmById, loopNums } from '../lib/loops.js';
import { LOOP_DEFAULT, useHiddenLoops, setHiddenLoops, useLoopPlayer, LoopPicker, audioCtx } from './Recorder.jsx';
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
  const play = (r, n, key) => player.toggle({ id: r.id, n, bpm: cfg.id === r.id ? cfg.bpm : r.bpm, key: cfg.key, volume: cfg.volume, speed: cfg.speed || 100 }, key);
  const use = (r, n) => setCfg({ ...cfg, id: r.id, n, bpm: cfg.id === r.id ? cfg.bpm : r.bpm });
  return (
    <div className="loop-shelf">
      {err && <p className="error">{err}</p>}
      {RHYTHMS.map((r) => {
        const items = (r.loops ? loopNums(r).map((n) => ({ n, key: `${r.id}-${n}`, label: `Loop ${n}` })) : [{ n: 1, key: r.id, label: r.name }])
          .filter((x) => !hidden.includes(x.key));
        if (!items.length) return null;
        return (
          <section key={r.id} className="loop-group">
            <h3>{r.name} {!r.recorded && <span className="muted small">· {r.bpm} BPM</span>}</h3>
            <div className="muted small">{r.desc}</div>
            <div className="loop-items">
              {items.map((x) => {
                const on = cfg.id === r.id && (r.loops ? (cfg.n || loopNums(r)[0]) === x.n : true);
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

// The whole loop library: the picker on top (listen to the loop, listen to the key), then every loop to play or choose.
export function LoopPanel({ ctx }) {
  const [cfg, setCfg] = useLocal('choir-loop', LOOP_DEFAULT);
  const [playing, setPlaying] = useState(false);
  const ref = useRef(null);
  useEffect(() => { if (ref.current) { ref.current.set(cfg); if (!rhythmById(cfg.id) && ref.current.playing) { ref.current.stop(); setPlaying(false); } } }, [cfg]);
  useEffect(() => () => ref.current?.stop(), []);
  const toggle = () => {
    if (!rhythmById(cfg.id)) return;
    const ac = audioCtx();
    if (!ref.current) { ref.current = createLoop(ac, cfg); ref.current.out.connect(ac.destination); }
    if (ref.current.playing) { ref.current.stop(); setPlaying(false); } else { ref.current.set(cfg); ref.current.start(); setPlaying(true); }
  };
  return (
    <div className="loop-panel">
      <LoopPicker value={cfg} onChange={setCfg} playing={playing} onPlay={toggle} />
      <hr className="loop-sep" />
      <LoopShelf ctx={ctx} />
    </div>
  );
}
