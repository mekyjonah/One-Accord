import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useYear, useLocal, useChoirName } from '../lib/useData.js';
import { insert, update, remove, rpc, select, authorKey } from '../lib/db.js';
import { addDays, longLabel, monthName, parseDate, todayISO } from '../lib/dates.js';
import { getLocale, t } from '../lib/i18n.js';
import { isPastorPart, isModPart } from '../lib/sundays.js';
import { activeMembers } from '../lib/alerts.js';
import { rolesOf } from '../lib/perms.js';
import { KINDS, KIND_IDS, REPEATS, useCalendar, onDay, isGap, syncAnnouncement, googleLink, downloadIcs } from '../lib/calendar.js';
import { saveSermon } from './Pastor.jsx';
import { Plus } from '../components/Icons.jsx';
import RehearsalActions from '../components/RehearsalActions.jsx';

const pad = (n) => String(n).padStart(2, '0');
const monthDays = (y, m) => new Date(y, m + 1, 0).getDate();
const fmt = (d, o) => parseDate(d).toLocaleDateString(getLocale(), o);
const shortDay = (d) => fmt(d, { day: 'numeric', month: 'short' });
const ENTRY_KINDS = ['event', 'announcement', 'prayer', 'meeting'];
// Services sit on every Sunday, so the year view and the coloured days show what is special first.
const SPECIAL = ['event', 'prayer', 'meeting', 'holiday'];

// Weeks (Monday first) that cover a month
function gridDays(y, m) {
  const first = `${y}-${pad(m + 1)}-01`;
  const lead = (parseDate(first).getDay() + 6) % 7;
  return Array.from({ length: Math.ceil((lead + monthDays(y, m)) / 7) * 7 }, (_, i) => addDays(first, i - lead));
}
export function calTitle(x) {
  if (x.kind === 'sermon') return x.title || (x.person ? 'Sermon: ' + x.person : 'Sermon');
  if (x.kind === 'moderation') return x.title || 'No moderator yet';
  return x.title;
}
const rangeText = (x) => [x.end > x.start && `${shortDay(x.start)} – ${shortDay(x.end)}`, x.time && x.time + (x.endTime ? '–' + x.endTime : ''), x.place].filter(Boolean).join(' · ');

export default function CalendarPage({ ctx, startDay }) {
  const today = todayISO();
  const canEdit = ctx.can('calendar');
  const [year, setYear] = useYear();
  const [view, setView] = useLocal('cal-view', 'month');
  const [hidden, setHidden] = useLocal('cal-hidden', []);
  const [month, setMonth] = useState(() => (today.startsWith(String(year)) ? Number(today.slice(5, 7)) - 1 : 0));
  const [picked, setPicked] = useState(null);
  const [form, setForm] = useState(null);
  const [printing, setPrinting] = useState(false);
  // A link to one day, e.g. from Home or a reminder
  useEffect(() => { if (/^\d{4}-\d{2}-\d{2}$/.test(startDay || '')) openDay(startDay); }, [startDay]); // eslint-disable-line
  const { items, themes, sundays, parts, sermons, error } = useCalendar(`${year - 1}-12-20`, `${year + 1}-01-12`, canEdit);
  const shown = useMemo(() => (items || []).filter((x) => !hidden.includes(x.kind)), [items, hidden]);

  const key = `${year}-${pad(month + 1)}`;
  // The chosen day; otherwise today, or the first day of the month with something on it
  const day = picked?.startsWith(key) ? picked : today.startsWith(key) ? today : shown.find((x) => x.start.startsWith(key))?.start || key + '-01';
  const openDay = (d) => { setYear(Number(d.slice(0, 4))); setMonth(Number(d.slice(5, 7)) - 1); setPicked(d); setView('month'); };
  const step = (n) => {
    if (view === 'year') { setYear(year + n); return; }
    const m = month + n;
    setMonth((m + 12) % 12); if (m < 0) setYear(year - 1); if (m > 11) setYear(year + 1);
  };
  const toggle = (k) => setHidden(hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k]);

  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Everything the church has planned</div><h1>Church calendar</h1></div>
        <div className="row" style={{ gap: 8 }}>
          <div className="seg" role="group" aria-label="View">{[['month', 'Month'], ['year', 'Year'], ['list', 'List']].map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}</div>
        </div>
      </header>
      <div className="content cc">
        <div className="row cc-bar">
          <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
            <button className="btn icon-btn" aria-label="Back" onClick={() => step(-1)}>‹</button>
            <h2 className="cc-title" aria-live="polite">{view === 'year' ? year : monthName(key)}</h2>
            <button className="btn icon-btn" aria-label="Forward" onClick={() => step(1)}>›</button>
          </span>
          <button className="btn small" onClick={() => { setYear(Number(today.slice(0, 4))); setMonth(Number(today.slice(5, 7)) - 1); setPicked(today); }}>Today</button>
          <button className="btn small" onClick={() => setPrinting(true)}>Print year plan</button>
          {canEdit && <button className="btn primary small" onClick={() => setForm({ start_date: view === 'month' ? day : today })}><Plus width={16} />Add entry</button>}
        </div>
        <div className="cc-chips" role="group" aria-label="What to show">
          {KIND_IDS.map((k) => <button key={k} className={'chip cc-chip k-' + k} aria-pressed={!hidden.includes(k)} onClick={() => toggle(k)}><i className="cc-dot" />{KINDS[k].many}</button>)}
        </div>
        {error && <div className="card muted">The calendar entries could not be loaded. Services and events are still shown.</div>}
        {!items ? <div className="muted">Loading…</div> : (
          <>
            {view === 'month' && (
              <>
                <Theme key={key} month={key} theme={themes[key]} canEdit={canEdit} ctx={ctx} />
                <div className="cc-month">
                  <Month year={year} month={month} items={shown} day={day} today={today} onDay={(d) => (d.startsWith(key) ? setPicked(d) : openDay(d))} />
                  <DayPanel ctx={ctx} day={day} items={onDay(shown, day)} canEdit={canEdit} data={{ sundays, parts, sermons }} onAdd={() => setForm({ start_date: day })} onEdit={setForm} />
                </div>
              </>
            )}
            {view === 'year' && <Year year={year} items={shown} themes={themes} today={today} onMonth={(m) => { setMonth(m); setPicked(null); setView('month'); window.scrollTo(0, 0); }} />}
            {view === 'list' && <List items={shown} from={key + '-01'} canEdit={canEdit} onDay={openDay} />}
          </>
        )}
      </div>
      {form && <EntryForm ctx={ctx} entry={form} onClose={(d) => { setForm(null); if (d) openDay(d); }} />}
      {printing && <YearPlan year={year} items={shown} themes={themes} onClose={() => setPrinting(false)} />}
    </>
  );
}

function Month({ year, month, items, day, today, onDay: open }) {
  const days = gridDays(year, month);
  return (
    <div className="cc-grid">
      {days.slice(0, 7).map((d) => <div key={d} className="cc-wd">{fmt(d, { weekday: 'short' })}</div>)}
      {days.map((d, i) => {
        const list = onDay(items, d);
        // On the grid a plain Sunday needs no "Sunday service" line when the sermon or moderator is there
        const lines = list.filter((x) => !(x.kind === 'service' && x.plain && list.length > 1) && !(x.kind === 'moderation' && !x.title));
        const max = lines.length > 3 ? 2 : 3;
        return (
          <button key={d} onClick={() => open(d)} aria-label={`${longLabel(d)}: ${list.length}`} aria-pressed={d === day}
            className={'cc-day' + (i % 7 === 6 ? ' sun' : '') + (parseDate(d).getMonth() !== month ? ' out' : '') + (d === today ? ' today' : '') + (d === day ? ' sel' : '')}>
            <b>{parseDate(d).getDate()}</b>
            <span className="cc-dots">{lines.slice(0, 6).map((x) => <i key={x.key} className={'cc-dot k-' + x.kind} />)}</span>
            <span className="cc-tags">
              {lines.slice(0, max).map((x) => <span key={x.key} className={'cc-tag k-' + x.kind + (x.off ? ' off' : '')}>{calTitle(x)}</span>)}
              {lines.length > max && <small className="muted">+{lines.length - max}</small>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function DayPanel({ ctx, day, items, canEdit, data, onAdd, onEdit }) {
  const services = [...new Map(items.filter((x) => x.service).map((x) => [x.service.id, x.service])).values()];
  return (
    <section className="card cc-panel" aria-label="The chosen day">
      <h2>{longLabel(day)}</h2>
      {!items.length && <p className="muted">Nothing planned on this day.</p>}
      {items.map((x) => <Item key={x.key} ctx={ctx} x={x} canEdit={canEdit} onEdit={onEdit} />)}
      {services.map((s) => (
        <div key={s.id} className="cc-service">
          <a className="btn small" href={'#/sunday/' + s.id}>{s.kind === 'event' ? 'Open the event' : 'Open the service'}</a>
          {canEdit && <PlanService key={s.id} ctx={ctx} service={s} parts={(data.parts || []).filter((p) => p.sunday_id === s.id)} sermon={(data.sermons || []).find((x) => x.sunday_id === s.id)} />}
        </div>
      ))}
      {canEdit && <button className="btn primary" style={{ width: '100%', marginTop: 12 }} onClick={onAdd}><Plus width={16} />Add to this day</button>}
    </section>
  );
}

function Item({ ctx, x, canEdit, onEdit }) {
  const e = x.entry;
  const gap = isGap(x);
  const later = e?.visible_from && e.visible_from > todayISO();
  const text = gap ? (x.kind === 'sermon' ? 'Title not set yet' : 'No moderator yet') : calTitle(x);
  const canExport = !gap && !x.off && ['event', 'service', 'prayer', 'meeting', 'rehearsal'].includes(x.kind);
  const del = async () => {
    if (e.repeat !== 'none' && window.confirm(t('This entry repeats. Remove only this day?\n\nOK = only this day · Cancel = more choices'))) {
      await update('calendar_entries', e.id, { skip_dates: [...(e.skip_dates || []), x.start] }); return;
    }
    if (window.confirm(t(e.repeat !== 'none' ? 'Delete this entry on all days?' : 'Delete this entry?'))) await remove('calendar_entries', e.id);
  };
  return (
    <div className={'cc-item k-' + x.kind + (gap ? ' gap' : '') + (x.off ? ' off' : '')}>
      <i className="cc-dot" />
      <div>
        <small className="cc-kind">{KINDS[x.kind].label}</small>
        <b>{text}</b>
        {x.kind === 'sermon' && x.person && <div className="cc-sub">{/^pastor\b/i.test(x.person) ? x.person : 'Pastor ' + x.person}</div>}
        {rangeText(x) && <div className="cc-sub">{rangeText(x)}</div>}
        {x.details && <div className="cc-sub" style={{ whiteSpace: 'pre-wrap' }}>{x.details}</div>}
        {e && e.repeat !== 'none' && <div className="cc-sub">{REPEATS[e.repeat].replace(/ \(.*/, '')}</div>}
        {later && <div className="cc-sub cc-later"><span>Members see it from</span> {shortDay(e.visible_from)}</div>}
        {x.rehearsal && <div className="cc-sub">Choir, band and media</div>}
        {x.rehearsal && !x.gone && <div className="row" style={{ gap: 6, marginTop: 6 }}>{!x.off && <a className="btn small" href="#/roster/attend">Are you coming?</a>}<RehearsalActions ctx={ctx} r={x.rehearsal} /></div>}
        {(canExport || (e && canEdit)) && (
          <details className="cc-more">
            <summary>Options</summary>
            {canExport && <>
              <a className="btn small" href={googleLink(x)} target="_blank" rel="noopener noreferrer">Add to Google Calendar</a>
              <button className="btn small" onClick={() => downloadIcs([x], x.title || x.kind)}>Add to iPhone or Outlook</button>
            </>}
            {e && canEdit && <>
              <button className="btn small" onClick={() => onEdit(e)}>Change</button>
              <button className="btn small danger" onClick={del}>Delete</button>
            </>}
          </details>
        )}
      </div>
    </div>
  );
}

// Sermon, pastor and moderator of one service, far ahead of time.
function PlanService({ ctx, service, parts, sermon }) {
  const pastor = parts.find(isPastorPart); const mod = parts.find(isModPart);
  const now = { title: sermon?.title || '', main_text: sermon?.main_text || '', pastor: pastor?.singer || '', mod: mod?.singer || '' };
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!f) return <button className="btn small" onClick={() => setF(now)}>Plan sermon and moderation</button>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const people = (role) => activeMembers(ctx.members).filter((m) => rolesOf(m).includes(role)).map((m) => m.name);
  const select1 = (k, role) => (
    <select className="input" value={f[k]} onChange={set(k)}>
      <option value="">Nobody yet</option>
      {[...new Set([f[k], now[k], ...people(role)])].filter(Boolean).map((n) => <option key={n} value={n} data-no-translate>{n}</option>)}
    </select>
  );
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      if (pastor && f.pastor !== now.pastor) await rpc('set_calendar_person', { p_part: pastor.id, p_name: f.pastor });
      if (mod && f.mod !== now.mod) await rpc('set_calendar_person', { p_part: mod.id, p_name: f.mod });
      if (f.title.trim() !== now.title || f.main_text.trim() !== now.main_text) await saveSermon(service.id, sermon, { title: f.title.trim(), main_text: f.main_text.trim() });
      setF(null);
    } catch (x) { setErr(x.message || String(x)); }
    setBusy(false);
  };
  return (
    <form className="cc-plan" onSubmit={save}>
      <label className="field">Sermon title<input className="input" value={f.title} onChange={set('title')} placeholder="e.g. Walking by faith" /></label>
      <label className="field">Main text<input className="input" value={f.main_text} onChange={set('main_text')} placeholder="e.g. Hebrews 11:1-6" /></label>
      {pastor && <label className="field">Pastor{select1('pastor', 'pastor')}</label>}
      {mod && <label className="field">Moderator{select1('mod', 'moderator')}</label>}
      {err && <div role="alert" style={{ color: 'var(--danger)' }}>{err}</div>}
      <div className="row"><button className="btn primary small" disabled={busy}>Save</button><button type="button" className="btn small" onClick={() => setF(null)}>Cancel</button></div>
    </form>
  );
}

function Theme({ month, theme, canEdit, ctx }) {
  const [text, setText] = useState(null);
  if (!theme && !canEdit) return null;
  const save = async (e) => {
    e.preventDefault();
    const title = text.trim();
    if (theme && !title) await remove('calendar_entries', theme.id);
    else if (theme) await update('calendar_entries', theme.id, { title });
    else if (title) await insert('calendar_entries', { kind: 'theme', title, start_date: month + '-01', author: authorKey(ctx) });
    setText(null);
  };
  if (text !== null) return (
    <form className="row cc-themeform" onSubmit={save}>
      <input className="input" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. New beginnings" aria-label="Theme of the month" />
      <button className="btn primary small">Save</button><button type="button" className="btn small" onClick={() => setText(null)}>Cancel</button>
    </form>
  );
  if (!theme) return <button className="btn ghost small" style={{ alignSelf: 'flex-start' }} onClick={() => setText('')}>Add a theme for this month</button>;
  return (
    <div className="cc-theme"><div><small>Theme of the month</small><b>{theme.title}</b></div>
      {canEdit && <button className="btn small" onClick={() => setText(theme.title)}>Change</button>}</div>
  );
}

const special = (items, prefix) => items.filter((x) => ['event', 'prayer', 'meeting'].includes(x.kind) && x.start.startsWith(prefix));
// A weekly meeting is listed once per month
const once = (list) => list.filter((x, i) => !x.entry || list.findIndex((y) => y.entry?.id === x.entry.id) === i);

function Year({ year, items, themes, today, onMonth }) {
  return (
    <div className="cc-year">
      {Array.from({ length: 12 }, (_, m) => {
        const key = `${year}-${pad(m + 1)}`;
        const list = once(special(items, key));
        return (
          <button key={m} className={'cc-mini' + (today.startsWith(key) ? ' now' : '')} onClick={() => onMonth(m)}>
            <b className="cc-mname">{monthName(key).replace(/ \d{4}$/, '')}</b>
            {themes[key] && <span className="cc-mtheme">{themes[key].title}</span>}
            <span className="cc-mgrid" aria-hidden="true">
              {gridDays(year, m).map((d) => {
                if (parseDate(d).getMonth() !== m) return <span key={d} />;
                const on = onDay(items, d);
                const x = on.find((y) => SPECIAL.includes(y.kind)) || on[0];
                return <span key={d} className={x ? 'on k-' + x.kind : ''}>{parseDate(d).getDate()}</span>;
              })}
            </span>
            {list.slice(0, 4).map((x) => <span key={x.key} className={'cc-mline k-' + x.kind}><i className="cc-dot" /><span>{shortDay(x.start)} {x.title}</span></span>)}
            {list.length > 4 && <small className="muted">+{list.length - 4}</small>}
          </button>
        );
      })}
    </div>
  );
}

// Three months as a list; for people who plan, what is still missing stands out.
function List({ items, from, canEdit, onDay: open }) {
  const to = addDays(from, 92);
  const byDay = {};
  items.filter((x) => x.end >= from && x.start < to).forEach((x) => { const d = x.start < from ? from : x.start; (byDay[d] = byDay[d] || []).push(x); });
  const days = Object.keys(byDay).sort();
  return (
    <div className="card cc-list">
      {canEdit && <p className="muted" style={{ margin: '0 0 8px', fontSize: 14 }}>Planning ahead: red lines still need something. Tap a day to fill it in.</p>}
      {!days.length && <p className="muted">Nothing planned in these three months.</p>}
      {days.map((d) => (
        <button key={d} className="cc-row" onClick={() => open(d)}>
          <span className="sched-date"><b>{parseDate(d).getDate()}</b><small>{fmt(d, { weekday: 'short' })}</small><small>{fmt(d, { month: 'short' })}</small></span>
          <span className="cc-lines">
            {byDay[d].filter((x) => !(x.plain && byDay[d].length > 1)).filter((x) => canEdit || !(isGap(x) && !x.person)).map((x) => (
              <span key={x.key} className={'cc-line k-' + x.kind + (x.off ? ' off' : '')}><i className="cc-dot" />
                <span>{canEdit && isGap(x) ? <b className="cc-missing">{x.kind === 'sermon' ? 'Sermon title missing' : 'Moderator missing'}</b> : <b>{calTitle(x)}</b>} <small className="muted">{[KINDS[x.kind].label, x.kind === 'sermon' && (x.title || canEdit) && x.person, rangeText(x)].filter(Boolean).join(' · ')}</small></span>
              </span>
            ))}
          </span>
        </button>
      ))}
    </div>
  );
}

const EMPTY = { kind: 'event', title: '', details: '', place: '', time: '', end_time: '', start_date: '', end_date: '', repeat: 'none', repeat_until: '', visible_from: '', remind: true };
function EntryForm({ ctx, entry, onClose }) {
  const [f, setF] = useState({ ...EMPTY, ...Object.fromEntries(Object.entries(entry).map(([k, v]) => [k, v ?? ''])) });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const ann = f.kind === 'announcement';
  const save = async (e) => {
    e.preventDefault(); setErr('');
    if (f.end_date && f.end_date < f.start_date) { setErr('The last day is before the first day.'); return; }
    if (!ann && f.repeat !== 'none' && f.repeat_until && f.repeat_until < f.start_date) { setErr('“Repeat until” is before the first day.'); return; }
    setBusy(true);
    const data = {
      kind: f.kind, title: f.title.trim(), details: f.details.trim(), start_date: f.start_date, end_date: f.end_date || null, visible_from: f.visible_from || null,
      place: ann ? '' : f.place.trim(), time: ann ? '' : f.time, end_time: ann || !f.time ? '' : f.end_time,
      repeat: ann ? 'none' : f.repeat, repeat_until: ann || f.repeat === 'none' ? null : f.repeat_until || null, remind: ann ? false : !!f.remind,
    };
    try {
      let row = { ...entry, ...data };
      if (entry.id) await update('calendar_entries', entry.id, data);
      else [row] = await insert('calendar_entries', { ...data, author: authorKey(ctx) });
      if (ann || entry.kind === 'announcement') await syncAnnouncement(row);
      if (ann && !(await select('announcements', { calendar_id: row.id })).length) window.alert(t('Saved. There is no service in this period yet, so nobody will read it out. Please check the dates.'));
      onClose(f.start_date);
    } catch (x) { setErr(x.message || String(x)); setBusy(false); }
  };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="cc-form" className="overlay">
      <form className="login cc-form" onSubmit={save}>
        <div className="row" style={{ justifyContent: 'space-between' }}><h2 id="cc-form" style={{ margin: 0, fontSize: 20 }}>{entry.id ? 'Change entry' : 'Add to the calendar'}</h2><button type="button" className="btn small" onClick={() => onClose()}>Close</button></div>
        <label className="field">What is it?<select className="input" value={f.kind} onChange={set('kind')}>{ENTRY_KINDS.map((k) => <option key={k} value={k}>{KINDS[k].label}</option>)}</select></label>
        {f.kind === 'event' && !entry.id && <div className="muted" style={{ fontSize: 13, marginTop: -6 }}>For an event with a flyer, or where the choir sings, use <a href="#/events" onClick={() => onClose()}>Upcoming events</a>. It appears here by itself.</div>}
        <label className="field">Name<input className="input" required value={f.title} onChange={set('title')} placeholder={ann ? 'e.g. Sign up for the convention' : 'e.g. Family day'} /></label>
        <div className="cc-two">
          <label className="field">{ann ? 'Read out from' : 'First day'}<input type="date" className="input" required value={f.start_date} onChange={set('start_date')} /></label>
          <label className="field">{ann ? 'Until' : 'Last day (optional)'}<input type="date" className="input" min={f.start_date} value={f.end_date} onChange={set('end_date')} /></label>
        </div>
        {ann && <div className="muted" style={{ fontSize: 13, marginTop: -6 }}>It goes into the moderator’s announcements for every service in this period.</div>}
        {!ann && <>
          <div className="cc-two">
            <label className="field">Starts at<input type="time" className="input" value={f.time} onChange={set('time')} /></label>
            <label className="field">Ends at (optional)<input type="time" className="input" value={f.end_time} onChange={set('end_time')} /></label>
          </div>
          <label className="field">Place<input className="input" value={f.place} onChange={set('place')} placeholder="e.g. Church hall" /></label>
        </>}
        <label className="field">{ann ? 'Words to read out' : 'Details'}<textarea className="textarea" style={{ minHeight: 80 }} value={f.details} onChange={set('details')} /></label>
        {!ann && <label className="field">Repeat<select className="input" value={f.repeat} onChange={set('repeat')}>{Object.entries(REPEATS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>}
        {!ann && f.repeat !== 'none' && <label className="field">Repeat until (empty = no end)<input type="date" className="input" min={f.start_date} value={f.repeat_until} onChange={set('repeat_until')} /></label>}
        <label className="field">Members see it from (empty = right away)<input type="date" className="input" value={f.visible_from} onChange={set('visible_from')} /></label>
        {!ann && <label className="row toggle-row"><input type="checkbox" checked={!!f.remind} onChange={set('remind')} />Remind everyone on their phone the day before</label>}
        {err && <div role="alert" style={{ color: 'var(--danger)' }}>{err}</div>}
        <button className="btn primary" disabled={busy}>Save</button>
      </form>
    </div>
  );
}

// One landscape page: twelve boxes with what is planned. Follows the ticks above the calendar.
function YearPlan({ year, items, themes, onClose }) {
  const church = useChoirName();
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = '@page { size: A4 landscape; margin: 8mm; } @media print { #root { display: none !important; } }';
    document.head.append(style);
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => { style.remove(); window.removeEventListener('keydown', esc); };
  }, []); // eslint-disable-line
  const line = (x) => {
    const d = fmt(x.start, { day: 'numeric' }) + (x.end > x.start ? '–' + (x.end.slice(0, 7) === x.start.slice(0, 7) ? parseDate(x.end).getDate() : shortDay(x.end)) : '');
    return { d, w: fmt(x.start, { weekday: 'short' }) };
  };
  return createPortal(
    <div className="yearplan-wrap" role="dialog" aria-modal="true" aria-label="Year plan">
      <div className="yearplan-bar"><button className="btn primary" onClick={() => window.print()}>Print or save as PDF</button><button className="btn" onClick={onClose}>Close</button><span className="muted">The ticks above the calendar decide what is on the plan.</span></div>
      <div className="yearplan-scroll"><div className="yearplan">
        <header><h1>{church ? church + ' ' : ''}{year}</h1><span>Church calendar</span></header>
        <div className="yp-grid">
          {Array.from({ length: 12 }, (_, m) => {
            const key = `${year}-${pad(m + 1)}`;
            const mine = items.filter((x) => x.start.startsWith(key) && !x.fromModerator && !x.off);
            // Sermon, moderator and service of one Sunday share a line
            const svc = Object.fromEntries(mine.filter((x) => x.service).map((x) => [x.start, x.service.id]));
            const days = {};
            mine.forEach((x) => { const k = x.service || (x.kind === 'holiday' && svc[x.start]) ? 'svc' + (x.service?.id || svc[x.start]) : x.kind === 'announcement' ? 'a' + x.entry.id : x.rehearsal ? 'reh' + x.time : x.entry && x.entry.repeat !== 'none' ? 'r' + x.entry.id : x.key; (days[k] = days[k] || []).push(x); });
            return (
              <section key={m}>
                <h2>{monthName(key).replace(/ \d{4}$/, '')}{themes[key] && <em> {themes[key].title}</em>}</h2>
                {Object.values(days).map((g) => {
                  const main = g.find((x) => x.service) || g[0]; const { d, w } = line(main);
                  if (main.service) {
                    const s = g.find((x) => x.kind === 'sermon'); const mod = g.find((x) => x.kind === 'moderation' && x.title);
                    const head = g.find((x) => x.kind === 'event')?.title || (main.kind === 'service' && !main.plain ? main.title : '');
                    const feast = g.find((x) => x.kind === 'holiday')?.title;
                    const text = [head, feast, s?.title, s?.person, mod && 'Mod. ' + mod.title].filter(Boolean).join(' · ') || (main.kind === 'service' ? 'Service' : '');
                    return text && <p key={main.key} className={head ? 'k-event' : 'k-service'}><b>{d}</b> <i>{w}</i> <span>{text}</span></p>;
                  }
                  const repeated = g.length > 1;
                  return <p key={main.key} className={'k-' + main.kind}><b>{repeated ? g.map((x) => parseDate(x.start).getDate()).join(', ') : d}</b> <i>{w}</i> <span>{main.title}{main.time && ' ' + main.time}</span></p>;
                })}
              </section>
            );
          })}
        </div>
      </div></div>
    </div>, document.body);
}
