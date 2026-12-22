import { useState } from 'react';
import { useRows } from '../lib/useData.js';
import { insert } from '../lib/db.js';
import { fold } from '../lib/sheet.js';
import { readSongFile } from '../lib/songfiles.js';

const LANGS = ['English', 'French', 'German', 'Igbo', 'Yoruba', 'Twi', 'Lingala', 'Other'];

// Bring songs in from SongSelect (CCLI) downloads: Lyrics .txt, ChordPro, .usr, or OpenLyrics .xml.
export default function SongImport({ ctx, onDone }) {
  const { rows: songs } = useRows('songs');
  const [items, setItems] = useState(null);
  const [paste, setPaste] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const existing = new Set((songs || []).map((s) => fold(s.title)));
  const direct = ctx.admin;

  const readFiles = async (list) => {
    if (!list.length) return;
    setBusy(true); setMsg('Reading the files…');
    try {
      const { readSongFiles } = await import('../lib/songimport-apps.js');
      const { songs: found, skipped } = await readSongFiles(list, (k, n) => setMsg(`Reading the files… ${k} of ${n}`));
      const seen = new Set([...existing, ...(items || []).map((x) => fold(x.title))]);
      const fresh = found.map((x) => { const dup = seen.has(fold(x.title)); seen.add(fold(x.title)); return { ...x, language: 'English', include: !dup, dup }; });
      const dups = fresh.filter((x) => x.dup).length;
      setMsg([
        found.length ? `Found ${found.length} song${found.length === 1 ? '' : 's'}.` : 'No song found in these files.',
        dups ? `${dups} already in the library (not ticked).` : '',
        skipped.length ? `Could not read ${skipped.length} file${skipped.length === 1 ? '' : 's'}${skipped.length <= 5 ? ': ' + skipped.join(', ') : ''}.` : '',
      ].filter(Boolean).join(' '));
      if (fresh.length) setItems([...(items || []), ...fresh]);
    } catch (e) { setMsg('Could not read the files: ' + e.message); }
    setBusy(false);
  };
  const readPaste = () => {
    const s = readSongFile('pasted.txt', paste);
    if (!s.sheet) { setMsg('No words found.'); return; }
    setItems([...(items || []), { ...s, language: 'English', include: true }]); setPaste(''); setMsg('');
  };
  const setItem = (i, patch) => setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const save = async () => {
    setBusy(true);
    try {
      const rows = items.filter((x) => x.include).map((x) => ({ title: x.title.trim() || 'Untitled song', sheet: x.sheet, default_key: x.default_key, notes: x.notes, language: x.language, status: direct ? 'ready' : 'pending' }));
      for (let i = 0; i < rows.length; i += 50) await insert('songs', rows.slice(i, i + 50));
      onDone(direct ? `${rows.length} song${rows.length === 1 ? '' : 's'} added to the library.` : `${rows.length} song${rows.length === 1 ? '' : 's'} sent. The admin checks new songs before everyone sees them.`);
    } catch (e) { setMsg(e.message); setBusy(false); }
  };

  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Song library</div><h1>Import songs</h1></div>
        <button className="btn" onClick={() => onDone('')}>Cancel</button>
      </header>
      <div className="content" style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 900 }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <b>From SongSelect</b>
          <ol className="muted" style={{ fontSize: 14, margin: 0, paddingLeft: 20, lineHeight: 1.6 }}>
            <li>Open <a href="https://songselect.ccli.com" target="_blank" rel="noreferrer">songselect.ccli.com</a> and sign in with your church’s CCLI account.</li>
            <li>Find the song, open <b>Lyrics</b> and choose <b>Download</b> (a .txt file). If your plan includes chords, you can download <b>ChordPro</b> instead to keep the chords.</li>
            <li>Choose the downloaded file below. You can choose several files at once.</li>
          </ol>
          <FilePick busy={busy} onFiles={readFiles} />
          <details>
            <summary className="muted" style={{ cursor: 'pointer', fontSize: 14 }}>Or paste the words copied from SongSelect</summary>
            <textarea className="textarea mono" style={{ fontSize: 13, marginTop: 8 }} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Song title\n\nVerse 1\n…\n\nChorus\n…'} aria-label="Pasted song" />
            <button className="btn" style={{ marginTop: 8 }} disabled={!paste.trim()} onClick={readPaste}>Read the song</button>
          </details>
          <div className="muted" style={{ fontSize: 13 }}>Only import songs your church’s CCLI licence covers. The writers and CCLI number are kept with the song.</div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <b>From other song apps and projector programs</b>
          <ul className="muted import-help">
            <li><b>Song files with chords:</b> ChordPro (.cho, .chordpro, .pro), OnSong (.onsong), or text files with chords above the words.</li>
            <li><b>ProPresenter 7:</b> choose the whole Libraries folder (Documents › ProPresenter › Libraries) or single .pro files.</li>
            <li><b>ProPresenter 6:</b> choose the folder with your .pro6 files.</li>
            <li><b>EasyWorship 6 or 7:</b> choose the files Songs.db and SongWords.db together (in the EasyWorship profile folder › Databases › Data), or an exported .ewsx file.</li>
            <li><b>OpenLP:</b> songs.sqlite, or an OpenLyrics export.</li>
            <li><b>ZionWorx, MediaShout, Proclaim and others:</b> export the songs as text or SongSelect (.usr) files first, then choose those files.</li>
            <li>A .zip file with any of these works too.</li>
          </ul>
          <FilePick busy={busy} onFiles={readFiles} folder />
        </div>
        {msg && <div className="card" role="status">{msg}</div>}

        {items && !!items.length && (
          <>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b>Check and add ({items.filter((x) => x.include).length} of {items.length})</b>
              <span className="row">
                <button className="btn small" onClick={() => setItems(items.map((x) => ({ ...x, include: true })))}>Tick all</button>
                <button className="btn small ghost" onClick={() => setItems(items.map((x) => ({ ...x, include: false })))}>Untick all</button>
              </span>
              <button className="btn primary" disabled={busy || !items.some((x) => x.include)} onClick={save}>{direct ? 'Add to library' : 'Send to the admin'}</button>
            </div>
            {items.map((x, i) => (
              <div key={i} className="import-item" style={x.include ? null : { opacity: 0.5 }}>
                <div className="row">
                  <input type="checkbox" checked={x.include} onChange={(e) => setItem(i, { include: e.target.checked })} aria-label="Include this song" style={{ width: 20, height: 20 }} />
                  <input className="input" style={{ flex: 2, minWidth: 200 }} value={x.title} onChange={(e) => setItem(i, { title: e.target.value })} aria-label="Title" />
                  <input className="input" style={{ width: 80 }} placeholder="Key" value={x.default_key} onChange={(e) => setItem(i, { default_key: e.target.value })} aria-label="Key" />
                  <select className="input" style={{ width: 130 }} value={x.language} onChange={(e) => setItem(i, { language: e.target.value })} aria-label="Language">{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
                  {existing.has(fold(x.title)) && <span className="badge">already in library</span>}
                </div>
                {x.notes && <div className="muted" style={{ fontSize: 13 }}>{x.notes}</div>}
                {items.length > 12 && !x.open ? <button className="btn small ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setItem(i, { open: true })}>Show the words</button> : <textarea className="textarea mono" style={{ fontSize: 12, minHeight: 140 }} value={x.sheet} onChange={(e) => setItem(i, { sheet: e.target.value })} aria-label="Words" />}
              </div>
            ))}
          </>
        )}
      </div>
    </>
  );
}

function FilePick({ busy, onFiles, folder }) {
  return (
    <div className="row">
      <label className={'btn' + (folder ? '' : ' primary')} style={{ cursor: 'pointer' }} aria-disabled={busy}>
        Choose files
        <input type="file" multiple disabled={busy} style={{ display: 'none' }} onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
      </label>
      {folder && (
        <label className="btn" style={{ cursor: 'pointer' }} aria-disabled={busy}>
          Choose a whole folder
          <input type="file" webkitdirectory="" directory="" multiple disabled={busy} style={{ display: 'none' }} onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
        </label>
      )}
    </div>
  );
}
