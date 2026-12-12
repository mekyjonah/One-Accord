// Understanding song sheets written the Newlife way:
//   number / chord line   ->  "3  1  (6)"  or  "G   D/F#  Em"
//   lyric line            ->  "All honour"   ("#" at the start marks a new section)
//   translation line      ->  "> English meaning"
//   part label            ->  "[Chorus]"
//   one blank line        ->  new part of the same song
//   two or more blank lines (only when importing) -> new song

const CHORD = /^[A-G](#|b)?(m|maj|min|dim|aug|sus|add)?\d*(\/[A-G](#|b)?)?$/;

export function isChordLine(line) {
  const t = line.trim();
  if (!t) return false;
  const tokens = t.replace(/[()[\]|]/g, ' ').split(/\s+/).filter(Boolean);
  if (!tokens.length) return false;
  return tokens.every((tok) => /^\d+[#b]?(m7?|sus\d?)?[!<>.]?([-/^.]\d+[#b]?(m7?|sus\d?)?[!<>.]?)*$/.test(tok) || CHORD.test(tok) || /^[-–.x/]+$/.test(tok));
}
export const isTranslation = (line) => line.trim().startsWith('>');
export const isLabel = (line) => /^\s*\[[^\]]+\]\s*$/.test(line) && !isChordLine(line);

// Split a sheet into parts. Each part: { label, lines: [{ kind: 'chords'|'lyric'|'translation', text }] }
export function parseSheet(sheet = '') {
  const parts = [];
  let cur = null;
  const flush = () => { if (cur && cur.lines.length) parts.push(cur); cur = null; };
  for (const raw of sheet.replace(/\r/g, '').split('\n')) {
    if (!raw.trim()) { flush(); continue; }
    if (!cur) cur = { label: '', lines: [] };
    if (isLabel(raw)) { if (cur.lines.length) { flush(); cur = { label: '', lines: [] }; } cur.label = raw.trim().slice(1, -1); continue; }
    if (isTranslation(raw)) cur.lines.push({ kind: 'translation', text: raw.trim().replace(/^>\s?/, '') });
    else if (isChordLine(raw)) cur.lines.push({ kind: 'chords', text: raw.replace(/\s+$/, '') });
    else cur.lines.push({ kind: 'lyric', text: raw.replace(/\s+$/, '') });
  }
  flush();
  return parts;
}

export const cleanLyric = (t) => t.replace(/^\s*#\s*/, '').trim();

export function firstLyric(sheet) {
  for (const p of parseSheet(sheet)) for (const l of p.lines) if (l.kind === 'lyric') return cleanLyric(l.text);
  return '';
}

export function firstTwoLines(sheet) {
  const out = [];
  for (const p of parseSheet(sheet)) for (const l of p.lines) if (l.kind === 'lyric' && out.length < 2) out.push(cleanLyric(l.text));
  return out.join(' / ');
}

// Text pasted from OneNote: 2+ blank lines separate songs.
export function splitImport(text) {
  const norm = text.replace(/\r/g, '').replace(/[ ​]/g, ' ').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n');
  return norm
    .split(/\n\s*\n\s*\n+/)
    .map((block) => block.replace(/^\n+|\n+$/g, ''))
    .filter((block) => block.trim())
    .map((sheet) => ({ sheet, title: firstLyric(sheet) || 'Untitled song' }));
}

export function fold(s = '') {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Search finds a song by its title, its first lines or any other line of its words.
const allWords = (sheet) => parseSheet(sheet).flatMap((p) => p.lines.filter((l) => l.kind !== 'chords').map((l) => cleanLyric(l.text))).join(' ');
export function songRank(song, q) {
  const f = fold(q);
  if (!f) return 0;
  if (fold(`${song.title} ${song.version_label} ${firstTwoLines(song.sheet)}`).includes(f)) return 0;
  if (fold(allWords(song.sheet)).includes(f)) return 1;
  return -1;
}
export function matchesSong(song, q) {
  return songRank(song, q) >= 0;
}
