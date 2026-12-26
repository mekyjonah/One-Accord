// Weekly vocal training: the five lessons, how a round is built, and how the voice is checked.
// Everything here is plain calculation (no sound, no screen); the sound is in vocalEngine.js.

export const LESSON_SECONDS = 1200; // 20 minutes that count
export const SET_SECONDS = LESSON_SECONDS / 5;

const SOLFA = { 1: 'do', 2: 're', 3: 'mi', 4: 'fa', 5: 'so', 6: 'la', 7: 'ti', 8: 'do' };
const STEP = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 8: 12 }; // semitones above do
const KEY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const keyName = (midi) => KEY_NAMES[((midi % 12) + 12) % 12];

// Notes: scale degrees, "5:3" = hold for 3 beats.
const N = (s) => s.split(' ').map((x) => { const [d, b] = x.split(':').map(Number); return { d, beats: b || 1 }; });

// Each lesson = 5 sets of 4 minutes. In every set the key goes up in half steps and comes down again.
// example: the piano sings it first. Without it the singer gets only the chord.
export const LESSONS = [
  { id: 'warmup', name: 'Breath and warm-up', why: 'Wakes the voice up gently and teaches you to carry a note on your breath.', sets: [
    { title: 'Hum', say: 'Hum “mm” with closed lips. Shoulders low, breathe into your belly.', notes: N('1 2 3 2 1:2'), bpm: 66, example: true },
    { title: 'Long notes', say: 'Sing “do mi so”. Hold every note steady until it ends.', notes: N('1:4 3:4 5:4'), bpm: 72, example: true },
    { title: 'Coming down', say: 'Sing “ah” from the top down, soft and relaxed.', notes: N('5:2 4 3 2 1:2'), bpm: 72, example: true },
    { title: 'Five notes', say: 'Sing the names: do re mi fa so.', notes: N('1 2 3 4 5 4 3 2 1:2'), bpm: 72, example: true },
    { title: 'Long notes, coming down', say: 'Sing “do so mi do”. One breath for the whole line.', notes: N('8:2 5:2 3:2 1:4'), bpm: 72, example: true },
  ] },
  { id: 'five', name: 'Five-note scale', why: 'Trains clean steps. Most worship melodies move inside these five notes.', sets: [
    { title: 'Slowly up and down', say: 'Sing the names. Every note has its own place.', notes: N('1 2 3 4 5 4 3 2 1:2'), bpm: 66, example: true },
    { title: 'From the top', say: 'Sing the names from so down to do and back up.', notes: N('5 4 3 2 1 2 3 4 5:2'), bpm: 72, example: true },
    { title: 'On “la”', say: 'The same notes, but sing “la” on each one.', notes: N('1 2 3 4 5 4 3 2 1:2'), bpm: 80, example: true },
    { title: 'Faster', say: 'Sing the names, light and quick.', notes: N('1 2 3 4 5 4 3 2 1:2'), bpm: 104, example: true },
    { title: 'By yourself', say: 'You hear only the chord. Find do and sing the names.', notes: N('1 2 3 4 5 4 3 2 1:2'), bpm: 80, example: false },
  ] },
  { id: 'scale', name: 'Full scale', why: 'The whole do re mi fa so la ti do. Builds your range and joins your low and high voice.', sets: [
    { title: 'Up', say: 'Sing the names from do up to the high do.', notes: N('1 2 3 4 5 6 7 8:2'), bpm: 72, example: true },
    { title: 'Down', say: 'Start high and come down. Don’t let the notes sink.', notes: N('8 7 6 5 4 3 2 1:2'), bpm: 72, example: true },
    { title: 'The top half', say: 'Sing “so la ti do”. Ti sits very close to the high do.', notes: N('5 6 7 8:2 7 6 5:2'), bpm: 72, example: true },
    { title: 'Up, faster', say: 'Sing the names in one breath.', notes: N('1 2 3 4 5 6 7 8:2'), bpm: 104, example: true },
    { title: 'Down, by yourself', say: 'You hear only the chord. Find the high do and come down.', notes: N('8 7 6 5 4 3 2 1:2'), bpm: 80, example: false },
  ] },
  { id: 'jumps', name: 'Jumps', why: 'do mi so do: big steps without sliding, and the notes of every chord for singing in parts.', sets: [
    { title: 'Three notes', say: 'Sing “do mi so mi do”. Land on the note, don’t slide.', notes: N('1 3 5 3 1:2'), bpm: 72, example: true },
    { title: 'Up to the high do', say: 'Sing “do mi so do”. Open your mouth more as you go up.', notes: N('1 3 5 8 5 3 1:2'), bpm: 72, example: true },
    { title: 'From the high do', say: 'Start on top and come down the chord.', notes: N('8 5 3 1:2 3 5 8:2'), bpm: 76, example: true },
    { title: 'Faster', say: 'Light and bouncy, like laughing.', notes: N('1 3 5 8 5 3 1:2'), bpm: 104, example: true },
    { title: 'By yourself', say: 'You hear only the chord. Sing the names.', notes: N('1 3 5 8 5 3 1:2'), bpm: 80, example: false },
  ] },
  { id: 'ear', name: 'Hit the note', why: 'Trains your ear. You always go back to do and then find the next note.', sets: [
    { title: 'Small steps', say: 'Sing the names. Listen for do every time.', notes: N('1 2 1 3 1 4 1 5 1:2'), bpm: 66, example: true },
    { title: 'Big steps', say: 'The jumps get bigger. Hear the note before you sing it.', notes: N('1 5 1 6 1 7 1 8:2'), bpm: 66, example: true },
    { title: 'From the high do', say: 'Now the high do is home.', notes: N('8 7 8 6 8 5 8:2'), bpm: 66, example: true },
    { title: 'Mixed', say: 'The notes are not in order. Listen first.', notes: N('1 3 2 4 3 5 4 2 1:2'), bpm: 72, example: true },
    { title: 'By yourself', say: 'You hear only the chord. Find every note alone.', notes: N('1 3 1 5 1 4 1 2 1:2'), bpm: 66, example: false },
  ] },
];
export const lessonById = (id) => LESSONS.find((l) => l.id === id) || null;

// Comfortable range of each voice, lowest and highest note (MIDI numbers, 60 = middle C).
export const VOICES = [
  { id: 'soprano', name: 'Soprano', lo: 60, hi: 79 },
  { id: 'alto', name: 'Alto', lo: 55, hi: 74 },
  { id: 'tenor', name: 'Tenor', lo: 48, hi: 67 },
  { id: 'bass', name: 'Bass', lo: 43, hi: 62 },
];
export const voiceById = (id) => VOICES.find((v) => v.id === id) || null;
export const voiceOfSection = (section = '') => VOICES.find((v) => section.toLowerCase().includes(v.id))?.id || '';

// A different lesson is suggested each week, starting with the warm-up on 28 Dec 2026; after five weeks it starts again.
export function lessonOfWeek(monday) {
  const [y, m, d] = monday.split('-').map(Number);
  return LESSONS[(Math.floor(Date.UTC(y, m - 1, d) / 6048e5) + 2) % 5];
}

// How fast the notes come. The singer chooses; "Slow" to begin with.
export const TEMPOS = [
  { id: 'veryslow', name: 'Very slow', f: 0.4 },
  { id: 'slow', name: 'Slow', f: 0.6 },
  { id: 'medium', name: 'Medium', f: 0.8 },
  { id: 'fast', name: 'Fast', f: 1 },
];
const LONGEST = 7; // seconds: no single note is longer than a comfortable breath
export function beatSeconds(set, tempoId) {
  const f = (TEMPOS.find((t) => t.id === tempoId) || TEMPOS[1]).f;
  return Math.min(60 / (set.bpm * f), LONGEST / Math.max(...set.notes.map((n) => n.beats)));
}

export const setIndexAt = (seconds) => Math.min(4, Math.floor(seconds / SET_SECONDS));

// One round: the notes in the key for this turn. The key climbs by half steps to the top of the voice, then comes back.
export function planRound(lessonId, setIndex, turn, voiceId) {
  const set = lessonById(lessonId).sets[setIndex];
  const v = voiceById(voiceId) || VOICES[1];
  const steps = set.notes.map((n) => STEP[n.d]);
  const low = v.lo - Math.min(...steps);
  const top = Math.max(low, v.hi - Math.max(...steps));
  const span = top - low;
  const at = span ? turn % (2 * span) : 0;
  const root = low + (at <= span ? at : 2 * span - at);
  return { set, root, key: keyName(root), going: span && at >= span ? 'down' : 'up', notes: set.notes.map((n, i) => ({ midi: root + steps[i], name: SOLFA[n.d], beats: n.beats })) };
}

// ---------- Listening ----------
const RATE = 24000; // calculations run on about 24 kHz, enough for singing
const QUIET = 0.0008; // softer than this is silence; humming with closed lips is only a little louder on many phones
// How loud a voice must be to count: clearly above the noise of the room, measured while everybody is silent.
// Never stricter than 0.004, so a noisy moment before the round can't shut a normal voice out.
export function voiceGate(quietLevels) {
  if (quietLevels.length < 5) return QUIET;
  const mid = quietLevels.slice().sort((a, b) => a - b)[quietLevels.length >> 1];
  return Math.min(0.004, Math.max(QUIET, mid * 2));
}
// Pitch of a short piece of sound (YIN method). Returns { midi, level } ; midi is null when nobody sings a clear note.
export function detectPitch(buf, sampleRate) {
  const q = Math.max(1, Math.round(sampleRate / RATE));
  const sr = sampleRate / q;
  const n = Math.min(1500, Math.floor(buf.length / q));
  const start = buf.length - n * q; // the newest part
  const x = new Float32Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < q; j++) s += buf[start + i * q + j]; x[i] = s / q; mean += x[i]; }
  mean /= n;
  let energy = 0;
  for (let i = 0; i < n; i++) { x[i] -= mean; energy += x[i] * x[i]; }
  const level = Math.sqrt(energy / n);
  if (level < QUIET) return { midi: null, level };
  const maxTau = Math.min(Math.floor(sr / 75), n >> 1), minTau = Math.floor(sr / 1200), W = n - maxTau;
  const d = new Float32Array(maxTau + 1);
  let run = 0; d[0] = 1;
  for (let tau = 1; tau <= maxTau; tau++) {
    let s = 0;
    for (let i = 0; i < W; i++) { const e = x[i] - x[i + tau]; s += e * e; }
    run += s;
    d[tau] = run ? (s * tau) / run : 1;
  }
  let tau = -1;
  for (let k = Math.max(2, minTau); k < maxTau; k++) if (d[k] < 0.18) { while (k + 1 < maxTau && d[k + 1] < d[k]) k++; tau = k; break; }
  if (tau < 0) return { midi: null, level };
  const a = d[tau - 1], b = d[tau], c = d[tau + 1], den = a - 2 * b + c;
  const exact = tau + (den ? (a - c) / (2 * den) : 0);
  return { midi: 69 + 12 * Math.log2(sr / exact / 440), level };
}

// Distance to the target in half steps. Singing it an octave lower or higher is fine.
export function offBy(midi, target) { return ((((midi - target + 6) % 12) + 12) % 12) - 6; }

export const TOLERANCE = 0.5; // half steps: closer to this note than to any neighbour

// frames: [{ t, midi }] taken while the note lasted. 'hit' green, 'low'/'high' red, 'silent' grey.
// Green when the note was held for about half of the time; sliding into it is fine.
export function judgeNote(frames, target) {
  const voiced = frames.filter((f) => f.midi !== null).map((f) => offBy(f.midi, target)).sort((a, b) => a - b);
  if (voiced.length < 3 || voiced.length < frames.length * 0.25) return { result: 'silent', off: 0 };
  const off = voiced[Math.floor(voiced.length / 2)];
  const held = voiced.filter((x) => Math.abs(x) <= TOLERANCE).length / voiced.length;
  return { result: held >= 0.45 || Math.abs(off) <= TOLERANCE ? 'hit' : off < 0 ? 'low' : 'high', off };
}
// The voice always arrives a little after the picture: people react, and phones need time to pass on the sound.
// slots: [[start, end]] of each note. The start of a note may slide, so its first quarter is not judged.
export function judgeRound(frames, slots, targets, lag) {
  return slots.map(([a, b], i) => judgeNote(frames.filter((f) => f.t >= a + lag + (b - a) * 0.25 && f.t < b + lag), targets[i]));
}
// Finds how late this singer is (up to 0.7 seconds, never more than 60% of the shortest note).
export function bestLag(frames, slots, targets, now) {
  const most = Math.min(0.7, 0.6 * Math.min(...slots.map(([a, b]) => b - a)));
  let best = { lag: Math.min(now, most), hits: -1 };
  best.hits = judgeRound(frames, slots, targets, best.lag).filter((r) => r.result === 'hit').length;
  for (let lag = 0.05; lag <= most; lag += 0.05) {
    const hits = judgeRound(frames, slots, targets, lag).filter((r) => r.result === 'hit').length;
    if (hits > best.hits) best = { lag, hits };
  }
  return best.lag;
}
// A round counts only when the voice was heard on at least half of its notes.
export const roundCounts = (results) => results.filter((r) => r !== 'silent').length * 2 >= results.length;
