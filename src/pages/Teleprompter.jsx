import { useEffect, useRef, useState } from 'react';
import { useSunday } from '../lib/sundays.js';
import { useLocal, useRows, go } from '../lib/useData.js';
import { authorKey } from '../lib/db.js';
import { RichView } from '../components/RichText.jsx';
import { useProgramme, useTemplate, plannedTimes, hhmm, canPrep, setLive, modPartOf } from '../lib/programme.js';
import { longLabel, todayISO } from '../lib/dates.js';
import { NoteToTeams } from './Moderator.jsx';

const clock = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const mmss = (s) => `${s < 0 ? '-' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.floor(Math.abs(s) % 60)).padStart(2, '0')}`;

// Live mode for the moderator: big text on a dark screen, clock, timer, and what comes next.
export default function Teleprompter({ ctx, sundayId }) {
  const { sunday, parts, byPart, songById, loading } = useSunday(sundayId);
  const prog = useProgramme(sunday?.id);
  const tpl = useTemplate(sunday);
  const [fs, setFs] = useLocal('prompter-font', 34);
  const [idx, setIdx] = useState(0);
  const [started, setStarted] = useState(() => Date.now());
  const [now, setNow] = useState(() => new Date());
  const [showNotes, setShowNotes] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const followed = useRef(null);
  const touch = useRef(null);
  const scroller = useRef(null);
  const items = prog.items;
  const canEdit = sunday && canPrep(ctx, parts);
  const author = authorKey(ctx);
  const { rows: myNotes } = useRows('moderator_notes', { sunday_id: sunday?.id || '__none__', author: author || '__none__' });

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  // Keep the screen on while the teleprompter is open.
  useEffect(() => {
    let lock = null;
    const get = () => navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    get();
    const vis = () => { if (document.visibilityState === 'visible') get(); };
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); lock?.release?.().catch(() => {}); };
  }, []);
  // Follow the item that is running now (when a second moderator moves on, or when reopening).
  useEffect(() => {
    const live = prog.live;
    if (!live || !items.length || followed.current === live.item_id + live.started_at) return;
    followed.current = live.item_id + live.started_at;
    const i = items.findIndex((x) => x.id === live.item_id);
    if (i >= 0) { setIdx(i); setStarted(new Date(live.started_at).getTime()); }
  }, [prog.live, items]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = (i) => {
    if (i < 0 || i >= items.length || i === idx) return;
    setIdx(i); const t = Date.now(); setStarted(t);
    scroller.current?.scrollTo({ top: 0 });
    if (canEdit) {
      followed.current = items[i].id + new Date(t).toISOString();
      setLive(sunday.id, prog.live, items[i].id).catch(() => {});
    }
  };
  useEffect(() => {
    const on = (e) => {
      if (e.target.closest('input,textarea,[contenteditable]')) return;
      if (['ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); goTo(idx + 1); }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); goTo(idx - 1); }
      if (e.key === 'Escape' && !document.fullscreenElement) go('sunday/' + sundayId);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  if (loading || prog.loading) return <div className="prompter"><div className="prompter-empty">Loading…</div></div>;
  if (!sunday) return <div className="prompter"><div className="prompter-empty">Service not found. <a href="#/">Back</a></div></div>;
  const back = <a className="pbtn" href={'#/sunday/' + sunday.id}>‹ Back</a>;
  if (!items.length) {
    return <div className="prompter"><div className="prompter-top">{back}</div><div className="prompter-empty">No running order yet. Open the Moderator view and fill it in first.</div></div>;
  }

  const i = Math.min(idx, items.length - 1);
  const it = items[i];
  const times = plannedTimes(items, tpl.start);
  const partsById = Object.fromEntries(parts.map((p) => [p.id, p]));
  const script = prog.scriptOf[it.id];
  const part = it.part_id ? partsById[it.part_id] : null;
  const next = items[i + 1];
  const nextPart = next?.part_id ? partsById[next.part_id] : null;
  const nextSong = nextPart ? songById[(byPart[nextPart.id] || [])[0]?.song_id] : null;

  // Timer: time in this item, and ahead/behind the plan.
  const elapsed = (now.getTime() - started) / 1000;
  const left = (Number(it.minutes) || 0) * 60 - elapsed;
  const minsNow = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const startedMin = minsNow - elapsed / 60;
  const projectedEnd = Math.max(startedMin + (Number(it.minutes) || 0), minsNow);
  const delay = Math.round(projectedEnd - times[i].end);
  // Ahead/behind only on the day itself; on other days it is a practice run.
  const sched = sunday.date !== todayISO() ? { t: 'Practice run', c: '#A39B93' } : delay > 1 ? { t: `${delay} min behind`, c: '#F2A3A3' } : delay < -1 ? { t: `${-delay} min ahead`, c: '#9FD8B5' } : { t: 'On time', c: '#CFC8C0' };

  const onTouchStart = (e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchEnd = (e) => {
    if (!touch.current) return;
    const dx = e.changedTouches[0].clientX - touch.current.x; const dy = e.changedTouches[0].clientY - touch.current.y;
    touch.current = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) goTo(dx < 0 ? i + 1 : i - 1);
  };

  return (
    <div className="prompter" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className="prompter-top">
        {back}
        <span className="pclock">{clock(now)}</span>
        <span className="ptimer" style={{ color: left < 0 ? '#F2A3A3' : undefined }}>{left >= 0 ? `${mmss(left)} left` : `${mmss(-left)} over`}</span>
        <span className="psched" style={{ color: sched.c }}>{sched.t}</span>
        <span style={{ flex: 1 }} />
        {canEdit && <button className="pbtn" onClick={() => setNoteOpen(!noteOpen)}>Note to media &amp; band</button>}
        <button className="pbtn" aria-label="Smaller text" onClick={() => setFs(Math.max(18, fs - 4))}>A−</button>
        <button className="pbtn" aria-label="Bigger text" onClick={() => setFs(Math.min(80, fs + 4))}>A+</button>
        <button className="pbtn" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}>Full screen</button>
      </div>
      {noteOpen && <div className="prompter-note"><NoteToTeams ctx={ctx} sunday={sunday} compact /></div>}
      <div className="prompter-body" ref={scroller}>
        <div className="pmeta">{hhmm(times[i].start)} · {i + 1} of {items.length} · {sunday.kind === 'event' ? sunday.title || 'Event' : longLabel(sunday.date)}{modPartOf(parts)?.singer ? ' · Moderator ' + modPartOf(parts).singer : ''}</div>
        <h1 className="ptitle" style={{ color: part?.color ? lighten(part.color) : undefined }}>{part?.name || it.title || 'Untitled'}</h1>
        {(part || it.person) && <div className="pperson">{part ? 'Lead: ' + (part.singer || '—') : it.person}{part?.band_key && ' · Key ' + part.band_key}</div>}
        <div className="ptext" style={{ fontSize: fs }}>
          {script?.script ? <RichView html={script.script} /> : !script?.people?.length && it.kind !== 'announcements' && !part && <div className="pfaint">No script written for this item.</div>}
          {!!script?.people?.length && (
            <div className="ppeople">
              {script.people.filter((p) => p.name).map((p, k) => (
                <div key={k}><b>{p.name}</b>{p.title && <span>, {p.title}</span>}{p.say && <span className="psay"> (say: {p.say})</span>}</div>
              ))}
            </div>
          )}
          {part && (
            <ol className="psongs">
              {(byPart[part.id] || []).map((e) => songById[e.song_id]).filter(Boolean).map((s, k) => <li key={k}>{s.title}{s.default_key && <span className="psay"> · {s.default_key}</span>}</li>)}
              {!(byPart[part.id] || []).length && <div className="pfaint">No songs chosen yet.</div>}
            </ol>
          )}
          {it.kind === 'announcements' && (
            <ol className="pann">
              {prog.announcements.map((a) => <li key={a.id} style={a.done ? { opacity: 0.45 } : null}><b>{a.title}</b>{a.body && <div style={{ whiteSpace: 'pre-wrap', fontSize: '.75em' }}>{a.body}</div>}</li>)}
              {!prog.announcements.length && <div className="pfaint">No announcements.</div>}
            </ol>
          )}
          {showNotes && myNotes?.[0]?.text && <div className="pnotes">{myNotes[0].text}</div>}
        </div>
      </div>
      <div className="prompter-bottom">
        <button className="pbtn big" disabled={i === 0} onClick={() => goTo(i - 1)}>‹ Back</button>
        <div className="pnext">
          {next ? <>
            <span className="plabel">Next up · {hhmm(times[i + 1].start)}</span>
            <b>{nextPart?.name || next.title || 'Untitled'}</b>
            <span className="psay">{[nextPart ? nextPart.singer : next.person, nextSong && nextSong.title, nextPart?.band_key && 'Key ' + nextPart.band_key].filter(Boolean).join(' · ')}</span>
          </> : <span className="plabel">Last item</span>}
        </div>
        {myNotes?.[0]?.text && <button className="pbtn" onClick={() => setShowNotes(!showNotes)}>{showNotes ? 'Hide my notes' : 'My notes'}</button>}
        <button className="pbtn big primary" disabled={!next} onClick={() => goTo(i + 1)}>Next ›</button>
      </div>
    </div>
  );
}

// Part colours are made for a light page; lighten them for the dark teleprompter.
function lighten(hex) {
  const n = parseInt(hex.slice(1), 16); if (Number.isNaN(n)) return undefined;
  const mix = (c) => Math.round(c + (255 - c) * 0.55);
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}
