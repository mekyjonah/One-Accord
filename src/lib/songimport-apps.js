// Reading whole song libraries from presentation programs.
// Loaded only when someone imports (it pulls in the zip and database readers).
//   ProPresenter 7 (.pro), ProPresenter 6/5 (.pro6/.pro5), EasyWorship 6/7 (Songs.db + SongWords.db, .ewsx),
//   OpenLP (songs.sqlite), zip files with any of these or with SongSelect/ChordPro/OpenLyrics files.
import { unzipSync } from 'fflate';
import { readSongFile } from './songfiles.js';

// ---------- RTF -> plain text ----------
const CP1252 = { 128: 8364, 130: 8218, 131: 402, 132: 8222, 133: 8230, 134: 8224, 135: 8225, 136: 710, 137: 8240, 138: 352, 139: 8249, 140: 338, 142: 381, 145: 8216, 146: 8217, 147: 8220, 148: 8221, 149: 8226, 150: 8211, 151: 8212, 152: 732, 153: 8482, 154: 353, 155: 8250, 156: 339, 158: 382, 159: 376 };
const SKIP_DEST = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'expandedcolortbl', 'listtable', 'listoverridetable', 'generator', 'header', 'footer', 'themedata', 'datastore', 'latentstyles', 'xmlnstbl', 'rsidtbl']);
export function rtfToText(rtf) {
  if (!rtf || !rtf.includes('{\\rtf')) return rtf || '';
  let out = ''; let i = 0; let uc = 1; let skipChars = 0;
  const stack = []; let skip = false;
  while (i < rtf.length) {
    const c = rtf[i];
    if (c === '{') { stack.push({ skip, uc }); i++; if (rtf.startsWith('\\*', i)) skip = true; continue; }
    if (c === '}') { const s = stack.pop() || { skip: false, uc: 1 }; skip = s.skip; uc = s.uc; i++; continue; }
    if (c === '\\') {
      const n = rtf[i + 1];
      if (n === '\\' || n === '{' || n === '}') { if (!skip) out += n; i += 2; continue; }
      if (n === '\'') { const code = parseInt(rtf.substr(i + 2, 2), 16); i += 4; if (skipChars) { skipChars--; continue; } if (!skip) out += String.fromCharCode(CP1252[code] || code); continue; }
      if (n === '\n' || n === '\r') { if (!skip) out += '\n'; i += 2; continue; }
      if (n === '~') { if (!skip) out += ' '; i += 2; continue; }
      const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i, i + 40));
      if (!m) { i += 2; continue; }
      i += m[0].length;
      const w = m[1]; const arg = m[2] !== undefined ? Number(m[2]) : null;
      if (SKIP_DEST.has(w)) { skip = true; continue; }
      if (skip) continue;
      if (w === 'par' || w === 'line' || w === 'sect' || w === 'page') out += '\n';
      else if (w === 'tab') out += ' ';
      else if (w === 'uc') uc = arg ?? 1;
      else if (w === 'u') { out += String.fromCharCode(arg < 0 ? arg + 65536 : arg); skipChars = uc; }
      else if (w === 'emdash') out += '—'; else if (w === 'endash') out += '–';
      else if (w === 'lquote') out += '‘'; else if (w === 'rquote') out += '’';
      else if (w === 'ldblquote') out += '“'; else if (w === 'rdblquote') out += '”';
      continue;
    }
    if (c === '\r' || c === '\n') { i++; continue; }
    if (skipChars) { skipChars--; i++; continue; }
    if (!skip) out += c;
    i++;
  }
  return out.replace(/\u2028|\u2029/g, '\n').split('\n').map((l) => l.trim()).join('\n').replace(/\n{2,}/g, '\n').trim();
}

const SECTION_NAMES = /^(verse|chorus|refrain|pre-?chorus|bridge|tag|ending|intro|outro|interlude|vamp|coda|solo|response)\b/i;
const label = (n) => `[${n.trim()}]`;
function sheetFrom(sections) {
  // sections: [{ name, text }]; same section name repeated (e.g. Chorus twice) is kept once
  const seen = new Set(); const out = [];
  for (const s of sections) {
    const text = s.text.trim(); if (!text) continue;
    const key = (s.name || '') + '|' + text;
    if (seen.has(key)) continue; seen.add(key);
    out.push((s.name ? label(s.name) + '\n' : '') + text);
  }
  return out.join('\n\n');
}
const song = (title, sheet, extra = {}) => ({ title: (title || 'Untitled song').trim(), sheet, default_key: extra.key || '', notes: [extra.author, extra.copyright && '© ' + extra.copyright, extra.ccli && 'CCLI Song # ' + extra.ccli].filter(Boolean).join(' · ') });

// ---------- ProPresenter 7 (.pro, protobuf) ----------
function pbFields(buf, start = 0, end = buf.length) {
  const out = []; let i = start;
  const varint = () => { let r = 0; let s = 0; let b; do { b = buf[i++]; r += (b & 127) * 2 ** s; s += 7; } while (b & 128 && i < end); return r; };
  while (i < end) {
    const key = varint(); const f = Math.floor(key / 8); const t = key & 7;
    if (t === 0) out.push({ f, v: varint() });
    else if (t === 1) i += 8;
    else if (t === 5) i += 4;
    else if (t === 2) { const len = varint(); if (i + len > end) throw new Error('bad'); out.push({ f, s: i, e: i + len }); i += len; }
    else throw new Error('bad wire type');
  }
  return out;
}
const dec = new TextDecoder();
const str = (buf, x) => dec.decode(buf.subarray(x.s, x.e));
const sub = (buf, x, f) => { try { return pbFields(buf, x.s, x.e).filter((y) => y.f === f && y.s !== undefined); } catch { return []; } };
const subNum = (buf, x, f) => { try { return pbFields(buf, x.s, x.e).find((y) => y.f === f && y.v !== undefined)?.v; } catch { return undefined; } };
function rtfBlobs(buf, s, e) {
  const text = dec.decode(buf.subarray(s, e)); const found = []; let i = 0;
  while ((i = text.indexOf('{\\rtf', i)) >= 0) {
    let d = 0; let j = i;
    for (; j < text.length; j++) { const ch = text[j]; if (ch === '\\') { j++; continue; } if (ch === '{') d++; else if (ch === '}' && --d === 0) break; }
    found.push(text.slice(i, j + 1)); i = j + 1;
  }
  return found;
}
export function readPro7(bytes, fileName) {
  const top = pbFields(bytes);
  const name = top.find((x) => x.f === 3 && x.s !== undefined);
  const cues = new Map(); const cueOrder = [];
  for (const c of top.filter((x) => x.f === 13 && x.s !== undefined)) {
    const id = sub(bytes, c, 1)[0]; const uuid = id ? str(bytes, sub(bytes, id, 1)[0] || id) : String(cueOrder.length);
    const texts = rtfBlobs(bytes, c.s, c.e).map(rtfToText).filter(Boolean);
    cues.set(uuid, texts.join('\n')); cueOrder.push(uuid);
  }
  const sections = []; const used = new Set();
  for (const g of top.filter((x) => x.f === 12 && x.s !== undefined)) {
    const grp = sub(bytes, g, 1)[0]; const gname = grp && sub(bytes, grp, 2)[0] ? str(bytes, sub(bytes, grp, 2)[0]) : '';
    const text = sub(bytes, g, 2).map((u) => { const id = str(bytes, sub(bytes, u, 1)[0] || u); used.add(id); return cues.get(id) || ''; }).filter(Boolean).join('\n');
    sections.push({ name: gname, text });
  }
  for (const id of cueOrder) if (!used.has(id) && cues.get(id)) sections.push({ name: '', text: cues.get(id) });
  const ccli = top.find((x) => x.f === 14 && x.s !== undefined); const cf = (f) => (ccli && sub(bytes, ccli, f)[0] ? str(bytes, sub(bytes, ccli, f)[0]) : '');
  const number = ccli ? String(subNum(bytes, ccli, 6) || '') : '';
  const key = top.find((x) => x.f === 22 && x.s !== undefined);
  return song(cf(3) || (name ? str(bytes, name) : '') || fileName.replace(/\.pro$/i, ''), sheetFrom(sections), { author: cf(1), copyright: cf(4), ccli: number, key: key ? str(bytes, key) : '' });
}

// ---------- ProPresenter 6 / 5 (.pro6 / .pro5, XML) ----------
const b64 = (s) => { try { const bin = atob(s.trim()); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return dec.decode(u); } catch { return ''; } };
export function readPro6(text, fileName) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const root = doc.documentElement;
  const sections = [];
  const groups = [...doc.getElementsByTagName('RVSlideGrouping')];
  const slideText = (slide) => [...slide.getElementsByTagName('RVTextElement')].map((el) => {
    const ns = [...el.getElementsByTagName('NSString')];
    const plain = ns.find((n) => n.getAttribute('rvXMLIvarName') === 'PlainText');
    if (plain?.textContent.trim()) return b64(plain.textContent).trim();
    const rtf = ns.find((n) => n.getAttribute('rvXMLIvarName') === 'RTFData')?.textContent || el.getAttribute('RTFData') || '';
    return rtf ? rtfToText(b64(rtf)) : '';
  }).filter(Boolean).join('\n');
  for (const g of groups) sections.push({ name: g.getAttribute('name') || '', text: [...g.getElementsByTagName('RVDisplaySlide')].map(slideText).filter(Boolean).join('\n') });
  if (!groups.length) for (const s of doc.getElementsByTagName('RVDisplaySlide')) sections.push({ name: '', text: slideText(s) });
  const a = (k) => root.getAttribute(k) || '';
  return song(a('CCLISongTitle') || fileName.replace(/\.pro\d?$/i, ''), sheetFrom(sections), { author: a('CCLIAuthor') || a('CCLIArtistCredits'), copyright: [a('CCLICopyrightYear'), a('CCLIPublisher')].filter(Boolean).join(' '), ccli: a('CCLISongNumber') });
}

// ---------- SQLite databases (EasyWorship, OpenLP) ----------
let SQL = null;
async function sqlite() {
  if (!SQL) {
    const [{ default: init }, { default: wasm }] = await Promise.all([import('sql.js/dist/sql-wasm.js'), import('sql.js/dist/sql-wasm.wasm?url')]);
    SQL = await init({ locateFile: () => wasm });
  }
  return SQL;
}
const rows = (db, q) => { try { const r = db.exec(q)[0]; return r ? r.values.map((v) => Object.fromEntries(r.columns.map((c, i) => [c, v[i]]))) : []; } catch { return []; } };
const tables = (db) => rows(db, "select name from sqlite_master where type='table'").map((r) => r.name.toLowerCase());

// EasyWorship words: RTF with section names as their own lines ("Verse 1", "Chorus") and blank lines between slides.
function ewSections(words) {
  const text = rtfToText(String(words || '').replace(/\\sdewsl[^ \\{}]*/g, '\\par '));
  const sections = []; let cur = { name: '', text: '' };
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (SECTION_NAMES.test(t) && t.length < 25) { if (cur.text) sections.push(cur); cur = { name: t.replace(/:$/, ''), text: '' }; continue; }
    cur.text += (cur.text ? '\n' : '') + t;
  }
  if (cur.text) sections.push(cur);
  return sections;
}

// OpenLP stores lyrics as <song><lyrics><verse type="v" label="1"><![CDATA[...]]></verse>…
const OLP_TYPES = { v: 'Verse', c: 'Chorus', b: 'Bridge', p: 'Pre-Chorus', i: 'Intro', e: 'Ending', o: 'Other' };
function openlpSections(xml) {
  const doc = new DOMParser().parseFromString(xml || '', 'application/xml');
  return [...doc.getElementsByTagName('verse')].map((v) => ({ name: `${OLP_TYPES[v.getAttribute('type')] || 'Verse'} ${v.getAttribute('label') || ''}`.trim(), text: v.textContent.replace(/\{[^}]*\}/g, '').replace(/\[---\]/g, '').trim() }));
}

async function readDatabases(dbFiles) {
  const S = await sqlite();
  const dbs = dbFiles.map((f) => { const db = new S.Database(f.bytes); return { db, t: tables(db), name: f.name }; });
  const out = [];
  // EasyWorship: Songs.db (table song) + SongWords.db (table word), or both in one file (.ewsx main.db)
  const songDb = dbs.find((d) => d.t.includes('song'));
  const wordDb = dbs.find((d) => d.t.includes('word'));
  if (songDb && wordDb) {
    const words = new Map(rows(wordDb.db, 'select song_id, words from word').map((r) => [r.song_id, r.words]));
    for (const r of rows(songDb.db, 'select rowid as id, * from song')) {
      const w = words.get(r.id) ?? words.get(r.rowid);
      if (!w) continue;
      out.push(song(r.title, sheetFrom(ewSections(w)), { author: r.author, copyright: r.copyright, ccli: r.reference_number || r.ccli_number, key: r.default_key || '' }));
    }
  }
  // OpenLP: songs.sqlite (table songs with lyrics XML)
  for (const d of dbs.filter((x) => x.t.includes('songs'))) {
    const authors = new Map();
    for (const r of rows(d.db, 'select s.song_id, a.display_name from authors_songs s join authors a on a.id = s.author_id')) authors.set(r.song_id, [...(authors.get(r.song_id) || []), r.display_name]);
    for (const r of rows(d.db, 'select * from songs')) {
      if (!r.lyrics) continue;
      out.push(song(r.title, sheetFrom(openlpSections(r.lyrics)), { author: (authors.get(r.id) || []).join(', '), copyright: r.copyright, ccli: r.ccli_number, key: r.song_key || '' }));
    }
  }
  dbs.forEach((d) => d.db.close());
  return out;
}

// ---------- Everything together ----------
const isSqlite = (b) => b.length > 16 && dec.decode(b.subarray(0, 15)) === 'SQLite format 3';
const isZip = (b) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4;
const SKIP = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)|\.(png|jpe?g|gif|mp3|mp4|mov|wav|m4a|pdf|docx?|pptx?|key)$/i;

async function expand(name, bytes, into) {
  if (SKIP.test(name)) return;
  if (isZip(bytes)) {
    let files = {};
    try { files = unzipSync(bytes); } catch { return; }
    for (const [n, b] of Object.entries(files)) if (b.length && !n.endsWith('/')) await expand(n, b, into);
    return;
  }
  into.push({ name: name.split('/').pop(), bytes });
}

// files: File objects from a file or folder picker. Returns { songs, skipped }.
export async function readSongFiles(fileList, onProgress) {
  const all = [];
  for (const f of fileList) await expand(f.webkitRelativePath || f.name, new Uint8Array(await f.arrayBuffer()), all);
  const songs = []; const skipped = []; const dbFiles = [];
  for (let k = 0; k < all.length; k++) {
    const { name, bytes } = all[k];
    if (onProgress && k % 20 === 0) onProgress(k, all.length);
    const ext = (name.split('.').pop() || '').toLowerCase();
    try {
      if (isSqlite(bytes)) { dbFiles.push({ name, bytes }); continue; }
      let s = null;
      if (ext === 'pro') s = readPro7(bytes, name);
      else if (ext === 'pro6' || ext === 'pro5' || ext === 'pro4') s = readPro6(dec.decode(bytes), name);
      else {
        let text = dec.decode(bytes);
        if (text.includes('\ufffd')) text = new TextDecoder('windows-1252').decode(bytes);
        text = text.replace(/^\ufeff/, '');
        if (text.trimStart().startsWith('{\\rtf')) text = name.replace(/\.[^.]+$/, '') + '\n\n' + rtfToText(text);
        if (/<RVPresentationDocument/.test(text)) s = readPro6(text, name);
        else if (/[\x00-\x08]/.test(text.slice(0, 2000))) s = null;
        else s = readSongFile(name, text);
      }
      if (s && s.sheet) songs.push(s); else skipped.push(name);
    } catch { skipped.push(name); }
  }
  if (dbFiles.length) {
    const fromDb = await readDatabases(dbFiles);
    if (fromDb.length) songs.push(...fromDb); else skipped.push(...dbFiles.map((d) => d.name));
  }
  return { songs, skipped };
}
