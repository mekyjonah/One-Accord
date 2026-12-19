import { useEffect, useMemo, useRef, useState } from 'react';
import { useRows } from '../lib/useData.js';
import { insert, update, remove, authorKey } from '../lib/db.js';
import { isMine } from '../lib/alerts.js';
import { isSongPart } from '../lib/sundays.js';
import { dayLabel, todayISO } from '../lib/dates.js';
import SongSheet from '../components/SongSheet.jsx';
import SongPicker from '../components/SongPicker.jsx';
import { Star, X, Up, Down, Plus } from '../components/Icons.jsx';

// My notes: a private space for each person. Only they can see what is here.
export default function MySongs({ ctx }) {
  const me = authorKey(ctx);
  const { rows: items } = useRows('my_items', { author: me || '__none__' });
  const { rows: songs } = useRows('songs');
  const songById = useMemo(() => Object.fromEntries((songs || []).map((s) => [s.id, s])), [songs]);
  const of = (k) => (items || []).filter((x) => x.kind === k).sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (!me) return <div className="content muted">Choose your name first, then this space is yours.</div>;
  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Only you can see this page</div><h1>My notes</h1></div>
      </header>
      <div className="content mysongs">
        <NextTurn ctx={ctx} songById={songById} plan={of('plan')[0]} me={me} songs={songs || []} />
        <Ideas ctx={ctx} me={me} ideas={of('idea')} />
        <Favourites favs={of('fav')} songById={songById} />
        <Voice me={me} notes={of('voice')} />
      </div>
    </>
  );
}

// 3 + 4: my next turn with the words, and a list planned ahead that goes on the Sunday with one tap.
function NextTurn({ ctx, songById, plan, me, songs }) {
  const { rows: sundays } = useRows('sundays');
  const { rows: parts } = useRows('sunday_parts');
  const today = todayISO();
  const next = useMemo(() => {
    if (!sundays || !parts || !ctx.me) return null;
    const byId = Object.fromEntries(sundays.map((s) => [s.id, s]));
    return parts.filter((p) => isSongPart(p) && byId[p.sunday_id]?.date >= today && isMine(p.singer, ctx.me))
      .map((p) => ({ part: p, s: byId[p.sunday_id] })).sort((a, b) => a.s.date.localeCompare(b.s.date))[0] || null;
  }, [sundays, parts, ctx.me, today]);
  const { rows: entries } = useRows('sunday_songs', { part_id: next?.part.id || '__none__' }, ['sunday_songs']);
  const [open, setOpen] = useState(null);
  const [msg, setMsg] = useState('');
  const list = [...(entries || [])].sort((a, b) => a.position - b.position).map((e) => songById[e.song_id]).filter(Boolean);
  const planIds = plan?.song_ids || [];

  const savePlan = async (ids) => {
    if (plan) await update('my_items', plan.id, { song_ids: ids, part_id: next?.part.id || null });
    else await insert('my_items', { author: me, kind: 'plan', song_ids: ids, part_id: next?.part.id || null });
  };
  const movePlan = (i, d) => { const ids = [...planIds]; const j = i + d; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; savePlan(ids); };
  const putOnSunday = async () => {
    if (!next) return;
    const have = new Set((entries || []).map((e) => e.song_id));
    let pos = Math.max(0, ...(entries || []).map((e) => e.position));
    let n = 0;
    for (const id of planIds) { if (!have.has(id)) { pos += 1; n += 1; await insert('sunday_songs', { part_id: next.part.id, song_id: id, position: pos }); } }
    await savePlan([]);
    setMsg(n ? `${n} ${n === 1 ? 'song' : 'songs'} added to ${next.part.name} on ${dayLabel(next.s.date)}.` : 'Those songs were already on the Sunday.');
  };

  return (
    <section className="card my-sec">
      <h2>My next turn</h2>
      {!ctx.me && <p className="muted">The admin has no turns. Sign in as a member to see yours.</p>}
      {ctx.me && !next && <p className="muted">You’re not planned to lead songs yet. When you are, your songs show up here to practise.</p>}
      {next && <>
        <p className="my-next"><b>{next.part.name}</b> · {dayLabel(next.s.date)}{next.part.band_key ? <> · Key <b>{next.part.band_key}</b></> : null} <a href={'#/sunday/' + next.s.id}>Open the Sunday ›</a></p>
        {!list.length && <p className="muted">No songs on the Sunday yet. Plan them below.</p>}
        <ol className="my-list">
          {list.map((s, i) => (
            <li key={s.id + i}>
              <button className="pl-song" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}><span className="n">{i + 1}.</span><span>{s.title}</span><span className="chev">{open === s.id ? '▴' : '▾'}</span></button>
              {open === s.id && <div className="my-words"><SongSheet sheet={s.sheet} mode="choir" /></div>}
            </li>
          ))}
        </ol>

        <h3>Plan ahead</h3>
        <p className="muted small">Pick songs in peace during the week. When you’re happy, put them on the Sunday.</p>
        {!!planIds.length && (
          <ol className="my-plan">
            {planIds.map((id, i) => (
              <li key={id + i}>
                <span className="n">{i + 1}.</span><span style={{ flex: 1 }}>{songById[id]?.title || 'Song removed'}</span>
                <button className="tiny" aria-label="Move up" onClick={() => movePlan(i, -1)} disabled={i === 0}><Up width={16} /></button>
                <button className="tiny" aria-label="Move down" onClick={() => movePlan(i, 1)} disabled={i === planIds.length - 1}><Down width={16} /></button>
                <button className="tiny" aria-label="Remove" onClick={() => savePlan(planIds.filter((_, j) => j !== i))}><X width={16} /></button>
              </li>
            ))}
          </ol>
        )}
        <SongPicker songs={songs} onPick={(s) => savePlan([...planIds, s.id])} />
        {!!planIds.length && <button className="btn primary" style={{ marginTop: 10 }} onClick={putOnSunday}>Put {planIds.length === 1 ? 'this song' : `these ${planIds.length} songs`} on {dayLabel(next.s.date)}</button>}
        {msg && <p className="my-msg" role="status">{msg}</p>}
      </>}
    </section>
  );
}

// 1: song ideas, with "Suggest to library"
function Ideas({ ctx, me, ideas }) {
  const empty = { title: '', note: '', song_key: '', link: '' };
  const [f, setF] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState('');
  const [openId, setOpenId] = useState(null);
  const opened = ideas.find((x) => x.id === openId);
  const save = async (e) => {
    e.preventDefault();
    if (!f.title.trim()) return;
    if (editing) await update('my_items', editing, f); else await insert('my_items', { ...f, author: me, kind: 'idea' });
    setF(empty); setEditing(null);
  };
  const suggest = async (x) => {
    const sheet = x.note ? x.note : '';
    await insert('songs', { title: x.title.trim(), sheet, default_key: x.song_key || '', notes: [x.link, 'Suggested by ' + (ctx.me?.name || 'admin')].filter(Boolean).join(' · '), status: ctx.can('songs') ? 'ready' : 'pending' });
    await update('my_items', x.id, { status: 'suggested' });
    setMsg(`“${x.title}” was sent to the song library${ctx.can('songs') ? '' : '. The admin will look at it'}.`);
  };
  const link = (u) => (/^https?:\/\//i.test(u) ? u : 'https://' + u);
  return (
    <section className="card my-sec">
      <h2>Song ideas</h2>
      <p className="muted small">A song you heard, a melody for later, a song you’d like to lead one day.</p>
      <form className="my-form" onSubmit={save}>
        <input className="input" placeholder="Title or first line" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} aria-label="Song title or first line" />
        <div className="my-form-row">
          <input className="input" placeholder="Key" value={f.song_key} onChange={(e) => setF({ ...f, song_key: e.target.value })} aria-label="Key" style={{ maxWidth: 100 }} />
          <input className="input" placeholder="Link (YouTube…)" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} aria-label="Link" inputMode="url" />
        </div>
        <textarea className="textarea" style={{ minHeight: 120 }} placeholder="Paste the whole song words here, or notes: who sings it, why you like it…" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} aria-label="Notes" />
        <div className="row"><button className="btn primary" disabled={!f.title.trim()}><Plus width={16} />{editing ? 'Save changes' : 'Save idea'}</button>{editing && <button type="button" className="btn ghost" onClick={() => { setEditing(null); setF(empty); }}>Cancel</button>}</div>
      </form>
      {msg && <p className="my-msg" role="status">{msg}</p>}
      {opened && (
        <div className="my-idea-full" role="dialog" aria-modal="true" aria-label={opened.title}>
          <div className="my-idea-bar">
            <button className="btn small" onClick={() => setOpenId(null)}>‹ Back to My notes</button>
            <button className="btn small" onClick={() => { setOpenId(null); setEditing(opened.id); setF({ title: opened.title, note: opened.note, song_key: opened.song_key, link: opened.link }); window.scrollTo({ top: 0 }); }}>Edit</button>
          </div>
          <div className="my-idea-page">
            <h1>{opened.title}</h1>
            <div className="row" style={{ gap: 6 }}>{opened.song_key && <span className="badge">Key {opened.song_key}</span>}{opened.link && <a href={link(opened.link)} target="_blank" rel="noopener noreferrer">Open link ›</a>}</div>
            {opened.note ? <div className="my-lyrics">{opened.note}</div> : <p className="muted">No words yet. Tap Edit to paste the lyrics.</p>}
          </div>
        </div>
      )}
      <ul className="my-ideas">
        {ideas.map((x) => (
          <li key={x.id}>
            <div className="my-idea-head"><button className="my-idea-title" onClick={() => setOpenId(x.id)}>{x.title} <span aria-hidden="true">›</span></button>{x.song_key && <span className="badge">Key {x.song_key}</span>}{x.status === 'suggested' && <span className="badge" style={{ background: 'var(--ok-soft)', color: 'var(--ok-ink)' }}>Sent to library</span>}</div>
            {x.note && <div className="my-note my-note-short">{x.note}</div>}
            {x.link && <a href={link(x.link)} target="_blank" rel="noopener noreferrer" className="small">Open link ›</a>}
            <div className="row" style={{ gap: 6, marginTop: 6 }}>
              <button className="btn small" onClick={() => { setEditing(x.id); setF({ title: x.title, note: x.note, song_key: x.song_key, link: x.link }); window.scrollTo({ top: 0 }); }}>Edit</button>
              {x.status !== 'suggested' && <button className="btn small" onClick={() => suggest(x)}>Suggest to library</button>}
              <button className="btn small danger" onClick={() => { if (window.confirm('Delete this idea?')) remove('my_items', x.id); }}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// 2: favourites (the star on a song)
function Favourites({ favs, songById }) {
  const list = favs.map((f) => ({ f, s: songById[f.song_id] })).filter((x) => x.s).sort((a, b) => a.s.title.localeCompare(b.s.title));
  return (
    <section className="card my-sec">
      <h2>Favourite songs</h2>
      {!list.length && <p className="muted small">Tap the ☆ star on any song in the library to keep it here.</p>}
      <div className="my-favs">
        {list.map(({ f, s }) => (
          <div key={f.id} className="my-fav">
            <a href={'#/library/' + s.id}><Star width={16} className="star-on" /> {s.title}</a>
            <button className="tiny" aria-label={'Remove ' + s.title + ' from favourites'} onClick={() => remove('my_items', f.id)}><X width={16} /></button>
          </div>
        ))}
      </div>
    </section>
  );
}

// 5: short voice notes to remember a melody (kept up to one minute)
const MAX_SECONDS = 60;
function Voice({ me, notes }) {
  const [rec, setRec] = useState(null);
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState('');
  const chunks = useRef([]);
  const timer = useRef(null);
  useEffect(() => () => { clearInterval(timer.current); rec?.stream?.getTracks().forEach((t) => t.stop()); }, [rec]);
  const start = async () => {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      chunks.current = [];
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: mr.mimeType || 'audio/webm' });
        const r = new FileReader();
        r.onload = () => insert('my_items', { author: me, kind: 'voice', title: 'Voice note ' + new Date().toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), audio: r.result }).catch((x) => setErr(x.message || String(x)));
        r.readAsDataURL(blob);
      };
      mr.start();
      setRec(mr); setSecs(0);
      timer.current = setInterval(() => setSecs((s) => { if (s + 1 >= MAX_SECONDS) stop(mr); return s + 1; }), 1000);
    } catch { setErr('The phone did not allow the microphone. Allow it in the browser settings and try again.'); }
  };
  const stop = (mr = rec) => { clearInterval(timer.current); if (mr && mr.state !== 'inactive') mr.stop(); setRec(null); };
  return (
    <section className="card my-sec">
      <h2>Voice notes</h2>
      <p className="muted small">Hum or sing a tune so you don’t forget it. Up to one minute each.</p>
      {!rec
        ? <button className="btn primary" onClick={start} disabled={typeof MediaRecorder === 'undefined'}>● Record</button>
        : <button className="btn danger my-rec" onClick={() => stop()}>■ Stop · {secs}s</button>}
      {err && <p className="error">{err}</p>}
      <ul className="my-voice">
        {notes.map((n) => (
          <li key={n.id}>
            <input className="input" defaultValue={n.title} aria-label="Name of the voice note" onBlur={(e) => e.target.value !== n.title && update('my_items', n.id, { title: e.target.value })} />
            <audio controls src={n.audio} preload="none" />
            <button className="tiny" aria-label="Delete voice note" onClick={() => { if (window.confirm('Delete this voice note?')) remove('my_items', n.id); }}><X width={16} /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// The star on a song (song page and library)
export function FavStar({ ctx, songId }) {
  const me = authorKey(ctx);
  const { rows } = useRows('my_items', { author: me || '__none__', kind: 'fav' });
  if (!me) return null;
  const f = (rows || []).find((x) => x.song_id === songId);
  return (
    <button className={'btn icon-btn fav-star' + (f ? ' on' : '')} aria-pressed={!!f} aria-label={f ? 'Remove from my favourites' : 'Add to my favourites'} title={f ? 'In My notes' : 'Add to My notes'}
      onClick={() => (f ? remove('my_items', f.id) : insert('my_items', { author: me, kind: 'fav', song_id: songId }))}>
      <Star width={20} height={20} />
    </button>
  );
}
