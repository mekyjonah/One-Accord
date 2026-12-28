import { store } from '../lib/store.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSunday } from '../lib/sundays.js';
import { parseSheet, cleanLyric } from '../lib/sheet.js';
import { longLabel } from '../lib/dates.js';
import { Back, Screen } from '../components/Icons.jsx';
import { LiveNoteBar } from '../components/LiveBits.jsx';
import { useRows } from '../lib/useData.js';
import { useBibleIndex, getPassage, formatRef } from '../lib/bible.js';

// Bible readings of the sermon plan, two verses per slide, after the songs.
function useReadingSlides(sundayId, first) {
  const { rows } = useRows('sermons', { sunday_id: sundayId });
  const idx = useBibleIndex();
  const readings = rows?.[0]?.readings || [];
  const key = JSON.stringify(readings) + (idx ? 1 : 0);
  const [out, setOut] = useState({ groups: [], slides: [], ready: false });
  useEffect(() => {
    if (!idx || !readings.length) { setOut({ groups: [], slides: [], ready: !!rows && !readings.length }); return undefined; }
    let on = true;
    Promise.all(readings.map((r) => getPassage(r.version || 'kjv', r).catch(() => []))).then((all) => {
      if (!on) return;
      const groups = []; const slides = [];
      all.forEach((verses, ri) => {
        const title = `${formatRef(readings[ri], idx)} (${(readings[ri].version || 'kjv').toUpperCase()})`;
        groups.push({ key: 'r' + ri, title, color: '#2E5C8A', name: 'Bible reading' });
        for (let i = 0; i < verses.length; i += 2) {
          slides.push({ at: `r${ri}-${i / 2}`, songIdx: first + ri, song: { title }, part: { name: 'Bible reading', color: '#2E5C8A' }, label: title, lines: [{ t: false, text: title }, ...verses.slice(i, i + 2).map((v) => ({ t: false, text: `${v.n} ${v.text}` }))] });
        }
      });
      setOut({ groups, slides, ready: true });
    });
    return () => { on = false; };
  }, [key, first, !rows]); // eslint-disable-line react-hooks/exhaustive-deps
  return out;
}

const CH = 'choir-stage';
const MAX_LINES = 4;

// One slide per part of each song, in running order.
function buildSlides(order) {
  const list = [];
  // Every slide has a fixed place (song + number), so songs added or moved during the service don't move the projector.
  const count = {};
  const slides = { push: (s) => { const id = order[s.songIdx].entry.id; count[id] = (count[id] ?? -1) + 1; list.push({ ...s, at: `${id}-${count[id]}` }); } };
  order.forEach((o, songIdx) => {
    const parts = parseSheet(o.song.sheet)
      .map((p) => ({ label: p.label, lines: p.lines.filter((l) => l.kind !== 'chords').map((l) => ({ t: l.kind === 'translation', text: l.kind === 'translation' ? l.text : cleanLyric(l.text) })) }))
      .filter((p) => p.lines.length);
    if (!parts.length) slides.push({ songIdx, song: o.song, part: o.part, label: '', lines: [{ t: false, text: o.song.title }] });
    // Long parts are split so a slide never holds more than 4 sung lines (each keeps its translation).
    parts.forEach((p) => {
      const chunks = [];
      p.lines.forEach((l) => {
        const last = chunks.at(-1);
        if (!l.t && (!last || last.filter((x) => !x.t).length >= MAX_LINES)) chunks.push([l]);
        else if (last) last.push(l); else chunks.push([l]);
      });
      chunks.forEach((lines, i) => slides.push({ songIdx, song: o.song, part: o.part, label: chunks.length > 1 ? `${p.label ? p.label + ' ' : ''}(${i + 1}/${chunks.length})` : p.label, lines }));
    });
  });
  return list;
}

function SlideText({ slide, trans }) {
  if (!slide) return null;
  return slide.lines.filter((l) => trans || !l.t).map((l, i) => (l.t ? <div key={i} className="t">{l.text}</div> : <div key={i}>{l.text}</div>));
}

export default function Presenter({ sundayId }) {
  const { sunday, order, loading } = useSunday(sundayId);
  const songSlides = useMemo(() => buildSlides(order), [order]);
  const bible = useReadingSlides(sundayId, order.length);
  const slides = useMemo(() => [...songSlides, ...bible.slides], [songSlides, bible.slides]);
  // Where we are: kept for this day, so a reload continues on the same slide.
  const saveKey = 'choir-slide-' + sundayId;
  const [pos, setPos] = useState(() => { try { const p = JSON.parse(store.get(saveKey)); return p && Date.now() - p.time < 6 * 36e5 ? p : { at: null, n: 0 }; } catch { return { at: null, n: 0 }; } });
  const found = slides.findIndex((s) => s.at === pos.at);
  const idx = found >= 0 ? found : Math.max(0, Math.min(pos.n, slides.length - 1)); // that slide was removed: stay near
  const settled = !loading && (found >= 0 || !pos.at || bible.ready);
  const setIdx = (to) => {
    const n = typeof to === 'function' ? to(idx) : to;
    if (!slides[n]) return;
    const p = { at: slides[n].at, n, time: Date.now() };
    setPos(p); store.set(saveKey, JSON.stringify(p));
  };
  const [black, setBlack] = useState(false);
  const [trans, setTrans] = useState(true);
  const [full, setFull] = useState(false);
  const chan = useRef(null);
  const fullRef = useRef(null);
  const cur = slides[Math.min(idx, slides.length - 1)];
  const nxt = slides[idx + 1];

  useEffect(() => { chan.current = new BroadcastChannel(CH); return () => chan.current.close(); }, []);
  useEffect(() => {
    if (!settled) return; // still loading: leave the projector as it is
    const msg = { black, lines: cur ? cur.lines.filter((l) => trans || !l.t) : [] };
    chan.current?.postMessage(msg);
    store.set(CH, JSON.stringify(msg));
  }, [cur, black, trans, settled]);
  useEffect(() => {
    const on = (e) => {
      if (e.target.closest('input,textarea,[contenteditable]')) return;
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); setIdx((i) => Math.min(slides.length - 1, i + 1)); setBlack(false); }
      if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
      if (e.key === 'b' || e.key === 'B' || e.key === '.') setBlack((b) => !b);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  if (loading) return <div className="content muted">Loading…</div>;
  if (!sunday) return <div className="content">Sunday not found.</div>;

  const openWindow = () => window.open('#/stage/' + sunday.id, 'choir-projector', 'popup,width=1280,height=720');
  const goFull = () => fullRef.current?.requestFullscreen?.();
  const groups = [...order.map((o) => ({ key: o.entry.id, title: `${o.part.name} · ${o.song.title}`, color: o.part.color })), ...bible.groups];
  const songStarts = groups.map((_, i) => slides.findIndex((s) => s.songIdx === i));

  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Projector · {sunday.kind === 'event' ? (sunday.title || 'Event') + ' · ' : ''}{longLabel(sunday.date)}</div><h1>{cur ? cur.song.title : 'No songs yet'}</h1></div>
        <div className="row">
          <a className="btn" href={'#/sunday/' + sunday.id}><Back width={16} />Back</a>
          <button className="btn" onClick={openWindow}><Screen />Open projector window</button>
          <button className="btn primary" onClick={goFull}>Full screen here</button>
        </div>
      </header>
      <div style={{ padding: '12px 32px 0' }}><LiveNoteBar sundayId={sunday.id} /></div>
      <div className="content control">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="muted" style={{ fontSize: 13 }}>On the projector now</div>
          <div className="preview" style={black ? { color: '#333' } : null}>{black ? 'Black screen' : <div><SlideText slide={cur} trans={trans} /></div>}</div>
          <div className="row">
            <button className="btn" onClick={() => setIdx(Math.max(0, idx - 1))}>← Back</button>
            <button className="btn primary" style={{ flex: 1 }} onClick={() => { setIdx(Math.min(slides.length - 1, idx + 1)); setBlack(false); }}>Next →</button>
            <button className={'btn' + (black ? ' primary' : '')} onClick={() => setBlack(!black)}>{black ? 'Show words' : 'Black screen'}</button>
          </div>
          <label className="row" style={{ fontSize: 14 }}><input type="checkbox" checked={trans} onChange={(e) => setTrans(e.target.checked)} style={{ width: 20, height: 20 }} />Show translations</label>
          <div className="muted" style={{ fontSize: 13 }}>Coming next</div>
          <div className="preview next"><div><SlideText slide={nxt} trans={trans} /></div></div>
          <div className="muted" style={{ fontSize: 12 }}>Keys: → or clicker = next, ← = back, B = black screen.</div>
        </div>
        <div>
          <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>Running order</div>
          <div className="slides">
            {groups.map((o, i) => (
              <div key={o.key} style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: o.color, margin: '6px 0 4px' }} data-no-translate>{o.title}</div>
                {slides.map((s, si) => s.songIdx === i && (
                  <button key={si} className={'slide-btn' + (si === idx ? ' on' : '')} onClick={() => { setIdx(si); setBlack(false); }} style={{ width: '100%', marginBottom: 4 }}>
                    {s.label && <small>{s.label}</small>}
                    {s.lines.filter((l) => !l.t).slice(0, 2).map((l) => l.text).join(' / ')}
                  </button>
                ))}
                {songStarts[i] < 0 && <div className="empty">No words</div>}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div ref={fullRef} style={full ? undefined : { display: 'none' }}>
        <div className="stage" onClick={() => { setIdx(Math.min(slides.length - 1, idx + 1)); setBlack(false); }}>
          {!black && <div className="slide"><SlideText slide={cur} trans={trans} /></div>}
        </div>
      </div>
    </>
  );
}

// The projector window: shows only the words.
export function Stage() {
  const [msg, setMsg] = useState(() => { try { return JSON.parse(store.get(CH)) || { lines: [] }; } catch { return { lines: [] }; } });
  useEffect(() => {
    const ch = new BroadcastChannel(CH);
    ch.onmessage = (e) => setMsg(e.data);
    return () => ch.close();
  }, []);
  return (
    <div className="stage" onDoubleClick={() => document.documentElement.requestFullscreen?.()} title="Double-click for full screen">
      {!msg.black && <div className="slide">{msg.lines.map((l, i) => (l.t ? <div key={i} className="t">{l.text}</div> : <div key={i}>{l.text}</div>))}</div>}
    </div>
  );
}
