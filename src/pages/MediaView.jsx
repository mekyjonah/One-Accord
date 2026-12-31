import SongButtons from '../components/SongButtons.jsx';
import { useRows, usePageState } from '../lib/useData.js';
import { useProgramme, useTemplate, plannedTimes, hhmm } from '../lib/programme.js';
import { useBibleIndex, formatRef, usePassage } from '../lib/bible.js';
import { dayLabel, todayISO, serviceName } from '../lib/dates.js';
import SongSheet from '../components/SongSheet.jsx';
import { Screen } from '../components/Icons.jsx';

// Media: the whole service in order, like a ProPresenter playlist. Songs open to their full words,
// announcements and Bible readings are written out, and upcoming events are listed at the end.
const SERMON = /sermon|predigt|prédication|message|word/i;

export default function MediaView({ sunday, parts, byPart, songById, ctx, openSong }) {
  const prog = useProgramme(sunday.id);
  const tpl = useTemplate(sunday);
  const { rows: sermons } = useRows('sermons', { sunday_id: sunday.id });
  const { rows: sundays } = useRows('sundays');
  const sermon = sermons?.[0];
  const [open, setOpen] = usePageState('open', {});
  const toggle = (k) => setOpen({ ...open, [k]: !open[k] });
  const partsById = Object.fromEntries(parts.map((p) => [p.id, p]));
  const today = todayISO();

  // Playlist entries: from the running order if the moderator made one, else the song parts in order.
  const items = prog.items.length ? prog.items : parts.filter((p) => !p.kind || p.kind === 'choir').map((p) => ({ id: 'p' + p.id, kind: 'part', part_id: p.id, minutes: 0 }));
  const times = prog.items.length ? plannedTimes(prog.items, tpl.start) : null;
  const cur = prog.items.findIndex((x) => x.id === prog.live?.item_id);
  const upcoming = (sundays || []).filter((s) => s.date > sunday.date || (s.date >= today && s.id !== sunday.id)).filter((s) => s.id !== sunday.id && s.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);

  return (
    <div className="playlist">
      <div className="playlist-head">
        <div>
          <h2>Service plan</h2>
          <div className="muted small">{times ? `${hhmm(times[0].start)} – ${hhmm(times.at(-1).end)} · ${items.length} items` : 'Songs in service order. The moderator can add the full running order.'}</div>
        </div>
        <a className="btn small" href={'#/present/' + sunday.id}><Screen width={16} />Projector</a>
      </div>

      <ol className="pl-list">
        {items.map((it, i) => {
          const part = it.part_id ? partsById[it.part_id] : null;
          const title = part?.name || it.title || 'Untitled';
          const person = part ? part.singer : it.person;
          const songs = part ? (byPart[part.id] || []).map((e) => ({ e, s: songById[e.song_id] })).filter((x) => x.s) : [];
          const isAnn = it.kind === 'announcements';
          const isSermon = !part && !isAnn && SERMON.test(title);
          const color = part?.color || (isAnn ? 'var(--a-roster)' : isSermon ? 'var(--a-bible)' : 'var(--gold)');
          return (
            <li key={it.id} id={part ? 'part-' + part.id : undefined} className={'pl-item' + (i === cur ? ' now' : cur >= 0 && i < cur ? ' past' : '')}>
              <div className="pl-row">
                <span className="pl-time">{times ? hhmm(times[i].start) : i + 1}</span>
                <span className="pl-bar" style={{ background: color }} />
                <span className="pl-main">
                  <b>{title}</b>
                  <span className="muted small">{[person, it.minutes ? it.minutes + ' min' : null, songs.length ? songs.length + (songs.length === 1 ? ' song' : ' songs') : null].filter(Boolean).join(' · ')}</span>
                </span>
                {i === cur && <span className="badge pl-now">Now</span>}
              </div>
              {!!songs.length && (
                <ul className="pl-songs">
                  {songs.map(({ e, s }, j) => {
                    const k = e.id; const o = !!open[k];
                    return (
                      <li key={k}>
                        <button className="pl-song" aria-expanded={o} onClick={() => toggle(k)}><span className="n">{j + 1}.</span><span>{s.title}{s.version_label && <span className="muted"> · {s.version_label}</span>}{s.status === 'pending' && <span className="badge" style={{ marginLeft: 6 }}>new – waiting for admin</span>}</span><span className="chev">{o ? '▴' : '▾'}</span></button>
                        {o && <div className="pl-words"><SongButtons ctx={ctx} song={s} onEdit={() => openSong(k, true)} /><SongSheet sheet={s.sheet} mode="media" /></div>}
                      </li>
                    );
                  })}
                </ul>
              )}
              {isAnn && !!prog.announcements.length && (
                <ul className="pl-ann">
                  {prog.announcements.map((a) => <li key={a.id}><b>{a.title || 'Announcement'}</b>{a.body && <div className="pl-ann-body">{a.body}</div>}</li>)}
                </ul>
              )}
              {isSermon && sermon && (sermon.title || sermon.readings?.length) && (
                <div className="pl-sermon">
                  {sermon.title && <div><span className="muted small">Sermon title</span><div className="pl-sermon-title">{sermon.title}</div></div>}
                  {(sermon.readings || []).map((r, ri) => <Reading key={ri} r={r} open={!!open['r' + ri]} onToggle={() => toggle('r' + ri)} />)}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {!prog.items.length && sermon && (sermon.title || sermon.readings?.length) && (
        <section className="card" style={{ marginTop: 14 }}>
          <b>Sermon</b>
          {sermon.title && <div className="pl-sermon-title">{sermon.title}</div>}
          {(sermon.readings || []).map((r, ri) => <Reading key={ri} r={r} open={!!open['r' + ri]} onToggle={() => toggle('r' + ri)} />)}
        </section>
      )}

      {!!upcoming.length && (
        <section className="pl-upcoming">
          <h3>Coming up after this</h3>
          {upcoming.map((s) => (
            <a key={s.id} href={'#/sunday/' + s.id} className="pl-up">
              <span className="pl-up-date">{dayLabel(s.date)}</span>
              <span>{s.kind === 'event' ? '★ ' + (s.title || 'Event') : serviceName(s.date)}{s.time ? ' · ' + s.time : ''}{s.place ? ' · ' + s.place : ''}</span>
            </a>
          ))}
        </section>
      )}
    </div>
  );
}

function Reading({ r, open, onToggle }) {
  const idx = useBibleIndex();
  const verses = usePassage(open ? r.version || 'kjv' : null, open ? r : null);
  return (
    <div className="pl-reading">
      <button className="pl-song" aria-expanded={open} onClick={onToggle}><span>Reading: {formatRef(r, idx)} <span className="muted">({(r.version || 'kjv').toUpperCase()})</span></span><span className="chev">{open ? '▴' : '▾'}</span></button>
      {open && <div className="pl-words reading-text">{(verses || []).map((v) => <span key={v.n}><sup>{v.n}</sup>{v.text} </span>)}</div>}
    </div>
  );
}
