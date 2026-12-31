import { useEffect, useRef, useState } from 'react';
import { useLocal } from '../lib/useData.js';
import { MAX_LATE, playTakes, mixTakes, rememberLate } from '../lib/voiceSync.js';

// After recording: listen, choose the sound and the volume of the voice, move it until it fits the loop, then save.
export default function VoiceFit({ take, ctx: ac, onSave, onAgain }) {
  const [late, setLate] = useState(take.late);
  const [look, setLook] = useLocal('oa-voice-sound', { studio: true, vol: 1 });
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const player = useRef(null);
  const loopVol = look.loopVol ?? 1;
  const s = { late, studio: look.studio, vol: look.vol, loopVol };
  useEffect(() => () => player.current?.stop(), []);
  useEffect(() => { player.current?.set({ late, studio: look.studio, vol: look.vol, loopVol }); }, [late, look.studio, look.vol, loopVol]);
  const stop = () => { player.current?.stop(); player.current = null; setOn(false); };
  const listen = () => {
    if (on) { stop(); return; }
    player.current = playTakes(ac(), take.buf, s, () => { player.current = null; setOn(false); });
    setOn(true);
  };
  const move = (v) => setLate(Math.min(MAX_LATE, Math.max(0, Math.round(v * 1000) / 1000)));
  const save = async () => {
    stop(); setBusy(true);
    if (Math.abs(late - take.late) >= 0.004) rememberLate(take.guess, late);
    try {
      const mp3 = await mixTakes(take.buf, s);
      onSave(new File([mp3], take.file.name.replace(/\.[^.]+$/, '.mp3'), { type: 'audio/mpeg' }));
    } catch { onSave(take.file); }
  };
  const ms = Math.round((late - take.late) * 1000);
  return (
    <div className="recorder voice-fit">
      <div className="recorder-head"><b>Listen before you save</b></div>
      <button className={'btn listen' + (on ? ' on' : '')} onClick={listen} disabled={busy}>{on ? '■ Stop' : '▶ Listen'}</button>
      <div className="fit-line"><span>Sound of the voice</span>
        <div className="seg" role="group" aria-label="Sound of the voice">
          <button className={look.studio ? 'on' : ''} aria-pressed={look.studio} disabled={busy} onClick={() => setLook({ ...look, studio: true })}>Studio</button>
          <button className={look.studio ? '' : 'on'} aria-pressed={!look.studio} disabled={busy} onClick={() => setLook({ ...look, studio: false })}>Natural</button>
        </div>
      </div>
      <label className="fit-line"><span>Volume of the voice</span>
        <input type="range" min="30" max="200" step="5" value={Math.round(look.vol * 100)} onChange={(e) => setLook({ ...look, vol: Number(e.target.value) / 100 })} disabled={busy} />
      </label>
      {take.buf.loop && (
        <label className="fit-line"><span>Volume of the loop</span>
          <input type="range" min="0" max="200" step="5" value={Math.round(loopVol * 100)} onChange={(e) => setLook({ ...look, loopVol: Number(e.target.value) / 100 })} disabled={busy} />
        </label>
      )}
      {take.buf.loop && (
        <div className="fit-line"><span>Does the voice fit the loop?</span>
          <div className="small muted">If the voice comes too late, tap “Voice earlier” until it fits. This phone remembers it for the next recording.</div>
          <div className="row fit-row">
            <button className="btn" onClick={() => move(late + 0.02)} disabled={busy || late >= MAX_LATE}>◀ Voice earlier</button>
            <button className="btn" onClick={() => move(late - 0.02)} disabled={busy || late <= 0}>Voice later ▶</button>
          </div>
          <input type="range" min="0" max={MAX_LATE * 1000} step="5" value={Math.round((MAX_LATE - late) * 1000)} onChange={(e) => move(MAX_LATE - Number(e.target.value) / 1000)} aria-label="Move the voice earlier or later" disabled={busy} />
          <div className="small muted fit-ms" data-no-translate="">{ms === 0 ? '0' : (ms > 0 ? '◀ ' : '▶ ') + Math.abs(ms) + ' ms'}</div>
        </div>
      )}
      <button className="btn rec-big ready" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save recording'}</button>
      <button className="btn ghost small" onClick={() => { stop(); onAgain(); }} disabled={busy}>Throw away and record again</button>
    </div>
  );
}
