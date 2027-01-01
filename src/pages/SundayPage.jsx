import { singers } from '../lib/alerts.js';
import { useState } from 'react';
import SongSheet from '../components/SongSheet.jsx';
import { useLocal, go, useRows, spotNow, usePageState } from '../lib/useData.js';
import PartAudio from '../components/PartAudio.jsx';
import { insert, update, remove, saveField, rpc } from '../lib/db.js';
import SaveFavorite from '../components/SaveFavorite.jsx';
import { LiveInput, SingerInput } from '../components/LiveInput.jsx';
import { useSunday, isModPart, isPastorPart, isSongPart, isMediaPart, mixerOf } from '../lib/sundays.js';
import { useServiceTime, startOfDay } from '../lib/programme.js';
import PastorView from './Pastor.jsx';
import ModeratorView from './Moderator.jsx';
import { LiveNoteBar, RunningOrderMini } from '../components/LiveBits.jsx';
import { EventHeader, countdown, daysUntil } from './Events.jsx';
import { longLabel, todayISO, dayLabel } from '../lib/dates.js';
import { isMine, canList } from '../lib/alerts.js';
import SongPicker from '../components/SongPicker.jsx';
import { RichEditor, RichView } from '../components/RichText.jsx';
import MediaView from './MediaView.jsx';
import SongButtons from '../components/SongButtons.jsx';
import { Up, Down, X, Screen, Plus } from '../components/Icons.jsx';

export function ViewTabs({ ctx, view, setView, only }) {
  const names = { choir: 'Choir', media: 'Media', band: 'Band', moderator: 'Moderator', pastor: 'Pastor' };
  const roles = only ? ctx.roles.filter((r) => only.includes(r)) : ctx.roles;
  if (roles.length < 2) return null; // one role: nothing to switch (a leader can give more in Admin › Members)
  return (
    <div className="seg" role="group" aria-label="View">
      {roles.map((r) => <button key={r} className={view === r ? 'on' : ''} aria-pressed={view === r} onClick={() => setView(r)}>{names[r]}</button>)}
    </div>
  );
}

export function TextSize({ ctx }) {
  return (
    <div className="row text-size" style={{ gap: 6 }}>
      <button className="btn icon-btn" aria-label="Smaller text" onClick={ctx.smaller} style={{ fontSize: 13 }}>A−</button>
      <button className="btn icon-btn" aria-label="Bigger text" onClick={ctx.bigger} style={{ fontSize: 17 }}>A+</button>
    </div>
  );
}

export function useView(ctx) {
  const [v, setV] = useLocal('choir-view', ctx.roles[0]);
  // No role given yet: show the plain song lists until the admin or a leader gives one.
  return [ctx.roles.includes(v) ? v : ctx.roles[0] || 'choir', setV];
}

export default function SundayPage({ ctx: ctx0, sundayId }) {
  // Coming back from a song: the band view opens the part of that song again.
  const [openPart, setOpenPart] = usePageState('part', spotNow().replace(/^part-/, '') || null);
  const usual = useServiceTime();
  const { sunday, parts: allParts, byPart, songs, songById, order, loading, sundays } = useSunday(sundayId);
  const { rows: audio } = useRows('part_audio', { sunday_id: sunday?.id || '__none__' });
  const audioOf = (pid) => (audio || []).filter((a) => a.part_id === pid).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const parts = allParts.filter(isSongPart); // Moderator and Pastor rows have no songs
  const modPart = allParts.find(isModPart);
  // The planned moderator of this day always gets the Moderator view here, even without the role.
  const pastorPart = allParts.find(isPastorPart);
  const mediaPart = allParts.find(isMediaPart);
  // The planned moderator / pastor of this day always gets that view here, even without the role.
  const extra = [['moderator', modPart], ['pastor', pastorPart], ['media', mediaPart]].filter(([r, p]) => !ctx0.roles.includes(r) && ctx0.me && isMine(p?.singer, ctx0.me)).map(([r]) => r);
  const ctx = extra.length ? { ...ctx0, roles: [...ctx0.roles, ...extra] } : ctx0;
  const [view, setView] = useView(ctx);

  if (loading) return <div className="content muted">Loading…</div>;
  if (!sunday) {
    return (
      <div className="content">
        <h1 style={{ fontSize: 24 }}>No Sundays yet</h1>
        <p className="muted">{ctx.can('services') ? 'Create the first service in Admin.' : 'The admin hasn’t created any Sundays yet.'}</p>
        {ctx.can('services') && <a className="btn primary" href="#/admin/sundays">Go to Admin</a>}
        {sundays && null}
      </div>
    );
  }
  const isEv = sunday.kind === 'event';
  const nextEvent = (sundays || []).filter((s) => s.kind === 'event' && s.date >= todayISO() && daysUntil(s.date) <= 60).sort((a, b) => a.date.localeCompare(b.date))[0];
  const showProgramme = !isEv || sunday.choir_sings !== false;
  const openSong = (entryId, edit) => go(`sunday/${sunday.id}/song/${order.findIndex((o) => o.entry.id === entryId)}${edit ? '/edit' : ''}`);

  const addSong = async (part, song) => {
    const list = byPart[part.id];
    await insert('sunday_songs', { part_id: part.id, song_id: song.id, position: (list.at(-1)?.position || 0) + 1 });
  };
  const createAndAdd = async (part, title) => {
    const [s] = await insert('songs', { title, status: ctx.can('songs') ? 'ready' : 'pending' });
    await addSong(part, s);
  };
  const move = async (part, idx, dir) => {
    const list = byPart[part.id]; const other = list[idx + dir];
    if (!other) return;
    const a = list[idx];
    await update('sunday_songs', a.id, { position: other.position });
    await update('sunday_songs', other.id, { position: a.position === other.position ? a.position + dir : a.position });
  };

  return (
    <>
      <header className="topbar">
        <div>
          <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>{sunday.date >= todayISO() ? 'Upcoming' : 'Past'} {isEv ? (sunday.choir_sings === false ? 'church event' : 'event') : 'service'}{!isEv && startOfDay(sunday, usual) ? ' · ' + startOfDay(sunday, usual) : ''}{sunday.subtitle ? ' · ' + sunday.subtitle : ''}</div>
          <h1>{isEv ? sunday.title || 'Event' : longLabel(sunday.date)}</h1>
          {(modPart?.singer || pastorPart?.singer) && <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{modPart?.singer && <>Moderator: <b style={{ color: 'var(--ink2)', fontWeight: 600 }}>{modPart.singer}</b></>}{modPart?.singer && pastorPart?.singer && ' · '}{pastorPart?.singer && <>Pastor: <b style={{ color: 'var(--ink2)', fontWeight: 600 }}>{pastorPart.singer}</b></>}</div>}
          {mediaPart?.singer && <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>Media: <b style={{ color: 'var(--ink2)', fontWeight: 600 }}>{mediaPart.singer}</b>{mixerOf(mediaPart) && <> · Mixer: <b style={{ color: 'var(--ink2)', fontWeight: 600 }}>{mixerOf(mediaPart)}</b></>}</div>}
        </div>
        {(showProgramme || ctx.roles.includes('moderator') || ctx.roles.includes('pastor')) && <div className="row view-row">
          <ViewTabs ctx={ctx} view={view} setView={setView} />
          {!ctx.roles.length && <span className="chip warn">No role yet: ask the admin or a leader</span>}
          <TextSize ctx={ctx} />
        </div>}
      </header>
      <div className="content">
        {isEv && <EventHeader ctx={ctx} ev={sunday} />}
        {!isEv && nextEvent && (
          <a className="next-event" href={'#/sunday/' + nextEvent.id}>
            {nextEvent.flyer_url ? <img src={nextEvent.flyer_url} alt="" /> : <span className="next-event-star">★</span>}
            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)' }}>Next event · {countdown(nextEvent.date)}</span>
              <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nextEvent.title || 'Event'}</b>
              <span className="muted" style={{ fontSize: 13 }}>{dayLabel(nextEvent.date)}{nextEvent.time && ' · ' + nextEvent.time}{nextEvent.place && ' · ' + nextEvent.place}</span>
            </span>
            <span className="btn small" style={{ marginLeft: 'auto' }}>Open</span>
          </a>
        )}
        {view === 'pastor' && <PastorView ctx={ctx} sunday={sunday} parts={allParts} />}
        {view === 'moderator' && <ModeratorView ctx={ctx} sunday={sunday} parts={allParts} byPart={byPart} songById={songById} />}
        {view === 'media' && <LiveNoteBar sundayId={sunday.id} />}
        {view === 'band' && <><LiveNoteBar sundayId={sunday.id} /><RunningOrderMini sundayId={sunday.id} parts={allParts} /></>}
        {view !== 'moderator' && view !== 'pastor' && isEv && showProgramme && <h2 className="eyebrow" style={{ margin: '26px 0 12px', padding: 0 }}>Programme · who sings what</h2>}
        {showProgramme && view !== 'moderator' && view !== 'pastor' && <>
        {view === 'band' ? (
          <div className="band-flow">
            {parts.map((p) => {
              const list = byPart[p.id];
              const open = openPart === p.id;
              return (
                <section key={p.id} id={'part-' + p.id} className={'band-part' + (open ? ' open' : '')}>
                  <button className="band-part-head" style={{ borderColor: p.color }} aria-expanded={open} onClick={(ev) => { const el = ev.currentTarget; setOpenPart(open ? null : p.id); if (!open) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }}>
                    <h2 style={{ color: p.color }}>{p.name}</h2>
                    <span className="band-key">Key: {p.band_key || '—'}</span>
                    <span className="muted" style={{ fontSize: 13 }}>Singer <b style={{ color: 'var(--ink)', fontWeight: 800 }}>{p.singer || '—'}</b></span>
                    <span className="band-count">{list.length} {list.length === 1 ? 'song' : 'songs'} <span className="chev">{open ? '▴' : '▾'}</span></span>
                  </button>
                  {!open && !!list.length && <div className="band-titles">{list.map((e) => songById[e.song_id]?.title).filter(Boolean).join(' · ')}</div>}
                  {open && <>
                  {p.notes && <div className="band-notes"><RichView html={p.notes} /></div>}
                  {!list.length && <div className="empty">No songs yet.</div>}
                  <PartAudio ctx={ctx} part={p} rows={audioOf(p.id)} />
                  {list.map((e, i) => {
                    const s = songById[e.song_id];
                    if (!s) return null;
                    return (
                      <article key={e.id} className="band-song">
                        <h3 className="band-song-title">
                          <span className="n">{i + 1}.</span>{s.title}{s.version_label && <span className="v"> · {s.version_label}</span>}
                          {s.default_key && <span className="v"> · usual key {s.default_key}</span>}
                          {s.status === 'pending' && <span className="badge" style={{ marginLeft: 6 }}>new – waiting for admin</span>}
                        </h3>
                        <SongButtons ctx={ctx} song={s} onEdit={() => openSong(e.id, true)} />
                        <SongSheet sheet={s.sheet} mode="band" />
                      </article>
                    );
                  })}
                  </>}
                </section>
              );
            })}
          </div>
        ) : view === 'media' ? (
          <MediaView sunday={sunday} parts={allParts} byPart={byPart} songById={songById} ctx={ctx} openSong={openSong} />
        ) : (<>
        <div className="parts">
          {parts.map((p) => {
            const list = byPart[p.id];
            const locked = !!p.locked_at; // nobody changes its songs, key and notes until someone with the right unlocks it
            const may = canList(ctx, p) && !locked; // only the planned person, the admin and leaders with the right
            return (
              <section key={p.id} id={'part-' + p.id} className={'card' + (locked ? ' locked' : '')}>
                <div className="part-head">
                  <h2 style={{ color: p.color }}><span className="dot" style={{ background: p.color }} />{p.name}</h2>
                  {(view !== 'choir' || !may) && <span style={{ fontSize: view === 'band' ? 15 : 13 }}>Key: <b style={{ fontWeight: 800 }}>{p.band_key || '—'}</b></span>}
                </div>
                {view === 'choir' && may ? (
                  <div style={{ paddingBottom: 10, borderBottom: '1px solid var(--line2)', marginBottom: 6, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="meta" style={{ border: 0, padding: 0, margin: 0 }}>
                      {ctx.can('roster')
                        ? <SingerInput part={p} members={ctx.members} aria-label={`${p.name}: lead singer`} placeholder="Lead singer" />
                        : <div style={{ alignSelf: 'center', fontSize: 14 }}><span className="muted">Singer </span><b style={{ fontWeight: 800 }}>{p.singer || '—'}</b></div>}
                      <LiveInput className="input" table="sunday_parts" id={p.id} field="band_key" value={p.band_key} aria-label={`${p.name}: band key`} placeholder="Key" />
                    </div>
                    <RichEditor html={p.notes} placeholder="Corrections / arrangement" onSave={(v, orig) => saveField('sunday_parts', p.id, 'notes', orig, v)} />
                  </div>
                ) : (
                  <div style={{ paddingBottom: 8, borderBottom: '1px solid var(--line2)', marginBottom: 6, fontSize: 13 }}>
                    {view === 'choir' && ctx.can('roster')
                      ? <SingerInput part={p} members={ctx.members} aria-label={`${p.name}: lead singer`} placeholder="Lead singer" />
                      : <><span className="muted">Singer </span><b style={{ fontWeight: 800 }}>{p.singer || '—'}</b></>}
                    {p.notes && <div style={{ marginTop: 4 }}><RichView html={p.notes} /></div>}
                  </div>
                )}
                <ol className="songlist">
                  {list.map((e, i) => {
                    const s = songById[e.song_id];
                    if (!s) return null;
                    return (
                      <li key={e.id} className="songrow">
                        <button className="songbtn" onClick={() => openSong(e.id)}>
                          <span className="n">{i + 1}</span>
                          <span>{s.title}{s.version_label && <span className="v"> · {s.version_label}</span>}{s.status === 'pending' && <span className="badge">new – waiting for admin</span>}</span>
                        </button>
                        {view === 'choir' && may && (
                          <>
                            <button className="tiny" aria-label="Move up" onClick={() => move(p, i, -1)} disabled={i === 0}><Up width={16} /></button>
                            <button className="tiny" aria-label="Move down" onClick={() => move(p, i, 1)} disabled={i === list.length - 1}><Down width={16} /></button>
                            <button className="tiny" aria-label="Remove from list" onClick={() => remove('sunday_songs', e.id)}><X width={16} /></button>
                          </>
                        )}
                        {s.status === 'pending' && <SongButtons ctx={ctx} song={s} onEdit={() => openSong(e.id, true)} />}
                      </li>
                    );
                  })}
                </ol>
                {!list.length && <div className="empty">No songs yet.</div>}
                {view === 'choir' && may && <SongPicker songs={songs} onPick={(s) => addSong(p, s)} onCreate={(t) => createAndAdd(p, t)} />}
                {view === 'choir' && !locked && !may && <p className="muted small" style={{ margin: '8px 0 0' }}>Only the planned person and the leaders can change the songs, key and notes here.</p>}
                {view === 'choir' && <PartTools may={may} ctx={ctx} sunday={sunday} part={p} list={list} songById={songById} />}
                <PartAudio ctx={ctx} part={p} rows={audioOf(p.id)} />
              </section>
            );
          })}
        </div>
        </>)}
        <datalist id="member-names">{singers(ctx.members).map((m) => <option key={m.id} value={m.name} />)}</datalist>
        {ctx.can('parts') && view === 'choir' && <AdminParts sunday={sunday} parts={allParts} />}
        </>}
      </div>
    </>
  );
}

// Under each song list: lock it when it is finished, keep it as a favourite, or start from a favourite.
function PartTools({ may, ctx, sunday, part, list, songById }) {
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const locked = !!part.locked_at;
  const choir = ctx.roles.includes('choir'); // favourite lists are for the choir
  const lock = async () => {
    setBusy(true); setMsg('');
    try { await rpc('set_part_lock', { p_part: part.id, p_on: !locked }); } catch (e) { setMsg(e.message); }
    setBusy(false);
  };
  return (
    <div className="part-tools">
      {locked && <div role="status" className="small"><b>🔒 <span>This song list is locked</span></b> <span className="muted" data-no-translate="">{part.locked_by && '· ' + part.locked_by}</span><div className="muted">Nobody can add, remove or change songs here.</div></div>}
      <div className="row">
        {ctx.can('lock') && <button className="btn small" disabled={busy} aria-label={(locked ? 'Unlock ' : 'Lock ') + part.name} onClick={lock}>{locked ? '🔓 Unlock' : '🔒 Lock'}</button>}
        {choir && !!list.length && <button className="btn small" aria-expanded={saving} onClick={() => { setSaving(!saving); setMsg(''); }}>★ Save as favourite</button>}
        {choir && may && <a className="btn small" href={`#/favorites/${sunday.id}/${part.id}`}>Use a favourite</a>}
      </div>
      {saving && <SaveFavorite ctx={ctx} sunday={sunday} part={part} list={list} songById={songById} onDone={(m) => { setSaving(false); setMsg(m || ''); }} />}
      {msg && <div className="small" role="status">{msg}</div>}
    </div>
  );
}

// Admin only: change the boxes of this one Sunday.
function AdminParts({ sunday, parts }) {
  return (
    <details className="card" style={{ marginTop: 24 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Change the parts (boxes) of this day</summary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
        {parts.map((p, i) => (
          <div key={p.id} className="row">
            <input type="color" aria-label="Colour" value={p.color} onChange={(e) => update('sunday_parts', p.id, { color: e.target.value })} style={{ width: 44, height: 44, border: 0, background: 'none' }} />
            <input className="input" style={{ flex: 1, minWidth: 180 }} defaultValue={p.name} key={p.name} disabled={!!p.locked_at} aria-label="Part name" onBlur={(e) => e.target.value && e.target.value !== p.name && update('sunday_parts', p.id, { name: e.target.value })} />
            <button className="btn small" disabled={i === 0} onClick={async () => { const o = parts[i - 1]; await update('sunday_parts', p.id, { position: o.position }); await update('sunday_parts', o.id, { position: p.position }); }}>Up</button>
            <button className="btn small" disabled={i === parts.length - 1} onClick={async () => { const o = parts[i + 1]; await update('sunday_parts', p.id, { position: o.position }); await update('sunday_parts', o.id, { position: p.position }); }}>Down</button>
            <button className="btn small danger" disabled={!!p.locked_at} onClick={() => window.confirm(`Remove “${p.name}” and its songs from this Sunday?`) && remove('sunday_parts', p.id)}>Remove</button>
          </div>
        ))}
        <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => insert('sunday_parts', { sunday_id: sunday.id, name: 'New part', color: '#6B2E6B', position: (parts.at(-1)?.position || 0) + 1 })}><Plus width={16} />Add a part</button>
      </div>
    </details>
  );
}
