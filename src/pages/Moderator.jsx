import { useState, useEffect } from 'react';
import { useRows } from '../lib/useData.js';
import { insert, update, remove, authorKey } from '../lib/db.js';
import { LiveInput } from '../components/LiveInput.jsx';
import { RichEditor, RichView } from '../components/RichText.jsx';
import { Up, Down, X, Plus, Screen } from '../components/Icons.jsx';
import { dayLabel, todayISO, addDays } from '../lib/dates.js';
import { isSongPart } from '../lib/sundays.js';
import { useProgramme, useTemplate, plannedTimes, hhmm, fillFromTemplate, saveTemplate, toTemplate, canPrep, modPartOf, saveScript, useTimersOn, timerMs, setTimer } from '../lib/programme.js';

const KIND_LABEL = { part: 'Choir', announcements: 'Announcements' };

// The moderator's page for one service or event: running order with times and people,
// what to say for every item, announcements, personal notes, and the teleprompter.
export default function ModeratorView({ ctx, sunday, parts, byPart, songById }) {
  const prog = useProgramme(sunday.id);
  const tpl = useTemplate();
  const timersOn = useTimersOn();
  const [openItem, setOpenItem] = useState(null);
  const [busy, setBusy] = useState(false);
  if (prog.loading) return <div className="muted">Loading…</div>;
  const canEdit = canPrep(ctx, parts);
  const modPart = modPartOf(parts);
  const partsById = Object.fromEntries(parts.map((p) => [p.id, p]));
  const items = prog.items;
  const times = plannedTimes(items, tpl.start);
  const missing = parts.filter((p) => isSongPart(p) && !items.some((it) => it.part_id === p.id));

  const renumber = async (list) => { for (let k = 0; k < list.length; k++) if (list[k].position !== k + 1) await update('programme_items', list[k].id, { position: k + 1 }); };
  const move = async (i, dir) => { const list = [...items]; const [it] = list.splice(i, 1); list.splice(i + dir, 0, it); await renumber(list); };
  const addAfter = async (i, row) => {
    const list = [...items];
    const [made] = await insert('programme_items', { sunday_id: sunday.id, position: i + 2, title: '', kind: 'item', person: '', start_time: '', minutes: 5, ...row });
    list.splice(i + 1, 0, made);
    await renumber(list);
    setOpenItem(made.id);
  };
  const fill = async () => { setBusy(true); try { await fillFromTemplate(sunday.id, parts, tpl); } finally { setBusy(false); } };
  const restart = async () => {
    if (!window.confirm('Start again from the usual order? The running order of this day, and the scripts written for it, will be replaced.')) return;
    setBusy(true);
    try { for (const it of items) await remove('programme_items', it.id); await fillFromTemplate(sunday.id, parts, tpl); } finally { setBusy(false); }
  };
  const asTemplate = async () => {
    if (!window.confirm('Use this running order (titles and minutes, no names or scripts) as the usual order for days that don’t have one yet?')) return;
    await saveTemplate(toTemplate(items, partsById));
    window.alert('Saved as the usual order.');
  };
  const total = items.length ? `${hhmm(times[0].start)} – ${hhmm(times.at(-1).end)}` : '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 860 }}>
      <div className="card row" style={{ justifyContent: 'space-between' }}>
        <div>
          <b>Moderator{(modPart?.singer || '').match(/,|&|\/| and /) ? 's' : ''}: </b>
          <span style={{ color: modPart?.singer ? 'var(--ink)' : 'var(--faint)' }}>{modPart?.singer || 'nobody planned yet'}</span>
          {!modPart && <div className="muted" style={{ fontSize: 13 }}>This day has no Moderator row in the roster.</div>}
          {!canEdit && <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>Only the planned moderator, leaders and the admin can change this running order.</div>}
        </div>
        <a className="btn primary" href={'#/prompter/' + sunday.id}><Screen />Start teleprompter</a>
      </div>

      {canEdit && <NoteToTeams ctx={ctx} sunday={sunday} notes={prog.notes} />}

      <section className="card">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Running order</h2>
          {total && <span className="muted" style={{ fontSize: 14 }}>{total} · {items.length} items</span>}
        </div>
        {!items.length && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-start' }}>
            <div className="muted" style={{ fontSize: 14 }}>No running order for this day yet.</div>
            {canEdit && <button className="btn primary" disabled={busy} onClick={fill}>{busy ? 'Filling in…' : 'Fill in the usual order'}</button>}
          </div>
        )}
        {!!items.length && canEdit && (
          <label className="row" style={{ fontSize: 14, marginBottom: 10 }}>
            <span>Starts at</span>
            <LiveInput className="input" style={{ width: 100 }} table="programme_items" id={items[0].id} field="start_time" value={items[0].start_time || tpl.start} aria-label="Start time" placeholder="10:00" inputMode="numeric" />
          </label>
        )}
        <ol className="prog">
          {items.map((it, i) => {
            const part = it.part_id ? partsById[it.part_id] : null;
            const open = openItem === it.id;
            const script = prog.scriptOf[it.id];
            const person = it.kind === 'part' ? part?.singer : it.person;
            const songs = part ? (byPart[part.id] || []).map((e) => songById[e.song_id]).filter(Boolean) : [];
            const color = part?.color || (it.kind === 'announcements' ? '#2F6A9E' : '#8C6A1E');
            const isLive = prog.live?.item_id === it.id;
            return (
              <li key={it.id} className={'prog-item' + (open ? ' open' : '') + (isLive ? ' live' : '')}>
                <button className="prog-head" aria-expanded={open} onClick={() => setOpenItem(open ? null : it.id)}>
                  <span className="prog-time">{hhmm(times[i].start)}</span>
                  <span className="prog-bar" style={{ background: color }} />
                  <span className="prog-main">
                    <b>{(part?.name || it.title) || 'Untitled'}</b>
                    {isLive && <span className="badge" style={{ marginLeft: 8, background: 'var(--ok-soft)', color: 'var(--ok-ink)' }}>Now</span>}
                    <span className="sub">{[KIND_LABEL[it.kind], person, `${it.minutes || 0} min`, (script?.script || script?.people?.length) ? 'script ✓' : ''].filter(Boolean).join(' · ')}</span>
                  </span>
                  {open ? <Up width={16} /> : <Down width={16} />}
                </button>
                {timersOn && <ItemTimer it={it} live={prog.live} sundayId={sunday.id} canEdit={canEdit} />}
                {open && (
                  <div className="prog-body">
                    {canEdit ? (
                      <div className="prog-fields">
                        {it.kind !== 'part' && <label className="field" style={{ flex: 2, minWidth: 200 }}>Item<LiveInput className="input" table="programme_items" id={it.id} field="title" value={it.title} placeholder="e.g. Welcome address" /></label>}
                        {it.kind !== 'part' && <label className="field" style={{ flex: 2, minWidth: 160 }}>Who<LiveInput className="input" table="programme_items" id={it.id} field="person" value={it.person} list="all-member-names" placeholder="Name" /></label>}
                        <label className="field" style={{ width: 90 }}>Minutes<LiveInput className="input" table="programme_items" id={it.id} field="minutes" value={String(it.minutes ?? '')} inputMode="numeric" /></label>
                        {i > 0 && <label className="field" style={{ width: 110 }}>Fixed time<LiveInput className="input" table="programme_items" id={it.id} field="start_time" value={it.start_time} placeholder="—" inputMode="numeric" /></label>}
                      </div>
                    ) : null}
                    {part && (
                      <div className="prog-part">
                        <div><span className="muted">Singer </span><b>{part.singer || '—'}</b>{part.band_key && <span className="muted"> · Key {part.band_key}</span>}</div>
                        {songs.length ? <ol>{songs.map((s, k) => <li key={k}>{s.title}{s.default_key && <span className="muted"> · {s.default_key}</span>}</li>)}</ol> : <div className="muted">No songs chosen yet.</div>}
                      </div>
                    )}
                    {it.kind === 'announcements' && <div className="muted" style={{ fontSize: 13 }}>The announcements below are shown here in the teleprompter.</div>}
                    {canEdit && (
                      <>
                        <div className="field">What I say
                          <RichEditor html={script?.script || ''} placeholder={placeholderFor(it, part)} onSave={(v) => saveScript(it, script, { script: v })} />
                        </div>
                        <PeopleEditor people={script?.people || []} onSave={(people) => saveScript(it, script, { people })} />
                        <div className="row" style={{ gap: 6 }}>
                          <button className="btn small" disabled={i === 0} onClick={() => move(i, -1)}><Up width={14} />Up</button>
                          <button className="btn small" disabled={i === items.length - 1} onClick={() => move(i, 1)}><Down width={14} />Down</button>
                          <button className="btn small" onClick={() => addAfter(i, {})}><Plus width={14} />Add item below</button>
                          <button className="btn small danger" style={{ marginLeft: 'auto' }} onClick={() => window.confirm(`Remove “${part?.name || it.title || 'this item'}” from the running order?`) && remove('programme_items', it.id)}>Remove</button>
                        </div>
                      </>
                    )}
                    {!canEdit && script?.script && <RichView html={script.script} />}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {canEdit && !!items.length && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn small" onClick={() => addAfter(items.length - 1, {})}><Plus width={14} />Add an item</button>
              {!items.some((x) => x.kind === 'announcements') && <button className="btn small" onClick={() => addAfter(items.length - 1, { title: 'Announcements', kind: 'announcements' })}><Plus width={14} />Announcements</button>}
              {missing.map((p) => <button key={p.id} className="btn small" style={{ color: p.color }} onClick={() => addAfter(items.length - 1, { title: p.name, kind: 'part', part_id: p.id, minutes: 10 })}><Plus width={14} />{p.name}</button>)}
            </div>
            <div className="muted" style={{ fontSize: 13 }}>Tap an item to write what you will say, who does it, and the people you introduce.</div>
            {ctx.admin && (
              <div className="row" style={{ gap: 6, borderTop: '1px solid var(--line2)', paddingTop: 10 }}>
                <button className="btn small" onClick={asTemplate}>Save as the usual order</button>
                <button className="btn small" disabled={busy} onClick={restart}>Start again from the usual order</button>
              </div>
            )}
          </div>
        )}
      </section>

      <Announcements sunday={sunday} list={prog.announcements} canEdit={canEdit} />
      <PersonalNotes ctx={ctx} sunday={sunday} />
      <datalist id="all-member-names">{ctx.members.filter((m) => m.active !== false).map((m) => <option key={m.id} value={m.name} />)}</datalist>
    </div>
  );
}

function placeholderFor(it, part) {
  const t = (part?.name || it.title || '').toLowerCase();
  if (part) return `What you say before or after ${part.name} (who leads, a short transition)`;
  if (/welcome|opening/.test(t)) return 'Your opening speech / welcome address';
  if (/minister|guest|introduc/.test(t)) return 'How you introduce them';
  if (/offering/.test(t)) return 'Your offering exhortation';
  if (/clos/.test(t)) return 'Your closing remarks';
  if (/announce/.test(t)) return 'What you say before the announcements';
  return 'What you will say (transition, introduction…)';
}

// The people introduced in one item: name, title, and how to say the name.
function PeopleEditor({ people, onSave }) {
  const [rows, setRows] = useState(null);
  const list = rows || people;
  const set = (i, k, v) => setRows(list.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  const commit = (next = list) => { setRows(null); if (JSON.stringify(next) !== JSON.stringify(people)) onSave(next); };
  return (
    <div className="field">People to introduce
      {list.map((p, i) => (
        <div key={i} className="row people-row" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) commit(); }}>
          <input className="input" style={{ flex: 2, minWidth: 140 }} placeholder="Name" value={p.name || ''} onChange={(e) => set(i, 'name', e.target.value)} />
          <input className="input" style={{ flex: 2, minWidth: 140 }} placeholder="Title (e.g. Senior Pastor)" value={p.title || ''} onChange={(e) => set(i, 'title', e.target.value)} />
          <input className="input" style={{ flex: 2, minWidth: 140 }} placeholder="How to say it (e.g. o-KAH-for)" value={p.say || ''} onChange={(e) => set(i, 'say', e.target.value)} />
          <button className="tiny" aria-label="Remove person" onClick={() => commit(list.filter((_, j) => j !== i))}><X width={16} /></button>
        </div>
      ))}
      <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => setRows([...list, { name: '', title: '', say: '' }])}><Plus width={14} />Add a person</button>
    </div>
  );
}

// A short note that pops up for media and band during the service ("skip song 3").
export function NoteToTeams({ ctx, sunday, notes, compact }) {
  const [text, setText] = useState('');
  const [sent, setSent] = useState('');
  const send = async (e) => {
    e.preventDefault();
    const t = text.trim(); if (!t) return;
    await insert('live_notes', { sunday_id: sunday.id, text: t, from_name: ctx.admin ? 'Admin' : ctx.me?.name || '' });
    setText(''); setSent('Sent'); setTimeout(() => setSent(''), 2500);
  };
  const recent = (notes || []).slice(0, 3);
  return (
    <form className={compact ? 'note-form compact' : 'card note-form'} onSubmit={send}>
      {!compact && <b>Note to media &amp; band</b>}
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Skip song 3 · Extend praise" aria-label="Note to media and band" maxLength={140} />
        <button className="btn primary" disabled={!text.trim()}>{sent || 'Send'}</button>
      </div>
      {!compact && !!recent.length && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {recent.map((n) => (
            <div key={n.id} className="row" style={{ fontSize: 13, justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <span><span className="muted">{new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span> {n.text}</span>
              <button type="button" className="tiny" aria-label="Delete note" onClick={() => remove('live_notes', n.id)}><X width={14} /></button>
            </div>
          ))}
        </div>
      )}
    </form>
  );
}

function Announcements({ sunday, list, canEdit }) {
  const { rows: sundays } = useRows('sundays');
  const today = todayISO();
  const upcoming = (sundays || []).filter((s) => s.kind === 'event' && s.id !== sunday.id && s.date >= (sunday.date < today ? sunday.date : today) && s.date <= addDays(sunday.date, 60) && !list.some((a) => a.event_id === s.id)).sort((a, b) => a.date.localeCompare(b.date));
  const add = (row) => insert('announcements', { sunday_id: sunday.id, position: (list.at(-1)?.position || 0) + 1, title: '', body: '', done: false, ...row });
  const swap = async (a, b) => { await update('announcements', a.id, { position: b.position }); await update('announcements', b.id, { position: a.position === b.position ? a.position + 1 : a.position }); };
  return (
    <section className="card">
      <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>Announcements</h2>
      <div className="muted" style={{ fontSize: 13, marginBottom: 10 }}>Events, birthdays, notices. Leaders can add to this list; the moderator reads it out.</div>
      {!list.length && <div className="empty">No announcements yet.</div>}
      <ol className="ann-list">
        {list.map((a, i) => (
          <li key={a.id} className={a.done ? 'done' : ''}>
            {canEdit ? (
              <>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input type="checkbox" checked={!!a.done} onChange={(e) => update('announcements', a.id, { done: e.target.checked })} aria-label="Read out" title="Read out" style={{ width: 20, height: 20, flex: 'none' }} />
                  <LiveInput className="input" table="announcements" id={a.id} field="title" value={a.title} placeholder="Title, e.g. Youth camp" />
                  <button className="tiny" aria-label="Move up" disabled={i === 0} onClick={() => swap(a, list[i - 1])}><Up width={16} /></button>
                  <button className="tiny" aria-label="Move down" disabled={i === list.length - 1} onClick={() => swap(a, list[i + 1])}><Down width={16} /></button>
                  <button className="tiny" aria-label="Remove" onClick={() => remove('announcements', a.id)}><X width={16} /></button>
                </div>
                <AutoText value={a.body} onSave={(v) => update('announcements', a.id, { body: v })} placeholder="Details to read out" />
              </>
            ) : (
              <div><b>{a.title}</b>{a.body && <div style={{ whiteSpace: 'pre-wrap', fontSize: 14 }}>{a.body}</div>}</div>
            )}
          </li>
        ))}
      </ol>
      {canEdit && (
        <div className="row" style={{ gap: 6, marginTop: 10 }}>
          <button className="btn small" onClick={() => add({})}><Plus width={14} />Add an announcement</button>
          {!!upcoming.length && <button className="btn small" onClick={async () => { for (const ev of upcoming) await add({ title: ev.title || 'Event', body: [dayLabel(ev.date), ev.time, ev.place].filter(Boolean).join(' · '), event_id: ev.id }); }}>
            <Plus width={14} />Add upcoming events ({upcoming.length})</button>}
        </div>
      )}
    </section>
  );
}

// A text area that saves when you leave it.
function AutoText({ value, onSave, placeholder, rows = 2 }) {
  const [v, setV] = useState(null);
  return <textarea className="textarea input" rows={rows} style={{ minHeight: 0 }} value={v ?? value ?? ''} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={() => { if (v !== null && v !== (value || '')) onSave(v); setV(null); }} />;
}

// Personal notes: only the person who wrote them sees them.
export function PersonalNotes({ ctx, sunday }) {
  const author = authorKey(ctx);
  const { rows } = useRows('moderator_notes', { sunday_id: sunday.id, author: author || '__none__' });
  if (!author) return null;
  const row = rows?.[0];
  const save = async (text) => { if (row) await update('moderator_notes', row.id, { text, updated_at: new Date().toISOString() }); else await insert('moderator_notes', { sunday_id: sunday.id, author, text }); };
  return (
    <section className="card">
      <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>My personal notes</h2>
      <div className="muted" style={{ fontSize: 13, marginBottom: 10 }}>Only you can see these.</div>
      {rows ? <AutoText value={row?.text || ''} onSave={save} rows={4} placeholder="Reminders for yourself" /> : <div className="muted">Loading…</div>}
    </section>
  );
}

// Count-down for one item: start, pause, stop. Past the planned minutes it runs into minus, in red.
export function ItemTimer({ it, live, sundayId, canEdit }) {
  const t = live?.timers?.[it.id];
  const running = !!t?.since;
  const [, tick] = useState(0);
  useEffect(() => { if (!running) return undefined; const id = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(id); }, [running]);
  const left = Math.round(((Number(it.minutes) || 0) * 60000 - timerMs(t)) / 1000);
  const over = left < 0;
  const a = Math.abs(left);
  const text = `${over ? '−' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
  const used = t && (t.ms || t.since);
  const act = (action) => setTimer(sundayId, live, it.id, action);
  return (
    <div className={'item-timer' + (over ? ' over' : '') + (running ? ' running' : '')}>
      <span className="item-timer-time" aria-live="off">{text}</span>
      {canEdit && (
        <span className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
          {!running
            ? <button className="btn small" onClick={() => act('start')} aria-label="Start timer">▶ {used ? 'Go on' : 'Start'}</button>
            : <button className="btn small" onClick={() => act('pause')} aria-label="Pause timer">⏸ Pause</button>}
          <button className="btn small" disabled={!used} onClick={() => act('stop')} aria-label="Stop timer">⏹ Stop</button>
        </span>
      )}
    </div>
  );
}
