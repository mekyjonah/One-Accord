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

// The separate recording has the voice on the left and the loop on the right. 32 kHz keeps the memory small.
export async function openTakes(blob) {
  const ac = new OfflineAudioContext(2, 1, 32000);
  const buf = await ac.decodeAudioData(await blob.arrayBuffer());
  if (buf.numberOfChannels < 2) throw new Error('one channel');
  return buf;
}
// Where the singing starts, to listen from there.
export function voiceStart(buf) {
  const d = buf.getChannelData(0), n = Math.round(buf.sampleRate / 10);
  const loud = [];
  for (let i = 0; i + n <= d.length; i += n) { let s = 0; for (let j = i; j < i + n; j += 4) s += d[j] * d[j]; loud.push(s); }
  const top = Math.max(...loud.slice(0, 6000), 0);
  const i = loud.findIndex((v) => top && v > top * 0.1);
  return Math.max(0, i * 0.1 - 1);
}
// Listen to both together. set(late) moves the voice while it plays.
export function playTakes(ac, buf, late, onEnd) {
  const src = ac.createBufferSource(); src.buffer = buf;
  const sp = ac.createChannelSplitter(2), d = ac.createDelay(1), out = ac.createGain();
  d.delayTime.value = late;
  src.connect(sp); sp.connect(out, 0); sp.connect(d, 1); d.connect(out); out.connect(ac.destination);
  src.onended = onEnd;
  src.start(0, voiceStart(buf));
  return { set: (v) => d.delayTime.setTargetAtTime(v, ac.currentTime, 0.02), stop: () => { src.onended = null; try { src.stop(); } catch { /* ended */ } out.disconnect(); } };
}
// Both together as one MP3.
export async function mixTakes(buf, late) {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const v = buf.getChannelData(0), l = buf.getChannelData(1), sh = Math.round(late * buf.sampleRate), n = v.length;
  let peak = 1;
  for (let i = 0; i < n; i++) { const a = Math.abs(v[i] + (i >= sh ? l[i - sh] : 0)); if (a > peak) peak = a; }
  const enc = new Mp3Encoder(1, buf.sampleRate, 96), size = 1152, out = [];
  for (let i = 0, k = 0; i < n; i += size, k++) {
    const pcm = new Int16Array(Math.min(size, n - i));
    for (let j = 0; j < pcm.length; j++) { const q = i + j; pcm[j] = ((v[q] + (q >= sh ? l[q - sh] : 0)) / peak) * 32767; }
    const b = enc.encodeBuffer(pcm); if (b.length) out.push(b);
    if (k % 200 === 199) await new Promise((r) => setTimeout(r, 0)); // keep the page responsive
  }
  const b = enc.flush(); if (b.length) out.push(b);
  return new Blob(out, { type: 'audio/mpeg' });
}
