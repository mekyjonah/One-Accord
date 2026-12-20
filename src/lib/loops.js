// Loop library: backing loops made by the phone itself (Web Audio), so there are no music files to download
// and nothing copyrighted. Each rhythm has 5 loops with kick and piano (plus its claps); all follow a key and a tempo.

export const KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

// Chord progressions by scale degree; each loop uses one (one chord per bar).
const PROGS = [[1, 4, 5, 1], [1, 5, 6, 4], [1, 6, 4, 5], [1, 4, 1, 5], [6, 4, 1, 5]];
const PROG_NAME = (p) => p.join(' – ');
const DEG = { 1: [0, 'M'], 2: [2, 'm'], 3: [4, 'm'], 4: [5, 'M'], 5: [7, 'M'], 6: [9, 'm'] };
const triad = (root, d) => { const [o, q] = DEG[d]; const r = root + o; return [r, r + (q === 'M' ? 4 : 3), r + 7]; };

// Piano rhythm entries: [step, length in steps, note?] (no note = whole chord; 0/1/2 = one chord note, for broken chords).
const R = (s) => s.split(' ').map((x) => { const [a, b, c] = x.split(':').map(Number); return [a, b || 1, Number.isNaN(c) ? undefined : c]; });

export const RHYTHMS = [
  // Calypso praise: real recorded loops from Bea (Dec 2026), 2-minute clips in public/loops/calypso/. Fixed key and tempo.
  { id: 'calypso', name: 'Calypso praise (2 clap)', desc: 'Recorded praise loops, two claps in every bar', bpm: 136, steps: 16, recorded: true,
    loops: [{ n: 1, url: './loops/calypso/loop-1.mp3', bpm: 140 }, { n: 2, url: './loops/calypso/loop-2.mp3', bpm: 140 }, { n: 3, url: './loops/calypso/loop-3.mp3', bpm: 136 }, { n: 4, url: './loops/calypso/loop-4.mp3', bpm: 126 }, { n: 5, url: './loops/calypso/loop-5.mp3', bpm: 120 }, { n: 6, url: './loops/calypso/loop-6.mp3', bpm: 134 }, { n: 7, url: './loops/calypso/loop-7.mp3', bpm: 96 }, { n: 8, url: './loops/calypso/loop-8.mp3', bpm: 132 }, { n: 9, url: './loops/calypso/loop-9.mp3', bpm: 89 }, { n: 10, url: './loops/calypso/loop-10.mp3', bpm: 136 }, { n: 12, url: './loops/calypso/loop-12.mp3', bpm: 140 }, { n: 13, url: './loops/calypso/loop-13.mp3', bpm: 136 }] },
  { id: 'highlife', name: 'Highlife (3 clap praise)', desc: 'West African highlife, three claps in every bar', bpm: 116, steps: 16, claps: [4, 10, 14], hats: [0, 2, 4, 6, 8, 10, 12, 14],
    loops: [
      { kick: [0, 8], piano: R('0:1:0 3:1:2 6:1:1 8:1:0 10:1:2 12:2') },
      { kick: [0, 6, 8], piano: R('2:2 5:1 8:2 11:1 14:2') },
      { kick: [0, 8, 11], piano: R('0:2 3:2 6:2 10:2 12:1:2 13:1:1 14:2') },
      { kick: [0, 3, 8], piano: R('0:1:0 2:1:1 4:1:2 6:1:1 8:1:0 10:1:1 12:1:2 14:1:1') },
      { kick: [0, 8, 10, 14], piano: R('3:2 6:2 11:2 14:2') },
    ] },
  { id: 'cpraise', name: 'Contemporary praise', desc: 'Modern pop-gospel praise with a steady backbeat', bpm: 122, steps: 16, claps: [4, 12], hats: [0, 2, 4, 6, 8, 10, 12, 14],
    loops: [
      { kick: [0, 8], piano: R('0:2 2:2 4:2 6:2 8:2 10:2 12:2 14:2') },
      { kick: [0, 8, 10], piano: R('0:3 3:3 6:2 8:3 11:3 14:2') },
      { kick: [0, 6, 8], piano: R('0:4 6:2 8:4 14:2') },
      { kick: [0, 3, 8, 11], piano: R('0:2 2:2 4:2 6:1 7:1 8:4 12:4') },
      { kick: [0, 4, 8, 12], piano: R('0:6 6:2 8:6 14:2') },
    ] },
  { id: 'cworship', name: 'Contemporary worship', desc: 'Slow and spacious, long piano chords', bpm: 70, steps: 16, claps: [12], soft: true, hats: [],
    loops: [
      { kick: [0], piano: R('0:16') },
      { kick: [0, 10], piano: R('0:8 8:8') },
      { kick: [0, 8], piano: R('0:6 6:2 8:8') },
      { kick: [0, 7, 10], piano: R('0:2:0 2:2:1 4:2:2 6:2:1 8:2:0 10:2:1 12:4:2') },
      { kick: [0, 3, 8], piano: R('0:3 3:3 6:10') },
    ] },
  { id: 'sixeight', name: '6/8 worship', desc: 'Rolling 6/8 feel, counted 1-2-3 4-5-6', bpm: 60, steps: 12, eighths: true, claps: [3, 9], hats: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    loops: [
      { kick: [0, 6], piano: R('0:3 3:3 6:3 9:3') },
      { kick: [0, 6, 10], piano: R('0:1:0 1:1:1 2:1:2 3:1:1 4:1:2 5:1:1 6:1:0 7:1:1 8:1:2 9:1:1 10:1:2 11:1:1') },
      { kick: [0, 5, 6], piano: R('0:6 6:6') },
      { kick: [0, 3, 6, 9], piano: R('0:2 2:1 3:3 6:2 8:1 9:3') },
      { kick: [0, 8], piano: R('0:1:0 2:1:1 3:3 6:1:0 8:1:1 9:3') },
    ] },
  { id: 'makossa', name: 'Makossa praise', desc: 'Fast Cameroonian makossa groove', bpm: 128, steps: 16, claps: [4, 12], hats: [2, 6, 10, 14],
    loops: [
      { kick: [0, 4, 8, 12], piano: R('1:1 3:1 6:1 9:1 11:1 14:1') },
      { kick: [0, 4, 8, 12], piano: R('0:1:0 2:1:2 3:1:1 6:1:2 8:1:0 10:1:2 11:1:1 14:1:2') },
      { kick: [0, 3, 8, 12], piano: R('2:1 3:1 6:2 10:1 11:1 14:2') },
      { kick: [0, 4, 6, 8, 12], piano: R('0:2 3:1 5:1 8:2 11:1 13:1') },
      { kick: [0, 4, 8, 11, 12], piano: R('1:1 2:1 5:1 6:1 9:1 10:1 13:1 14:1') },
    ] },
  { id: 'metronome', name: 'Metronome', desc: 'A clear click on every beat, louder on beat one', bpm: 80, steps: 16, simple: true },
  { id: 'pad', name: 'Worship pad', desc: 'Soft held chords: 1 – 5 – 6 – 4', bpm: 70, steps: 16, simple: true },
  { id: 'drone', name: 'Drone', desc: 'Root and fifth held, to find the key and stay in tune', bpm: 60, steps: 16, simple: true },
];
export const rhythmById = (id) => RHYTHMS.find((r) => r.id === id) || null;
// The numbers of a rhythm's loops (recorded loops keep their own numbers, e.g. 1–10, 12, 13).
export const loopNums = (r) => (r?.loops ? r.loops.map((l, i) => l.n ?? i + 1) : []);
const loopOf = (r, n) => r.loops.find((l, i) => (l.n ?? i + 1) === n) || r.loops[0];
// Every loop as its own entry (for lists): { key: 'calypso-1', rhythm, n, prog }
export const ALL_LOOPS = RHYTHMS.flatMap((r) => (r.loops
  ? r.loops.map((l, i) => ({ key: `${r.id}-${l.n ?? i + 1}`, rhythm: r, n: l.n ?? i + 1, prog: r.recorded ? '' : PROG_NAME(PROGS[i]) }))
  : [{ key: r.id, rhythm: r, n: 0, prog: '' }]));
export const loopKey = (cfg) => { const r = rhythmById(cfg?.id); if (!r) return ''; return r.loops ? `${r.id}-${cfg.n || loopNums(r)[0]}` : r.id; };
export const loopLabel = (cfg) => { const r = rhythmById(cfg?.id); if (!r) return ''; return r.loops ? `${r.name} · Loop ${cfg.n || loopNums(r)[0]}` : r.name; };

// Recorded loops are fetched once and kept.
const buffers = new Map();
function loadBuffer(ac, url) {
  if (!buffers.has(url)) buffers.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error('Loop not found'); return r.arrayBuffer(); }).then((b) => new Promise((ok, bad) => ac.decodeAudioData(b, ok, bad))).catch((e) => { buffers.delete(url); throw e; }));
  return buffers.get(url);
}
// kept for older code: the rhythm by id
export const loopById = rhythmById;

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

function noiseBuffer(ac) {
  const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

// Listen to the key: the worship pad plays that key's chord (root, third, fifth, with the low root). Returns a stop function.
export function playKey(ac, key, volume = 0.8, seconds = 5) {
  const out = ac.createGain(); out.gain.value = volume; out.connect(ac.destination);
  const r = 48 + KEYS.indexOf(key || 'C');
  const t = ac.currentTime + 0.03;
  const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1100; const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.2, t + 0.6); g.gain.setValueAtTime(0.2, t + seconds - 1.2); g.gain.linearRampToValueAtTime(0.0001, t + seconds);
  fl.connect(g).connect(out);
  const oscs = [];
  [r - 12, r, r + 4, r + 7, r + 12].forEach((nn) => [-7, 7].forEach((det) => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(nn); o.detune.value = det; o.connect(fl); o.start(t); o.stop(t + seconds + 0.1); oscs.push(o); }));
  return () => { const now = ac.currentTime; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0.0001, now + 0.15); oscs.forEach((o) => { try { o.stop(now + 0.2); } catch { /* done */ } }); setTimeout(() => out.disconnect(), 400); };
}

// opts: { id: rhythm id, n: loop 1-5, bpm, key, volume }
export function createLoop(ac, opts) {
  const out = ac.createGain();
  out.gain.value = opts.volume ?? 0.8;
  let { id, bpm, key } = opts;
  let n = opts.n || 1;
  const noise = noiseBuffer(ac);
  let timer = null, step = 0, bar = 0, nextT = 0;
  const live = new Set();

  const env = (g, t, peak, a, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const keep = (node, until) => { live.add(node); node.onended = () => live.delete(node); node.stop(until); };
  const click = (t, accent) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = accent ? 1600 : 1100; env(g, t, accent ? 0.5 : 0.3, 0.002, 0.04); o.connect(g).connect(out); o.start(t); keep(o, t + 0.06); };
  const kick = (t, v = 1) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16); env(g, t, 0.9 * v, 0.003, 0.28); o.connect(g).connect(out); o.start(t); keep(o, t + 0.35); };
  const hiss = (t, f, type, peak, d) => { const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; fl.type = type; fl.frequency.value = f; env(g, t, peak, 0.002, d); s.connect(fl).connect(g).connect(out); s.start(t, Math.random() * 0.5); keep(s, t + d + 0.05); };
  const clap = (t, v = 1) => { hiss(t, 1700, 'bandpass', 0.55 * v, 0.13); hiss(t + 0.012, 1500, 'bandpass', 0.35 * v, 0.1); hiss(t + 0.024, 1300, 'bandpass', 0.25 * v, 0.12); };
  const hat = (t, v = 1) => hiss(t, 8000, 'highpass', 0.12 * v, 0.035);
  // Piano-like note: a bright triangle with a soft sine an octave up, quick attack, natural fade.
  const piano = (t, midi, dur, v = 1) => {
    const g = ac.createGain(); const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(900, t + Math.max(0.3, dur));
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11 * v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.05 * v, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.35);
    fl.connect(g).connect(out);
    [['triangle', 1, 1], ['sine', 2, 0.35]].forEach(([type, mult, lv]) => { const o = ac.createOscillator(), og = ac.createGain(); o.type = type; o.frequency.value = hz(midi) * mult; og.gain.value = lv; o.connect(og).connect(fl); o.start(t); keep(o, t + dur + 0.4); });
  };
  const padChord = (t, notes, dur) => {
    const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900; const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + Math.min(1.2, dur * 0.4)); g.gain.setValueAtTime(0.16, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
    fl.connect(g).connect(out);
    notes.forEach((nn) => [-6, 6].forEach((det) => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(nn); o.detune.value = det; o.connect(fl); o.start(t); keep(o, t + dur + 0.7); }));
  };
  const root = () => 48 + KEYS.indexOf(key || 'C');
  const rh = () => rhythmById(id);
  const loopKeyOf = () => `${id}-${n}`;
  const steps = () => rh()?.steps || 16;
  const stepDur = () => (rh()?.eighths ? 60 / bpm / 3 : 60 / bpm / 4);

  // Recorded loops: the 2-minute clip plays again and again, with a soft 1.5 s crossfade at each join.
  const XF = 1.5;
  let fileBuf = null, fileNext = 0, fileUrl = '';
  const fileChunk = (t) => {
    const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = fileBuf;
    const d = fileBuf.duration;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + XF); g.gain.setValueAtTime(1, t + d - XF); g.gain.linearRampToValueAtTime(0.0001, t + d);
    src.connect(g).connect(out); src.start(t); keep(src, t + d + 0.05);
    fileNext = t + d - XF;
  };
  async function startFile() {
    const r = rh(); const L = loopOf(r, n); fileUrl = L.url;
    try { fileBuf = await loadBuffer(ac, L.url); } catch { fileBuf = null; return; }
    if (!timer || fileUrl !== L.url) return;
    const t = ac.currentTime + 0.05;
    // first chunk starts at full volume
    const src = ac.createBufferSource(); src.buffer = fileBuf; const g = ac.createGain(); const d = fileBuf.duration;
    g.gain.setValueAtTime(1, t); g.gain.setValueAtTime(1, t + d - XF); g.gain.linearRampToValueAtTime(0.0001, t + d);
    src.connect(g).connect(out); src.start(t); keep(src, t + d + 0.05); fileNext = t + d - XF;
  }

  function play(t, s, b) {
    const r = rh(); if (!r || r.recorded) return;
    const sd = stepDur();
    if (r.simple) {
      const chord = triad(root() + 12, PROGS[1][b % 4]);
      if (id === 'metronome' && s % 4 === 0) click(t, s === 0);
      if (id === 'pad' && s === 0) padChord(t, chord, sd * 16);
      if (id === 'drone' && s === 0 && b % 2 === 0) padChord(t, [root(), root() + 7, root() + 12], sd * 32);
      return;
    }
    const L = loopOf(r, n);
    const prog = PROGS[(n - 1) % PROGS.length];
    const deg = prog[b % 4];
    const chord = triad(root() + 12, deg);
    if (L.kick.includes(s)) kick(t, s === 0 ? 1 : 0.8);
    if (r.claps.includes(s)) clap(t, r.soft ? 0.5 : 1);
    if (r.hats.includes(s)) hat(t, s % 4 === 0 ? 1 : 0.7);
    // left hand: the chord's root, low
    if (s === 0 || (!r.eighths && s === 8 && r.id !== 'cworship')) piano(t, triad(root() - 12, deg)[0], sd * (r.eighths ? 6 : 8), 1.3);
    if (r.eighths && s === 6) piano(t, triad(root() - 12, deg)[0], sd * 6, 1.1);
    for (const [at, len, note] of L.piano) if (at === s) {
      if (note === undefined) chord.forEach((m) => piano(t, m, sd * len, 0.8));
      else piano(t, chord[note], sd * len, 1);
    }
  }

  function tick() {
    if (rh()?.recorded) { if (fileBuf && fileNext && fileNext < ac.currentTime + 0.5) fileChunk(fileNext); return; }
    while (nextT < ac.currentTime + 0.12) {
      play(nextT, step, bar);
      nextT += stepDur();
      step += 1;
      if (step >= steps()) { step = 0; bar += 1; }
    }
  }
  return {
    out,
    start() { if (timer) return; step = 0; bar = 0; nextT = ac.currentTime + 0.06; fileNext = 0; fileBuf = null; timer = setInterval(tick, 25); if (rh()?.recorded) startFile(); else tick(); },
    stop() {
      clearInterval(timer); timer = null;
      const t = ac.currentTime;
      out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0.0001, t + 0.15);
      setTimeout(() => { live.forEach((x) => { try { x.stop(); } catch { /* ended */ } }); live.clear(); out.gain.value = opts.volume ?? 0.8; }, 200);
    },
    set(p) {
      if (p.bpm) bpm = p.bpm; if (p.key) key = p.key;
      const was = loopKeyOf();
      if (p.id && p.id !== id) { id = p.id; step = 0; }
      if (p.n) n = p.n;
      // switching to or between recorded loops while playing: start the new clip
      if (timer && loopKeyOf() !== was && (rhythmById(id)?.recorded || was.startsWith('calypso'))) { live.forEach((x) => { try { x.stop(); } catch { /* ended */ } }); live.clear(); fileBuf = null; fileNext = 0; step = 0; nextT = ac.currentTime + 0.06; if (rh()?.recorded) startFile(); }
      if (p.volume != null) { opts.volume = p.volume; out.gain.value = p.volume; }
    },
    get playing() { return !!timer; },
  };
}
