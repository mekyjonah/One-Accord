import { useState } from 'react';
import { useRows, go } from '../lib/useData.js';
import { insert, update, remove, select, authorKey } from '../lib/db.js';
import { dayLabel, todayISO } from '../lib/dates.js';
import { isSongPart, choirEvent } from '../lib/sundays.js';
import { canList } from '../lib/alerts.js';
import { fold } from '../lib/sheet.js';
import { t } from '../lib/i18n.js';
import { Up, Down } from '../components/Icons.jsx';

// Opened from a part of a service ("Use a favourite"); otherwise the same list is in My notes.
export default function Favorites(props) {
  return (
    <>
      <header className="topbar"><div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Song lists to use again</div><h1>Favourite lists</h1></div></header>
      <div className="content favs"><FavoriteLists {...props} /></div>
    </>
  );
}

// Song lists worth repeating. The whole choir sees them and can put one on a coming service.
export function FavoriteLists({ ctx, forDay, forPart }) {
  const { rows: dayParts } = useRows('sunday_parts', { sunday_id: forDay || '__none__' });
  const wanted = (dayParts || []).find((p) => p.id === forPart); // came from this part of a service: its favourites first
  const { rows, error } = useRows('favorite_lists');
  const { rows: songs } = useRows('songs');
  const [open, setOpen] = useState(null);
  const [using, setUsing] = useState(null);
  const [q, setQ] = useState('');
  const me = authorKey(ctx);
  const byId = Object.fromEntries((songs || []).map((s) => [s.id, s]));
  const hit = (f) => !q.trim() || [f.name, f.author_name, ...f.parts.flatMap((p) => [p.name, ...p.songs.map((s) => byId[s.id]?.title || s.title)])].some((x) => fold(x).includes(fold(q)));
  const fits = (f) => (wanted && f.parts.some((p) => fold(p.name) === fold(wanted.name)) ? 1 : 0);
  const list = (rows || []).filter(hit).sort((a, b) => fits(b) - fits(a) || b.created_at.localeCompare(a.created_at));
  const rename = async (f) => { const n = window.prompt(t('Name of this list'), f.name)?.trim(); if (n && n !== f.name) await update('favorite_lists', f.id, { name: n }); };
  return (
    <>
        {error && <p className="muted">The favourites could not be loaded. Please try again later.</p>}
        {!rows && !error && <p className="muted">Loading…</p>}
        {rows && !rows.length && <div className="card">No favourites yet. Open a service with a song list you love and tap “★ Save as favourite”.</div>}
        {rows?.length > 4 && <input className="input" placeholder="Search by name or song…" aria-label="Search favourites" value={q} onChange={(e) => setQ(e.target.value)} />}
        {list.map((f) => {
          const n = f.parts.reduce((a, p) => a + p.songs.length, 0);
          const mine = f.author === me || ctx.can('songs');
          const shown = open === f.id;
          return (
            <section key={f.id} className="card fav">
              <button className="fav-head" aria-expanded={shown} onClick={() => setOpen(shown ? null : f.id)}>
                <span><b data-no-translate="">★ {f.name}</b><small className="muted">{n} {n === 1 ? 'song' : 'songs'}{f.from_date && <> · {dayLabel(f.from_date)} {f.from_date.slice(0, 4)}</>} · <span data-no-translate="">{f.author_name}</span></small></span>
                {shown ? <Up width={16} /> : <Down width={16} />}
              </button>
              {shown && f.parts.map((p, i) => (
                <div key={i} className="fav-part">
                  <h3 style={{ color: p.color }}><span data-no-translate="">{p.name}</span>{p.key && <small className="muted"> · <span>Key</span> {p.key}</small>}</h3>
                  <ol>{p.songs.map((s, j) => <li key={j} data-no-translate="">{byId[s.id] ? <a href={'#/library/' + s.id}>{byId[s.id].title}</a> : s.title}</li>)}</ol>
                </div>
              ))}
              <div className="row">
                <button className="btn small primary" aria-expanded={using === f.id} onClick={() => setUsing(using === f.id ? null : f.id)}>Use this list</button>
                {mine && shown && <><button className="btn small ghost" onClick={() => rename(f)}>Rename</button><button className="btn small ghost danger" onClick={() => window.confirm(t('Delete this favourite for everyone?')) && remove('favorite_lists', f.id)}>Delete</button></>}
              </div>
              {using === f.id && <UseFavorite ctx={ctx} f={f} songs={byId} forDay={forDay} forPart={wanted} />}
            </section>
          );
        })}
        {!!rows?.length && !list.length && <p className="muted">Nothing found.</p>}
    </>
  );
}

// Choose the day, check which part goes where, add. Songs that are already there are not added twice.
function UseFavorite({ ctx, f, songs, forDay, forPart }) {
  const { rows: sundays } = useRows('sundays');
  const today = todayISO();
  const { rows } = useRows('sunday_parts');
  const open = (rows || []).filter((p) => isSongPart(p) && !p.locked_at && canList(ctx, p)); // the lists this person may change
  const days = (sundays || []).filter((s) => s.date >= today && choirEvent(s) && open.some((p) => p.sunday_id === s.id)).sort((a, b) => a.date.localeCompare(b.date));
  const [pick, setPick] = useState(forDay || '');
  const day = days.find((s) => s.id === pick) ? pick : '';
  const parts = open.filter((p) => p.sunday_id === day).sort((a, b) => a.position - b.position);
  const [to, setTo] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // Opened from one part: only that part is filled, from the list with the same name or else the first one.
  const from = forPart && day === forPart.sunday_id ? Math.max(0, f.parts.findIndex((p) => fold(p.name) === fold(forPart.name))) : -1;
  const target = (i) => to[day + i] ?? (from >= 0 ? (i === from && parts.some((p) => p.id === forPart.id) ? forPart.id : '') : parts.find((p) => fold(p.name) === fold(f.parts[i].name))?.id || '');
  const add = async () => {
    setBusy(true); setErr('');
    try {
      const list = await select('sunday_songs', { part_id: parts.map((p) => p.id) }, { fresh: true });
      for (let i = 0; i < f.parts.length; i++) {
        const part = parts.find((p) => p.id === target(i)); const src = f.parts[i];
        if (!part) continue;
        const have = list.filter((e) => e.part_id === part.id);
        const ids = [...new Set(src.songs.map((s) => s.id))].filter((id) => songs[id] && !have.some((e) => e.song_id === id));
        const last = Math.max(0, ...have.map((e) => e.position));
        const made = ids.map((id, j) => ({ part_id: part.id, song_id: id, position: last + j + 1 }));
        if (made.length) { await insert('sunday_songs', made); list.push(...made); }
        const patch = { ...(src.key && !part.band_key ? { band_key: src.key } : null), ...(src.notes && !part.notes ? { notes: src.notes } : null) };
        if (Object.keys(patch).length) await update('sunday_parts', part.id, patch);
      }
      go('sunday/' + day);
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <div className="fav-use">
      <label className="field">For which service?
        <select className="input" value={day} onChange={(e) => setPick(e.target.value)}>
          <option value="">Choose…</option>
          {days.map((s) => <option key={s.id} value={s.id} data-no-translate="">{dayLabel(s.date)} {s.date.slice(0, 4)}{s.title || s.subtitle ? ' · ' + (s.title || s.subtitle) : ''}</option>)}
        </select>
      </label>
      {rows && sundays && !days.length && <p className="muted">You can use it on a day when you are planned to lead songs.</p>}
      {!!parts.length && <>
        {f.parts.map((p, i) => (
          <label key={i} className="fav-map"><span style={{ color: p.color, fontWeight: 600 }} data-no-translate="">{p.name} ({p.songs.length})</span>
            <select className="input" value={target(i)} onChange={(e) => setTo({ ...to, [day + i]: e.target.value })} aria-label={`${p.name}: put into`}>
              <option value="">Leave out</option>
              {parts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
        ))}
        <button className="btn primary" disabled={busy || !f.parts.some((_, i) => target(i))} onClick={add}>{busy ? 'Adding…' : 'Add to this service'}</button>
        <small className="muted">Songs already on that day stay. Key and notes are filled in only where they are empty.</small>
      </>}
      {err && <div className="small" role="alert" style={{ color: 'var(--danger)' }}>{err}</div>}
    </div>
  );
}
