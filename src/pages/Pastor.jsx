import { useState } from 'react';
import { useRows } from '../lib/useData.js';
import { insert, update, select } from '../lib/db.js';
import { isMine } from '../lib/alerts.js';
import { isPastorPart } from '../lib/sundays.js';
import { useProgramme, useTimersOn } from '../lib/programme.js';
import { useBibleIndex, parseRef, formatRef, usePassage, defaultVersion } from '../lib/bible.js';
import { RichEditor, RichView } from '../components/RichText.jsx';
import { RunningOrderMini, LiveNoteBar } from '../components/LiveBits.jsx';
import { NoteToTeams, PersonalNotes, ItemTimer } from './Moderator.jsx';
import { X, Plus } from '../components/Icons.jsx';

export const pastorPartOf = (parts) => parts.find(isPastorPart) || null;
export const canPreach = (ctx, parts) => ctx.prepAll || (!!ctx.me && isMine(pastorPartOf(parts)?.singer, ctx.me));
export function useSermon(sundayId) {
  const { rows } = useRows('sermons', { sunday_id: sundayId });
  return { loading: !rows, sermon: rows?.[0] || null };
}
// Saves one after the other, always on the row as it is now (two quick saves never make two rows).
let queue = Promise.resolve();
export function saveSermon(sundayId, _shown, patch) {
  queue = queue.catch(() => {}).then(async () => {
    const [cur] = await select('sermons', { sunday_id: sundayId });
    const p = typeof patch === 'function' ? patch(cur || { readings: [] }) : patch;
    if (cur) await update('sermons', cur.id, p);
    else await insert('sermons', { sunday_id: sundayId, title: '', main_text: '', readings: [], outline: '', ...p });
  });
  return queue;
}

// The pastor's page for one service: sermon plan (title, main text, Bible readings that media
// can put on the projector, outline), private notes, running order, notes to media and band.
export default function PastorView({ ctx, sunday, parts }) {
  const { loading, sermon } = useSermon(sunday.id);
  const prog = useProgramme(sunday.id);
  const timersOn = useTimersOn();
  const idx = useBibleIndex();
  const pastor = pastorPartOf(parts);
  const canEdit = canPreach(ctx, parts);
  const [newRef, setNewRef] = useState('');
  const [err, setErr] = useState('');
  if (loading) return <div className="muted">Loading…</div>;
  const readings = sermon?.readings || [];
  const sermonItem = prog.items.find((it) => /sermon|predigt|prédication|message|word/i.test(it.title || ''));
  const addReading = async (e) => {
    e.preventDefault();
    const r = parseRef(newRef, idx);
    if (!r) { setErr('Type a passage like John 3:16-18 or Psalm 23.'); return; }
    setErr(''); setNewRef('');
    await saveSermon(sunday.id, sermon, (cur) => ({ readings: [...(cur.readings || []), { ...r, version: defaultVersion() }] }));
  };
  const setReadings = (list) => saveSermon(sunday.id, sermon, { readings: list });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 860 }}>
      <div className="card">
        <b>Pastor: </b><span style={{ color: pastor?.singer ? 'var(--ink)' : 'var(--faint)' }}>{pastor?.singer || 'nobody planned yet'}</span>
        {!pastor && <div className="muted" style={{ fontSize: 13 }}>This day has no Pastor row in the roster.</div>}
        {!canEdit && <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>Only the planned pastor, leaders and the admin can change the sermon plan.</div>}
      </div>
      <LiveNoteBar sundayId={sunday.id} />
      {timersOn && sermonItem && (
        <section className="card" style={{ padding: '10px 0 0' }}>
          <div style={{ padding: '0 18px' }}><b>Sermon time</b> <span className="muted" style={{ fontSize: 13 }}>· {sermonItem.minutes || 0} min · the moderator starts the timer</span></div>
          <ItemTimer it={sermonItem} live={prog.live} sundayId={sunday.id} canEdit={false} />
        </section>
      )}

      <section className="card sermon">
        <h2 style={{ margin: '0 0 10px', fontSize: 18 }}>Sermon</h2>
        {canEdit ? (
          <>
            <label className="field">Title
              <SaveInput value={sermon?.title || ''} placeholder="e.g. Walking by faith" onSave={(v) => saveSermon(sunday.id, sermon, { title: v })} />
            </label>
            <label className="field">Main text
              <SaveInput value={sermon?.main_text || ''} placeholder="e.g. Hebrews 11:1-6" onSave={(v) => saveSermon(sunday.id, sermon, { main_text: v })} />
            </label>
          </>
        ) : (
          <div style={{ fontSize: 16 }}><b>{sermon?.title || '—'}</b>{sermon?.main_text && <span className="muted"> · {sermon.main_text}</span>}</div>
        )}

        <h3 style={{ margin: '18px 0 4px', fontSize: 15 }}>Bible readings</h3>
        <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>Media can put these on the projector after the songs, and the moderator sees them too.</div>
        {!readings.length && <div className="muted" style={{ fontSize: 14 }}>No readings yet.</div>}
        <ol className="readings">
          {readings.map((r, i) => (
            <Reading key={i} r={r} idx={idx} canEdit={canEdit}
              onVersion={(v) => setReadings(readings.map((x, k) => (k === i ? { ...x, version: v } : x)))}
              onRemove={() => setReadings(readings.filter((_, k) => k !== i))}
              onMove={(d) => { const l = [...readings]; const [x] = l.splice(i, 1); l.splice(i + d, 0, x); setReadings(l); }} first={i === 0} last={i === readings.length - 1} />
          ))}
        </ol>
        {canEdit && (
          <form className="row" onSubmit={addReading} style={{ gap: 6, flexWrap: 'nowrap', marginTop: 8 }}>
            <input className="input" value={newRef} onChange={(e) => setNewRef(e.target.value)} placeholder="Add a reading, e.g. John 3:16-18" aria-label="Add a Bible reading" />
            <button className="btn small"><Plus width={14} />Add</button>
          </form>
        )}
        {err && <div className="muted" style={{ fontSize: 13 }}>{err}</div>}

        <h3 style={{ margin: '18px 0 4px', fontSize: 15 }}>Outline</h3>
        <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>Your main points. Leaders, the moderator and media can read this.</div>
        {canEdit ? <RichEditor html={sermon?.outline || ''} placeholder="1. … 2. … 3. …" onSave={(v) => saveSermon(sunday.id, sermon, { outline: v })} /> : sermon?.outline ? <RichView html={sermon.outline} /> : <div className="muted">—</div>}
      </section>

      <PersonalNotes ctx={ctx} sunday={sunday} />
      {canEdit && <NoteToTeams ctx={ctx} sunday={sunday} notes={prog.notes} />}
      <RunningOrderMini sundayId={sunday.id} parts={parts} />
    </div>
  );
}

function Reading({ r, idx, canEdit, onVersion, onRemove, onMove, first, last }) {
  const verses = usePassage(r.version || 'kjv', r);
  const [open, setOpen] = useState(false);
  return (
    <li className="reading">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <button className="btn ghost small" style={{ fontWeight: 700, fontSize: 15 }} onClick={() => setOpen(!open)} data-no-translate>{formatRef(r, idx)}</button>
        <span className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
          {canEdit ? (
            <select className="input" style={{ width: 'auto', minHeight: 32, fontSize: 13 }} value={r.version || 'kjv'} onChange={(e) => onVersion(e.target.value)} aria-label="Bible version" data-no-translate>
              {(idx?.versions || []).map((v) => <option key={v.id} value={v.id}>{v.id.toUpperCase()}</option>)}
            </select>
          ) : <span className="muted" style={{ fontSize: 12 }}>{(r.version || 'kjv').toUpperCase()}</span>}
          {canEdit && <button className="tiny" disabled={first} aria-label="Move up" onClick={() => onMove(-1)}>↑</button>}
          {canEdit && <button className="tiny" disabled={last} aria-label="Move down" onClick={() => onMove(1)}>↓</button>}
          {canEdit && <button className="tiny" aria-label="Remove reading" onClick={onRemove}><X width={14} /></button>}
        </span>
      </div>
      {open && <div className="reading-text" data-no-translate>{verses ? verses.map((v) => <span key={v.n}><sup>{v.n}</sup>{v.text} </span>) : '…'}</div>}
    </li>
  );
}

function SaveInput({ value, onSave, placeholder }) {
  const [v, setV] = useState(value);
  const [orig, setOrig] = useState(value);
  if (value !== orig) { setOrig(value); setV(value); }
  return <input className="input" value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v.trim())} />;
}
