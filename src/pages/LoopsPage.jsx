import { useEffect, useRef, useState } from 'react';
import { createLoop, rhythmById } from '../lib/loops.js';
import { LoopPicker, audioCtx, LOOP_DEFAULT } from '../components/Recorder.jsx';
import LoopShelf from '../components/LoopShelf.jsx';
import { useLocal } from '../lib/useData.js';

// Loop library: rhythms with kick and piano to practise or record with. The same choice is used by every recorder in the app.
export default function LoopsPage({ ctx }) {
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
    <>
      <header className="topbar"><div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Beats with kick and piano to sing along with</div><h1>Loop library</h1></div></header>
      <div className="content loops-page" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 860 }}>
        <section className="card">
          <LoopPicker value={cfg} onChange={setCfg} playing={playing} onPlay={toggle} />
          {!rhythmById(cfg.id) && <p className="muted small">Choose a rhythm to hear it.</p>}
        </section>
        <section className="card"><LoopShelf ctx={ctx} /></section>
        <p className="muted small">Tip: wear headphones while recording so the loop and your voice stay clear.</p>
      </div>
    </>
  );
}
