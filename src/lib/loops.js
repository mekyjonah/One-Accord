// Loop library: backing loops made by the phone itself (Web Audio), so there are no music files to download
// and nothing copyrighted. Each loop follows a tempo (BPM) and a key. Used while recording and on the Loops page.

export const KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export const LOOPS = [
  { id: 'metronome', name: 'Metronome', desc: 'A clear click on every beat, louder on beat one', bpm: 80, keyed: false },
  { id: 'gospel', name: 'Gospel groove', desc: 'Kick, clap on 2 and 4, soft hi-hat', bpm: 92, keyed: false },
  { id: 'afro', name: 'Afro praise', desc: 'Kick, clap, shaker and conga for joyful praise', bpm: 108, keyed: false },
  { id: 'sixeight', name: '6/8 worship', desc: 'Slow 6/8 feel with kick and shaker', bpm: 60, keyed: false, steps: 6 },
  { id: 'pad', name: 'Worship pad', desc: 'Soft sustained chords: 1 – 5 – 6 – 4, one bar each', bpm: 70, keyed: true },
  { id: 'piano', name: 'Piano chords', desc: 'Simple chord hits: 1 – 5 – 6 – 4', bpm: 76, keyed: true },
  { id: 'drone', name: 'Drone', desc: 'Root and fifth held, to find the key and stay in tune', bpm: 60, keyed: true },
];
export const loopById = (id) => LOOPS.find((l) => l.id === id) || null;

const PROG = [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]]; // 1 – 5 – 6 – 4
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

function noiseBuffer(ac) {
  const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

export function createLoop(ac, opts) {
  const out = ac.createGain();
  out.gain.value = opts.volume ?? 0.8;
  let { id, bpm, key } = opts;
  const noise = noiseBuffer(ac);
  let timer = null, step = 0, bar = 0, nextT = 0;
  const live = new Set();

  const env = (g, t, peak, a, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const keep = (node, until) => { live.add(node); node.onended = () => live.delete(node); node.stop(until); };
  const click = (t, accent) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = accent ? 1600 : 1100; env(g, t, accent ? 0.5 : 0.3, 0.002, 0.04); o.connect(g).connect(out); o.start(t); keep(o, t + 0.06); };
  const kick = (t, v = 1) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16); env(g, t, 0.9 * v, 0.003, 0.28); o.connect(g).connect(out); o.start(t); keep(o, t + 0.35); };
  const hiss = (t, f, type, peak, d) => { const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; fl.type = type; fl.frequency.value = f; env(g, t, peak, 0.002, d); s.connect(fl).connect(g).connect(out); s.start(t, Math.random() * 0.5); keep(s, t + d + 0.05); };
  const clap = (t) => { hiss(t, 1700, 'bandpass', 0.55, 0.13); hiss(t + 0.012, 1500, 'bandpass', 0.35, 0.1); };
  const hat = (t, v = 1) => hiss(t, 8000, 'highpass', 0.16 * v, 0.035);
  const shaker = (t, v = 1) => hiss(t, 6000, 'bandpass', 0.12 * v, 0.06);
  const conga = (t, high) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(high ? 330 : 220, t); o.frequency.exponentialRampToValueAtTime(high ? 260 : 170, t + 0.12); env(g, t, 0.35, 0.003, 0.18); o.connect(g).connect(out); o.start(t); keep(o, t + 0.25); };
  const tone = (t, f, dur, peak, type = 'triangle') => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; env(g, t, peak, 0.008, dur); o.connect(g).connect(out); o.start(t); keep(o, t + dur + 0.05); };
  const padChord = (t, notes, dur) => {
    const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900; const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + Math.min(1.2, dur * 0.4)); g.gain.setValueAtTime(0.16, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
    fl.connect(g).connect(out);
    notes.forEach((n) => [-6, 6].forEach((det) => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det; o.connect(fl); o.start(t); keep(o, t + dur + 0.7); }));
  };
  const root = () => 48 + KEYS.indexOf(key || 'C');

  const steps = () => loopById(id)?.steps || 16;
  const stepDur = () => (steps() === 6 ? 60 / bpm / 3 : 60 / bpm / 4);

  function play(t, s, b) {
    const chord = PROG[b % 4].map((x) => root() + 12 + x);
    switch (id) {
      case 'metronome': if (s % 4 === 0) click(t, s === 0); break;
      case 'gospel': if (s === 0 || s === 7 || s === 8 || s === 10) kick(t, s === 0 ? 1 : 0.8); if (s === 4 || s === 12) clap(t); if (s % 2 === 0) hat(t, s % 4 === 0 ? 1 : 0.6); break;
      case 'afro': if (s === 0 || s === 6 || s === 10) kick(t); if (s === 4 || s === 12) clap(t); shaker(t, s % 4 === 2 ? 1.2 : 0.6); if (s === 3 || s === 7 || s === 11) conga(t, false); if (s === 14 || s === 15) conga(t, true); break;
      case 'sixeight': if (s === 0) kick(t); if (s === 3) { kick(t, 0.6); clap(t); } shaker(t, s === 0 || s === 3 ? 1.1 : 0.6); break;
      case 'pad': if (s === 0) padChord(t, chord, stepDur() * 16); break;
      case 'piano': if (s === 0 || s === 8) { chord.forEach((n) => tone(t, hz(n), 1.4, 0.12)); tone(t, hz(root() + PROG[b % 4][0] - 12 + 12), 1.6, 0.16, 'sine'); } break;
      case 'drone': if (s === 0 && b % 2 === 0) padChord(t, [root(), root() + 7, root() + 12], stepDur() * 32); break;
      default: break;
    }
  }

  function tick() {
    while (nextT < ac.currentTime + 0.12) {
      play(nextT, step, bar);
      nextT += stepDur();
      step += 1;
      if (step >= steps()) { step = 0; bar += 1; }
    }
  }
  return {
    out,
    start() { if (timer) return; step = 0; bar = 0; nextT = ac.currentTime + 0.06; tick(); timer = setInterval(tick, 25); },
    stop() {
      clearInterval(timer); timer = null;
      const t = ac.currentTime;
      out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0.0001, t + 0.15);
      setTimeout(() => { live.forEach((n) => { try { n.stop(); } catch { /* ended */ } }); live.clear(); out.gain.value = opts.volume ?? 0.8; }, 200);
    },
    set(p) { if (p.bpm) bpm = p.bpm; if (p.key) key = p.key; if (p.id) { id = p.id; step = 0; } if (p.volume != null) { opts.volume = p.volume; out.gain.value = p.volume; } },
    get playing() { return !!timer; },
  };
}
