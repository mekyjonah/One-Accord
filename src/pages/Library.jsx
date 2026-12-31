import { useState } from 'react';
import { useRows, go, usePageState } from '../lib/useData.js';
import { firstTwoLines, matchesSong, songRank, fold } from '../lib/sheet.js';
import SongEditor from './SongEditor.jsx';
import SongImport from '../components/SongImport.jsx';
import { EXPORT_FORMATS, exportSongs } from '../lib/songfiles.js';
import { Plus } from '../components/Icons.jsx';

export default function Library({ ctx }) {
  const { rows: songs } = useRows('songs');
  const [q, setQ] = usePageState('q', '');
  const [letter, setLetter] = usePageState('letter', '');
  const [adding, setAdding] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState('');
  const [picked, setPicked] = useState(null); // export mode: Set of song ids
  const [format, setFormat] = useState('txt');
  if (adding) return <SongEditor ctx={ctx} song={null} onDone={() => setAdding(false)} />;
  if (importing) return <SongImport ctx={ctx} onDone={(m) => { setImporting(false); setDone(m); }} />;
  const hidden = (songs || []).filter((s) => s.archived);
  const all = (songs || []).filter((s) => !s.archived === !showHidden).sort((a, b) => fold(a.title).localeCompare(fold(b.title)) || a.version_label.localeCompare(b.version_label));
  const letters = [...new Set(all.map((s) => (fold(s.title)[0] || '#').toUpperCase()))];
  const shown = all.filter((s) => matchesSong(s, q) && (!letter || (fold(s.title)[0] || '#').toUpperCase() === letter)).sort((a, b) => songRank(a, q) - songRank(b, q));
  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>{all.length} songs</div><h1>Song library</h1></div>
        <div className="row">
          <button className="btn" onClick={() => { setPicked(picked ? null : new Set()); setDone(''); }}>{picked ? 'Close export' : 'Export'}</button>
          <button className="btn" onClick={() => setImporting(true)}>Import songs</button>
          <button className="btn primary" onClick={() => setAdding(true)}><Plus width={16} />Add a song</button>
        </div>
      </header>
      <div className="content">
        {done && <div className="card" role="status" style={{ marginBottom: 12 }}>{done}</div>}
        {picked && (
          <div className="card export-box">
            <b>Export songs to a presentation program</b>
            <div className="muted" style={{ fontSize: 14 }}>Tick the songs below (or use the search), choose the program, then download. Several songs come as one .zip file: unzip it, then import the files in your program.</div>
            <div className="export-formats">
              {EXPORT_FORMATS.map((f) => (
                <label key={f.id} className={'export-format' + (format === f.id ? ' on' : '')}>
                  <input type="radio" name="fmt" checked={format === f.id} onChange={() => setFormat(f.id)} />
                  <span><b>{f.label}</b><small>{f.for}</small></span>
                </label>
              ))}
            </div>
            <div className="row">
              <button className="btn small" onClick={() => setPicked(new Set(shown.map((s) => s.id)))}>Tick all shown ({shown.length})</button>
              {!!picked.size && <button className="btn small ghost" onClick={() => setPicked(new Set())}>Untick all</button>}
              <button className="btn primary" disabled={!picked.size} onClick={() => exportSongs(all.filter((s) => picked.has(s.id)), format)}>Download {picked.size} song{picked.size === 1 ? '' : 's'}</button>
            </div>
          </div>
        )}
        <input className="input" style={{ maxWidth: 480 }} placeholder="Search by title or any line of the words…" aria-label="Search songs" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="letters">
          <button className={!letter ? 'on' : ''} onClick={() => setLetter('')} style={{ width: 'auto', padding: '0 12px' }}>All</button>
          {letters.map((l) => <button key={l} className={letter === l ? 'on' : ''} onClick={() => setLetter(letter === l ? '' : l)}>{l}</button>)}
        </div>
        {ctx.can('songs') && !!hidden.length && <button className="btn ghost small" style={{ margin: '0 0 10px' }} onClick={() => setShowHidden(!showHidden)}>{showHidden ? 'Back to the library' : `Show hidden songs (${hidden.length})`}</button>}
        {showHidden && <p className="muted" style={{ fontSize: 14 }}>These songs were deleted but are still in old service lists. Open one to bring it back.</p>}
        {!songs && <p className="muted">Loading…</p>}
        <div className="lib-list">
          {shown.map((s) => (
            <button key={s.id} id={'song-' + s.id} className={'lib-item' + (picked?.has(s.id) ? ' picked' : '')} aria-pressed={picked ? picked.has(s.id) : undefined} onClick={() => { if (!picked) { go('library/' + s.id); return; } const n = new Set(picked); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); setPicked(n); }}>
              {picked && <span className={'pick-box' + (picked.has(s.id) ? ' on' : '')} aria-hidden="true">{picked.has(s.id) ? '✓' : ''}</span>}
              <b style={{ fontWeight: 600 }}>{s.title}</b>{s.version_label && <span className="muted"> · {s.version_label}</span>}
              {s.status === 'pending' && <span className="badge" style={{ marginLeft: 6 }}>new</span>}
              <small>{firstTwoLines(s.sheet) || 'No words yet'}{s.language !== 'English' ? ` · ${s.language}` : ''}</small>
            </button>
          ))}
        </div>
        {songs && !shown.length && <p className="muted">No songs found.</p>}
      </div>
    </>
  );
}
