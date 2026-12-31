// Voice and loop in time. The singer hears the loop a little late (the phone's way to the speaker or headphones)
// and the voice arrives a little late too (the way from the microphone). Mixed as it comes, the voice is behind the loop,
// so the loop in the recording has to wait exactly as long. Phones only guess that time; the person can correct it after
// recording, and the correction is remembered on this phone.
import { store } from './store.js';

const KEY = 'oa-voice-shift2'; // seconds on top of the phone's own guess
export const MAX_LATE = 0.8;
const clamp = (v) => Math.min(MAX_LATE, Math.max(0, v));
const saved = () => { const v = Number(store.get(KEY)); return Number.isFinite(v) ? v : 0; };
export function guessLate(ac, stream) {
  const out = (ac.baseLatency || 0.01) + (ac.outputLatency || 0.04);
  const mic = stream?.getAudioTracks()[0]?.getSettings?.().latency || 0.01;
  return Math.max(0, out + mic - 0.01); // fitted on Bea's phone (31 Dec 2026): the first guess was 40 ms too much
}
export const startLate = (guess) => clamp(guess + saved());
export const rememberLate = (guess, late) => store.set(KEY, String(late - guess));

// ---------- After recording ----------
// The separate recording has the voice on the left and the loop on the right. It is opened here, the voice is brought to a
// full, even level ("plain") and also polished ("studio"): quieter pauses, less rumble, clearer words, even loudness, a little hall.
// All of it runs on the phone.
const VOICE_DB = -17, LOOP_DB = -22; // how loud they are in the finished recording
const amp = (db) => Math.pow(10, db / 20);

// Loudness of the singing itself (the pauses don't count), and of the pauses, from pieces of 20 ms.
function levels(d, sr) {
  const n = Math.round(sr / 50), rms = new Float32Array(Math.max(1, Math.floor(d.length / n)));
  for (let k = 0; k < rms.length; k++) { let s = 0; const e = Math.min(d.length, (k + 1) * n); for (let i = k * n; i < e; i++) s += d[i] * d[i]; rms[k] = Math.sqrt(s / n); }
  const sorted = Float32Array.from(rms).sort();
  const top = sorted[Math.floor(sorted.length * 0.95)] || 0, floor = sorted[Math.floor(sorted.length * 0.1)] || 0;
  let s = 0, c = 0;
  for (const v of rms) if (v > top * 0.18) { s += v * v; c++; }
  return { n, rms, floor, loud: c ? Math.sqrt(s / c) : 0 };
}
const toLevel = (loud, db) => (loud > 1e-5 ? Math.min(200, amp(db) / loud) : 1);
function buffer(d, sr) { const b = new AudioBuffer({ length: d.length, numberOfChannels: 1, sampleRate: sr }); b.copyToChannel(d, 0); return b; }
function scaled(d, g) { const o = new Float32Array(d.length); for (let i = 0; i < d.length; i++) o[i] = d[i] * g; return o; }

async function studio(d, sr) {
  const { n, rms, floor, loud } = levels(d, sr);
  const g = toLevel(loud, VOICE_DB);
  // Turn the pauses down (opens a moment before a word, closes gently).
  const limit = Math.min(loud * 0.12, Math.max(floor * 2, loud * 0.03));
  const o = new Float32Array(d.length); let now = 0.25;
  for (let k = 0; k * n < d.length; k++) {
    const open = Math.max(rms[k] || 0, rms[k + 1] || 0, rms[k + 2] || 0) > limit;
    const want = open ? 1 : 0.25, next = now + (want - now) * (open ? 0.7 : 0.1);
    for (let i = k * n, e = Math.min(d.length, i + n), j = 0; i < e; i++, j++) o[i] = d[i] * g * (now + ((next - now) * j) / n);
    now = next;
  }
  const ac = new OfflineAudioContext(1, d.length, sr);
  const src = ac.createBufferSource(); src.buffer = buffer(o, sr);
  const eq = (type, f, gain, q = 0.9) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.gain.value = gain; x.Q.value = q; return x; };
  const chain = [eq('highpass', 85, 0, 0.7), eq('peaking', 280, -2.5), eq('peaking', 3200, 3), eq('highshelf', 9000, 3)];
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -26; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.006; comp.release.value = 0.18;
  let x = src; for (const c of [...chain, comp]) { x.connect(c); x = c; }
  x.connect(ac.destination);
  // small warm hall
  const len = Math.round(sr * 1.4), ir = ac.createBuffer(1, len, sr), h = ir.getChannelData(0), pre = Math.round(sr * 0.02);
  for (let i = pre; i < len; i++) h[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.5);
  const rev = ac.createConvolver(); rev.buffer = ir; const soft = eq('lowpass', 5000, 0, 0.5), wet = ac.createGain(); wet.gain.value = 0.2;
  x.connect(rev).connect(soft).connect(wet).connect(ac.destination);
  src.start();
  const out = (await ac.startRendering()).getChannelData(0);
  return buffer(scaled(out, toLevel(levels(out, sr).loud, VOICE_DB)), sr);
}

// blob -> { plain, studio, loop (or null), loopGain, from (second where the singing starts) }
export async function openTakes(blob, secs, hasLoop) {
  const sr = secs <= 240 ? 44100 : 32000; // long recordings: less memory
  let raw = await new OfflineAudioContext(2, 1, sr).decodeAudioData(await blob.arrayBuffer());
  if (hasLoop && raw.numberOfChannels < 2) throw new Error('one channel');
  const v = raw.getChannelData(0);
  const L = levels(v, sr);
  if (L.loud < 1e-5) throw new Error('silent');
  const first = L.rms.findIndex((r) => r > L.loud * 0.3);
  const loop = hasLoop ? buffer(raw.getChannelData(1), sr) : null;
  const loud = loop ? levels(loop.getChannelData(0), sr).loud : 0;
  const plain = buffer(scaled(v, toLevel(L.loud, VOICE_DB)), sr);
  const polished = await studio(v, sr);
  raw = null;
  return { plain, studio: polished, loop, loopGain: loud ? Math.min(1, amp(LOOP_DB) / loud) : 1, from: Math.max(0, first * 0.02 - 1) };
}

// Loud peaks are rounded off instead of crackling.
export function softTop(ac) {
  const inp = ac.createGain(), sh = ac.createWaveShaper(); inp.gain.value = 0.125;
  const c = new Float32Array(8193);
  for (let i = 0; i < c.length; i++) { const x = (i / 4096 - 1) * 8, a = Math.abs(x); c[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }
  sh.curve = c; inp.connect(sh);
  return { in: inp, out: sh };
}
// The same wiring for listening and for saving. s = { late, studio, vol, loopVol }
function wire(ac, take, s) {
  const top = softTop(ac), src = [];
  const add = (buf, ...nodes) => { const b = ac.createBufferSource(); b.buffer = buf; let x = b; for (const nd of nodes) { x.connect(nd); x = nd; } x.connect(top.in); src.push(b); return b; };
  const gp = ac.createGain(), gs = ac.createGain(), gl = ac.createGain(), d = ac.createDelay(1);
  gp.gain.value = s.studio ? 0 : s.vol; gs.gain.value = s.studio ? s.vol : 0; gl.gain.value = take.loopGain * s.loopVol; d.delayTime.value = s.late;
  add(take.plain, gp); add(take.studio, gs); if (take.loop) add(take.loop, d, gl);
  return { src, out: top.out, set: (x) => { const t = ac.currentTime; d.delayTime.setTargetAtTime(x.late, t, 0.02); gp.gain.setTargetAtTime(x.studio ? 0 : x.vol, t, 0.03); gs.gain.setTargetAtTime(x.studio ? x.vol : 0, t, 0.03); gl.gain.setTargetAtTime(take.loopGain * x.loopVol, t, 0.03); } };
}
export function playTakes(ac, take, s, onEnd) {
  const w = wire(ac, take, s);
  w.out.connect(ac.destination);
  w.src[0].onended = onEnd;
  const t = ac.currentTime + 0.05; w.src.forEach((b) => b.start(t, take.from));
  return { set: w.set, stop: () => { w.src[0].onended = null; w.src.forEach((b) => { try { b.stop(); } catch { /* ended */ } }); w.out.disconnect(); } };
}
// Everything together as one MP3.
export async function mixTakes(take, s) {
  const sr = take.plain.sampleRate;
  const ac = new OfflineAudioContext(1, take.plain.length, sr);
  const w = wire(ac, take, s); w.out.connect(ac.destination); w.src.forEach((b) => b.start());
  const [{ Mp3Encoder }, done] = await Promise.all([import('@breezystack/lamejs'), ac.startRendering()]);
  const m = done.getChannelData(0), n = m.length;
  const enc = new Mp3Encoder(1, sr, 128), size = 1152, out = [];
  for (let i = 0, k = 0; i < n; i += size, k++) {
    const pcm = new Int16Array(Math.min(size, n - i));
    for (let j = 0; j < pcm.length; j++) pcm[j] = Math.max(-1, Math.min(1, m[i + j])) * 32767;
    const b = enc.encodeBuffer(pcm); if (b.length) out.push(b);
    if (k % 200 === 199) await new Promise((r) => setTimeout(r, 0)); // keep the page responsive
  }
  const b = enc.flush(); if (b.length) out.push(b);
  return new Blob(out, { type: 'audio/mpeg' });
}
