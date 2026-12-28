import { useEffect, useRef, useState } from 'react';
import { insert, update, select, authorKey, DEMO } from '../lib/db.js';
import { useLocal, go, goBack } from '../lib/useData.js';
import { useVocalWeek } from '../lib/vocalWeek.js';
import { LESSONS, LESSON_SECONDS, SET_SECONDS, VOICES, TEMPOS, lessonById, lessonOfWeek, voiceOfSection, setIndexAt, offBy } from '../lib/vocal.js';
import { startTraining } from '../lib/vocalEngine.js';

// Weekly vocal training: five lessons of 20 minutes. The piano plays, the person sings,
// every note turns green (right) or red (not right). A week is done when one lesson is finished.
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const PAUSED = {
  silent: 'I couldn’t hear you, so the clock stopped. Hold the phone about a hand away from your mouth and sing when it says “Sing now”. Then tap Play.',
  mute: 'Your phone sends no sound from the microphone. Close other apps that use it (a call, a recorder), check that One Accord may use the microphone, then tap Play.',
  sound: 'The sound was interrupted. Tap to go on.',
  hidden: 'Paused because you left the app. Tap to go on.',
};

export default function Vocal({ ctx, lesson: running }) {
  const wk = useVocalWeek(ctx);
  const suggested = lessonOfWeek(wk.week);
  const [voice, setVoice] = useLocal('choir-voice', voiceOfSection(ctx.me?.section));
  const [tempo, setTempo] = useLocal('choir-vocal-tempo', 'slow');
  const [asking, setAsking] = useState(null); // lesson that waits for a voice
  const openRow = (id) => wk.mine.filter((r) => r.lesson === id && !r.done_at).sort((a, b) => b.seconds - a.seconds)[0];

  // A lesson is a page of its own (#/vocal/five), so Back leads here again.
  const lesson = lessonById(running);
  useEffect(() => { if (!lesson) wk.reload(); }, [running]); // eslint-disable-line
  if (lesson && voice) return wk.ready || wk.off
    ? <Training key={lesson.id} ctx={ctx} wk={wk} lesson={lesson} voice={voice} tempo={tempo} setTempo={setTempo} row={openRow(lesson.id)} onClose={goBack} />
    : <div className="content muted">Loading…</div>;

  const card = (l, main) => {
    const open = openRow(l.id);
    const done = wk.mine.some((r) => r.lesson === l.id && r.done_at);
    return (
      <div key={l.id} className={'vt-lesson' + (main ? ' main' : '')}>
        <div className="vt-lesson-head"><b>{l.name}</b><span className="muted">20 min</span></div>
        <p>{l.why}</p>
        {open?.seconds > 0 && <div className="vt-bar" role="img" aria-label={`${Math.floor(open.seconds / 60)} of 20 minutes done`}><span style={{ width: Math.min(100, (open.seconds / LESSON_SECONDS) * 100) + '%' }} /></div>}
        <div className="row" style={{ gap: 10, alignItems: 'center' }}>
          <button className={'btn' + (main ? ' primary' : ' small')} onClick={() => (voice ? go('vocal/' + l.id) : setAsking(l.id))}>{open?.seconds > 0 ? 'Go on' : done ? 'Do it again' : 'Start'}</button>
          {open?.seconds > 0 ? <span className="muted">{mmss(open.seconds)} / 20:00</span> : done && <span className="vt-ok">✓ Done this week</span>}
        </div>
      </div>
    );
  };

  return (
    <div className="content vt">
      <h1>Vocal training</h1>
      {wk.done
        ? <p className="vt-status done">✓ You have done your training this week. Well done!</p>
        : wk.due ? <p className="vt-status">Your training for this week is still to do. One lesson of 20 minutes, any day until Sunday.</p>
          : <p className="muted" style={{ margin: 0 }}>One lesson of 20 minutes every week keeps your voice strong.</p>}
      {wk.off && <p className="vt-status">You can try the lessons now. Results are not saved yet.</p>}

      <section>
        <h2 className="home-h">Your voice</h2>
        {!voice && <p className="vt-status" style={{ margin: '0 0 12px' }}>Choose your voice first. The training can’t start without it.</p>}
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {VOICES.map((v) => <button key={v.id} className={'chip' + (voice === v.id ? ' on' : '')} aria-pressed={voice === v.id} onClick={() => setVoice(v.id)}>{v.name}</button>)}
        </div>
        {voice && <p className="muted small">The keys stay in the range of this voice.</p>}
      </section>

      <section>
        <h2 className="home-h">Tempo</h2>
        <Tempo value={tempo} onChange={setTempo} />
        <p className="muted small">Slower means you hold every note longer. You can change it while you sing.</p>
      </section>

      <section>
        <h2 className="home-h">This week’s lesson</h2>
        {card(suggested, true)}
      </section>
      <section>
        <h2 className="home-h">All five exercises</h2>
        <p className="muted small">Finishing any one of them counts for the week.</p>
        <div className="vt-lessons">{LESSONS.filter((l) => l.id !== suggested.id).map((l) => card(l, false))}</div>
      </section>
      <p className="muted small">Your phone checks your voice while you sing. Nothing is recorded. The admin sees whether you finished and how many notes were right.</p>
      {(ctx.admin || ctx.can('report')) && wk.ready && <WeekList ctx={ctx} rows={wk.rows} />}
      {asking && (
        <div role="dialog" aria-modal="true" aria-labelledby="vt-ask" className="overlay" onClick={(e) => e.target === e.currentTarget && setAsking(null)}>
          <div className="login cal-dialog">
            <h2 id="vt-ask" style={{ margin: 0 }}>Which voice do you sing?</h2>
            <p className="muted" style={{ margin: 0 }}>The training starts as soon as you choose. You can change it later.</p>
            <div className="row" style={{ gap: 8 }}>
              {VOICES.map((v) => <button key={v.id} className="btn" onClick={() => { setVoice(v.id); setAsking(null); go('vocal/' + asking); }}>{v.name}</button>)}
            </div>
            <button className="btn ghost" onClick={() => setAsking(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Tempo({ value, onChange }) {
  return (
    <div className="vt-tempo" role="group" aria-label="Tempo">
      {TEMPOS.map((x) => <button key={x.id} className={'chip' + (value === x.id ? ' on' : '')} aria-pressed={value === x.id} onClick={() => onChange(x.id)}>{x.name}</button>)}
    </div>
  );
}

// For the admin (and leaders with the report right): who has trained this week.
function WeekList({ ctx, rows }) {
  const singers = ctx.members.filter((m) => m.active !== false && (m.roles || []).includes('choir')).map((m) => {
    const own = rows.filter((r) => r.member_key === m.id);
    const done = own.filter((r) => r.done_at);
    const best = (done.length ? done : own).sort((a, b) => b.seconds - a.seconds)[0];
    return { m, best, state: done.length ? 2 : best?.seconds > 0 ? 1 : 0 };
  }).sort((a, b) => b.state - a.state || a.m.name.localeCompare(b.m.name));
  return (
    <section>
      <h2 className="home-h">Who trained this week</h2>
      <div className="card vt-week">
        {singers.map(({ m, best, state }) => (
          <div key={m.id} className="vt-week-row">
            <b data-no-translate="">{m.name}</b>
            <span className={state === 2 ? 'vt-ok' : state ? '' : 'vt-no'}>{state === 2 ? '✓ Done' : state ? 'Started' : 'Not yet'}</span>
            <span className="muted">{state ? `${Math.floor(best.seconds / 60)} min · ${best.heard ? Math.round((best.hits / best.heard) * 100) : 0}% ✓` : ''}</span>
          </div>
        ))}
        {!singers.length && <p className="muted" style={{ margin: 0 }}>Nobody has the Choir role yet.</p>}
      </div>
    </section>
  );
}

function Training({ ctx, wk, lesson, voice, tempo, setTempo, row, onClose }) {
  const [view, setView] = useState(null);
  const [state, setState] = useState('starting'); // starting | on | paused | done
  const [note, setNote] = useState('');
  const [saveErr, setSaveErr] = useState('');
  const [tot, setTot] = useState(() => ({ seconds: row?.seconds || 0, notes: row?.notes || 0, heard: row?.heard || 0, hits: row?.hits || 0 }));
  const [last, setLast] = useState(null);
  const sum = useRef(tot);
  const byName = useRef({}); // how often each note was right: { mi: [right, sung] }
  const rowId = useRef(row?.id || null);
  const saving = useRef(Promise.resolve());
  const savedAt = useRef(0);
  const run = useRef(null);
  const alive = useRef(true);
  const tempoNow = useRef(tempo);
  const changeTempo = (id) => { tempoNow.current = id; setTempo(id); run.current?.setTempo(id); };

  // Totals are saved every minute, at every pause and at the end. Saves run one after the other.
  const save = () => {
    if (wk.off) return Promise.resolve(true);
    savedAt.current = Date.now();
    saving.current = saving.current.then(async () => {
      try {
        if (!rowId.current) { const [made] = await insert('vocal_sessions', { member_key: authorKey(ctx), week: wk.week, lesson: lesson.id, voice }); rowId.current = made.id; }
        const s = sum.current;
        if (s.seconds) await update('vocal_sessions', rowId.current, { ...s, voice, ...(DEMO && s.seconds >= LESSON_SECONDS ? { done_at: new Date().toISOString() } : null) });
        if (alive.current) setSaveErr('');
        if (s.seconds < LESSON_SECONDS) return true;
        const [now] = await select('vocal_sessions', { id: rowId.current });
        return !!now?.done_at;
      } catch { if (alive.current) setSaveErr('This could not be saved. Check your internet and tap “Save again”.'); return false; }
    });
    return saving.current;
  };

  const begin = async () => {
    setState('starting'); setNote('');
    if (!rowId.current) save(); // the lesson is marked as started before the first note
    try {
      const h = await startTraining({
        lesson: lesson.id, voice, tempo: tempoNow.current, seconds: sum.current.seconds, target: LESSON_SECONDS,
        onView: (v) => { if (alive.current) setView(v); },
        onRound: (r) => {
          if (r.counts) {
            const s = sum.current;
            sum.current = { seconds: r.seconds, notes: s.notes + r.notes, heard: s.heard + r.heard, hits: s.hits + r.hits };
            r.results.forEach((x, i) => { if (x === 'silent') return; const b = (byName.current[r.names[i]] ||= [0, 0]); b[1] += 1; if (x === 'hit') b[0] += 1; });
            setTot(sum.current);
          }
          setLast(r);
          if (r.complete) { setState('done'); save(); } else if (r.setChanged || Date.now() - savedAt.current > 60000) save();
        },
        onPause: (why) => { save(); if (alive.current) { setState('paused'); setNote(PAUSED[why]); } },
      });
      if (!alive.current) { h.stop(); return; }
      run.current = h; setState((s) => (s === 'starting' ? 'on' : s));
    } catch (e) { if (alive.current) { setState('paused'); setNote(e.message); } }
  };
  useEffect(() => {
    alive.current = true; begin();
    return () => { alive.current = false; run.current?.stop(); if (sum.current.seconds) save(); };
  }, []); // eslint-disable-line

  const pause = () => { run.current?.stop(); setState('paused'); setNote(''); save(); };
  const setIdx = state === 'on' && view ? view.setIdx : setIndexAt(tot.seconds);
  const set = lesson.sets[setIdx];
  const pct = tot.heard ? Math.round((tot.hits / tot.heard) * 100) : 0;

  if (state === 'done') {
    const weak = Object.entries(byName.current).filter(([, [ok, all]]) => all >= 5 && ok / all < 0.7).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]).slice(0, 2).map(([n]) => n);
    return (
      <div className="content vt vt-end">
        <div className="vt-end-tick" aria-hidden="true">✓</div>
        <h1>Well done!</h1>
        <p>You finished your 20 minutes.</p>
        <p className="vt-end-score"><b>{pct}%</b><span>of your notes were right</span></p>
        {!!weak.length && <p className="muted"><span>Listen closely to these next time:</span> <b data-no-translate="">{weak.join(', ')}</b></p>}
        {wk.off && <p className="muted">Results are not saved yet.</p>}
        {saveErr && <><p className="vt-err" role="alert">{saveErr}</p><button className="btn" onClick={save}>Save again</button></>}
        <button className="btn primary" onClick={onClose}>Finish</button>
      </div>
    );
  }

  const phase = state !== 'on' || !view ? '' : view.phase;
  const label = { intro: 'New exercise', get: 'Get your note', listen: 'Listen', ready: 'Get ready', sing: 'Sing now' }[phase] || (state === 'starting' ? 'Starting…' : 'Paused');
  return (
    <div className="content vt vt-run">
      <div className="vt-top">
        <b>{lesson.name}</b>
        <span className="vt-clock" aria-label="Training time that counts">{mmss(Math.min(tot.seconds, LESSON_SECONDS))} / 20:00</span>
      </div>
      <div className="vt-sets" aria-hidden="true">{lesson.sets.map((s, i) => <span key={i}><i style={{ width: Math.max(0, Math.min(100, ((tot.seconds - i * SET_SECONDS) / SET_SECONDS) * 100)) + '%' }} /></span>)}</div>
      <div className="vt-what">
        <h1>{set.title}</h1>
        <p>{set.say}</p>
      </div>
      <div className={'vt-stage ' + phase}>
        <div className="vt-phase" role="status">{label}</div>
        {view && <div className={'vt-mic' + (phase === 'sing' ? (view.midi !== null ? ' heard' : ' wait') : '')} role="presentation">
          <i><span style={{ width: (phase === 'sing' && view.level ? Math.max(4, Math.min(100, (Math.log10(view.level / 0.0005) / 2.3) * 100)) : 0) + '%' }} /></i>
          <span>{phase !== 'sing' ? 'Don’t sing yet' : view.midi !== null ? 'I hear you' : 'I can’t hear you'}</span>
        </div>}
        {view && <Ladder view={view} live={phase === 'sing'} listening={phase === 'listen'} />}
        {view && <div className="vt-key muted"><span>Key</span> <b data-no-translate="">{view.plan.key}</b> <span>{view.plan.going === 'up' ? '↑ going up' : '↓ going down'}</span></div>}
      </div>
      <div className="vt-legend"><span className="ok">✓ right note</span><span className="bad">↑ sing higher</span><span className="bad">↓ sing lower</span><span className="no">– not heard</span></div>
      {last && !last.counts && state === 'on' && <p className="vt-err" role="status">I hardly heard you in that round, so it didn’t count. Sing a little louder.</p>}
      {note && <p className="vt-err" role="alert">{note}</p>}
      {saveErr && <div className="row" style={{ gap: 8 }}><span className="vt-err" role="alert">{saveErr}</span><button className="btn small" onClick={save}>Save again</button></div>}
      <Tempo value={tempo} onChange={changeTempo} />
      <div className="row vt-actions">
        <button className="btn primary vt-play" disabled={state === 'starting'} onClick={state === 'paused' ? begin : pause}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{state === 'paused' ? <path d="M7 4l13 8-13 8z" /> : <path d="M6 4h4v16H6zM14 4h4v16h-4z" />}</svg>
          <span>{state === 'paused' ? 'Play' : 'Pause'}</span>
        </button>
        <button className="btn ghost" onClick={onClose}>Stop for now</button>
        {tot.heard > 0 && <span className="muted">{pct}% ✓</span>}
      </div>
    </div>
  );
}

// The notes of the round as steps: high notes sit high. The dot shows where the voice is right now.
function Ladder({ view, live, listening }) {
  const { plan, results, idx, midi, offs, at } = view;
  const W = 340, H = 190, top = 22, bottom = 24;
  const beats = plan.notes.reduce((n, x) => n + x.beats, 0);
  const ms = plan.notes.map((n) => n.midi), lo = Math.min(...ms) - 1, hi = Math.max(...ms) + 1;
  const y = (m) => top + ((hi - m) / (hi - lo)) * (H - top - bottom);
  let b = 0;
  const boxes = plan.notes.map((n, i) => { const x0 = (b / beats) * W; b += n.beats; return { ...n, x: x0 + 1.5, w: (n.beats / beats) * W - 3, res: results[i], off: offs[i] }; });
  const target = live && idx >= 0 ? plan.notes[idx].midi : null;
  const voice = target !== null && midi !== null ? target + offBy(midi, target) : null;
  return (
    <svg className="vt-ladder" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={plan.notes.map((n) => n.name).join(' ')} data-no-translate="">
      {boxes.map((n, i) => (
        <g key={i} className={`vt-note ${n.res === 'hit' ? 'hit' : n.res === 'silent' ? 'silent' : n.res ? 'miss' : ''}${(live || listening) && i === idx ? ' now' : ''}`}>
          <rect x={n.x} y={y(n.midi) - 13} width={n.w} height={26} rx={8} />
          <text x={n.x + n.w / 2} y={y(n.midi) + 5} textAnchor="middle">{n.name}</text>
          {n.res && <text className="sign" x={n.x + n.w / 2} y={y(n.midi) + 29} textAnchor="middle">{{ hit: '✓', low: '↑', high: '↓', silent: '–' }[n.res]}</text>}
        </g>
      ))}
      {live && <line className="vt-now" x1={at * W} x2={at * W} y1={4} y2={H - 4} />}
      {voice !== null && <circle className={'vt-voice' + (Math.abs(voice - target) <= 0.5 ? ' hit' : ' miss')} cx={at * W} cy={Math.max(6, Math.min(H - 6, y(voice)))} r={7} />}
    </svg>
  );
}
