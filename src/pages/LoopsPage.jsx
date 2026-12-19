import { useEffect, useRef, useState } from 'react';
import { LOOPS, loopById, createLoop } from '../lib/loops.js';
import { LoopPicker, audioCtx } from '../components/Recorder.jsx';
import { useLocal } from '../lib/useData.js';

// Loop library: beats and pads to practise or record with. The same choice is used by every recorder in the app.
export default function LoopsPage() {
  const [cfg, setCfg] = useLocal('choir-loop', { id: '', bpm: 80, key: 'C', volume: 0.7, mix: true });
  const [playing, setPlaying] = useState(false);
  const ref = useRef(null);
  useEffect(() => { if (ref.current) { ref.current.set(cfg); if (!cfg.id && ref.current.playing) { ref.current.stop(); setPlaying(false); } } }, [cfg]);
  useEffect(() => () => ref.current?.stop(), []);
  const toggle = () => {
    if (!cfg.id) return;
    const ac = audioCtx();
    if (!ref.current) { ref.current = createLoop(ac, cfg); ref.current.out.connect(ac.destination); }
    if (ref.current.playing) { ref.current.stop(); setPlaying(false); } else { ref.current.set(cfg); ref.current.start(); setPlaying(true); }
  };
  const loop = loopById(cfg.id);
  return (
    <div className="page loops-page">
      <h1>Loop library</h1>
      <p className="muted">Pick a beat or a pad to practise with. When you record (under a song list or in My notes), the loop you choose here is ready, and it plays while you sing.</p>
      <div className="loop-grid">
        {LOOPS.map((l) => (
          <button key={l.id} className={'loop-card' + (cfg.id === l.id ? ' on' : '')} onClick={() => setCfg({ ...cfg, id: l.id, bpm: cfg.id === l.id ? cfg.bpm : l.bpm })}>
            <b>{l.name}</b><small>{l.desc}</small><span className="muted small">{l.bpm} BPM{l.keyed ? ' · any key' : ''}</span>
          </button>
        ))}
      </div>
      <section className="card">
        <LoopPicker value={cfg} onChange={(v) => setCfg(v)} />
        {loop && <button className={'btn rec-big' + (playing ? ' on' : '')} onClick={toggle}>{playing ? '■ Stop' : '▶ Play ' + loop.name}</button>}
        {!loop && <p className="muted small">Choose a loop above to hear it.</p>}
      </section>
      <p className="muted small">Tip: wear headphones while recording so the loop and your voice stay clear.</p>
    </div>
  );
}
