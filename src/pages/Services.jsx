import { useEffect, useMemo, useRef } from 'react';
import { useRows, useYear } from '../lib/useData.js';
import { useServiceTime, startOfDay } from '../lib/programme.js';
import { monthKey, monthName, parseDate, todayISO, MONTH_COLORS, serviceName } from '../lib/dates.js';
import { defaultSunday, isSongPart } from '../lib/sundays.js';
import { isMine } from '../lib/alerts.js';
import { getLocale } from '../lib/i18n.js';

// Schedule: every Sunday and event of the chosen year, by month. Tap one to open it.
export default function Services({ ctx }) {
  const { rows: sundays } = useRows('sundays');
  const { rows: parts } = useRows('sunday_parts');
  const [year, setYear] = useYear();
  const today = todayISO();
  const usual = useServiceTime();
  const next = defaultSunday(sundays);
  const nextRef = useRef(null);

  const months = useMemo(() => {
    const list = (sundays || []).filter((s) => s.date.startsWith(String(year))).sort((a, b) => a.date.localeCompare(b.date));
    const by = {};
    list.forEach((s) => { (by[monthKey(s.date)] = by[monthKey(s.date)] || []).push(s); });
    return Object.entries(by);
  }, [sundays, year]);
  const partsOf = useMemo(() => {
    const m = {};
    (parts || []).forEach((p) => { (m[p.sunday_id] = m[p.sunday_id] || []).push(p); });
    return m;
  }, [parts]);

  // Open at the next service
  useEffect(() => { if (sundays && nextRef.current) nextRef.current.scrollIntoView({ block: 'center' }); }, [!!sundays, year]); // eslint-disable-line

  const years = [...new Set((sundays || []).map((s) => Number(s.date.slice(0, 4))))];
  const loc = getLocale();
  return (
    <>
      <header className="topbar">
        <div><div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Every Sunday and event</div><h1>Schedule</h1></div>
        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <button className="btn icon-btn" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>
          <b style={{ fontSize: 17, minWidth: 52, textAlign: 'center' }}>{year}</b>
          <button className="btn icon-btn" aria-label="Next year" onClick={() => setYear(year + 1)}>›</button>
          {next && <button className="btn small" onClick={() => { setYear(Number(next.date.slice(0, 4))); setTimeout(() => nextRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50); }}>Next service</button>}
        </div>
      </header>
      {!!months.length && (
        <nav className="monthbar sched-months" aria-label="Months">
          {months.map(([m]) => <a key={m} className="btn small" href={'#m-' + m} onClick={(e) => { e.preventDefault(); document.getElementById('m-' + m)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }}><span className="pip" style={{ background: MONTH_COLORS[Number(m.slice(5, 7)) - 1], width: 8, height: 8 }} />{parseDate(m + '-01').toLocaleDateString(loc, { month: 'short' })}</a>)}
        </nav>
      )}
      <div className="content sched">
        {!sundays && <div className="muted">Loading…</div>}
        {sundays && !months.length && (
          <div className="card" style={{ textAlign: 'center' }}>
            <p>No services in {year} yet.</p>
            {years.length > 0 && <div className="row" style={{ justifyContent: 'center' }}>{years.map((y) => <button key={y} className="btn small" onClick={() => setYear(y)}>{y}</button>)}</div>}
          </div>
        )}
        {months.map(([m, list]) => (
          <section key={m} id={'m-' + m} className="sched-month">
            <h2 className="sched-mh"><span className="pip" style={{ background: MONTH_COLORS[Number(m.slice(5, 7)) - 1] }} />{monthName(m)}</h2>
            <div className="sched-list">
              {list.map((s) => {
                const ps = partsOf[s.id] || [];
                const sung = ps.filter(isSongPart);
                const mod = ps.find((p) => p.kind === 'moderator')?.singer;
                const pas = ps.find((p) => p.kind === 'pastor')?.singer;
                const mine = ctx.me ? ps.filter((p) => isMine(p.singer, ctx.me)).map((p) => p.name.replace(/ songs$/i, '')) : [];
                const d = parseDate(s.date);
                const isNext = next?.id === s.id;
                const isEv = s.kind === 'event';
                return (
                  <a key={s.id} ref={isNext ? nextRef : null} href={'#/sunday/' + s.id} className={'sched-row' + (s.date < today ? ' past' : '') + (isNext ? ' next' : '') + (isEv ? ' event' : '')}>
                    <span className="sched-date"><b>{d.getDate()}</b><small>{d.toLocaleDateString(loc, { weekday: 'short' })}</small></span>
                    <span className="sched-main">
                      <span className="sched-title">{isEv ? '★ ' + (s.title || 'Event') : serviceName(s.date)}{s.subtitle ? <span className="muted"> · {s.subtitle}</span> : null}{sung.length && sung.every((p) => p.locked_at) ? <span title="Song lists locked" aria-label="Song lists locked"> 🔒</span> : null}</span>
                      <span className="sched-sub">{isEv ? [s.time, s.place].filter(Boolean).join(' · ') || (s.choir_sings === false ? 'Church event' : 'Choir sings') : [startOfDay(s, usual), mod && 'Moderator ' + mod, pas && (/^pastor\b/i.test(pas) ? pas : 'Pastor ' + pas)].filter(Boolean).join(' · ') || 'Nobody planned yet'}</span>
                      {!!mine.length && <span className="sched-mine">You: {mine.join(', ')}</span>}
                    </span>
                    {isNext && <span className="badge sched-badge">{s.date === today ? 'Today' : 'Next'}</span>}
                    <span className="sched-go" aria-hidden="true">›</span>
                  </a>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
