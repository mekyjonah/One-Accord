// Song files: read SongSelect downloads (and similar) into the library, and write
// files that presentation programs (ProPresenter, EasyWorship, ZionWorx, OpenLP …) can import.
import { parseSheet, cleanLyric, isChordLine } from './sheet.js';

const SECTION = /^(verse|chorus|refrain|pre-?chorus|bridge|tag|ending|intro|outro|interlude|instrumental|vamp|turnaround|misc|coda|channel|solo|response|call)(\s*\d+[a-z]?)?\s*:?$/i;
const FOOTER = /^(ccli song|ccli license|ccli-liednummer|©|copyright|for use solely with the songselect|note: reproduction|songselect|public domain)/i;

const label = (t) => `[${t.trim().replace(/:$/, '').replace(/\s+/g, ' ').replace(/^\w/, (c) => c.toUpperCase())}]`;
const tidy = (lines) => lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

// ChordPro line "Amazing [G]grace how [C]sweet" -> chord line above lyric line (letters kept)
function chordProLine(line) {
  if (!/\[[^\]]+\]/.test(line)) return [line];
  let chords = ''; let words = '';
  const re = /\[([^\]]+)\]/g; let last = 0; let m;
  while ((m = re.exec(line))) {
    words += line.slice(last, m.index);
    if (chords.length > words.length) words = words.padEnd(chords.length, ' ');
    chords = chords.padEnd(words.length, ' ') + m[1] + ' ';
    last = m.index + m[0].length;
  }
  words += line.slice(last);
  return words.trim() ? [chords.trimEnd(), words.trimEnd()] : [chords.trimEnd()];
}

function fromChordPro(text) {
  const song = { title: '', sheet: '', default_key: '', notes: [] };
  const out = []; let firstLine = false;
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const d = raw.trim().match(/^\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}$/i);
    if (d) {
      const [, k, v = ''] = d; const key = k.toLowerCase();
      if (key === 'title' || key === 't') song.title = v;
      else if (key === 'key') song.default_key = v;
      else if (['artist', 'composer', 'lyricist', 'author'].includes(key) && v) song.notes.push(v);
      else if (key === 'ccli' && v) song.notes.push('CCLI Song # ' + v);
      else if (key === 'copyright' && v) song.notes.push('© ' + v);
      else if (['comment', 'c', 'ci', 'comment_italic', 'cb'].includes(key) && v) { out.push(''); out.push(SECTION.test(v) ? label(v) : `[${v}]`); }
      else if (/^(start_of_|so)(verse|chorus|bridge|tab|grid|v|c|b)/.test(key)) { out.push(''); out.push(label(v || (/chorus|^soc/.test(key) ? 'Chorus' : /bridge|^sob/.test(key) ? 'Bridge' : 'Verse'))); }
      continue;
    }
    if (raw.trim().startsWith('#')) continue;
    // OnSong / plain chord sheets: "Key: G", "Artist: …" at the top, title on the first line
    const meta = !out.some((l) => l.trim()) && raw.trim().match(/^(title|artist|author|key|ccli|copyright|tempo|time|capo|flow|keywords|duration|book|number)\s*:\s*(.*)$/i);
    if (meta) {
      const k = meta[1].toLowerCase(); const v = meta[2].trim();
      if (k === 'title') song.title = v; else if (k === 'key') song.default_key = v; else if (k === 'artist' || k === 'author') song.notes.push(v);
      else if (k === 'ccli') song.notes.push('CCLI Song # ' + v); else if (k === 'copyright') song.notes.push('© ' + v);
      continue;
    }
    if (!song.title && !out.some((l) => l.trim()) && raw.trim() && !/\[/.test(raw) && !SECTION.test(raw.trim())) { song.title = raw.trim(); firstLine = true; continue; }
    if (firstLine) { firstLine = false; if (raw.trim() && !/\[/.test(raw) && !SECTION.test(raw.trim().replace(/:$/, '')) && raw.trim().length < 60) { song.notes.push(raw.trim()); continue; } }
    const bare = raw.trim().replace(/^\[(.*)\]$/, '$1');
    if (SECTION.test(bare)) { out.push(''); out.push(label(bare)); continue; }
    out.push(...chordProLine(raw.replace(/\s+$/, '')));
  }
  song.sheet = tidy(out);
  return song;
}

// SongSelect "lyrics" .txt (and its chord-sheet .txt): title, sections, then a CCLI footer.
function fromSongSelectText(text) {
  const lines = text.replace(/\r/g, '').replace(/\u00a0/g, ' ').split('\n').map((l) => l.replace(/\s+$/, ''));
  while (lines.length && !lines[0].trim()) lines.shift();
  const song = { title: (lines.shift() || '').trim(), sheet: '', default_key: '', notes: [] };
  const out = []; let footer = false;
  for (const l of lines) {
    const t = l.trim();
    if (footer || FOOTER.test(t)) { footer = true; if (t) song.notes.push(t); continue; }
    const key = t.match(/^key\s*[-:]\s*([A-G][#b]?m?)$/i);
    if (key) { song.default_key = key[1]; continue; }
    if (SECTION.test(t)) { out.push(''); out.push(label(t)); continue; }
    out.push(l);
  }
  // SongSelect puts the writers as a last paragraph without a section name, just before "CCLI Song #"
  const body = tidy(out).split('\n');
  const lastBreak = body.lastIndexOf('');
  const tail = body.slice(lastBreak + 1);
  if (song.notes.length && lastBreak > 0 && tail.length === 1 && !/^\[/.test(tail[0]) && !isChordLine(tail[0])) { song.notes.unshift(tail[0].trim()); body.splice(lastBreak); }
  song.notes = song.notes.filter((n) => !/^(for use solely|ccli license|note: reproduction)/i.test(n));
  song.sheet = body.join('\n').trim();
  return song;
}

// SongSelect .usr file (older SongSelect download, read by most programs)
function fromUsr(text) {
  const get = (k) => (text.match(new RegExp('^' + k + '=(.*)$', 'mi')) || [])[1]?.trim() || '';
  const fields = get('Fields').split('/t');
  const words = get('Words').split('/t');
  const out = [];
  words.forEach((w, i) => { out.push(''); if (fields[i]) out.push(label(fields[i])); out.push(...w.split('/n').map((x) => x.trim())); });
  const ccli = (text.match(/^\[S A?(\d+)\]/mi) || [])[1];
  return { title: get('Title'), default_key: get('Keys').split(/[ /]/)[0] || '', sheet: tidy(out), notes: [get('Author').replace(/\s*\|\s*/g, ', '), get('Copyright') && '© ' + get('Copyright').replace(/\s*\|\s*/g, ', '), ccli && ccli !== '0' && 'CCLI Song # ' + ccli].filter(Boolean) };
}

// OpenLyrics .xml (OpenLP, FreeShow, Quelea …)
function fromOpenLyrics(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const q = (sel) => doc.getElementsByTagName(sel);
  const names = { v: 'Verse', c: 'Chorus', b: 'Bridge', p: 'Pre-Chorus', e: 'Ending', i: 'Intro', o: 'Other' };
  const out = [];
  for (const v of q('verse')) {
    const n = v.getAttribute('name') || ''; const m = n.match(/^([a-z])(\d*)/i);
    out.push(''); out.push(label(m ? `${names[m[1].toLowerCase()] || 'Verse'} ${m[2]}` : n));
    for (const l of v.getElementsByTagName('lines')) {
      const html = new XMLSerializer().serializeToString(l).replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '');
      out.push(...html.split('\n').map((x) => x.trim()).filter(Boolean));
    }
  }
  return { title: q('title')[0]?.textContent || '', default_key: q('key')[0]?.textContent || '', sheet: tidy(out), notes: [[...q('author')].map((a) => a.textContent).join(', '), q('copyright')[0]?.textContent && '© ' + q('copyright')[0].textContent, q('ccliNo')[0]?.textContent && 'CCLI Song # ' + q('ccliNo')[0].textContent].filter(Boolean) };
}

export function readSongFile(name, text) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  let s;
  if (ext === 'usr' || /^\[S A?\d+\]/m.test(text)) s = fromUsr(text);
  else if (ext === 'xml' || text.includes('<song') && text.includes('openlyrics')) s = fromOpenLyrics(text);
  else if (['cho', 'chopro', 'chordpro', 'crd', 'onsong', 'pro'].includes(ext) || /^\s*\{\s*(title|t)\s*:/im.test(text) || (text.match(/\[[A-G][#b]?(m|maj|min|sus|dim|aug|add)?\d*(\/[A-G][#b]?)?\]/g) || []).length >= 4) s = fromChordPro(text);
  else s = fromSongSelectText(text);
  return { title: (s.title || name.replace(/\.[^.]+$/, '')).trim(), sheet: s.sheet, default_key: s.default_key || '', notes: s.notes.filter(Boolean).join(' · ') };
}

// ---------- Export ----------
const SHORT = { verse: 'v', chorus: 'c', refrain: 'c', bridge: 'b', 'pre-chorus': 'p', prechorus: 'p', tag: 'e', ending: 'e', intro: 'i', outro: 'e' };

// Sections with only the words (no number/chord lines, no translations).
export function lyricSections(song) {
  let v = 0;
  return parseSheet(song.sheet || '').map((p) => {
    const lines = p.lines.filter((l) => l.kind === 'lyric').map((l) => cleanLyric(l.text)).filter(Boolean);
    const name = p.label || `Verse ${++v}`;
    return { name, lines };
  }).filter((s) => s.lines.length);
}
const ccliOf = (song) => ((song.notes || '').match(/CCLI(?: Song)?\s*#?\s*(\d{3,})/i) || [])[1] || '';
const writersOf = (song) => (song.notes || '').split(' · ').find((x) => x && !/ccli|©|copyright|suggested by|https?:/i.test(x)) || '';
const copyrightOf = (song) => ((song.notes || '').split(' · ').find((x) => /^©|copyright/i.test(x)) || '').replace(/^©\s*|^copyright\s*/i, '');

function toText(song) {
  const parts = [song.title, ''];
  for (const s of lyricSections(song)) parts.push(s.name, ...s.lines, '');
  const w = writersOf(song); const c = copyrightOf(song); const id = ccliOf(song);
  if (w) parts.push(w);
  if (c) parts.push('© ' + c);
  if (id) parts.push('CCLI Song # ' + id);
  return '\ufeff' + parts.join('\r\n').trim() + '\r\n'; // BOM so Windows programs read accents correctly
}

function toUsr(song) {
  const secs = lyricSections(song);
  return ['[File]', 'Type=SongSelect Import File', 'Version=3.0', '', `[S A${ccliOf(song) || '0'}]`, 'Title=' + song.title, 'Author=' + writersOf(song).replace(/,\s*/g, ' | '), 'Copyright=' + copyrightOf(song), 'Admin=', 'Themes=', 'Keys=' + (song.default_key || ''), 'Fields=' + secs.map((s) => s.name).join('/t'), 'Words=' + secs.map((s) => s.lines.join('/n')).join('/t'), ''].join('\r\n');
}

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function toOpenLyrics(song) {
  const count = {};
  const secs = lyricSections(song).map((s) => {
    const base = s.name.toLowerCase().replace(/\s*\d+.*$/, '').trim();
    const k = SHORT[base] || 'o'; const n = (s.name.match(/\d+/) || [])[0] || String((count[k] = (count[k] || 0) + 1));
    return { id: k + n, s };
  });
  const seen = new Set();
  const verses = secs.filter(({ id }) => !seen.has(id) && seen.add(id));
  return `<?xml version="1.0" encoding="UTF-8"?>
<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.9" createdIn="One Accord">
  <properties>
    <titles><title>${esc(song.title)}</title></titles>${writersOf(song) ? `\n    <authors>${writersOf(song).split(/,\s*|\s+and\s+/).map((a) => `<author>${esc(a)}</author>`).join('')}</authors>` : ''}${copyrightOf(song) ? `\n    <copyright>${esc(copyrightOf(song))}</copyright>` : ''}${ccliOf(song) ? `\n    <ccliNo>${ccliOf(song)}</ccliNo>` : ''}${song.default_key ? `\n    <key>${esc(song.default_key)}</key>` : ''}
    <verseOrder>${secs.map((x) => x.id).join(' ')}</verseOrder>
  </properties>
  <lyrics>
${verses.map(({ id, s }) => `    <verse name="${id}">\n      <lines>${s.lines.map(esc).join('<br/>')}</lines>\n    </verse>`).join('\n')}
  </lyrics>
</song>
`;
}

// ChordPro keeps the chords: each number/chord line goes into the words as [chord].
function toChordPro(song) {
  const out = [`{title: ${song.title}}`];
  if (song.default_key) out.push(`{key: ${song.default_key}}`);
  if (writersOf(song)) out.push(`{artist: ${writersOf(song)}}`);
  if (ccliOf(song)) out.push(`{ccli: ${ccliOf(song)}}`);
  let v = 0;
  for (const p of parseSheet(song.sheet || '')) {
    out.push('', `{comment: ${p.label || `Verse ${++v}`}}`);
    let pending = null;
    const put = (chords, words = '') => {
      const marks = []; const re = /\S+/g; let m;
      while ((m = re.exec(chords))) marks.push([m.index, m[0]]);
      let line = words.padEnd(marks.length ? marks[marks.length - 1][0] : 0, ' ');
      for (let i = marks.length - 1; i >= 0; i--) line = line.slice(0, marks[i][0]) + `[${marks[i][1]}]` + line.slice(marks[i][0]);
      out.push(line.trimEnd());
    };
    for (const l of p.lines) {
      if (l.kind === 'chords') { if (pending !== null) put(pending); pending = l.text; }
      else if (l.kind === 'lyric') { const w = cleanLyric(l.text); if (pending !== null) { put(pending, w); pending = null; } else out.push(w); }
    }
    if (pending !== null) put(pending);
  }
  return out.join('\n') + '\n';
}

export const EXPORT_FORMATS = [
  { id: 'txt', ext: 'txt', label: 'Text file (.txt)', for: 'ProPresenter, EasyWorship, ZionWorx, OpenLP, Proclaim, MediaShout', make: toText },
  { id: 'usr', ext: 'usr', label: 'SongSelect file (.usr)', for: 'EasyWorship, ZionWorx, ProPresenter, OpenLP, MediaShout, SongShow Plus', make: toUsr },
  { id: 'openlyrics', ext: 'xml', label: 'OpenLyrics (.xml)', for: 'OpenLP, FreeShow, Quelea, Worship Extreme, VideoPsalm', make: toOpenLyrics },
  { id: 'chordpro', ext: 'chordpro', label: 'ChordPro with chords (.chordpro)', for: 'OnSong, Planning Center, SongBook, band apps', make: toChordPro },
];

const safeName = (t) => (t || 'song').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'song';

// Tiny zip writer (files stored, no compression) so many songs download as one file.
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function makeZip(files) {
  const enc = new TextEncoder(); const chunks = []; const central = []; let offset = 0;
  const u16 = (v) => [v & 255, (v >>> 8) & 255]; const u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const f of files) {
    const name = enc.encode(f.name); const data = f.data || enc.encode(f.text); const crc = crc32(data);
    const head = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)];
    chunks.push(new Uint8Array(head), name, data);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), name);
    offset += head.length + name.length + data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(size), ...u32(offset), ...u16(0)]);
  return new Blob([...chunks, ...central, end], { type: 'application/zip' });
}

export const saveBlob = (blob, name) => download(blob, name);
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function exportSongs(songs, formatId) {
  const f = EXPORT_FORMATS.find((x) => x.id === formatId) || EXPORT_FORMATS[0];
  const used = new Set();
  const files = songs.map((s) => {
    let base = safeName(s.title + (s.version_label ? ` (${s.version_label})` : '')); let n = base; let i = 2;
    while (used.has(n.toLowerCase())) n = `${base} ${i++}`;
    used.add(n.toLowerCase());
    return { name: `${n}.${f.ext}`, text: f.make(s) };
  });
  if (files.length === 1) download(new Blob([files[0].text], { type: 'text/plain;charset=utf-8' }), files[0].name);
  else download(makeZip(files), `One Accord songs (${f.label.split(' (')[0]}).zip`);
}
