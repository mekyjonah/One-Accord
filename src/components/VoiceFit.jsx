import { useEffect, useRef, useState } from 'react';
import { MAX_LATE, playTakes, mixTakes, rememberLate } from '../lib/voiceSync.js';

// After recording with a loop: listen, move the voice until it fits the loop, then save.
export default function VoiceFit({ take, ctx: ac, onSave, onAgain }) {
  const [late, setLate] = useState(take.late);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const player = useRef(null);
  useEffect(() => () => player.current?.stop(), []);
  const stop = () => { player.current?.stop(); player.current = null; setOn(false); };
  const listen = () => {
    if (on) { stop(); return; }
    player.current = playTakes(ac(), take.buf, late, () => { player.current = null; setOn(false); });
    setOn(true);
  };
  const move = (v) => { const x = Math.min(MAX_LATE, Math.max(0, Math.round(v * 1000) / 1000)); setLate(x); player.current?.set(x); };
  const save = async () => {
    stop(); setBusy(true);
    if (Math.abs(late - take.late) < 0.004) { onSave(take.file); return; }
    rememberLate(take.guess, late);
    try {
      const mp3 = await mixTakes(take.buf, late);
      onSave(new File([mp3], take.file.name.replace(/\.[^.]+$/, '.mp3'), { type: 'audio/mpeg' }));
    } catch { onSave(take.file); }
  };
  const ms = Math.round((late - take.late) * 1000);
  return (
    <div className="recorder voice-fit">
      <div className="recorder-head"><b>Do your voice and the loop fit?</b></div>
      <div className="small muted">Listen first. If the voice comes too late, tap “Voice earlier” until it fits. This phone remembers it for the next recording.</div>
      <button className={'btn listen' + (on ? ' on' : '')} onClick={listen} disabled={busy}>{on ? '■ Stop' : '▶ Listen'}</button>
      <div className="row fit-row">
        <button className="btn" onClick={() => move(late + 0.02)} disabled={busy || late >= MAX_LATE}>◀ Voice earlier</button>
        <button className="btn" onClick={() => move(late - 0.02)} disabled={busy || late <= 0}>Voice later ▶</button>
      </div>
      <input type="range" min="0" max={MAX_LATE * 1000} step="5" value={Math.round((MAX_LATE - late) * 1000)} onChange={(e) => move(MAX_LATE - Number(e.target.value) / 1000)} aria-label="Move the voice earlier or later" disabled={busy} />
      <div className="small muted fit-ms" data-no-translate="">{ms === 0 ? '0' : (ms > 0 ? '◀ ' : '▶ ') + Math.abs(ms) + ' ms'}</div>
      <button className="btn rec-big ready" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save recording'}</button>
      <button className="btn ghost small" onClick={() => { stop(); onAgain(); }} disabled={busy}>Throw away and record again</button>
    </div>
  );
}
