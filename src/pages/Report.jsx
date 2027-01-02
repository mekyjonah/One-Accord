import { useState } from 'react';
import { useRows } from '../lib/useData.js';
import { insert, update, saveRollCall } from '../lib/db.js';
import { todayISO, monthName, dayLabel } from '../lib/dates.js';
import { shiftMonth } from '../components/AbsenceCalendar.jsx';
import { buildReport, dayList, wasThere, LIST_DAYS } from '../lib/faithful.js';
import { comesToRehearsal } from '../lib/rehearsals.js';
import { Up, Down } from '../components/Icons.jsx';

// Admin › Faithfulness: who comes, who puts the song list in on time. Admin and leaders with the 'report' right only.
const THERE = { yes: ['Was there', 'ok'], no: ['Not there', 'bad'], away: ['Away, told in advance', 'warn'], none: ['No answer', 'bad'] };
const LIST = { ontime: ['On time', 'ok'], late: ['Late', 'warn'], missing: ['No list', 'bad'], unknown: ['Time not known', ''] };
const TRAINING = { done: ['Done', 'ok'], missed: ['Not done', 'bad'] };
const KINDS = [['services', 'Services attended'], ['rehearsals', 'Rehearsals attended'], ['lists', 'Lists on time'], ['training', 'Vocal training']];

export default function Report({ ctx }) {
  const today = todayISO();
  const [view, setView] = useState('report');
  const [span, setSpan] = useState('month');
  const [month, setMonth] = useState(today.slice(0, 7));
  const year = month.slice(0, 4);
  const move = (n) => setMonth(span === 'month' ? shiftMonth(month, n) : `${Number(year) + n}-${month.slice(5)}`);
  const from = span === 'month' ? month + '-01' : year + '-01-01';
  const to = span === 'month' ? month + '-31' : year + '-12-31';

  const { rows: sundays } = useRows('sundays');
  const { rows: rehearsals } = useRows('rehearsals');
  const { rows: parts } = useRows('sunday_parts');
  const { rows: entries } = useRows('sunday_songs');
  const { rows: attendance } = useRows('attendance');
  const { rows: absences } = useRows('absences');
  const { rows: swaps } = useRows('swap_requests');
  const { rows: settings } = useRows('settings');
  const { rows: roll, error: rollError } = useRows('roll_call');
  const { rows: listTimes, error: timesError } = useRows('list_times');
  const { rows: vocal } = useRows('vocal_sessions'); // stays empty until the vocal training exists
  const error = rollError || timesError;
  if (error) return <div className="card" role="alert">The report could not be loaded: {error}</div>;
  if (!sundays || !rehearsals || !parts || !entries || !attendance || !absences || !swaps || !settings || !roll || !listTimes) return <p className="muted">Loading…</p>;

  const saved = settings.find((r) => r.id === 'report_list_days');
  const listDays = saved && saved.value !== '' && Number(saved.value) >= 0 ? Number(saved.value) : LIST_DAYS;
  const data = { sundays, rehearsals, parts, entries, attendance, absences, roll, listTimes, swaps, vocal: vocal || [], members: ctx.members, from, to, today, listDays };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 860 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="seg">
          <button className={view === 'report' ? 'on' : ''} aria-pressed={view === 'report'} onClick={() => setView('report')}>Report</button>
          <button className={view === 'roll' ? 'on' : ''} aria-pressed={view === 'roll'} onClick={() => setView('roll')}>Who was there</button>
        </div>
        <div className="seg">
          <button className={span === 'month' ? 'on' : ''} aria-pressed={span === 'month'} onClick={() => setSpan('month')}>Monthly</button>
          <button className={span === 'year' ? 'on' : ''} aria-pressed={span === 'year'} onClick={() => setSpan('year')}>Yearly</button>
        </div>
      </div>
      <div className="row" style={{ justifyContent: 'center', flexWrap: 'nowrap' }}>
        <button className="btn small" aria-label={span === 'month' ? 'Previous month' : 'Previous year'} onClick={() => move(-1)}>‹</button>
        <h2 className="report-period">{span === 'month' ? monthName(month) : year}</h2>
        <button className="btn small" aria-label={span === 'month' ? 'Next month' : 'Next year'} onClick={() => move(1)}>›</button>
      </div>
      {view === 'report'
        ? <Overview data={data} ctx={ctx} saved={saved} openRoll={() => setView('roll')} />
        : <RollCall data={data} ctx={ctx} />}
    </div>
  );
}

function Overview({ data, ctx, saved, openRoll }) {
  const [openId, setOpenId] = useState(null);
  const list = buildReport(data);
  const { from, to, today, roll, listDays } = data;
  const ticked = new Set(roll.map((r) => r.event_id));
  const unticked = dayList(data.sundays, data.rehearsals).filter((e) => e.date >= from && e.date <= to && e.date < today && !ticked.has(e.id)).length;
  const any = list.some((r) => r.all);
  return (
    <>
      {unticked > 0 && (
        <div className="card row" style={{ justifyContent: 'space-between' }}>
          <span style={{ flex: 1, minWidth: 200 }}><b>Who was there is not ticked yet for some days</b><br /><span className="muted" style={{ fontSize: 14 }}>Until then the report uses what people answered themselves.</span></span>
          <button className="btn small primary" onClick={openRoll}>Tick who was there</button>
        </div>
      )}
      {!any && <div className="card muted">Nothing to report for this time yet.</div>}
      {any && list.map((r) => {
        const isOpen = openId === r.member.id;
        return (
          <section key={r.member.id} className={'member-box' + (isOpen ? ' open' : '')}>
            <button type="button" className="member-head" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : r.member.id)}>
              <span className="report-top">
                <span className="member-name" data-no-translate>{r.member.name}</span>
                <b className="report-pct">{r.pct === null ? '–' : r.pct + '%'}</b>
                <span className="member-caret">{isOpen ? <Up width={16} /> : <Down width={16} />}</span>
              </span>
              <span className="storage-bar report-bar" aria-hidden="true"><span style={{ width: (r.pct || 0) + '%', background: 'var(--accent)' }} /></span>
              <span className="report-nums">
                {KINDS.filter(([k]) => r.totals[k].all).map(([k, label]) => <span key={k}><b>{r.totals[k].done} / {r.totals[k].all}</b> <span>{label}</span></span>)}
                {!r.all && <span>Nothing planned</span>}
              </span>
            </button>
            {isOpen && (
              <div className="member-body">
                <Details title="Services" rows={r.services} words={THERE} />
                <Details title="Rehearsals" rows={r.rehearsals} words={THERE} />
                <Details title="Song lists" rows={r.lists} words={LIST} />
                <Details title="Vocal training" rows={r.training.map((t) => ({ ...t, id: t.week, date: t.week, title: '' }))} words={TRAINING} week />
                {!r.all && <span className="muted">Nothing to report for this time yet.</span>}
              </div>
            )}
          </section>
        );
      })}
      <HowItCounts ctx={ctx} listDays={listDays} saved={saved} />
    </>
  );
}

function Details({ title, rows, words, week }) {
  if (!rows.length) return null;
  return (
    <div>
      <b>{title}</b>
      {rows.map((x) => {
        const [word, tone] = words[x.status];
        return (
          <div key={x.id} className="row report-line">
            <span>{week && <span className="muted">Week of </span>}<span>{dayLabel(x.date)}</span>{(x.part || x.title) && <span className="muted"> · {x.part || x.title}</span>}</span>
            <span className="row" style={{ gap: 8 }}>
              {x.checked === false && x.status === 'yes' && <span className="muted" style={{ fontSize: 12 }}>own answer</span>}
              {x.status === 'late' && x.at && <span className="muted" style={{ fontSize: 12 }}><span>put in</span> {dayLabel(x.at)}</span>}
              <span className={'report-tag ' + tone}>{word}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function HowItCounts({ ctx, listDays, saved }) {
  const [msg, setMsg] = useState('');
  const setDays = async (v) => {
    try { if (saved) await update('settings', 'report_list_days', { value: v }); else await insert('settings', { id: 'report_list_days', value: v }); setMsg('Saved.'); }
    catch (e) { setMsg(e.message); }
  };
  return (
    <details className="card">
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>How the report counts</summary>
      <div className="report-help">
        <span>The percentage is everything done, divided by everything planned: services, rehearsals, song lists and vocal training.</span>
        <span>Being away counts as not there, but the report shows that the person told you in advance.</span>
        <span>Rehearsals count for choir, band and media. Cancelled rehearsals do not count. Vocal training counts for the choir.</span>
        <span>Someone who takes over a part at the last moment has until the service to put the list in.</span>
        <label className="field">A song list is on time when it is in
          <select className="input" style={{ maxWidth: 260 }} value={listDays} disabled={!ctx.admin} onChange={(e) => setDays(e.target.value)}>
            {[...new Set([1, 2, 3, 4, 5, 6, 7, listDays])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n === 1 ? '1 day before the service' : `${n} days before the service`}</option>)}
          </select>
        </label>
        {msg && <span role="status">{msg}</span>}
      </div>
    </details>
  );
}

// After a service or rehearsal: tick the names of the people who were really there.
function RollCall({ data, ctx }) {
  const [openId, setOpenId] = useState(null);
  const { from, to, today, roll } = data;
  const days = dayList(data.sundays, data.rehearsals).filter((e) => e.date >= from && e.date <= to && e.date <= today).reverse();
  const ticked = new Set(roll.map((r) => r.event_id));
  return (
    <>
      {!days.length && <div className="card muted">No services or rehearsals in this time yet.</div>}
      {days.map((e) => {
        const isOpen = openId === e.id;
        return (
          <section key={e.id} className={'member-box' + (isOpen ? ' open' : '')}>
            <button type="button" className="member-head" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : e.id)}>
              <span className="report-top">
                <span><b style={{ color: e.kind === 'service' ? 'var(--accent)' : 'var(--blue)' }}>{e.kind === 'service' ? 'Service' : 'Rehearsal'}</b> · <span>{dayLabel(e.date)}</span>{e.title && <span className="muted"> · {e.title}</span>}</span>
                <span className={'report-tag ' + (ticked.has(e.id) ? 'ok' : 'warn')} style={{ marginLeft: 'auto' }}>{ticked.has(e.id) ? 'Ticked' : 'Not ticked yet'}</span>
                {isOpen ? <Up width={16} /> : <Down width={16} />}
              </span>
            </button>
            {isOpen && <RollForm key={e.id} ev={e} data={data} ctx={ctx} onDone={() => setOpenId(null)} />}
          </section>
        );
      })}
    </>
  );
}

function RollForm({ ev, data, ctx, onDone }) {
  const people = ctx.members.filter((m) => m.active !== false && (ev.kind === 'service' || comesToRehearsal(m))).sort((a, b) => a.name.localeCompare(b.name));
  // Starts with what is already ticked, or with the people who said they come.
  const [here, setHere] = useState(() => new Set(people.filter((m) => wasThere(m, ev, data).status === 'yes').map((m) => m.id)));
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const toggle = (id) => { const n = new Set(here); if (n.has(id)) n.delete(id); else n.add(id); setHere(n); };
  const save = async () => {
    setBusy(true); setMsg('');
    try { await saveRollCall(people.map((m) => ({ member_id: m.id, event_id: ev.id, present: here.has(m.id) }))); onDone(); }
    catch (e) { setMsg(e.message || String(e)); setBusy(false); }
  };
  return (
    <div className="member-body">
      <span className="muted" style={{ fontSize: 14 }}>Tick everyone who was there, then save. People who said they come are ticked already.</span>
      <div className="report-names">
        {people.map((m) => (
          <label key={m.id} className="row" style={{ flexWrap: 'nowrap' }}>
            <input type="checkbox" checked={here.has(m.id)} onChange={() => toggle(m.id)} style={{ width: 24, height: 24, flexShrink: 0 }} /><span data-no-translate>{m.name}</span>
          </label>
        ))}
      </div>
      <div className="row">
        <button className="btn primary" disabled={busy} onClick={save}>Save</button>
        <button className="btn" onClick={() => setHere(new Set(people.map((m) => m.id)))}>Tick everyone</button>
        <span className="muted" style={{ fontSize: 14 }}><b>{here.size}</b> / {people.length}</span>
      </div>
      {msg && <div role="alert" style={{ color: 'var(--danger)' }}>{msg}</div>}
    </div>
  );
}
