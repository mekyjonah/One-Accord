import { parseSheet, cleanLyric } from '../lib/sheet.js';

// mode: 'choir' | 'media' (lyrics + translation) or 'band' (numbers above the words, no translation)
export default function SongSheet({ sheet, mode }) {
  const parts = parseSheet(sheet);
  if (!parts.length) return <p className="muted">No words yet. The admin can add them in the song library.</p>;
  if (mode === 'band') {
    return (
      <div className="lyrics">
        {parts.map((p, i) => (
          <div key={i}>
            {p.label && <div className="part-label">{p.label}</div>}
            <pre className="band mono">
              {p.lines.filter((l) => l.kind !== 'translation').map((l, j) => (
                <span key={j} className={l.kind === 'chords' ? 'c' : ''}>{l.text + '\n'}</span>
              ))}
            </pre>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="lyrics">
      {parts.map((p, i) => {
        const lines = p.lines.filter((l) => l.kind !== 'chords');
        if (!lines.length) return null;
        return (
          <div key={i}>
            {p.label && <div className="part-label">{p.label}</div>}
            {lines.map((l, j) => l.kind === 'translation'
              ? <div key={j} className="trans">{l.text}</div>
              : <div key={j} className="lyric" style={mode === 'media' ? { fontSize: 'calc(var(--fs) + 12px)' } : null}>{cleanLyric(l.text)}</div>)}
          </div>
        );
      })}
    </div>
  );
}
