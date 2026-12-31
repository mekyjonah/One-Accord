import { noAutoDot } from '../lib/noAutoDot.js';
import { useState, useEffect } from 'react';
import { useRows, go, useYear } from '../lib/useData.js';
import SongImport from '../components/SongImport.jsx';
import AdminStorage from './AdminStorage.jsx';
import { insert, update, remove, select, changeOwnPassword, changeMembersPassword, DEMO, rpc, restoreBackup, BACKUP_TABLES } from '../lib/db.js';
import { PERMS, isStaffPerm, ROLE_NAMES, ALL_ROLES, rolesOf } from '../lib/perms.js';
import { longLabel, nextSundayISO, addDays, todayISO } from '../lib/dates.js';
import { splitImport, fold, firstTwoLines } from '../lib/sheet.js';
import { Plus, Up, Down } from '../components/Icons.jsx';
import { useTimersOn, setTimersOn } from '../lib/programme.js';
import { t } from '../lib/i18n.js';
import { makeZip, saveBlob } from '../lib/songfiles.js';
import { useAlerts, isMine } from '../lib/alerts.js';
import { dayLabel } from '../lib/dates.js';
import Report from './Report.jsx';
import AdminNotify from './AdminNotify.jsx';

const TABS = [['alerts', 'Attention', 'roster'], ['sundays', 'Services', 'services'], ['members', 'Members', 'members'], ['leaders', 'Leaders', 'admin'], ['report', 'Faithfulness', 'report'], ['template', 'Service parts', 'admin'], ['pending', 'New songs', 'songs'], ['import', 'Import songs', 'songs'], ['notify', 'Notifications', 'admin'], ['storage', 'Free space', 'admin'], ['settings', 'Name & passwords', 'admin'], ['backup', 'Backup', 'admin']];

export default function Admin({ ctx, tab: wanted }) {
  const tabs = TABS.filter(([, , need]) => (need === 'admin' ? ctx.admin : ctx.can(need)));
  const tab = tabs.some((t) => t[0] === wanted) ? wanted : tabs[0]?.[0];
  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>{ctx.admin ? 'Only you can see this' : `Leader: ${ctx.me?.name}`}</div><h1>{ctx.admin ? 'Admin' : 'Leader tools'}</h1></div>
        <div className="seg" role="tablist">{tabs.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => go('admin/' + id)}>{name}</button>)}</div>
      </header>
      <div className="content">
        {tab === 'alerts' && <Alerts ctx={ctx} />}
        {tab === 'sundays' && <Sundays admin={ctx.admin} />}
        {tab === 'members' && <Members ctx={ctx} />}
        {tab === 'leaders' && <Leaders />}
        {tab === 'report' && <Report ctx={ctx} />}
        {tab === 'template' && <Template />}
        {tab === 'pending' && <Pending />}
        {tab === 'import' && <Import ctx={ctx} />}
        {tab === 'storage' && <AdminStorage ctx={ctx} />}
        {tab === 'notify' && <AdminNotify ctx={ctx} />}
        {tab === 'settings' && <Settings ctx={ctx} />}
        {tab === 'backup' && <Backup />}
      </div>
    </>
  );
}

import { createService } from '../lib/sundays.js';

// One start time for all services; a single day can still have its own.
function UsualTime() {
  const { rows } = useRows('settings');
  const cur = rows?.find((r) => r.id === 'service_time');
  const [msg, setMsg] = useState('');
  if (!rows) return null;
  const save = async (value) => {
    try { if (cur) await update('settings', 'service_time', { value }); else await insert('settings', { id: 'service_time', value }); setMsg('Saved.'); }
    catch (e) { setMsg(e.message); }
  };
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <b>When do your services start?</b>
      <div className="muted" style={{ fontSize: 14 }}>Used for the countdown on Home and the service plan. Without it the app uses 10:00. A day that starts at another time can have its own time in the list below.</div>
      <div className="row"><input key={cur?.value} type="time" className="input" style={{ width: 140 }} defaultValue={cur?.value || ''} onBlur={(e) => e.target.value !== (cur?.value || '') && save(e.target.value)} aria-label="Usual start time" />{msg && <span role="status">{msg}</span>}</div>
    </div>
  );
}

function Sundays({ admin }) {
  const { rows: sundays } = useRows('sundays');
  const { rows: template } = useRows('template_parts');
  const [date, setDate] = useState(nextSundayISO());
  const [label, setLabel] = useState('');
  const [msg, setMsg] = useState('');
  const thisYear = Number(todayISO().slice(0, 4));
  const [newYear, setNewYear] = useState(thisYear + 1);
  const [showYear, setShowYear] = useYear();
  if (!sundays || !template) return <p className="muted">Loading…</p>;
  const have = new Set(sundays.map((s) => s.date));
  const add = async (d) => { if (sundays.some((s) => s.date === d && s.kind !== 'event')) { setMsg('There is already a service on this day.'); return; } await createService(d, label); setLabel(''); setMsg('Added ' + longLabel(d) + '.'); };
  const addFour = async () => {
    // The next 4 Sundays from today that have no service yet (an event on a weekday must not shift them)
    let d = nextSundayISO(); let n = 0;
    while (n < 4) { if (!have.has(d)) { await createService(d); n += 1; } d = addDays(d, 7); }
    setMsg('Added the next 4 Sundays.');
  };
  const addYear = async () => {
    let d = nextSundayISO(newYear + '-01-01'); let n = 0;
    while (d.startsWith(String(newYear))) { if (!have.has(d)) { await createService(d); n++; } d = addDays(d, 7); }
    setMsg(n ? `Added ${n} Sundays for ${newYear}. Songs, members, leaders and service parts carry over.` : `All Sundays of ${newYear} already exist.`);
    setShowYear(newYear);
  };
  const years = [...new Set(sundays.map((s) => Number(s.date.slice(0, 4))))].sort((a, b) => b - a);
  const sorted = [...sundays].filter((s) => s.date.startsWith(String(showYear))).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 720 }}>
      {admin && <UsualTime />}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <b>Add a service day</b>
        <div className="muted" style={{ fontSize: 14 }}>Any day works, not only Sundays (e.g. Good Friday or a wedding). New days get the service parts from the “Service parts” tab.</div>
        <div className="row">
          <input type="date" className="input" style={{ width: 200 }} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
          <input className="input" style={{ width: 220 }} placeholder="Name, e.g. Good Friday" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Name of the service" />
          <button className="btn primary" onClick={() => add(date)}><Plus width={16} />Add this day</button>
          <button className="btn" onClick={addFour}>Add the next 4 Sundays</button>
        </div>
        {msg && <div className="muted" role="status">{msg}</div>}
      </div>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <b>Start a new year</b>
        <div className="muted" style={{ fontSize: 14 }}>Creates every Sunday of the year in one go, with the service parts from the “Service parts” tab. Nothing from earlier years is deleted: old services stay as an archive (use the year arrows in the menu). Songs, members, leaders and rights carry over.</div>
        <div className="row">
          <select className="input" style={{ width: 120 }} value={newYear} onChange={(e) => setNewYear(Number(e.target.value))} aria-label="Year">
            {[thisYear, thisYear + 1, thisYear + 2].map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <button className="btn primary" onClick={addYear}><Plus width={16} />Add all Sundays of {newYear}</button>
        </div>
      </div>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b>All service days</b>
          <div className="row">
            {[...new Set([...years, showYear])].sort((a, b) => b - a).map((y) => <button key={y} className={'btn small' + (y === showYear ? ' primary' : '')} onClick={() => setShowYear(y)}>{y}</button>)}
          </div>
        </div>
        {!sorted.length && <p className="muted">No services in {showYear} yet.</p>}
        {sorted.map((s) => (
          <div key={s.id} className="row" style={{ justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--line2)' }}>
            <a href={'#/sunday/' + s.id} style={{ fontWeight: 600, textDecoration: 'none' }}>{longLabel(s.date)}{s.kind === 'event' && <span style={{ color: 'var(--accent)' }}> · ★ {s.title || 'Event'}</span>}</a>
            <div className="row">
              <input type="time" className="input" style={{ width: 110, minHeight: 36 }} key={s.time} defaultValue={s.time} onBlur={(e) => e.target.value !== (s.time || '') && update('sundays', s.id, { time: e.target.value })} aria-label="Start time of this day" />
              <input className="input" style={{ width: 200, minHeight: 36 }} placeholder="Note, e.g. Carol service" defaultValue={s.subtitle} onBlur={(e) => e.target.value !== s.subtitle && update('sundays', s.id, { subtitle: e.target.value })} aria-label="Note for this Sunday" />
              <button className="btn small danger" onClick={() => window.confirm(`Delete ${longLabel(s.date)} and its song lists?`) && remove('sundays', s.id)}>Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Leaders() {
  const { rows } = useRows('members');
  if (!rows) return <p className="muted">Loading…</p>;
  const list = rows.filter((m) => m.active !== false).sort((a, b) => (b.permissions?.length || 0) - (a.permissions?.length || 0) || a.name.localeCompare(b.name));
  const toggle = (m, p) => { const cur = m.permissions || []; update('members', m.id, { permissions: cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p] }); };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 860 }}>
      <div className="card" style={{ fontSize: 14 }}>
        <b>Leaders help you run the choir.</b> Tick the rights you want to give someone. They get them as soon as they’re signed in with their personal code. Only you can give or take away rights, and only you can change the service parts and passwords.
      </div>
      {list.map((m) => {
        const has = m.permissions || [];
        return (
          <section key={m.id} className="card" style={has.length ? { borderColor: 'var(--accent-line)' } : null}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
              <b style={{ fontSize: 16 }}>{m.name}{has.some(isStaffPerm) ? <span className="badge" style={{ marginLeft: 8, background: 'var(--accent-soft)', color: 'var(--accent)' }}>Leader</span> : has.includes('moderate') ? <span className="badge" style={{ marginLeft: 8 }}>Moderator</span> : null}</b>
              <span className="muted" style={{ fontSize: 13 }}>{m.section}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 6 }}>
              {PERMS.map(([id, label]) => (
                <label key={id} className="row" style={{ gap: 8, fontSize: 14, flexWrap: 'nowrap' }}>
                  <input type="checkbox" checked={has.includes(id)} onChange={() => toggle(m, id)} style={{ width: 20, height: 20, flexShrink: 0 }} />{label}
                </label>
              ))}
            </div>
          </section>
        );
      })}
      {!list.length && <div className="card muted">Add members first under Members.</div>}
    </div>
  );
}

function Alerts({ ctx }) {
  const a = useAlerts(ctx);
  if (!a) return <p className="muted">Loading…</p>;
  const none = !a.doubles.length && !a.notComing.length && !a.pending;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 760 }}>
      {none && <div className="card">All good. Nobody is planned twice and everyone scheduled is coming (next 6 weeks).</div>}
      {!!a.doubles.length && (
        <div className="card">
          <b>Planned twice in one service</b>
          {a.doubles.map((d, i) => (
            <a key={i} href={'#/sunday/' + d.service.id} className="row" style={{ justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--line2)', textDecoration: 'none', color: 'var(--ink)' }}>
              <span><b>{d.name}</b> · {dayLabel(d.service.date)}</span><span className="muted">{d.parts.map((p) => p.name).join(' + ')}</span>
            </a>
          ))}
        </div>
      )}
      {!!a.notComing.length && (
        <div className="card">
          <b>Scheduled but not coming</b>
          {a.notComing.map((n, i) => (
            <div key={i} style={{ padding: '10px 0', borderBottom: '1px solid var(--line2)' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}><span><b>{n.member.name}</b> · {dayLabel(n.service.date)} · {n.part.name}</span><a className="btn small" href="#/roster">Change roster</a></div>
              {n.note && <div className="muted" style={{ fontSize: 13 }}>{n.note}</div>}
            </div>
          ))}
        </div>
      )}
      {!!a.pending && <div className="card row" style={{ justifyContent: 'space-between' }}><span><b>{a.pending}</b> new {a.pending === 1 ? 'song is' : 'songs are'} waiting for words</span><a className="btn small" href="#/admin/pending">Open</a></div>}
    </div>
  );
}

const SAME_NAME = 'Someone with this name is already a member. Please add a second name or letter, so the app can tell them apart.';
const SECTIONS = ['Soprano', 'Alto', 'Tenor', 'Bass', 'Band', 'Media', 'Not singing', ''];
// Renaming someone also renames them in the roster (old services too, the faithfulness report reads those), so nothing gets lost.
async function renameMember(m, newName, canRoster) {
  await update('members', m.id, { name: newName });
  if (!canRoster) return;
  const esc = m.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const p of await select('sunday_parts')) {
    if (!p.singer) continue;
    const next = p.singer.replace(new RegExp('(^|[,&/]\\s*|\\band\\s+)' + esc + '(?=\\s*([,&/]|\\band\\b|$))', 'gi'), (all, pre) => pre + newName);
    if (next !== p.singer) await update('sunday_parts', p.id, { singer: next });
  }
  for (const w of await select('swap_requests', { status: 'pending' })) if (fold(w.from_name) === fold(m.name)) await update('swap_requests', w.id, { from_name: newName });
}

// How often someone is still planned from today on. Taking them out of the list doesn't take them out of the roster.
async function comingTurns(m) {
  const today = todayISO();
  const coming = new Set((await select('sundays')).filter((s) => s.date >= today).map((s) => s.id));
  return (await select('sunday_parts')).filter((p) => coming.has(p.sunday_id) && isMine(p.singer, m)).length;
}

function Members({ ctx }) {
  const { rows } = useRows('members');
  const [codes, setCodes] = useState({});
  const [out, setOut] = useState({});
  const signOutPhones = async (m) => {
    if (!window.confirm(`Sign ${m.name} out on every phone? They will need a new sign-in code.`)) return;
    try { await rpc('sign_out_member', { p_member: m.id }); setOut({ ...out, [m.id]: 'Signed out everywhere' }); } catch (e) { setOut({ ...out, [m.id]: 'Error: ' + e.message }); }
  };
  const makeCode = async (m) => { try { const c = await rpc('generate_member_code', { p_member: m.id }); setCodes({ ...codes, [m.id]: c }); } catch (e) { setCodes({ ...codes, [m.id]: 'Error: ' + e.message }); } };
  const [name, setName] = useState('');
  const [section, setSection] = useState('Soprano');
  const [openId, setOpenId] = useState(null);
  if (!rows) return <p className="muted">Loading…</p>;
  const list = [...rows].sort((a, b) => (a.section || 'z').localeCompare(b.section || 'z') || a.name.localeCompare(b.name));
  const taken = (n, but) => rows.some((m) => m.id !== but && fold(m.name) === fold(n));
  const rename = (m, el) => {
    const n = el.value.trim();
    if (!n || n === m.name) return;
    if (taken(n, m.id)) { window.alert(t(SAME_NAME)); el.value = m.name; return; }
    renameMember(m, n, ctx.can('roster'));
  };
  const leave = async (m, question) => {
    const n = await comingTurns(m);
    return window.confirm(t(question) + (n ? '\n\n' + t('Still planned in the roster on coming days, please replace them there:') + ' ' + n : ''));
  };
  const add = async (e) => { e.preventDefault(); if (!name.trim()) return; if (taken(name)) { window.alert(t(SAME_NAME)); return; } await insert('members', { name: name.trim(), section, active: true }); setName(''); };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 720 }}>
      <form className="card row" onSubmit={add}>
        <input className="input" style={{ flex: 2, minWidth: 180 }} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
        <select className="input" style={{ flex: 1, minWidth: 120 }} value={section} onChange={(e) => setSection(e.target.value)} aria-label="Section">{SECTIONS.map((x) => <option key={x} value={x}>{x || 'No section'}</option>)}</select>
        <button className="btn primary"><Plus width={16} />Add member</button>
      </form>
      <div className="card">
        <b>{list.length} members</b>
        <div className="muted" style={{ fontSize: 14, margin: '4px 0 8px' }}>To sign in, a member needs a personal code: tap “New sign-in code” and give it to them in person or by private message. It works once and for 7 days. They need a new one for a new phone or after signing out. Lost phone or someone left? Tap “Sign out phones”, or “Not active”: that person can no longer do anything. Members set to Band, Media or “Not singing” don’t appear in the lead singer lists. Tap a name to see its options. Roles (Choir, Media, Band, Moderator) decide which views a person sees: only you and leaders with the members right can give them, and nobody gets a role automatically.</div>
      </div>
      {list.map((m) => {
        const roles = rolesOf(m);
        const isOpen = openId === m.id;
        return (
          <section key={m.id} className={'member-box' + (isOpen ? ' open' : '')} style={{ opacity: m.active === false ? 0.55 : 1 }}>
            <button type="button" className="member-head" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : m.id)}>
              <span className="member-name" data-no-translate>{m.name}</span>
              <span className="member-sub">
                {m.section && <span>{m.section}</span>}
                {roles.length ? roles.map((r) => <span key={r} className="chip on small">{ROLE_NAMES[r]}</span>) : <span className="chip warn small">No role yet</span>}
                {m.active === false && <span className="badge">Not active</span>}
              </span>
              <span className="member-caret">{isOpen ? <Up width={16} /> : <Down width={16} />}</span>
            </button>
            {isOpen && (
              <div className="member-body">
                <label className="field"><span>Name</span>
                  <input className="input" defaultValue={m.name} key={m.name} aria-label="Name" onBlur={(e) => rename(m, e.target)} />
                </label>
                <label className="field"><span>Section</span>
                  <select className="input" value={m.section} onChange={(e) => update('members', m.id, { section: e.target.value })} aria-label="Section">{SECTIONS.map((x) => <option key={x} value={x}>{x || 'No section'}</option>)}</select>
                </label>
                <div className="field"><span>Roles</span>
                  <span className="role-chips" role="group" aria-label={`Roles of ${m.name}`}>
                    {ALL_ROLES.map((r) => {
                      const has = roles.includes(r);
                      const toggle = () => { const next = has ? roles.filter((x) => x !== r) : [...roles, r]; update('members', m.id, { roles: ALL_ROLES.filter((x) => next.includes(x)) }); };
                      return <button key={r} type="button" className={'chip' + (has ? ' on' : '')} aria-pressed={has} onClick={toggle}>{has ? '✓ ' : ''}{ROLE_NAMES[r]}</button>;
                    })}
                  </span>
                </div>
                <label className="row toggle-row" style={{ fontSize: 14 }}><input type="checkbox" checked={!!m.reliable} onChange={(e) => update('members', m.id, { reliable: e.target.checked })} />Always there</label>
                <div className="row" style={{ gap: 8 }}>
                  {codes[m.id]
                    ? <span style={{ fontSize: 13, background: 'var(--accent-soft)', color: 'var(--accent)', borderRadius: 8, padding: '6px 10px' }}>Code for {m.name}: <b style={{ fontSize: 16, letterSpacing: '0.15em' }}>{codes[m.id]}</b></span>
                    : <button className="btn small" onClick={() => makeCode(m)}>New sign-in code</button>}
                  {out[m.id] ? <span className="muted" style={{ fontSize: 13 }}>{out[m.id]}</span> : <button className="btn small" title="Lost phone? Sign this person out everywhere" onClick={() => signOutPhones(m)}>Sign out phones</button>}
                  <button className="btn small" onClick={async () => { if (m.active === false || await leave(m, 'Set this person to “Not active”? They can no longer open the app.')) update('members', m.id, { active: m.active === false }); }}>{m.active === false ? 'Back in choir' : 'Not active'}</button>
                  <button className="btn small danger" onClick={async () => { if (await leave(m, 'Remove this person and their attendance answers?')) remove('members', m.id); }}>Remove</button>
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Template() {
  const { rows } = useRows('template_parts');
  if (!rows) return <p className="muted">Loading…</p>;
  const parts = [...rows].sort((a, b) => a.position - b.position);
  const swap = async (a, b) => { await update('template_parts', a.id, { position: b.position }); await update('template_parts', b.id, { position: a.position }); };
  return (
    <div className="card" style={{ maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <b>Service parts for new Sundays</b>
      <div className="muted" style={{ fontSize: 14 }}>Changes here are used for Sundays you add from now on. To change one existing Sunday, open it and use “Change the parts (boxes) of this day” at the bottom.</div>
      {parts.map((p, i) => (
        <div key={p.id} className="row">
          <input type="color" aria-label="Colour" value={p.color} onChange={(e) => update('template_parts', p.id, { color: e.target.value })} style={{ width: 44, height: 44, border: 0, background: 'none' }} />
          <input className="input" style={{ flex: 1, minWidth: 180 }} defaultValue={p.name} key={p.name} aria-label="Part name" onBlur={(e) => e.target.value && e.target.value !== p.name && update('template_parts', p.id, { name: e.target.value })} />
          <button className="btn small" disabled={i === 0} onClick={() => swap(p, parts[i - 1])}>Up</button>
          <button className="btn small" disabled={i === parts.length - 1} onClick={() => swap(p, parts[i + 1])}>Down</button>
          <button className="btn small danger" onClick={() => remove('template_parts', p.id)}>Remove</button>
        </div>
      ))}
      <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => insert('template_parts', { name: 'New part', color: '#6B2E6B', position: (parts.at(-1)?.position || 0) + 1 })}><Plus width={16} />Add a part</button>
    </div>
  );
}

function Pending() {
  const { rows: songs } = useRows('songs');
  if (!songs) return <p className="muted">Loading…</p>;
  const pending = songs.filter((s) => s.status === 'pending' && !s.archived);
  return (
    <div style={{ maxWidth: 720 }}>
      <p className="muted">Songs the choir added that aren’t in the library yet. Open one to add the words and approve it, or merge it with a song that already exists.</p>
      {!pending.length && <div className="card muted">Nothing waiting. 🎉</div>}
      <div className="lib-list">
        {pending.map((s) => (
          <button key={s.id} className="lib-item" onClick={() => go('library/' + s.id)}>
            <b style={{ fontWeight: 600 }}>{s.title}</b><small>{firstTwoLines(s.sheet) || 'No words yet'}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

function Import({ ctx }) {
  const { rows: songs } = useRows('songs');
  const [text, setText] = useState('');
  const [items, setItems] = useState(null);
  const [lang, setLang] = useState('English');
  const [done, setDone] = useState('');
  const [ss, setSs] = useState(false);
  const existing = new Set((songs || []).map((s) => fold(s.title)));
  if (ss) return <SongImport ctx={ctx} onDone={(m) => { setSs(false); setDone(m); }} />;
  const read = () => { setItems(splitImport(text).map((x) => ({ ...x, version_label: '', include: true }))); setDone(''); };
  const save = async () => {
    const rows = items.filter((x) => x.include).map((x) => ({ title: x.title.trim() || 'Untitled song', version_label: x.version_label, sheet: x.sheet, language: lang, status: 'ready' }));
    for (let i = 0; i < rows.length; i += 50) await insert('songs', rows.slice(i, i + 50));
    setDone(`${rows.length} songs added to the library.`); setItems(null); setText('');
  };
  const setItem = (i, patch) => setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const joinNext = (i) => setItems([...items.slice(0, i), { ...items[i], sheet: items[i].sheet + '\n\n' + items[i + 1].sheet }, ...items.slice(i + 2)]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 900 }}>
      {done && <div className="card" role="status">{done}</div>}
      {!items && (
        <div className="card row" style={{ justifyContent: 'space-between' }}>
          <span><b>Songs from SongSelect, ChordPro, ProPresenter, EasyWorship, OpenLP …</b><br /><span className="muted" style={{ fontSize: 14 }}>Single songs or a whole song library</span></span>
          <button className="btn primary" onClick={() => setSs(true)}>Import songs</button>
        </div>
      )}
      {!items && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <b>Paste songs from OneNote</b>
          <div className="muted" style={{ fontSize: 14 }}>Open a page in Song Progressions, select everything (Ctrl+A), copy (Ctrl+C) and paste it here. One empty line = new part of the same song. Two or more empty lines = a new song.</div>
          <textarea className="textarea mono" style={{ fontSize: 13 }} value={text} onChange={(e) => setText(noAutoDot(e.target, text))} aria-label="Pasted songs" />
          <div className="row">
            <label className="field" style={{ flexDirection: 'row', alignItems: 'center' }}>Language
              <select className="input" style={{ width: 160 }} value={lang} onChange={(e) => setLang(e.target.value)}>{['English', 'French', 'German', 'Igbo', 'Yoruba', 'Twi', 'Lingala', 'Other'].map((l) => <option key={l}>{l}</option>)}</select>
            </label>
            <button className="btn primary" disabled={!text.trim()} onClick={read}>Find the songs</button>
          </div>
        </div>
      )}
      {items && (
        <>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <b>{items.filter((x) => x.include).length} of {items.length} songs will be added</b>
            <div className="row"><button className="btn" onClick={() => setItems(null)}>Back</button><button className="btn primary" onClick={save}>Add to library</button></div>
          </div>
          {items.map((x, i) => (
            <div key={i} className="import-item" style={x.include ? null : { opacity: 0.5 }}>
              <div className="row">
                <input type="checkbox" checked={x.include} onChange={(e) => setItem(i, { include: e.target.checked })} aria-label="Include this song" style={{ width: 20, height: 20 }} />
                <input className="input" style={{ flex: 2, minWidth: 200 }} value={x.title} onChange={(e) => setItem(i, { title: e.target.value })} aria-label="Title" />
                <input className="input" style={{ flex: 1, minWidth: 120 }} placeholder="Version label" value={x.version_label} onChange={(e) => setItem(i, { version_label: e.target.value })} aria-label="Version label" />
                {existing.has(fold(x.title)) && <span className="badge">already in library</span>}
                {i < items.length - 1 && <button className="btn small" onClick={() => joinNext(i)}>Join with next</button>}
              </div>
              <textarea className="textarea mono" style={{ fontSize: 12, minHeight: 120 }} value={x.sheet} onChange={(e) => setItem(i, { sheet: noAutoDot(e.target, x.sheet) })} aria-label="Words" />
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function ChoirName() {
  const { rows } = useRows('settings');
  const cur = rows?.find((r) => r.id === 'choir_name');
  const [v, setV] = useState(null);
  const [msg, setMsg] = useState('');
  if (!rows) return null;
  const value = v ?? cur?.value ?? '';
  const save = async () => {
    try { if (cur) await update('settings', 'choir_name', { value: value.trim() }); else await insert('settings', { id: 'choir_name', value: value.trim() }); setMsg('Saved. Everyone sees the new name.'); }
    catch (e) { setMsg(e.message); }
  };
  return (
    <div className="card" style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <b>Name of your choir or church</b>
      <div className="muted" style={{ fontSize: 14 }}>Shown under “One Accord” in the menu and on the sign-in page.</div>
      <input className="input" placeholder="e.g. Newlife Choir" value={value} onChange={(e) => { setV(e.target.value); setMsg(''); }} aria-label="Choir or church name" />
      <button className="btn primary" style={{ alignSelf: 'flex-start' }} disabled={value.trim() === (cur?.value || '')} onClick={save}>Save name</button>
      {msg && <div role="status">{msg}</div>}
    </div>
  );
}

function ChurchCode() {
  const [c, setC] = useState(null);
  useEffect(() => { if (!DEMO) select('churches').then((r) => setC(r[0] || null)).catch(() => {}); }, []);
  if (!c) return null;
  return (
    <div className="card" style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <b>Your church code</b>
      <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: '.04em' }} data-no-translate>{c.code}</div>
      <div className="muted" style={{ fontSize: 14 }}>Members sign in with this code and the church password. Storage: {Math.round(c.storage_limit_mb / 1024 * 10) / 10} GB for recordings.</div>
    </div>
  );
}

function AdminName() {
  const { rows } = useRows('settings');
  const cur = rows?.find((r) => r.id === 'admin_name');
  const [v, setV] = useState(null);
  const [msg, setMsg] = useState('');
  if (!rows) return null;
  const value = v ?? cur?.value ?? '';
  const save = async () => {
    try { if (cur) await update('settings', 'admin_name', { value: value.trim() }); else await insert('settings', { id: 'admin_name', value: value.trim() }); setMsg('Saved. Your messages now show this name.'); setV(null); }
    catch (e) { setMsg(e.message); }
  };
  return (
    <>
      <b>Admin name</b>
      <div className="muted" style={{ fontSize: 14 }}>Shown in the menu and on your Inbox messages instead of “Admin”.</div>
      <div className="row">
        <input className="input" style={{ flex: 1, minWidth: 200 }} placeholder="e.g. Sis. Beatrice" value={value} onChange={(e) => { setV(e.target.value); setMsg(''); }} aria-label="Admin name" />
        <button className="btn primary" disabled={value.trim() === (cur?.value || '')} onClick={save}>Save name</button>
      </div>
      {msg && <div role="status">{msg}</div>}
    </>
  );
}

function TimerSwitch() {
  const on = useTimersOn();
  return (
    <div className="card" style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <b>Moderator timers</b>
      <label className="row toggle-row" style={{ fontSize: 14 }}>
        <input type="checkbox" checked={on} onChange={(e) => setTimersOn(e.target.checked)} />
        <span>Show a start / pause / stop timer for every item of the running order</span>
      </label>
      <div className="muted" style={{ fontSize: 13 }}>The timer counts down the planned minutes. When time is up it goes into minus and turns red.</div>
    </div>
  );
}

function MembersPassword() {
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const save = async () => {
    if (!window.confirm(t('Change the church password for everyone? Phones that are signed in stay signed in.'))) return;
    try { await changeMembersPassword(pw); setMsg('The church password is changed. Tell your members the new one.'); setPw(''); } catch (e) { setMsg(e.message); }
  };
  return (
    <>
      <b style={{ borderTop: '1px solid var(--line2)', paddingTop: 12 }}>Change the church password</b>
      <div className="muted" style={{ fontSize: 14 }}>The one all members share. People need it only when they sign in again.</div>
      <input className="input" type="password" autoComplete="new-password" placeholder="New password (at least 6 characters)" value={pw} onChange={(e) => { setPw(e.target.value); setMsg(''); }} aria-label="New church password" />
      <button className="btn primary" style={{ alignSelf: 'flex-start' }} disabled={pw.length < 6 || DEMO} onClick={save}>Save church password</button>
      {msg && <div role="status">{msg}</div>}
    </>
  );
}

function Settings() {
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const save = async () => { try { await changeOwnPassword(pw); setMsg('Your admin password is changed.'); setPw(''); } catch (e) { setMsg(e.message); } };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
    <ChurchCode />
    <ChoirName />
    <TimerSwitch />
    <div className="card" style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <AdminName />
      <b style={{ borderTop: '1px solid var(--line2)', paddingTop: 12 }}>Change the admin password</b>
      {DEMO && <div className="muted">Not available in demo mode.</div>}
      <input className="input" type="password" autoComplete="new-password" placeholder="New password (at least 8 characters)" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="New admin password" />
      <button className="btn primary" style={{ alignSelf: 'flex-start' }} disabled={pw.length < 8 || DEMO} onClick={save}>Save</button>
      {msg && <div role="status">{msg}</div>}
      <MembersPassword />
    </div>
    </div>
  );
}


function Backup() {
  const [msg, setMsg] = useState('');
  const [fileMsg, setFileMsg] = useState('');
  // Recordings and flyers are real files, so they come as one .zip next to the backup file
  const downloadFiles = async () => {
    setFileMsg('Collecting…');
    try {
      const date = Object.fromEntries((await select('sundays', {}, { fresh: true })).map((s) => [s.id, s]));
      const list = [
        ...(await select('part_audio', {}, { fresh: true })).map((a) => ({ url: a.url, name: `Recordings/${date[a.sunday_id]?.date || ''} ${a.title || 'Recording'}` })),
        ...Object.values(date).filter((s) => s.flyer_url).map((s) => ({ url: s.flyer_url, name: `Flyers/${s.date} ${s.title || 'Event'}` })),
      ];
      if (!list.length) { setFileMsg('There are no recordings or flyers yet.'); return; }
      const files = []; let missed = 0;
      for (const [i, f] of list.entries()) {
        const res = await fetch(f.url).catch(() => null);
        if (!res?.ok) { missed += 1; continue; }
        const ext = f.url.startsWith('data:') ? 'jpg' : (f.url.split('?')[0].match(/\.([a-z0-9]{2,5})$/i) || [, 'bin'])[1];
        files.push({ name: `${f.name.replace(/[\\:*?"<>|]+/g, '').slice(0, 90)} (${i + 1}).${ext}`, data: new Uint8Array(await res.arrayBuffer()) });
      }
      saveBlob(makeZip(files), `one-accord-files-${todayISO()}.zip`);
      setFileMsg(missed ? `Saved ${files.length} files. ${missed} could not be loaded, please try again.` : `Saved ${files.length} files.`);
    } catch (e) { setFileMsg(e.message || String(e)); }
  };
  const download = async () => {
    setMsg('Collecting…');
    try { await collect(); } catch (e) { setMsg(t('The backup did not work:') + ' ' + (e.message || e)); }
  };
  const collect = async () => {
    const data = { app: 'One Accord', saved_at: new Date().toISOString() };
    for (const t of BACKUP_TABLES) data[t] = await select(t, {}, { fresh: true });
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `one-accord-backup-${todayISO()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setMsg(`Saved: ${data.songs.length} songs, ${data.sundays.length} services, ${data.members.length} members.`);
  };
  return (
    <div className="card" style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <b>Download a backup</b>
      <div className="muted" style={{ fontSize: 14 }}>Saves songs, services, song lists, members, rehearsals, attendance, absences, messages and vocal training in one file on this device. Do it once a month and keep the file somewhere safe, e.g. your Synology or Google Drive. Not in the file: passwords, sign-in codes, and each person’s private notes and Bible marks, because only they can see them.</div>
      <button className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={download}>Download backup</button>
      {msg && <div role="status">{msg}</div>}
      <div className="muted" style={{ fontSize: 14 }}>Recordings and flyers are saved separately as one .zip file. This can take a while.</div>
      <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={downloadFiles}>Download recordings and flyers</button>
      {fileMsg && <div role="status">{fileMsg}</div>}
      <div style={{ borderTop: '1px solid var(--line2)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b>Bring back a backup</b>
        <div className="muted" style={{ fontSize: 14 }}>Choose a backup file. Everything in it comes back as it was on that day (songs, lists, members…). Things added after the backup stay.</div>
        <input type="file" accept=".json,application/json" aria-label="Backup file" onChange={async (e) => {
          const file = e.target.files?.[0]; e.target.value = '';
          if (!file) return;
          try {
            const data = JSON.parse(await file.text());
            if (data.app !== 'One Accord' && data.app !== 'Newlife Choir') throw new Error('This is not a One Accord backup file.');
            const when = data.saved_at ? new Date(data.saved_at).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' }) : 'an unknown day';
            if (!window.confirm(`Bring back the backup from ${when}? (${(data.songs || []).length} songs, ${(data.sundays || []).length} services, ${(data.members || []).length} members)`)) return;
            setMsg('Restoring…');
            const n = await restoreBackup(data);
            setMsg(`Done: ${n} items restored from the backup of ${when}.`);
          } catch (err) { setMsg('Could not restore: ' + (err.message || err)); }
        }} />
      </div>
    </div>
  );
}
