import { useEffect, useRef, useState } from 'react';
import { RHYTHMS, KEYS, rhythmById, createLoop, loopLabel, ALL_LOOPS, playKey, loopNums, KEY_PREVIEW_SECONDS } from '../lib/loops.js';
import { useLocal, useRows } from '../lib/useData.js';
import { insert, update, select } from '../lib/db.js';

export const LOOP_DEFAULT = { id: '', n: 1, bpm: 80, key: 'C', volume: 0.7, mix: true, speed: 100 };

// One audio engine for the whole app (phones allow only a few).
let shared = null;
export function audioCtx() {
  if (!shared) { const AC = window.AudioContext || window.webkitAudioContext; shared = new AC(); }
  if (shared.state === 'suspended') shared.resume();
  return shared;
}

// Loops the admin removed from the library (kept in settings 'hidden_loops' as "calypso-2,drone").
export function useHiddenLoops() {
  const { rows } = useRows('settings');
  const v = rows?.find((r) => r.id === 'hidden_loops')?.value || '';
  return v ? v.split(',') : [];
}
export async function setHiddenLoops(list) {
  const value = [...new Set(list)].filter(Boolean).join(',');
  const [row] = await select('settings', { id: 'hidden_loops' });
  if (row) await update('settings', 'hidden_loops', { value });
  else await insert('settings', { id: 'hidden_loops', value });
}

// Plays one loop at a time (for lists of loops). toggle(cfg) starts it, or stops it when it is already playing.
export function useLoopPlayer() {
  const ref = useRef(null);
  const [playingKey, setPlayingKey] = useState('');
  useEffect(() => () => ref.current?.stop(), []);
  const stop = () => { ref.current?.stop(); setPlayingKey(''); };
  const toggle = (cfg, key) => {
    if (playingKey === key) { stop(); return; }
    const ac = audioCtx();
    if (!ref.current) { ref.current = createLoop(ac, cfg); ref.current.out.connect(ac.destination); }
    ref.current.stop();
    setTimeout(() => { ref.current.set(cfg); ref.current.start(); }, 220);
    setPlayingKey(key);
  };
  return { playingKey, toggle, stop, set: (cfg) => ref.current?.set(cfg) };
}

// Choose a rhythm, one of its 5 loops, a key, the tempo and volume. Used by every recorder and the Loop library.
// Two listen buttons: one for the loop (beside Rhythm) and one for the key (beside Pick a key).
export function LoopPicker({ value, onChange, playing, onPlay }) {
  const hidden = useHiddenLoops();
  const [keyOn, setKeyOn] = useState(false);
  const keyStop = useRef(null);
  useEffect(() => () => keyStop.current?.(), []);
  const listenKey = (k = value.key, toggle = true) => {
    keyStop.current?.();
    if (keyOn && toggle) { setKeyOn(false); return; }
    keyStop.current = playKey(audioCtx(), k, value.volume ?? 0.8);
    setKeyOn(true);
    const t = setTimeout(() => setKeyOn(false), KEY_PREVIEW_SECONDS * 1000);
    const stop = keyStop.current; keyStop.current = () => { clearTimeout(t); stop(); };
  };
  const r = rhythmById(value.id);
  const visibleNums = (x) => loopNums(x).filter((i) => !hidden.includes(`${x.id}-${i}`));
  const rhythms = RHYTHMS.filter((x) => (x.loops ? visibleNums(x).length > 0 : !hidden.includes(x.id)));
  const nums = r ? visibleNums(r) : [];
  const progOf = (i) => ALL_LOOPS.find((l) => l.key === `${r.id}-${i}`)?.prog;
  const pickRhythm = (id) => { const nr = rhythmById(id); onChange({ ...value, id, n: nr?.loops ? visibleNums(nr)[0] || 1 : 1, bpm: nr ? nr.bpm : value.bpm }); };
  return (
    <div className="loop-pick">
      <div className="loop-field"><span>Rhythm</span>
        <div className="loop-line">
          <select className="input" value={r ? value.id : ''} onChange={(e) => pickRhythm(e.target.value)} aria-label="Rhythm">
            <option value="">No loop</option>
            {rhythms.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          {r?.loops && (
            <select className="input loop-n" value={value.n || 1} onChange={(e) => onChange({ ...value, n: Number(e.target.value) })} aria-label="Loop number">
              {nums.map((i) => <option key={i} value={i}>Loop {i}{progOf(i) ? ` (${progOf(i)})` : ''}</option>)}
            </select>
          )}
        </div>
        {onPlay && <button className={'btn small listen' + (playing ? ' on' : '')} disabled={!r} onClick={onPlay}>{playing ? '■ Stop the loop' : '▶ Listen to the loop'}</button>}
      </div>
      <div className="loop-field"><span>Pick a key</span>
        <div className="loop-line">
          <select className="input" value={value.key} onChange={(e) => { onChange({ ...value, key: e.target.value }); listenKey(e.target.value, false); }} aria-label="Pick a key">{KEYS.map((k) => <option key={k}>{k}</option>)}</select>
          <button className={'btn small listen' + (keyOn ? ' on' : '')} onClick={() => listenKey()}>{keyOn ? '■ Stop' : '▶ Listen to the key'}</button>
        </div>
      </div>
      {r && (
        <div className="loop-ctl">
          <div className="muted small">{r.desc}{r.recorded ? ' · they keep their own key; the tempo can change' : r.loops ? ' · kick, piano and claps' : ''}</div>
          {r.recorded
            ? <label className="loop-row"><span>Tempo</span>
              <input type="range" min="70" max="130" value={value.speed || 100} onChange={(e) => onChange({ ...value, speed: Number(e.target.value) })} aria-label="Tempo in percent" />
              <b>{(value.speed || 100) === 100 ? 'Normal' : (value.speed > 100 ? '+' : '') + ((value.speed || 100) - 100) + '%'}</b>
            </label>
            : <label className="loop-row"><span>Tempo</span>
              <input type="range" min="50" max="160" value={value.bpm} onChange={(e) => onChange({ ...value, bpm: Number(e.target.value) })} aria-label="Tempo in beats per minute" />
              <b>{value.bpm} BPM</b>
            </label>}
          <label className="loop-row"><span>Volume</span>
            <input type="range" min="0" max="100" value={Math.round(value.volume * 100)} onChange={(e) => onChange({ ...value, volume: Number(e.target.value) / 100 })} aria-label="Loop volume" />
          </label>
        </div>
      )}
    </div>
  );
}

// Recorder: pick a loop if you like, then record. The loop plays while you sing and can go into the recording.
// onDone(file, seconds) receives the finished recording.
export default function Recorder({ onDone, onClose, maxSeconds = 900, name = 'Recording' }) {
  const [loopCfg, setLoopCfg] = useLocal('choir-loop', LOOP_DEFAULT);
  const [rec, setRec] = useState(null);
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState('');
  const [trying, setTrying] = useState(false);
  const loopRef = useRef(null);
  const chunks = useRef([]);

  const ensureLoop = () => {
    const ac = audioCtx();
    if (!loopRef.current) { loopRef.current = createLoop(ac, { ...loopCfg }); loopRef.current.out.connect(ac.destination); }
    return loopRef.current;
  };
  // Settings follow at once, also while recording.
  useEffect(() => { if (loopRef.current) { loopRef.current.set(loopCfg); if (!rhythmById(loopCfg.id) && loopRef.current.playing) { loopRef.current.stop(); setTrying(false); } } }, [loopCfg]);
  useEffect(() => () => { loopRef.current?.stop(); if (rec) { try { rec.mr.stop(); } catch { /* done */ } rec.stream.getTracks().forEach((t) => t.stop()); } }, []); // eslint-disable-line
  useEffect(() => { if (!rec) return; const t = setInterval(() => { const s = Math.round((Date.now() - rec.t0) / 1000); setSecs(s); if (s >= maxSeconds) stop(); }, 300); return () => clearInterval(t); }, [rec]); // eslint-disable-line

  const tryLoop = () => {
    if (!rhythmById(loopCfg.id)) return;
    const l = ensureLoop();
    if (l.playing) { l.stop(); setTrying(false); } else { l.set(loopCfg); l.start(); setTrying(true); }
  };

  const start = async () => {
    setErr('');
    try {
      const ac = audioCtx();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
      const mic = ac.createMediaStreamSource(stream);
      const dest = ac.createMediaStreamDestination();
      mic.connect(dest);
      let l = null;
      if (rhythmById(loopCfg.id)) {
        l = ensureLoop(); l.set(loopCfg);
        if (loopCfg.mix) l.out.connect(dest);
        if (!l.playing) l.start();
        setTrying(true);
      }
      const mr = new MediaRecorder(dest.stream, { audioBitsPerSecond: 96000 });
      chunks.current = [];
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      const t0 = Date.now();
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        mic.disconnect();
        if (l) { try { l.out.disconnect(dest); } catch { /* not connected */ } l.stop(); setTrying(false); }
        const type = mr.mimeType || 'audio/webm';
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        const when = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        const file = new File(chunks.current, `${name} ${when}.${ext}`.replace(/[/:]/g, '-'), { type });
        setRec(null); setSecs(0);
        onDone(file, Math.round((Date.now() - t0) / 1000), `${name} · ${when}${rhythmById(loopCfg.id) ? ' · ' + loopLabel(loopCfg) : ''}`);
      };
      mr.start(1000);
      setRec({ mr, stream, t0 });
    } catch { setErr('The microphone could not be opened. Please allow the microphone for this app and try again.'); }
  };
  const stop = () => { if (rec && rec.mr.state !== 'inactive') rec.mr.stop(); };
  const mmss = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;

  return (
    <div className="recorder">
      <div className="recorder-head"><b>Record audio</b>{onClose && !rec && <button className="tiny" aria-label="Close" onClick={() => { loopRef.current?.stop(); setTrying(false); onClose(); }}>✕</button>}</div>
      <div className="small muted">Loop to sing along (optional)</div>
      <LoopPicker value={loopCfg} onChange={setLoopCfg} playing={trying} onPlay={rec ? null : tryLoop} />
      {rhythmById(loopCfg.id) && (
        <label className="loop-mix"><input type="checkbox" checked={loopCfg.mix} disabled={!!rec} onChange={(e) => setLoopCfg({ ...loopCfg, mix: e.target.checked })} /> <span>Put the loop in the recording <span className="muted">(headphones give the cleanest sound)</span></span></label>
      )}
      {rec
        ? <button className="btn rec-big on" onClick={stop}><span className="rec-dot" />Stop · {mmss(secs)}</button>
        : <button className="btn rec-big ready" onClick={start} disabled={typeof MediaRecorder === 'undefined'}><span className="rec-dot" />Start recording</button>}
      {err && <div className="small" style={{ color: 'var(--danger)' }} role="alert">{err}</div>}
    </div>
  );
}
