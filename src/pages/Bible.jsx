import { useEffect, useMemo, useState } from 'react';
import { useRows, useLocal } from '../lib/useData.js';
import { insert, update, remove, authorKey } from '../lib/db.js';
import { useBibleIndex, loadBook, bookName, parseRef, formatRef, defaultVersion, MARK_STYLES } from '../lib/bible.js';
import { t } from '../lib/i18n.js';

// The Bible: read, find a passage, search words, and mark verses (colour, underline, note).
// Marks are personal: only the person who made them sees them.
export default function Bible({ ctx }) {
  const idx = useBibleIndex();
  const [pos, setPos] = useLocal('bible-pos', { v: defaultVersion(), b: 43, c: 1 });
  const [chapter, setChapter] = useState(null);
  const [sel, setSel] = useState([]);
  const [goTo, setGoTo] = useState('');
  const [msg, setMsg] = useState('');
  const [search, setSearch] = useState('');
  const [results, setResults] = useState(null);
  const [noteFor, setNoteFor] = useState(null);
  const [flash, setFlash] = useState(null);
  // Opened from the search on Home with a verse: light it up once.
  useEffect(() => { if (pos.verse) { setFlash(pos.verse); const { verse, ...rest } = pos; setPos(rest); } }, []); // eslint-disable-line
  const me = authorKey(ctx);
  const { rows: marks } = useRows('bible_marks', { author: me || '__none__', book: pos.b, chapter: pos.c }, ['bible_marks']);
  const markOf = useMemo(() => Object.fromEntries((marks || []).map((m) => [m.verse, m])), [marks]);
  const version = idx ? idx.versions.find((x) => x.id === pos.v) || idx.versions[0] : null;
  const chapters = version?.chapters[pos.b - 1] || 1;

  useEffect(() => {
    if (!version) return undefined;
    let on = true; setChapter(null);
    loadBook(version.id, pos.b).then((chs) => on && setChapter(chs[pos.c - 1] || [])).catch(() => on && setChapter([]));
    return () => { on = false; };
  }, [version?.id, pos.b, pos.c]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSel([]); setNoteFor(null); }, [pos.b, pos.c]);
  useEffect(() => { if (flash) { const el = document.getElementById('v' + flash); el?.scrollIntoView({ block: 'center' }); } }, [flash, chapter]);

  if (idx === false) return <div className="content muted">The Bible could not be loaded. Check your internet connection.</div>;
  if (!idx || !version) return <div className="content muted">Loading…</div>;

  const go = (b, c, v) => { setPos({ ...pos, b, c }); setFlash(v || null); setResults(null); };
  const step = (d) => {
    let b = pos.b; let c = pos.c + d;
    if (c < 1) { b = Math.max(1, b - 1); c = b === pos.b ? 1 : version.chapters[b - 1]; }
    if (c > chapters) { b = Math.min(66, b + 1); c = b === pos.b ? chapters : 1; }
    go(b, c);
  };
  const jump = (e) => {
    e.preventDefault();
    const r = parseRef(goTo, idx);
    if (!r) { setMsg('Type a passage like John 3:16 or Psalm 23.'); return; }
    setMsg(''); setGoTo(''); go(r.book, Math.min(r.chapter, version.chapters[r.book - 1]), r.from);
  };
  const runSearch = async (e) => {
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (q.length < 3) return;
    setResults('…');
    const found = [];
    for (let b = 1; b <= 66 && found.length < 200; b++) {
      const chs = await loadBook(version.id, b);
      chs.forEach((vs, ci) => vs.forEach((text, vi) => { if (found.length < 200 && text.toLowerCase().includes(q)) found.push({ b, c: ci + 1, v: vi + 1, text }); }));
    }
    setResults(found);
  };

  const toggleSel = (n) => setSel(sel.includes(n) ? sel.filter((x) => x !== n) : [...sel, n]);
  const apply = async (kind) => {
    for (const n of sel) {
      const m = markOf[n];
      const tokens = new Set((m?.style || '').split(' ').filter(Boolean));
      if (kind === 'clear') { if (m) { if (m.note) await update('bible_marks', m.id, { style: '' }); else await remove('bible_marks', m.id); } continue; }
      if (kind === 'underline') { if (tokens.has('underline')) tokens.delete('underline'); else tokens.add('underline'); }
      else { MARK_STYLES.forEach(([c]) => tokens.delete(c)); tokens.add(kind); }
      const style = [...tokens].join(' ');
      if (m) await update('bible_marks', m.id, { style });
      else await insert('bible_marks', { author: me, version: version.id, book: pos.b, chapter: pos.c, verse: n, style, note: '' });
    }
    setSel([]);
  };
  const copy = async () => {
    const text = [...sel].sort((a, b) => a - b).map((n) => `${n} ${chapter[n - 1]}`).join('\n');
    const ref = formatRef({ book: pos.b, chapter: pos.c, from: Math.min(...sel), to: Math.max(...sel) }, idx);
    try { await navigator.clipboard.writeText(`${ref} (${version.id.toUpperCase()})\n${text}`); setMsg(t('Copied') + ': ' + ref); } catch { setMsg('Could not copy.'); }
    setSel([]);
  };
  const saveNote = async (n, note) => {
    const m = markOf[n];
    if (m) { if (!note && !m.style) await remove('bible_marks', m.id); else await update('bible_marks', m.id, { note }); }
    else if (note) await insert('bible_marks', { author: me, version: version.id, book: pos.b, chapter: pos.c, verse: n, style: '', note });
    setNoteFor(null); setSel([]);
  };
  const colorOf = (style) => MARK_STYLES.find(([c]) => (style || '').split(' ').includes(c))?.[1];

  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>{version.label}</div><h1><span data-no-translate>{bookName(idx, pos.b)} {pos.c}</span></h1></div>
        <div className="row" style={{ gap: 6 }}>
          <select className="input" style={{ width: 'auto' }} value={version.id} onChange={(e) => setPos({ ...pos, v: e.target.value })} aria-label="Bible version" data-no-translate>
            {idx.versions.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </div>
      </header>
      <div className="content bible">
        <div className="bible-nav">
          <select className="input" value={pos.b} onChange={(e) => go(Number(e.target.value), 1)} aria-label="Book" data-no-translate>
            {idx.books.map((_, i) => <option key={i} value={i + 1}>{bookName(idx, i + 1)}</option>)}
          </select>
          <select className="input" style={{ width: 90 }} value={pos.c} onChange={(e) => go(pos.b, Number(e.target.value))} aria-label="Chapter">
            {Array.from({ length: chapters }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
          <button className="btn icon-btn" aria-label="Previous chapter" onClick={() => step(-1)}>‹</button>
          <button className="btn icon-btn" aria-label="Next chapter" onClick={() => step(1)}>›</button>
          <form onSubmit={jump} className="row" style={{ gap: 6, flex: 1, minWidth: 200, flexWrap: 'nowrap' }}>
            <input className="input" value={goTo} onChange={(e) => setGoTo(e.target.value)} placeholder="Go to, e.g. John 3:16" aria-label="Go to a passage" />
            <button className="btn small">Go</button>
          </form>
        </div>
        <form onSubmit={runSearch} className="row" style={{ gap: 6, flexWrap: 'nowrap', maxWidth: 560 }}>
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search words in this Bible…" aria-label="Search words in this Bible" />
          <button className="btn small">Search</button>
        </form>
        {msg && <div className="muted" role="status" style={{ fontSize: 14 }}>{msg}</div>}

        {results && (
          <div className="card bible-results">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b>{results === '…' ? t('Searching…') : `${results.length}${results.length === 200 ? '+' : ''} ${t('verses found')}`}</b>
              <button className="btn ghost small" onClick={() => setResults(null)}>Close</button>
            </div>
            {Array.isArray(results) && results.map((r) => (
              <button key={`${r.b}-${r.c}-${r.v}`} className="bible-hit" onClick={() => go(r.b, r.c, r.v)}>
                <b data-no-translate>{bookName(idx, r.b)} {r.c}:{r.v}</b> <span data-no-translate>{r.text}</span>
              </button>
            ))}
          </div>
        )}

        <div className="bible-text" data-no-translate style={{ fontSize: `calc(${ctx.fs}px + 2px)` }}>
          {!chapter && <div className="muted">Loading…</div>}
          {chapter?.map((text, i) => {
            const n = i + 1; const m = markOf[n];
            const bg = colorOf(m?.style);
            return (
              <div key={n} id={'v' + n}>
                <span role="button" tabIndex={0} className={'verse' + (sel.includes(n) ? ' sel' : '') + (flash === n ? ' flash' : '') + ((m?.style || '').includes('underline') ? ' ul' : '')}
                  style={bg ? { background: bg } : null} onClick={() => toggleSel(n)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggleSel(n))}>
                  <sup>{n}</sup>{text}
                </span>
                {m?.note && noteFor !== n && <div className="verse-note" onClick={() => setNoteFor(n)}>✎ {m.note}</div>}
                {noteFor === n && <NoteBox initial={m?.note || ''} onSave={(v) => saveNote(n, v)} onCancel={() => setNoteFor(null)} />}
              </div>
            );
          })}
        </div>
        <div className="row" style={{ justifyContent: 'space-between', maxWidth: 720 }}>
          <button className="btn small" onClick={() => step(-1)}>‹ {t('Previous chapter')}</button>
          <button className="btn small" onClick={() => step(1)}>{t('Next chapter')} ›</button>
        </div>
      </div>

      {sel.length > 0 && (
        <div className="bible-bar" role="toolbar" aria-label="Mark verses">
          <span className="muted" style={{ fontSize: 13 }}>{sel.length} {sel.length === 1 ? t('verse') : t('verses')}</span>
          {MARK_STYLES.map(([c, hex]) => <button key={c} className="bible-dot" style={{ background: hex }} aria-label={'Highlight ' + c} onClick={() => apply(c)} />)}
          <button className="btn small" aria-label="Underline" onClick={() => apply('underline')} style={{ textDecoration: 'underline' }}>U</button>
          {sel.length === 1 && <button className="btn small" onClick={() => setNoteFor(sel[0])}>✎ Note</button>}
          <button className="btn small" onClick={copy}>Copy</button>
          <button className="btn small" onClick={() => apply('clear')}>Clear</button>
          <button className="btn ghost small" onClick={() => setSel([])}>Close</button>
        </div>
      )}
    </>
  );
}

function NoteBox({ initial, onSave, onCancel }) {
  const [v, setV] = useState(initial);
  return (
    <div className="verse-note-edit">
      <textarea className="input" rows={3} value={v} onChange={(e) => setV(e.target.value)} placeholder="My note on this verse…" aria-label="My note on this verse" autoFocus />
      <div className="row" style={{ gap: 6 }}>
        <button className="btn primary small" onClick={() => onSave(v.trim())}>Save</button>
        <button className="btn ghost small" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
