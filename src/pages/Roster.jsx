import { singers, activeMembers } from '../lib/alerts.js';
import { isSongPart, rosterScope } from '../lib/sundays.js';
import { NameBox } from '../components/NamePicker.jsx';
import { useEffect, useRef, useState } from 'react';
import { useRows, useLocal, useYear } from '../lib/useData.js';
import { insert, remove } from '../lib/db.js';
import { dayLabel, todayISO, MONTH_COLORS } from '../lib/dates.js';
import { createService, partFromTemplate } from '../lib/sundays.js';
import { fold } from '../lib/sheet.js';
import { Plus } from '../components/Icons.jsx';
import RosterTable from './RosterTable.jsx';
import Schedule from './Schedule.jsx';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
import { splitNames, isMine, swapOpen, NON_SINGING } from '../lib/alerts.js';
import { Down, Up, X } from '../components/Icons.jsx';
const short = (n) => n.replace(/ songs$/i, '');
const NON_SINGING_SET = new Set(NON_SINGING);

export default function Roster({ ctx, sub, who }) {
  const [tab, setTab] = useLocal('choir-roster-tab', 'cards');
  useEffect(() => { if (sub && sub !== tab) setTab(sub); }, [sub]); // eslint-disable-line react-hooks/exhaustive-deps
  const tabs = (
    <div className="seg" role="tablist" aria-label="Roster view">
      {[['cards', 'Services'], ['mine', 'My roster'], ['person', 'By person'], ['table', 'Table'], ['attend', 'Rehearsals']].map(([id, name]) => (
        <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{name}</button>
      ))}
    </div>
  );
  if (tab === 'table') return <RosterTable ctx={ctx} tabs={tabs} />;
  if (tab === 'attend') return <Schedule ctx={ctx} tabs={tabs} />;
  if (tab === 'mine') return <MyRoster key={who || 'me'} ctx={ctx} tabs={tabs} start={sub === 'mine' && who} />;
  return <RosterCards ctx={ctx} tabs={tabs} byPerson={tab === 'person'} />;
}

function RosterCards({ ctx, tabs, byPerson }) {
  const today = todayISO();
  const [year, setYear] = useYear();
  const [month, setMonth] = useLocal('choir-roster-month', Number(today.slice(5, 7)));
  const [editing, setEditing] = useState(null);
  const [openIdRaw, setOpenId] = useLocal('choir-roster-open', '__default__');
  const openId = openIdRaw === '__default__' ? undefined : openIdRaw;
  const [newDate, setNewDate] = useState(today);
  const [newLabel, setNewLabel] = useState('');
  const { rows: sundays } = useRows('sundays');
  const key = `${year}-${String(month).padStart(2, '0')}`;
  const sorted = (sundays || []).filter((s) => s.kind !== 'event' || s.choir_sings !== false).sort((a, b) => a.date.localeCompare(b.date));
  const inMonth = sorted.filter((s) => s.date.startsWith(key));
  const nextOnes = sorted.filter((s) => s.date >= today).slice(0, 12);
  const ids = [...new Set([...inMonth, ...nextOnes].map((s) => s.id))];
  const { rows: parts } = useRows('sunday_parts', { sunday_id: ids.length ? ids : ['__none__'] }, ['sunday_parts', 'sundays']);
  const { rows: swaps } = useRows('swap_requests', { status: 'pending' });
  const { rows: template } = useRows('template_parts');
  const [detail, setDetail] = useState(null);
  const [full, setFull] = useLocal('choir-roster-full', true);
  // If the remembered month has no services in the chosen year, show the first month of that year that has some
  // (the next one coming up if there is one). The year itself only changes when someone picks it.
  const jumped = useRef(null);
  useEffect(() => {
    if (!sundays || jumped.current === year) return;
    jumped.current = year;
    if (inMonth.length) return;
    const inYear = sorted.filter((s) => s.date.startsWith(`${year}-`));
    const pick = inYear.find((s) => s.date >= today) || inYear[0];
    if (pick) setMonth(Number(pick.date.slice(5, 7)));
  }, [sundays, year]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!sundays || !parts || !swaps) return <div className="content muted">Loading…</div>;
  const allPartsOf = (sid) => parts.filter((p) => p.sunday_id === sid).sort((a, b) => a.position - b.position);
  // Each person sees the rows of their own role(s) (choir parts, Moderator, Pastor); "Full roster" shows everything.
  const scope = rosterScope(ctx, full);
  const partsOf = (sid) => allPartsOf(sid).filter(scope.keep);
  const hasMonth = (m) => sorted.some((s) => s.date.startsWith(`${year}-${String(m).padStart(2, '0')}`));
  const myTurns = nextOnes.flatMap((s) => allPartsOf(s.id).filter((p) => isMine(p.singer, ctx.me)).map((p) => ({ s, p }))).slice(0, 1);

  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Who serves when</div><h1>Roster</h1></div>
        <div className="row" style={{ gap: 6 }}>
          {tabs}
          <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
            <button className="btn icon-btn" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>
            <b style={{ fontSize: 16, minWidth: 48, textAlign: 'center' }}>{year}</b>
            <button className="btn icon-btn" aria-label="Next year" onClick={() => setYear(year + 1)}>›</button>
          </span>
        </div>
      </header>
      <nav aria-label="Months" className="monthbar">
        {MONTHS.map((m, i) => {
          const on = month === i + 1;
          return (
            <button key={m} onClick={() => setMonth(i + 1)} aria-pressed={on} className="btn small" style={on ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--on-accent)' } : { color: hasMonth(i + 1) ? 'var(--ink)' : 'var(--faint)' }}>
              <span className="pip" style={{ background: MONTH_COLORS[i], width: 8, height: 8 }} />{m}
            </button>
          );
        })}
      </nav>
      <div className="content" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {ctx.me && (
          <div className="card">
            <b>Your next turn, {ctx.me.name}</b>
            {!myTurns.length && <div className="muted" style={{ fontSize: 14, marginTop: 6 }}>You’re not leading any songs in the coming services.</div>}
            <div className="row" style={{ marginTop: myTurns.length ? 10 : 0 }}>
              {myTurns.map(({ s, p }) => <a key={p.id} href={'#/sunday/' + s.id} className="btn small" style={{ borderColor: p.color, color: p.color }}>{dayLabel(s.date)} · {short(p.name)}</a>)}
            </div>
          </div>
        )}
        {scope.canToggle && (
          <div className="seg" role="group" aria-label="Roster view" style={{ alignSelf: 'flex-start' }}>
            <button className={!full ? 'on' : ''} aria-pressed={!full} onClick={() => setFull(false)}>My part</button>
            <button className={full ? 'on' : ''} aria-pressed={full} onClick={() => setFull(true)}>Full roster</button>
          </div>
        )}
        {!inMonth.length && <div className="card muted">No services planned in this month yet.</div>}

        {!byPerson && (
          <div className="card" style={{ padding: 6, maxWidth: 760 }}>
            {inMonth.map((s) => {
              const ps = partsOf(s.id);
              const filled = ps.filter((p) => (p.singer || '').trim());
              const open = ps.filter((p) => !(p.singer || '').trim());
              const isEditing = editing === s.id;
              const defaultOpen = (inMonth.find((x) => x.date >= today) || inMonth[0])?.id;
              const expanded = (openId === undefined ? defaultOpen : openId) === s.id;
              const mineHere = ps.some((p) => isMine(p.singer, ctx.me));
              const counts = {}; ps.forEach((p) => splitNames(p.singer).forEach((n) => { counts[n] = (counts[n] || 0) + 1; }));
              const twice = Object.entries(counts).filter(([, c]) => c > 1).map(([n]) => ctx.members.find((m) => fold(m.name) === n)?.name || n);
              return (
                <section key={s.id} style={{ borderBottom: '1px solid var(--line2)', opacity: s.date < today ? 0.7 : 1 }}>
                  <button onClick={() => { setOpenId(expanded ? null : s.id); setEditing(null); }} aria-expanded={expanded} className="row" style={{ width: '100%', justifyContent: 'space-between', border: 0, background: expanded ? 'var(--zebra)' : 'transparent', borderRadius: 10, padding: '14px 14px', textAlign: 'left', flexWrap: 'nowrap' }}>
                    <span>
                      <span style={{ fontWeight: 700, fontSize: 16 }}>{dayLabel(s.date)}{s.kind === 'event' && <span style={{ color: 'var(--accent)', fontSize: 14 }}> · ★ {s.title}</span>}</span>
                      {s.subtitle && <span style={{ color: 'var(--accent)', fontSize: 14 }}> · {s.subtitle}</span>}
                    </span>
                    <span className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                      {mineHere && <span className="badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>You</span>}
                      {ctx.can('roster') && !!twice.length && <span className="badge" style={{ background: 'var(--danger-soft)', color: 'var(--danger-ink)' }}>Planned twice</span>}
                      <span className="muted" style={{ fontSize: 13 }}>{filled.length} of {ps.length}</span>
                      {expanded ? <Up width={16} /> : <Down width={16} />}
                    </span>
                  </button>
                  {expanded && (
                  <div style={{ padding: '4px 14px 16px' }}>
                  {ctx.can('roster') && !!twice.length && <div style={{ fontSize: 14, color: 'var(--danger-ink)', background: 'var(--danger-soft)', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>{twice.join(', ')} {twice.length === 1 ? 'is' : 'are'} planned twice in this service.</div>}
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                    <a href={'#/sunday/' + s.id} className="btn ghost small">Go to song list »</a>
                    {ctx.can('parts') && <button className={'btn small' + (isEditing ? ' primary' : '')} onClick={() => setEditing(isEditing ? null : s.id)}>{isEditing ? 'Done' : 'Add or remove parts'}</button>}
                  </div>
                  {isEditing ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {allPartsOf(s.id).map((p, i) => (
                        <div key={p.id} className="row" style={{ gap: 10, fontSize: 14, flexWrap: 'nowrap', padding: '4px 6px', borderRadius: 8, background: i % 2 ? 'var(--zebra)' : 'var(--card)' }}>
                          <span className="roster-part" style={{ width: 120, color: p.color, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}><span className="dot" style={{ background: p.color }} />{short(p.name)}</span>
                          {ctx.can('roster') ? <span style={{ flex: 1, minWidth: 0 }}><NameBox part={p} service={s} dayParts={allPartsOf(s.id)} members={ctx.members} /></span> : <span style={{ flex: 1 }}>{p.singer}</span>}
                          {ctx.can('parts') && !(s.locked_at && isSongPart(p)) && <button type="button" className="tiny" aria-label={'Remove ' + p.name + ' from this day'} title="Remove from this day" onClick={(e) => { e.preventDefault(); if (window.confirm(`Remove “${p.name}” from ${dayLabel(s.date)}? Its songs on this day are removed too.`)) remove('sunday_parts', p.id); }}><X width={16} /></button>}
                        </div>
                      ))}
                      {ctx.can('parts') && !s.locked_at && <AddDayPart sunday={s} parts={allPartsOf(s.id)} template={template || []} />}
                    </div>
                  ) : (
                    <>
                      {(ctx.can('roster') ? ps : filled).map((p, i) => {
                        const mine = isMine(p.singer, ctx.me);
                        const pend = s.date >= today ? swaps.filter((w) => w.part_id === p.id && swapOpen(w, p)) : []; // after the day, unanswered requests expire
                        const canCancel = pend.some((w) => (ctx.me && fold(w.from_name) === fold(ctx.me.name)) || ctx.can('roster'));
                        const actionable = (mine && s.date >= today) || canCancel;
                        const showing = detail === p.id;
                        const pendTo = pend.map((w) => ctx.members.find((m) => m.id === w.to_member_id)?.name || '?');
                        return (
                          <div key={p.id} style={{ borderRadius: 8, background: i % 2 ? 'var(--zebra)' : 'var(--card)' }}>
                            {ctx.can('roster') ? (
                              <div className="name-line">
                                <span className="roster-part" style={{ color: p.color }}><span className="dot" style={{ background: p.color }} />{short(p.name)}</span>
                                <span className="name-line-box">
                                  <NameBox part={p} service={s} dayParts={allPartsOf(s.id)} members={ctx.members} className={mine ? 'mine' : ''} />
                                  {!!pend.length && <span style={{ color: 'var(--danger)', fontSize: 13, fontWeight: 600 }}>→ {pendTo.join(', ')} <span style={{ fontSize: 12, fontWeight: 500 }}>(pending)</span></span>}
                                </span>
                                {actionable && <button className="btn ghost small" aria-expanded={showing} onClick={() => setDetail(showing ? null : p.id)}>{pend.length ? 'See' : 'Swap'}{showing ? <Up width={14} /> : <Down width={14} />}</button>}
                              </div>
                            ) : (
                            <button onClick={() => actionable && setDetail(showing ? null : p.id)} aria-expanded={actionable ? showing : undefined}
                              style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, border: 0, background: 'transparent', padding: '8px 8px', fontSize: 15, textAlign: 'left', cursor: actionable ? 'pointer' : 'default' }}>
                              <span className="roster-part" style={{ display: 'flex', alignItems: 'center', gap: 8, color: p.color, fontWeight: 600 }}><span className="dot" style={{ background: p.color }} />{short(p.name)}</span>
                              <span style={{ textAlign: 'right', display: 'flex', alignItems: 'center', gap: 6 }}>
                                {pend.length
                                  ? <span style={{ color: 'var(--danger)', fontWeight: 600 }}>{p.singer} → {pendTo.join(', ')} <span style={{ fontSize: 12, fontWeight: 500 }}>(pending)</span></span>
                                  : <span style={{ fontWeight: mine ? 700 : 500 }}>{p.singer}</span>}
                                {mine && !pend.length && <span className="badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>You</span>}
                                {actionable && (showing ? <Up width={14} /> : <Down width={14} />)}
                              </span>
                            </button>
                            )}
                            {showing && (
                              <div style={{ padding: '0 8px 10px' }}>
                                {pend.map((w, j) => (
                                  <div key={w.id} className="row" style={{ justifyContent: 'space-between', fontSize: 13, color: 'var(--danger)' }}>
                                    <span>Waiting for {pendTo[j]} to accept.</span>
                                    {canCancel && <button className="btn ghost small danger" onClick={() => remove('swap_requests', w.id)}>Cancel request</button>}
                                  </div>
                                ))}
                                {mine && !pend.length && s.date >= today && (
                                  <div className="row">
                                    <select className="input" style={{ flex: 1, minHeight: 38, fontSize: 14 }} defaultValue="" aria-label="Ask someone to take over" onChange={async (e) => { if (!e.target.value) return; await insert('swap_requests', { part_id: p.id, from_name: ctx.me.name, to_member_id: e.target.value, status: 'pending' }); setDetail(null); }}>
                                      <option value="">Ask someone to take over…</option>
                                      {(!isSongPart(p) ? activeMembers(ctx.members) : singers(ctx.members)).filter((m) => m.id !== ctx.me.id).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                                    </select>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {!filled.length && !ctx.can('roster') && <div className="muted" style={{ fontSize: 14, padding: '4px 8px' }}>Nobody planned yet</div>}
                      {!!open.length && !!filled.length && !ctx.can('roster') && <div style={{ fontSize: 13, color: 'var(--faint)', padding: '8px 8px 0', borderTop: '1px solid var(--line2)', marginTop: 6 }}>Still open: {open.map((p) => short(p.name)).join(', ')}</div>}
                    </>
                  )}
                  </div>
                  )}
                </section>
              );
            })}
          </div>
        )}

        {byPerson && <ByPerson ctx={ctx} services={inMonth} partsOf={partsOf} swaps={swaps} />}

        {ctx.can('services') && !byPerson && (
          <div className="card row">
            <b style={{ fontSize: 14 }}>Add a service day</b>
            <input type="date" className="input" style={{ width: 180 }} value={newDate} onChange={(e) => setNewDate(e.target.value)} aria-label="Date" />
            <input className="input" style={{ width: 220 }} placeholder="Name, e.g. Good Friday" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} aria-label="Name of the service" />
            <button className="btn primary small" onClick={async () => { await createService(newDate, newLabel); setNewLabel(''); setYear(Number(newDate.slice(0, 4))); setMonth(Number(newDate.slice(5, 7))); }}><Plus width={16} />Add</button>
          </div>
        )}
      </div>
    </>
  );
}

// Add a part to one day only, e.g. Thanksgiving praise on a Sunday that is not the first of the month.
// Parts from the usual order keep their usual place; a new name goes at the end.
function AddDayPart({ sunday, parts, template }) {
  const [pick, setPick] = useState('');
  const [name, setName] = useState('');
  const have = new Set(parts.map((p) => fold(p.name)));
  const missing = [...template].sort((a, b) => a.position - b.position).filter((t) => !have.has(fold(t.name)));
  const add = async () => {
    if (pick === '__new__') {
      const n = name.trim();
      if (!n) return;
      await insert('sunday_parts', { sunday_id: sunday.id, name: n, color: '#6B2E6B', position: (parts.at(-1)?.position || 0) + 1, singer: '', band_key: '', notes: '' });
    } else {
      const t = template.find((x) => x.id === pick);
      if (!t) return;
      await insert('sunday_parts', partFromTemplate(t, sunday.id));
    }
    setPick(''); setName('');
  };
  return (
    <div className="row" style={{ gap: 8, marginTop: 8, paddingTop: 10, borderTop: '1px solid var(--line2)' }}>
      <b style={{ fontSize: 14 }}>Add to this day</b>
      <select className="input" style={{ flex: 1, minWidth: 180, minHeight: 38, fontSize: 14 }} value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Part to add">
        <option value="">Choose…</option>
        {missing.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        <option value="__new__">Something else (type a name)…</option>
      </select>
      {pick === '__new__' && <input className="input" style={{ flex: 1, minWidth: 160, minHeight: 38, fontSize: 14 }} placeholder="e.g. Children's song" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} aria-label="Name of the new part" autoFocus />}
      <button className="btn primary small" disabled={!pick || (pick === '__new__' && !name.trim())} onClick={add}><Plus width={16} />Add</button>
    </div>
  );
}

// Ask someone to take over one of your turns (or see / cancel a request already sent).
function SwapBox({ ctx, p, pend, onDone }) {
  const pendTo = pend.map((w) => ctx.members.find((m) => m.id === w.to_member_id)?.name || '?');
  const canCancel = pend.some((w) => (ctx.me && fold(w.from_name) === fold(ctx.me.name)) || ctx.can('roster'));
  return (
    <div style={{ padding: '4px 8px 10px' }}>
      {pend.map((w, j) => (
        <div key={w.id} className="row" style={{ justifyContent: 'space-between', fontSize: 13, color: 'var(--danger)' }}>
          <span>Waiting for {pendTo[j]} to accept.</span>
          {canCancel && <button className="btn ghost small danger" onClick={() => remove('swap_requests', w.id)}>Cancel request</button>}
        </div>
      ))}
      {!pend.length && (
        <select className="input" style={{ width: '100%', minHeight: 38, fontSize: 14 }} defaultValue="" aria-label="Ask someone to take over" onChange={async (e) => { if (!e.target.value) return; await insert('swap_requests', { part_id: p.id, from_name: ctx.me.name, to_member_id: e.target.value, status: 'pending' }); onDone(); }}>
          <option value="">Ask someone to take over…</option>
          {(!isSongPart(p) ? activeMembers(ctx.members) : singers(ctx.members)).filter((m) => m.id !== ctx.me.id).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      )}
    </div>
  );
}

function ByPerson({ ctx, services, partsOf, swaps }) {
  const today = todayISO();
  const [open, setOpen] = useState(null);
  const turns = (name) => services.flatMap((s) => partsOf(s.id).filter((p) => splitNames(p.singer).includes(fold(name))).map((p) => ({ s, p })));
  const active = activeMembers(ctx.members).filter((m) => !NON_SINGING_SET.has(m.section) || turns(m.name).length);
  // Your own schedule first, then everyone else.
  const withTurns = active.map((m) => ({ m, t: turns(m.name) })).sort((a, b) => (b.m.id === ctx.me?.id) - (a.m.id === ctx.me?.id) || b.t.length - a.t.length);
  const free = withTurns.filter((x) => !x.t.length);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
        {withTurns.filter((x) => x.t.length).map(({ m, t }) => (
          <section key={m.id} className="card" style={ctx.me?.id === m.id ? { borderColor: 'var(--accent-line)', background: 'var(--accent-soft)' } : null}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <b>{m.name}</b><span className="muted" style={{ fontSize: 13 }}>{t.length} {t.length === 1 ? 'time' : 'times'}</span>
            </div>
            {t.map(({ s, p }, i) => {
              const pend = s.date >= today ? (swaps || []).filter((w) => w.part_id === p.id && swapOpen(w, p)) : [];
              const mine = ctx.me?.id === m.id && s.date >= today;
              const canSee = mine || (pend.length > 0 && ctx.can('roster'));
              const showing = open === p.id;
              return (
                <div key={p.id} style={{ borderRadius: 6, background: i % 2 ? 'var(--zebra)' : 'var(--card)' }}>
                  <div className="row" style={{ justifyContent: 'space-between', padding: '6px 8px', fontSize: 14, flexWrap: 'nowrap' }}>
                    <a href={'#/sunday/' + s.id} style={{ textDecoration: 'none', color: 'var(--ink)' }}>{dayLabel(s.date)}</a>
                    <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <span className="roster-part" style={{ color: p.color, fontWeight: 600 }}>{short(p.name)}</span>
                      {pend.length > 0 && <span style={{ color: 'var(--danger)', fontSize: 12, fontWeight: 600 }}>(pending)</span>}
                      {canSee && <button className="btn ghost small" aria-expanded={showing} onClick={() => setOpen(showing ? null : p.id)}>{pend.length ? 'See' : 'Swap'}{showing ? <Up width={14} /> : <Down width={14} />}</button>}
                    </span>
                  </div>
                  {showing && <SwapBox ctx={ctx} p={p} pend={pend} onDone={() => setOpen(null)} />}
                </div>
              );
            })}
          </section>
        ))}
      </div>
      {!!free.length && <div className="card" style={{ fontSize: 14 }}><b>Not leading this month: </b><span className="muted">{free.map((x) => x.m.name).join(', ')}</span></div>}
      {!active.length && <div className="card muted">Add members under Admin › Members to see this view.</div>}
    </div>
  );
}

const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Everything one person sings in the chosen year, in a box per month.
// One entry per day; a day with two jobs (e.g. Opening songs and Moderator) shows both together, marked.
function groupByDay(turns) {
  const out = [];
  turns.forEach(({ s, p }) => { const last = out[out.length - 1]; if (last && last.s.id === s.id) last.ps.push(p); else out.push({ s, ps: [p] }); });
  return out;
}

function MyRoster({ ctx, tabs, start }) {
  const today = todayISO();
  const [year, setYear] = useYear();
  const [who, setWho] = useState(start || ctx.me?.id || '');
  const person = ctx.members.find((m) => m.id === who);
  const { rows: sundays } = useRows('sundays');
  const inYear = (sundays || []).filter((s) => s.date.startsWith(`${year}-`) && (s.kind !== 'event' || s.choir_sings !== false)).sort((a, b) => a.date.localeCompare(b.date));
  const ids = inYear.map((s) => s.id);
  const { rows: parts } = useRows('sunday_parts', { sunday_id: ids.length ? ids : ['__none__'] }, ['sunday_parts', 'sundays']);
  const { rows: swaps } = useRows('swap_requests', { status: 'pending' });
  const [detail, setDetail] = useState(null);
  const header = (
    <header className="topbar">
      <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>{person ? `When ${person.id === ctx.me?.id ? 'you are' : person.name + ' is'} planned (songs, moderating, preaching, media)` : 'Who serves when'}</div><h1>Roster</h1></div>
      <div className="row" style={{ gap: 6 }}>
        {tabs}
        <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <button className="btn icon-btn" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>
          <b style={{ fontSize: 16, minWidth: 48, textAlign: 'center' }}>{year}</b>
          <button className="btn icon-btn" aria-label="Next year" onClick={() => setYear(year + 1)}>›</button>
        </span>
      </div>
    </header>
  );
  if (!sundays || !parts || !swaps) return <>{header}<div className="content muted">Loading…</div></>;
  const turns = person ? inYear.flatMap((s) => parts.filter((p) => p.sunday_id === s.id && isMine(p.singer, person)).sort((a, b) => a.position - b.position).map((p) => ({ s, p }))) : [];
  const byMonth = FULL_MONTHS.map((name, i) => ({ name, i, t: turns.filter(({ s }) => Number(s.date.slice(5, 7)) === i + 1) })).filter((g) => g.t.length);
  const next = turns.find(({ s }) => s.date >= today);
  return (
    <>
      {header}
      <div className="content" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {(!ctx.me || ctx.can('roster') || (start && start !== ctx.me.id)) && (
          <label className="card row" style={{ fontSize: 14 }}>
            <b>Show the roster of</b>
            <select className="input" style={{ width: 220 }} value={who} onChange={(e) => setWho(e.target.value)} aria-label="Person">
              <option value="">Choose a person…</option>
              {activeMembers(ctx.members).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        )}
        {person && (
          <div className="card" style={{ fontSize: 15 }}>
            <b>{person.name}</b>: {turns.length} {turns.length === 1 ? 'time' : 'times'} in {year}
            {next && <span className="muted"> · next: {dayLabel(next.s.date)}, {short(next.p.name)}</span>}
          </div>
        )}
        {person && !turns.length && <div className="card muted">{person.id === ctx.me?.id ? 'You are' : person.name + ' is'} not planned to lead songs or moderate in {year}.</div>}
        {turns.some((t) => t.s.kind === 'event') && <div className="muted" style={{ fontSize: 13 }}><span className="event-star">★</span> = special event (tap the date to see it)</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
          {byMonth.map((g) => (
            <section key={g.name} className="card" style={{ position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'relative' }}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <b style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span className="pip" style={{ background: MONTH_COLORS[g.i], width: 10, height: 10 }} />{g.name}</b>
                <span className="muted" style={{ fontSize: 13 }}>{groupByDay(g.t).length} {groupByDay(g.t).length === 1 ? 'Sunday' : 'Sundays'}</span>
              </div>
              {groupByDay(g.t).map(({ s, ps }, i) => (
                <div key={s.id} className={'my-day' + (ps.length > 1 ? ' two' : '')} style={{ borderRadius: 6, background: i % 2 ? 'var(--zebra)' : 'transparent', opacity: s.date < today ? 0.6 : 1 }}>
                  <div className="my-day-date">
                    <a href={'#/sunday/' + s.id} style={{ textDecoration: 'none', color: 'var(--ink)' }}>{dayLabel(s.date)}{s.kind === 'event' && <span className="event-star" title={s.title} aria-label={'Special event: ' + s.title}> ★</span>}</a>
                    {ps.length > 1 && <span className="badge two-jobs" title="More than one job on this day">{ps.length} jobs</span>}
                  </div>
                  <div className="my-day-jobs">
              {ps.map((p) => {
                const mine = isMine(p.singer, ctx.me);
                const pend = s.date >= today ? swaps.filter((w) => w.part_id === p.id && swapOpen(w, p)) : [];
                const canCancel = pend.some((w) => (ctx.me && fold(w.from_name) === fold(ctx.me.name)) || ctx.can('roster'));
                const actionable = (mine && s.date >= today) || canCancel;
                const showing = detail === p.id;
                const pendTo = pend.map((w) => ctx.members.find((m) => m.id === w.to_member_id)?.name || '?');
                return (
                  <div key={p.id} className="my-job">
                    <div className="row my-job-line" style={{ cursor: actionable ? 'pointer' : 'default' }} onClick={() => actionable && setDetail(showing ? null : p.id)} role={actionable ? 'button' : undefined} aria-expanded={actionable ? showing : undefined}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                        {pend.length ? <span style={{ color: 'var(--danger)', fontWeight: 600 }}>{short(p.name)} → {pendTo.join(', ')} <span style={{ fontSize: 12, fontWeight: 500 }}>(pending)</span></span> : <span className="roster-part" style={{ color: p.color, fontWeight: 600 }}>{short(p.name)}</span>}
                        {actionable && (showing ? <Up width={14} /> : <Down width={14} />)}
                      </span>
                    </div>
                    {showing && (
                      <div style={{ padding: '0 8px 10px' }}>
                        {pend.map((w, j) => (
                          <div key={w.id} className="row" style={{ justifyContent: 'space-between', fontSize: 13, color: 'var(--danger)' }}>
                            <span>Waiting for {pendTo[j]} to accept.</span>
                            {canCancel && <button className="btn ghost small danger" onClick={() => remove('swap_requests', w.id)}>Cancel request</button>}
                          </div>
                        ))}
                        {mine && !pend.length && s.date >= today && (
                          <select className="input" style={{ width: '100%', minHeight: 38, fontSize: 14 }} defaultValue="" aria-label="Ask someone to take over" onChange={async (e) => { if (!e.target.value) return; await insert('swap_requests', { part_id: p.id, from_name: ctx.me.name, to_member_id: e.target.value, status: 'pending' }); setDetail(null); }}>
                            <option value="">Ask someone to take over…</option>
                            {(!isSongPart(p) ? activeMembers(ctx.members) : singers(ctx.members)).filter((m) => m.id !== ctx.me.id).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                          </select>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
                  </div>
                </div>
              ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
