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
  // Recorded loops from Bea (Dec 2026): each file = 0.5 s lead-in + one loop of exactly `len` seconds (whole bars) + 0.5 s tail,
  // cut on the beat and set to the same loudness, so it repeats without a jump. Key stays; speed can change (pitch kept).
  { id: 'calypso', name: 'Calypso praise (2 clap)', desc: 'Recorded praise loops, two claps in every bar', bpm: 136, steps: 16, recorded: true,
    loops: [{ n: 1, url: './loops/calypso/loop-1.mp3', len: 118.94524 }, { n: 2, url: './loops/calypso/loop-2.mp3', len: 126.85714 }, { n: 3, url: './loops/calypso/loop-3.mp3', len: 118.26141 }, { n: 4, url: './loops/calypso/loop-4.mp3', len: 121.90476 }, { n: 5, url: './loops/calypso/loop-5.mp3', len: 120.0 }, { n: 6, url: './loops/calypso/loop-6.mp3', len: 115.9322 }, { n: 7, url: './loops/calypso/loop-7.mp3', len: 118.73764 }, { n: 8, url: './loops/calypso/loop-8.mp3', len: 116.0 }, { n: 9, url: './loops/calypso/loop-9.mp3', len: 112.83583 }, { n: 10, url: './loops/calypso/loop-10.mp3', len: 113.77778 }, { n: 12, url: './loops/calypso/loop-12.mp3', len: 117.69231 }, { n: 13, url: './loops/calypso/loop-13.mp3', len: 133.13868 }] },
  { id: 'highlife', name: 'Highlife (3 clap praise)', desc: 'Recorded highlife praise loops, three claps in every bar', bpm: 116, steps: 16, recorded: true,
    loops: [{ n: 14, url: './loops/highlife/loop-14.mp3', len: 130.90907 }, { n: 20, url: './loops/highlife/loop-20.mp3', len: 120.0 }, { n: 21, url: './loops/highlife/loop-21.mp3', len: 120.0 }] },
  { id: 'cpraise', name: 'Contemporary praise', desc: 'Modern pop-gospel praise with a steady backbeat', bpm: 122, steps: 16, claps: [4, 12], hats: [0, 2, 4, 6, 8, 10, 12, 14],
    loops: [
      { kick: [0, 8], piano: R('0:2 2:2 4:2 6:2 8:2 10:2 12:2 14:2') },
      { kick: [0, 8, 10], piano: R('0:3 3:3 6:2 8:3 11:3 14:2') },
      { kick: [0, 6, 8], piano: R('0:4 6:2 8:4 14:2') },
      { kick: [0, 3, 8, 11], piano: R('0:2 2:2 4:2 6:1 7:1 8:4 12:4') },
      { kick: [0, 4, 8, 12], piano: R('0:6 6:2 8:6 14:2') },
    ] },
  { id: 'cworship', name: 'Contemporary worship', desc: 'Recorded worship loops, slow and spacious', bpm: 70, steps: 16, recorded: true,
    loops: [{ n: 1, url: './loops/worship/loop-1.mp3', len: 120.0 }, { n: 2, url: './loops/worship/loop-2.mp3', len: 120.0 }, { n: 3, url: './loops/worship/loop-3.mp3', len: 119.99977 }, { n: 4, url: './loops/worship/loop-4.mp3', len: 116.75676 }, { n: 5, url: './loops/worship/loop-5.mp3', len: 121.6 }, { n: 6, url: './loops/worship/loop-6.mp3', len: 124.8 }, { n: 7, url: './loops/worship/loop-7.mp3', len: 120.0 }, { n: 8, url: './loops/worship/loop-8.mp3', len: 120.0 }, { n: 9, url: './loops/worship/loop-9.mp3', len: 128.0 }, { n: 10, url: './loops/worship/loop-10.mp3', len: 120.0 }, { n: 11, url: './loops/worship/loop-11.mp3', len: 119.99998 }, { n: 12, url: './loops/worship/loop-12.mp3', len: 112.49982 }, { n: 13, url: './loops/worship/loop-13.mp3', len: 120.0 }, { n: 14, url: './loops/worship/loop-14.mp3', len: 117.67741 }, { n: 15, url: './loops/worship/loop-15.mp3', len: 120.0 }, { n: 16, url: './loops/worship/loop-16.mp3', len: 116.47059 }, { n: 17, url: './loops/worship/loop-17.mp3', len: 120.0 }, { n: 18, url: './loops/worship/loop-18.mp3', len: 128.0 }, { n: 19, url: './loops/worship/loop-19.mp3', len: 117.59531 }, { n: 20, url: './loops/worship/loop-20.mp3', len: 123.42857 }] },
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

// Change the speed of a recorded loop without changing its key (WSOLA time-stretch).
// The loop is treated as a circle, so the stretched loop repeats without a jump. Results are kept per loop and speed.
const stretched = new Map();
export async function stretchLoop(ac, buf, start, len, speed, url) {
  const key = url + '@' + speed.toFixed(3);
  if (stretched.has(key)) return stretched.get(key);
  await new Promise((r) => setTimeout(r, 0));
  const ch = buf.numberOfChannels, sr = buf.sampleRate;
  const src = []; for (let c = 0; c < ch; c++) src.push(buf.getChannelData(c).subarray(start, start + len));
  const N = 2048, Hs = 1024, Ha = Hs * speed, D = 4; // frame, out hop, in hop, decimation for the search
  const outLen = Math.round(len / speed);
  const frames = Math.ceil(outLen / Hs);
  // small mono copy (with wrap-around room) for finding the best match
  const ml = Math.floor(len / D);
  const tol = 512 / D, cl = 512 / D; // search ±512 samples, compare 512 samples
  const pad = tol + cl + 4;
  const mono = new Float32Array(ml + 2 * pad);
  for (let i = -pad; i < ml + pad; i++) { const j = ((i % ml) + ml) % ml; let v = 0; for (let c = 0; c < ch; c++) v += src[c][j * D]; mono[i + pad] = v; }
  const mAt = (q) => ((Math.round(q) % ml) + ml) % ml + pad; // index into mono for a decimated position
  const corr = (a0, b0) => { let s = 0; for (let i = 0; i < cl; i++) s += mono[a0 + i] * mono[b0 + i]; return s; };
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const outs = []; for (let c = 0; c < ch; c++) outs.push(new Float32Array(outLen));
  const norm = new Float32Array(outLen);
  let prev = 0;
  for (let k = 0; k < frames; k++) {
    if (k % 400 === 399) await new Promise((r) => setTimeout(r, 0)); // keep the page responsive
    const nominal = Math.round(k * Ha);
    let pos = nominal;
    if (k > 0) {
      const na = mAt((prev + Hs) / D), base = nominal / D;
      let best = -Infinity, bd = 0;
      for (let d = -tol; d <= tol; d += 4) { const v = corr(na, mAt(base + d) ); if (v > best) { best = v; bd = d; } }
      const c0 = bd;
      for (let d = c0 - 3; d <= c0 + 3; d++) { if (d === c0) continue; const v = corr(na, mAt(base + d)); if (v > best) { best = v; bd = d; } }
      pos = nominal + bd * D;
    }
    prev = pos;
    const o = k * Hs;
    let si = ((pos % len) + len) % len, oi = o % outLen;
    for (let i = 0; i < N; i++) {
      const w = win[i];
      for (let c = 0; c < ch; c++) outs[c][oi] += src[c][si] * w;
      norm[oi] += w;
      if (++si === len) si = 0;
      if (++oi === outLen) oi = 0;
    }
  }
  const res = ac.createBuffer(ch, outLen, sr);
  for (let c = 0; c < ch; c++) { const o = outs[c]; for (let i = 0; i < outLen; i++) o[i] /= norm[i] > 0.05 ? norm[i] : 1; res.copyToChannel(o, c); }
  stretched.set(key, res);
  return res;
}

// Listen to the key: the key's chord on piano, struck twice in the middle octave and twice in the high octave, slowly, then held. Returns a stop function.
// "Listen to the key": the key's chord on a grand piano, slowly, 4 times in the middle octave and
// 4 times in the high octave, over a soft worship pad that holds the same chord underneath.
export const KEY_PREVIEW_SECONDS = 20;
export function playKey(ac, key, volume = 0.8) {
  const out = ac.createGain(); out.gain.value = volume; out.connect(ac.destination);
  // small hall: generated reverb tail
  const rev = ac.createConvolver(); const len = Math.floor(ac.sampleRate * 2.4); const ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  rev.buffer = ir; const wet = ac.createGain(); wet.gain.value = 0.22; rev.connect(wet).connect(out);
  const bus = ac.createGain(); bus.connect(out); bus.connect(rev);
  const r = 48 + KEYS.indexOf(key || 'C');
  const t0 = ac.currentTime + 0.08;
  const STRIKE = 2.0; // seconds between strikes
  // Grand piano note: slightly stretched partials, the high ones fade first, a soft hammer knock.
  const piano = (t, midi, v) => {
    const f = hz(midi); const g = ac.createGain(); g.connect(bus);
    const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(Math.min(9000, f * 9), t); fl.frequency.exponentialRampToValueAtTime(Math.min(4000, f * 4), t + 1.5); fl.connect(g);
    const end = t + STRIKE + 0.9;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004);
    g.gain.setValueAtTime(v, t + STRIKE - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, end); // damper when the next strike comes
    for (let n = 1; n <= 8; n++) {
      const fn = f * n * Math.sqrt(1 + 0.0004 * n * n); if (fn > 12000) break;
      const amp = 0.09 / Math.pow(n, 1.15); const T = 3.2 / (1 + 0.7 * (n - 1)) * (220 / Math.max(110, f)) ** 0.3;
      [-1.5, 1.5].forEach((det) => {
        const o = ac.createOscillator(), og = ac.createGain(); o.frequency.value = fn; o.detune.value = det;
        og.gain.setValueAtTime(amp, t); og.gain.exponentialRampToValueAtTime(amp * 0.25, t + 0.35); og.gain.exponentialRampToValueAtTime(Math.max(1e-5, amp * Math.exp(-STRIKE / T) * 0.25), t + STRIKE);
        o.connect(og).connect(fl); o.start(t); o.stop(end + 0.05);
      });
    }
    const nb = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.03), ac.sampleRate); const nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / nd.length);
    const ns = ac.createBufferSource(), nf = ac.createBiquadFilter(), ng = ac.createGain(); ns.buffer = nb; nf.type = 'bandpass'; nf.frequency.value = Math.min(5000, f * 6); ng.gain.value = v * 0.15;
    ns.connect(nf).connect(ng).connect(bus); ns.start(t);
  };
  const chord = (t, base, v) => [0, 4, 7].forEach((x, i) => piano(t + i * 0.012, base + x, v));
  for (let i = 0; i < 4; i++) chord(t0 + i * STRIKE, r, 0.9);
  for (let i = 0; i < 4; i++) chord(t0 + (4 + i) * STRIKE, r + 12, 0.75);
  // Worship pad underneath, quieter, holding the same chord the whole time
  const padEnd = t0 + 8 * STRIKE + 2.5;
  const pf = ac.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 1100; pf.Q.value = 0.3;
  const pg = ac.createGain(); pg.gain.setValueAtTime(0.0001, t0); pg.gain.linearRampToValueAtTime(0.045, t0 + 1.5); pg.gain.setValueAtTime(0.045, padEnd - 2.5); pg.gain.linearRampToValueAtTime(0.0001, padEnd);
  pf.connect(pg); pg.connect(out); pg.connect(rev);
  [r - 12, r - 5, r, r + 4, r + 7].forEach((m) => [-7, 0, 7].forEach((det) => {
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det; o.connect(pf); o.start(t0); o.stop(padEnd + 0.1);
  }));
  return () => { out.gain.cancelScheduledValues(ac.currentTime); out.gain.setValueAtTime(out.gain.value, ac.currentTime); out.gain.linearRampToValueAtTime(0.0001, ac.currentTime + 0.15); setTimeout(() => out.disconnect(), 250); };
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

  // Recorded loops: the loop part of the clip repeats sample-exact (AudioBufferSourceNode loop); speed via stretchLoop.
  let fileSrc = null, fileUrl = '', fileGen = 0;
  async function startFile() {
    const gen = ++fileGen;
    const r = rh(); const L = loopOf(r, n); fileUrl = L.url;
    let buf;
    try { buf = await loadBuffer(ac, L.url); } catch { return; }
    if (!timer || gen !== fileGen) return;
    const speed = (opts.speed || 100) / 100;
    const start = Math.round(0.5 * buf.sampleRate), len = Math.round(L.len * buf.sampleRate);
    let use = buf, ls = start / buf.sampleRate, le = (start + len) / buf.sampleRate;
    if (Math.abs(speed - 1) > 0.004) { use = await stretchLoop(ac, buf, start, len, speed, L.url); if (!timer || gen !== fileGen) return; ls = 0; le = use.duration; }
    const src = ac.createBufferSource(); src.buffer = use; src.loop = true; src.loopStart = ls; src.loopEnd = le;
    const g = ac.createGain(); const t = ac.currentTime + 0.04;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + 0.03);
    src.connect(g).connect(out); src.start(t, ls); live.add(src);
    const old = fileSrc; fileSrc = { src, g };
    if (old) { old.g.gain.setValueAtTime(1, t); old.g.gain.linearRampToValueAtTime(0.0001, t + 0.05); try { old.src.stop(t + 0.06); } catch { /* done */ } live.delete(old.src); }
  }
  let speedTimer = null;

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
    if (rh()?.recorded) return;
    while (nextT < ac.currentTime + 0.12) {
      play(nextT, step, bar);
      nextT += stepDur();
      step += 1;
      if (step >= steps()) { step = 0; bar += 1; }
    }
  }
  return {
    out,
    start() { if (timer) return; step = 0; bar = 0; nextT = ac.currentTime + 0.06; fileSrc = null; timer = setInterval(tick, 25); if (rh()?.recorded) startFile(); else tick(); },
    stop() {
      clearInterval(timer); timer = null; fileGen++; fileSrc = null; clearTimeout(speedTimer);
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
      const wasRec = !!rhythmById(was.replace(/-\d+$/, ''))?.recorded;
      if (timer && loopKeyOf() !== was && (rhythmById(id)?.recorded || wasRec)) { live.forEach((x) => { try { x.stop(); } catch { /* ended */ } }); live.clear(); fileSrc = null; step = 0; nextT = ac.currentTime + 0.06; if (rh()?.recorded) startFile(); }
      if (p.speed && p.speed !== opts.speed) { opts.speed = p.speed; if (timer && rh()?.recorded) { clearTimeout(speedTimer); speedTimer = setTimeout(startFile, 350); } }
      if (p.volume != null) { opts.volume = p.volume; out.gain.value = p.volume; }
    },
    get playing() { return !!timer; },
  };
}
