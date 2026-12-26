// Plays the keys, listens to the microphone and runs the rounds of a vocal lesson.
// The piano is silent while the person sings, so the microphone hears only the voice.
// Nothing is recorded or sent: each moment of sound is turned into a note number and forgotten.
import { audioCtx } from '../components/Recorder.jsx';
import { planRound, detectPitch, voiceGate, judgeNote, judgeRound, bestLag, beatSeconds, roundCounts, setIndexAt } from './vocal.js';

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

function piano(ac, out, t, midi, dur, v = 1) {
  const g = ac.createGain(), fl = ac.createBiquadFilter();
  fl.type = 'lowpass'; fl.frequency.setValueAtTime(4200, t); fl.frequency.exponentialRampToValueAtTime(1100, t + Math.max(0.4, dur));
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3 * v, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.12 * v, t + Math.max(0.1, dur * 0.7)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
  fl.connect(g).connect(out);
  [[1, 1], [2, 0.4], [3, 0.18], [4, 0.08]].forEach(([m, lv]) => {
    const o = ac.createOscillator(), og = ac.createGain();
    o.type = m === 1 ? 'triangle' : 'sine'; o.frequency.value = hz(midi) * m; og.gain.value = lv;
    o.connect(og).connect(fl); o.start(t); o.stop(t + dur + 0.15);
  });
}
function tick(ac, out, t) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = 'square'; o.frequency.value = 1500;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  o.connect(g).connect(out); o.start(t); o.stop(t + 0.05);
}

export async function openMic() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser can’t use the microphone. Open the app in Chrome or Safari.');
  try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch { throw new Error('The app can’t hear you. Allow the microphone for One Accord in your phone’s settings, then try again.'); }
}

// opts: { lesson, voice, seconds (already done), target, tempo, onView(view), onRound(result), onPause(reason) }
export async function startTraining(opts) {
  const ac = audioCtx();
  const stream = await openMic();
  const src = ac.createMediaStreamSource(stream);
  const an = ac.createAnalyser(); an.fftSize = 4096;
  // Rumble and hiss are taken away first, so that a soft voice stands out.
  const rumble = ac.createBiquadFilter(); rumble.type = 'highpass'; rumble.frequency.value = 85;
  const hiss = ac.createBiquadFilter(); hiss.type = 'lowpass'; hiss.frequency.value = 2500;
  src.connect(rumble).connect(hiss).connect(an);
  const buf = new Float32Array(an.fftSize);
  const speaker = () => { const g = ac.createGain(); g.gain.value = 0.9; g.connect(ac.destination); return g; };
  const silence = (g) => { g.gain.cancelScheduledValues(ac.currentTime); g.gain.value = 0; setTimeout(() => g.disconnect(), 100); };
  let out = speaker();
  let tempo = opts.tempo;
  let lag = 0.2; // how late the voice arrives; learned from round to round
  let wake = null;
  const keepAwake = () => navigator.wakeLock?.request('screen').then((w) => { if (stopped) w.release(); else wake = w; }).catch(() => {});

  let stopped = false, timer = null;
  let seconds = opts.seconds || 0, turn = 0, setIdx = -1, unheard = 0;
  let r = null; // the running round
  let clock = ac.currentTime, clockSeen = performance.now();

  function begin() {
    const now = setIndexAt(seconds);
    const fresh = now !== setIdx;
    if (fresh) { setIdx = now; turn = 0; }
    const plan = planRound(opts.lesson, setIdx, turn, opts.voice);
    const beat = beatSeconds(plan.set, tempo);
    const t0 = ac.currentTime + 0.15 + (fresh ? 5 : 0); // a new set starts with a moment to read what comes
    // chord, then the example, then two ticks, then the singer
    [0, 4, 7].forEach((x) => piano(ac, out, t0, plan.root + x, beat * 1.7, 0.5));
    let t = t0 + beat * 2;
    const example = [];
    if (plan.set.example) { for (const n of plan.notes) { piano(ac, out, t, n.midi, n.beats * beat * 0.95); example.push([t, t + n.beats * beat]); t += n.beats * beat; } }
    tick(ac, out, t); tick(ac, out, t + beat); const cue = t; t += beat * 2;
    const sing = plan.notes.map((n) => { const s = [t, t + n.beats * beat]; t += n.beats * beat; return s; });
    r = { plan, t0, start: ac.currentTime, example, cue, sing, end: t + beat, frames: [], quiet: [], loudest: 0, results: plan.notes.map(() => null), offs: plan.notes.map(() => 0) };
  }

  function finishRound() {
    // Judge the whole round again with the timing that fits this singer, and remember it for the next one.
    const targets = r.plan.notes.map((n) => n.midi);
    const fit = bestLag(r.frames, r.sing, targets, lag);
    judgeRound(r.frames, r.sing, targets, fit).forEach((j, i) => { r.results[i] = j.result; r.offs[i] = j.off; });
    lag = lag * 0.4 + fit * 0.6;
    const loudest = r.loudest;
    const heard = r.results.filter((x) => x !== 'silent').length;
    const counts = roundCounts(r.results);
    if (counts) { seconds += Math.round(ac.currentTime - r.start); unheard = 0; } else unheard += 1;
    const complete = seconds >= opts.target;
    const res = { counts, seconds, complete, setChanged: setIndexAt(seconds) !== setIdx, notes: counts ? r.results.length : 0, heard: counts ? heard : 0, hits: counts ? r.results.filter((x) => x === 'hit').length : 0, results: r.results, names: r.plan.notes.map((n) => n.name) };
    turn += 1;
    if (complete) stop();
    opts.onRound(res);
    if (complete || stopped) return;
    if (unheard >= 2) { stop(); opts.onPause(loudest === 0 ? 'mute' : 'silent'); return; }
    begin();
  }

  function step() {
    const now = ac.currentTime;
    // The phone took the sound away (a call, another app): stop here, the round starts again later.
    if (now !== clock) { clock = now; clockSeen = performance.now(); } else if (performance.now() - clockSeen > 1500) { stop(); opts.onPause('sound'); return; }
    if (!stream.active || stream.getAudioTracks()[0]?.readyState === 'ended') { stop(); opts.onPause('sound'); return; }
    let phase = 'get', idx = -1, midi = null, level = 0;
    if (now < r.t0) phase = 'intro';
    else if (r.example.length && now >= r.example[0][0] && now < r.cue) { phase = 'listen'; idx = r.example.findIndex(([a, b]) => now >= a && now < b); }
    else if (now >= r.cue && now < r.sing[0][0]) {
      phase = 'ready';
      // between the two ticks the room is silent: this is how loud the noise is here
      const beat = (r.sing[0][0] - r.cue) / 2, since = (now - r.cue) % beat;
      if (since > beat * 0.6 && now < r.cue + beat) { an.getFloatTimeDomainData(buf); r.quiet.push(detectPitch(buf, ac.sampleRate).level); }
    }
    else if (now >= r.sing[0][0]) {
      phase = 'sing'; idx = r.sing.findIndex(([a, b]) => now >= a && now < b);
      an.getFloatTimeDomainData(buf);
      const p = detectPitch(buf, ac.sampleRate);
      r.gate ??= voiceGate(r.quiet);
      level = p.level; r.loudest = Math.max(r.loudest, level);
      midi = level >= r.gate ? p.midi : null;
      r.frames.push({ t: now, midi });
      r.sing.forEach(([a, b], i) => {
        const l = Math.min(lag, 0.6 * (b - a));
        if (r.results[i] !== null || now < b + l) return;
        const j = judgeNote(r.frames.filter((f) => f.t >= a + l + (b - a) * 0.25 && f.t < b + l), r.plan.notes[i].midi);
        r.results[i] = j.result; r.offs[i] = j.off;
      });
    }
    const span = r.sing[0][0] <= now ? [r.sing[0][0], r.sing[r.sing.length - 1][1]] : null;
    opts.onView({ phase, idx, midi, level, plan: r.plan, setIdx, results: r.results.slice(), offs: r.offs.slice(), at: span ? Math.min(1, (now - span[0]) / (span[1] - span[0])) : 0 });
    if (now >= r.end && now >= r.sing[r.sing.length - 1][1] + 0.7 && r.results.every((x) => x !== null)) finishRound();
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onHide);
    stream.getTracks().forEach((t) => t.stop());
    src.disconnect();
    silence(out);
    wake?.release().catch(() => {});
  }
  const onHide = () => { if (document.hidden && !stopped) { stop(); opts.onPause('hidden'); } };
  document.addEventListener('visibilitychange', onHide);
  keepAwake();
  begin();
  timer = setInterval(step, 30);
  // Another tempo: the round starts again at once, in the same key.
  const setTempo = (id) => { if (stopped || id === tempo) return; tempo = id; silence(out); out = speaker(); begin(); };
  return { stop, setTempo };
}
