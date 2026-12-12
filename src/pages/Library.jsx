import { useState } from 'react';
import { useRows, go } from '../lib/useData.js';
import { firstTwoLines, matchesSong, songRank, fold } from '../lib/sheet.js';
import SongEditor from './SongEditor.jsx';
import { Plus } from '../components/Icons.jsx';

export default function Library({ ctx }) {
  const { rows: songs } = useRows('songs');
  const [q, setQ] = useState('');
  const [letter, setLetter] = useState('');
  const [adding, setAdding] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  if (adding) return <SongEditor ctx={ctx} song={null} onDone={() => setAdding(false)} />;
  const hidden = (songs || []).filter((s) => s.archived);
  const all = (songs || []).filter((s) => !s.archived === !showHidden).sort((a, b) => fold(a.title).localeCompare(fold(b.title)) || a.version_label.localeCompare(b.version_label));
  const letters = [...new Set(all.map((s) => (fold(s.title)[0] || '#').toUpperCase()))];
  const shown = all.filter((s) => matchesSong(s, q) && (!letter || (fold(s.title)[0] || '#').toUpperCase() === letter)).sort((a, b) => songRank(a, q) - songRank(b, q));
  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>{all.length} songs</div><h1>Song library</h1></div>
        <button className="btn primary" onClick={() => setAdding(true)}><Plus width={16} />Add a song</button>
      </header>
      <div className="content">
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
            <button key={s.id} className="lib-item" onClick={() => go('library/' + s.id)}>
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
