import { useState, useEffect } from 'react';
import { useRows, go } from '../lib/useData.js';
import { useSunday } from '../lib/sundays.js';
import SongSheet from '../components/SongSheet.jsx';
import SongEditor from './SongEditor.jsx';
import { ViewTabs, TextSize, useView } from './SundayPage.jsx';
import { Back } from '../components/Icons.jsx';
import { FavStar } from './MySongs.jsx';
import { EXPORT_FORMATS, exportSongs } from '../lib/songfiles.js';

const SONG_VIEWS = ['choir', 'media', 'band'];
export default function SongPage({ ctx, sundayId, index, songId }) {
  const [view0, setView] = useView(ctx);
  // A song only has choir, media and band views; moderators and pastors see the choir view.
  const view = SONG_VIEWS.includes(view0) ? view0 : 'choir';
  const [editing, setEditing] = useState(false);
  const sun = useSunday(sundayId || '__none__');
  const { rows: songs } = useRows('songs');
  const inList = sundayId ? sun.order[index] : null;
  const song = inList ? inList.song : songs?.find((s) => s.id === songId);
  const prev = sundayId && index > 0 ? index - 1 : null;
  const next = sundayId && index < sun.order.length - 1 ? index + 1 : null;
  const backHref = sundayId ? '#/sunday/' + sundayId : '#/library';

  useEffect(() => {
    if (!sundayId || editing) return undefined;
    const on = (e) => {
      if (e.target.closest('input,textarea,[contenteditable]')) return;
      if (e.key === 'ArrowRight' && next !== null) go(`sunday/${sundayId}/song/${next}`);
      if (e.key === 'ArrowLeft' && prev !== null) go(`sunday/${sundayId}/song/${prev}`);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [sundayId, next, prev, editing]);

  // swipe left / right between songs of the list
  const [touchX, setTouchX] = useState(null);
  const onTouchEnd = (e) => {
    if (touchX === null || !sundayId) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (dx < -70 && next !== null) go(`sunday/${sundayId}/song/${next}`);
    if (dx > 70 && prev !== null) go(`sunday/${sundayId}/song/${prev}`);
    setTouchX(null);
  };

  if (!songs || (sundayId && sun.loading)) return <div className="content muted">Loading…</div>;
  if (!song) return <div className="content">This song isn’t there any more. <a href={backHref}>Go back</a></div>;
  if (editing) return <SongEditor ctx={ctx} song={song} onDone={() => setEditing(false)} />;

  const dark = view !== 'choir';
  const media = view === 'media';
  const key = inList?.part.band_key || song.default_key;
  return (
    <div className={'songview' + (dark ? ' dark' : '') + (media ? ' media-only' : '')} onTouchStart={(e) => setTouchX(e.touches[0].clientX)} onTouchEnd={onTouchEnd}>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 22 }}>
        <a className="btn" href={backHref}><Back width={16} />{sundayId ? (inList ? 'Back to ' + inList.part.name : 'Back to Sunday schedule') : 'Library'}</a>
        <div className="row view-row">
          <ViewTabs ctx={ctx} view={view} setView={setView} only={SONG_VIEWS} />
          <TextSize ctx={ctx} />
          <FavStar ctx={ctx} songId={song.id} />
          {ctx.can('songs') && view !== 'media' && <button className="btn" onClick={() => setEditing(true)}>Edit song</button>}
          <select className="input btn-select" value="" onChange={(e) => { if (e.target.value) exportSongs([song], e.target.value); e.target.value = ''; }} aria-label="Export this song" title="Export for ProPresenter, EasyWorship, ZionWorx …">
            <option value="">Export…</option>
            {EXPORT_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        </div>
      </div>
      {inList && <div style={{ fontSize: 13, opacity: 0.7, marginBottom: 4, color: dark ? undefined : inList.part.color, fontWeight: 600 }}>{inList.part.name} · song {index + 1} of {sun.order.length}</div>}
      <h1 style={{ margin: '0 0 4px', fontSize: 30 }}>{song.title}</h1>
      <div style={{ fontSize: 14, opacity: 0.7, marginBottom: 26 }}>
        {[song.version_label, song.language !== 'English' && song.language].filter(Boolean).join(' · ')}
        {song.status === 'pending' && <span className="badge" style={{ marginLeft: 8 }}>new – waiting for admin</span>}
      </div>
      {view === 'band' && key && <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 18 }}>Key: {key}</div>}
      <SongSheet sheet={song.sheet} mode={view} />
      {sundayId && (
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 40 }}>
          {prev !== null ? <a className="btn" href={`#/sunday/${sundayId}/song/${prev}`}>← {sun.order[prev].song.title}</a> : <span />}
          {next !== null ? <a className="btn" href={`#/sunday/${sundayId}/song/${next}`}>{sun.order[next].song.title} →</a> : <span />}
        </div>
      )}
    </div>
  );
}
