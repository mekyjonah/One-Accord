import { useMemo, useState } from 'react';
import { firstTwoLines, matchesSong, songRank } from '../lib/sheet.js';

// Choir members can only add songs by picking from the library, so the right version is always used.
export default function SongPicker({ songs, onPick, onCreate }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const hits = useMemo(() => (q.trim() ? songs.filter((s) => !s.archived && matchesSong(s, q)).sort((a, b) => songRank(a, q) - songRank(b, q)).slice(0, 12) : []), [songs, q]);
  return (
    <div className="picker">
      <input
        className="input"
        placeholder="Add a song: type the first line…"
        aria-label="Search the song library"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        style={{ minHeight: 40, fontSize: 14 }}
      />
      {open && q.trim() && (
        <div className="picker-list">
          {hits.map((s) => (
            <button key={s.id} className="picker-item" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(s); setQ(''); setOpen(false); }}>
              <b style={{ fontWeight: 600 }}>{s.title}</b>{s.version_label && <span className="muted"> · {s.version_label}</span>}
              {s.status === 'pending' && <span className="badge" style={{ marginLeft: 6 }}>new</span>}
              <small>{firstTwoLines(s.sheet) || 'No words yet'}{s.language && s.language !== 'English' ? ` · ${s.language}` : ''}</small>
            </button>
          ))}
          {onCreate && <button className="picker-item" onMouseDown={(e) => e.preventDefault()} onClick={() => { onCreate(q.trim()); setQ(''); setOpen(false); }}>
            <b style={{ fontWeight: 600, color: 'var(--accent)' }}>+ Not in the library? Add “{q.trim()}”</b>
            <small>It will be marked “new” until the admin adds the words.</small>
          </button>}
        </div>
      )}
    </div>
  );
}
