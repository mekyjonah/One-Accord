import { useEffect, useRef, useState } from 'react';
import { LOOPS, KEYS, loopById, createLoop } from '../lib/loops.js';
import { useLocal } from '../lib/useData.js';

// One audio engine for the whole app (phones allow only a few).
let shared = null;
export function audioCtx() {
  if (!shared) { const AC = window.AudioContext || window.webkitAudioContext; shared = new AC(); }
  if (shared.state === 'suspended') shared.resume();
  return shared;
}

// Choose a loop (or none), its tempo and key, and try it. Used by the recorder and the Loops page.
export function LoopPicker({ value, onChange, playing, onPlay, compact }) {
  const loop = loopById(value.id);
  return (
    <div className={'loop-pick' + (compact ? ' compact' : '')}>
      <div className="loop-chips" role="radiogroup" aria-label="Loop">
        <button role="radio" aria-checked={!value.id} className={'loop-chip' + (!value.id ? ' on' : '')} onClick={() => onChange({ ...value, id: '' })}>No loop</button>
        {LOOPS.map((l) => (
          <button key={l.id} role="radio" aria-checked={value.id === l.id} className={'loop-chip' + (value.id === l.id ? ' on' : '')} onClick={() => onChange({ ...value, id: l.id, bpm: value.id === l.id ? value.bpm : l.bpm })}>{l.name}</button>
        ))}
      </div>
      {loop && (
        <div className="loop-ctl">
          <div className="muted small">{loop.desc}</div>
          <label className="loop-row"><span>Tempo</span>
            <input type="range" min="50" max="150" value={value.bpm} onChange={(e) => onChange({ ...value, bpm: Number(e.target.value) })} aria-label="Tempo in beats per minute" />
            <b>{value.bpm} BPM</b>
          </label>
          {loop.keyed && (
            <label className="loop-row"><span>Key</span>
              <select className="input" value={value.key} onChange={(e) => onChange({ ...value, key: e.target.value })} aria-label="Key">{KEYS.map((k) => <option key={k}>{k}</option>)}</select>
            </label>
          )}
          <label className="loop-row"><span>Volume</span>
            <input type="range" min="0" max="100" value={Math.round(value.volume * 100)} onChange={(e) => onChange({ ...value, volume: Number(e.target.value) / 100 })} aria-label="Loop volume" />
          </label>
          {onPlay && <button className="btn small" onClick={onPlay}>{playing ? '■ Stop the loop' : '▶ Listen to the loop'}</button>}
        </div>
      )}
    </div>
  );
}

// Recorder: pick a loop if you like, then record. The loop plays while you sing and can go into the recording.
// onDone(file, seconds) receives the finished recording.
export default function Recorder({ onDone, onClose, maxSeconds = 900, name = 'Recording' }) {
  const [loopCfg, setLoopCfg] = useLocal('choir-loop', { id: '', bpm: 80, key: 'C', volume: 0.7, mix: true });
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
  useEffect(() => { if (loopRef.current) { loopRef.current.set(loopCfg); if (!loopCfg.id && loopRef.current.playing) { loopRef.current.stop(); setTrying(false); } } }, [loopCfg]);
  useEffect(() => () => { loopRef.current?.stop(); if (rec) { try { rec.mr.stop(); } catch { /* done */ } rec.stream.getTracks().forEach((t) => t.stop()); } }, []); // eslint-disable-line
  useEffect(() => { if (!rec) return; const t = setInterval(() => { const s = Math.round((Date.now() - rec.t0) / 1000); setSecs(s); if (s >= maxSeconds) stop(); }, 300); return () => clearInterval(t); }, [rec]); // eslint-disable-line

  const tryLoop = () => {
    if (!loopCfg.id) return;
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
      if (loopCfg.id) {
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
        onDone(file, Math.round((Date.now() - t0) / 1000), `${name} · ${when}${loopCfg.id ? ' · ' + loopById(loopCfg.id).name : ''}`);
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
      <LoopPicker value={loopCfg} onChange={setLoopCfg} playing={trying} onPlay={rec ? null : tryLoop} compact />
      {loopCfg.id && (
        <label className="loop-mix"><input type="checkbox" checked={loopCfg.mix} disabled={!!rec} onChange={(e) => setLoopCfg({ ...loopCfg, mix: e.target.checked })} /> <span>Put the loop in the recording <span className="muted">(headphones give the cleanest sound)</span></span></label>
      )}
      {rec
        ? <button className="btn rec-big on" onClick={stop}><span className="rec-dot" />Stop · {mmss(secs)}</button>
        : <button className="btn rec-big" onClick={start} disabled={typeof MediaRecorder === 'undefined'}><span className="rec-dot" />Start recording</button>}
      {err && <div className="small" style={{ color: 'var(--danger)' }} role="alert">{err}</div>}
    </div>
  );
}
