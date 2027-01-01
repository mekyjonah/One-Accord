import { useEffect, useState } from 'react';
import { update, insert, remove, select } from '../lib/db.js';
import { useRows } from '../lib/useData.js';
import SongSheet from '../components/SongSheet.jsx';
import { t } from '../lib/i18n.js';
import { firstLyric } from '../lib/sheet.js';
import { noAutoDot } from '../lib/noAutoDot.js';

const LANGS = ['English', 'German', 'French', 'Igbo', 'Yoruba', 'Twi', 'Lingala', 'Swahili', 'Other'];

export const SHEET_HELP = 'Numbers or chords on the line above the words. Brackets ( ) for landing chords. One empty line starts a new part. [Chorus] on its own line names a part. Start a line with > for the English translation.';

const EMPTY = { title: '', version_label: '', language: 'English', default_key: '', sheet: '', notes: '' };
const draftKey = (song) => 'oa-song-draft-' + (song?.id || 'new');
const readDraft = (song) => { try { return JSON.parse(sessionStorage.getItem(draftKey(song))); } catch { return null; } };

// song = existing song, or null for a new one
export default function SongEditor({ ctx, song, onDone: done }) {
  const [draft] = useState(() => readDraft(song));
  const [f, setF] = useState(draft || song || EMPTY);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('choir');
  const [mergeInto, setMergeInto] = useState('');
  const { rows: songs } = useRows('songs');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const start = song || EMPTY;
  const changed = ['title', 'version_label', 'language', 'default_key', 'sheet', 'notes'].some((k) => (f[k] || '') !== (start[k] || ''));
  // Leaving with Back must not lose the words: they wait on this phone until the song is opened for editing again.
  useEffect(() => { try { if (changed) sessionStorage.setItem(draftKey(song), JSON.stringify(f)); else sessionStorage.removeItem(draftKey(song)); } catch { /* private mode */ } }, [f, changed]); // eslint-disable-line
  const onDone = (x) => { try { sessionStorage.removeItem(draftKey(song)); } catch { /* private mode */ } done(x); };
  const cancel = () => { if (!changed || window.confirm(t('Leave without saving? Your changes to this song will be lost.'))) onDone(); };
  const save = async (approve) => {
    if (busy) return; // a double tap must not add the song twice
    setErr(''); setBusy(true);
    const data = { title: f.title.trim() || firstLyric(f.sheet) || 'Untitled song', version_label: f.version_label, language: f.language, default_key: f.default_key, sheet: f.sheet, notes: f.notes || '' };
    if (ctx.can('songs') && approve) data.status = 'ready';
    try {
      if (song) await update('songs', song.id, data);
      else await insert('songs', { ...data, status: ctx.can('songs') ? 'ready' : 'pending' });
      onDone();
    } catch (e) { setErr(e.message || String(e)); setBusy(false); }
  };
  const del = async () => {
    const uses = await select('sunday_songs', { song_id: song.id });
    if (uses.length) {
      if (!window.confirm(`“${song.title}” is used in ${uses.length} service ${uses.length === 1 ? 'list' : 'lists'}. It will be hidden from the library and can’t be picked any more, but old service lists keep it. Continue?`)) return;
      await update('songs', song.id, { archived: true }); onDone(true); return;
    }
    if (!window.confirm(`Delete “${song.title}” from the library?`)) return;
    await remove('songs', song.id); onDone(true);
  };
  const merge = async () => {
    const target = songs.find((s) => s.id === mergeInto);
    if (!target || !window.confirm(`Replace “${song.title}” with “${target.title}${target.version_label ? ' · ' + target.version_label : ''}” in every list and delete this one?`)) return;
    const uses = await select('sunday_songs', { song_id: song.id });
    for (const u of uses) await update('sunday_songs', u.id, { song_id: target.id });
    for (const f of await select('favorite_lists')) {
      if (f.parts.some((p) => p.songs.some((s) => s.id === song.id))) await update('favorite_lists', f.id, { parts: f.parts.map((p) => ({ ...p, songs: p.songs.map((s) => (s.id === song.id ? { id: target.id, title: target.title } : s)) })) });
    }
    await remove('songs', song.id); onDone(true);
  };

  return (
    <div className="content">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 18 }}>
        <h1 style={{ margin: 0, fontSize: 24 }}>{song ? 'Edit song' : 'Add a song'}</h1>
        <div className="row">
          <button className="btn" onClick={cancel}>Cancel</button>
          {ctx.can('songs') && song?.status === 'pending' && <button className="btn primary" onClick={() => save(true)}>Save and approve</button>}
          <button className={'btn' + (ctx.can('songs') && song?.status === 'pending' ? '' : ' primary')} onClick={() => save(false)}>Save</button>
        </div>
      </div>
      {draft && changed && <p className="card" role="status">These are your words from before that were not saved yet. Tap Save to keep them, or Cancel to drop them.</p>}
      {err && <p className="error">{err}</p>}
      {!ctx.can('songs') && <p className="muted">New songs are marked “new” until the admin checks them.</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 24 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label className="field">Title (usually the first line)<input className="input" value={f.title} onChange={set('title')} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 10 }}>
            <label className="field">Version label<input className="input" placeholder="e.g. slow" value={f.version_label} onChange={set('version_label')} /></label>
            <label className="field">Language<select className="input" data-undo="" value={LANGS.includes(f.language) ? f.language : 'Other'} onChange={set('language')}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select></label>
            <label className="field">Key<input className="input" value={f.default_key} onChange={set('default_key')} /></label>
          </div>
          <label className="field">Words with numbers / chords
            <textarea className="textarea mono" style={{ minHeight: 360, fontSize: 14, whiteSpace: 'pre', overflowX: 'auto' }} spellCheck={false} autoCorrect="off" autoComplete="off" value={f.sheet} onChange={(e) => { const sheet = noAutoDot(e.target, f.sheet); setF({ ...f, sheet }); }} />
          </label>
          <div className="muted" style={{ fontSize: 13 }}>{SHEET_HELP}</div>
          {ctx.can('songs') && song && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <b style={{ fontSize: 14 }}>Same song twice?</b>
              <div className="row">
                <select className="input" style={{ flex: 1 }} value={mergeInto} onChange={(e) => setMergeInto(e.target.value)} aria-label="Song to keep">
                  <option value="">Choose the song to keep…</option>
                  {(songs || []).filter((s) => s.id !== song.id).sort((a, b) => a.title.localeCompare(b.title)).map((s) => <option key={s.id} value={s.id}>{s.title}{s.version_label ? ' · ' + s.version_label : ''}</option>)}
                </select>
                <button className="btn small" disabled={!mergeInto} onClick={merge}>Merge</button>
              </div>
              {song.archived
                ? <button className="btn small primary" style={{ alignSelf: 'flex-start' }} onClick={async () => { await update('songs', song.id, { archived: false }); onDone(); }}>Bring back to the library</button>
                : <button className="btn small danger" style={{ alignSelf: 'flex-start' }} onClick={del}>Delete this song</button>}
            </div>
          )}
        </div>
        <div>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
            <b style={{ fontSize: 14 }}>Preview</b>
            <div className="seg">{['choir', 'media', 'band'].map((m) => <button key={m} className={preview === m ? 'on' : ''} onClick={() => setPreview(m)}>{m[0].toUpperCase() + m.slice(1)}</button>)}</div>
          </div>
          <div className={'songview card' + (preview !== 'choir' ? ' dark' : '')} style={{ padding: 20 }}><SongSheet sheet={f.sheet} mode={preview} /></div>
        </div>
      </div>
    </div>
  );
}
