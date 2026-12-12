import { useState, useEffect } from 'react';
import { useRows, go, useCanGoBack, goBack } from '../lib/useData.js';
import { monthKey, monthName, dayLabel, MONTH_COLORS, todayISO } from '../lib/dates.js';
import { defaultSunday } from '../lib/sundays.js';
import { Music, Book, Gear, Out, Calendar, Users, Back, Star } from '../components/Icons.jsx';

export default function Shell({ ctx, route, children }) {
  const { rows: sundays } = useRows('sundays');
  const current = route[0] === 'sunday' ? sundays?.find((s) => s.id === route[1]) : (route[0] === '' || route[0] === undefined) ? defaultSunday(sundays) : null;
  const months = [...new Set((sundays || []).map((s) => monthKey(s.date)))].sort();
  const [month, setMonth] = useState(null);
  useEffect(() => { if (current) setMonth(monthKey(current.date)); }, [current?.id]); // eslint-disable-line
  const shownMonth = month || (current && monthKey(current.date)) || months[months.length - 1];
  const inMonth = (sundays || []).filter((s) => monthKey(s.date) === shownMonth).sort((a, b) => a.date.localeCompare(b.date));
  const next = defaultSunday(sundays);
  const today = todayISO();
  const onEvent = route[0] === 'sunday' && sundays?.find((s) => s.id === route[1])?.kind === 'event';
  const section = onEvent ? 'events' : route[0] || '';
  const canBack = useCanGoBack();
  const [year, setYear] = useState(Number((current?.date || today).slice(0, 4)));
  useEffect(() => { if (current) setYear(Number(current.date.slice(0, 4))); }, [current?.id]); // eslint-disable-line
  const yearMonths = months.filter((m) => m.startsWith(String(year)));
  // Nothing planned in this year yet (e.g. December before the new year): show the next year that has services.
  useEffect(() => { if (!current && months.length && !yearMonths.length) { const later = months.find((m) => Number(m.slice(0, 4)) > year); if (later) setYear(Number(later.slice(0, 4))); } }, [months.length]); // eslint-disable-line
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => { setMenuOpen(false); }, [route.join('/')]); // eslint-disable-line

  return (
    <div className="shell">
      <nav className={'months' + (menuOpen ? ' open' : '')} aria-label="Main menu">
        <div className="brand-row">
          <a className="brand" href="#/"><img src="./icon.svg" alt="" width={30} height={30} style={{ borderRadius: 8 }} /><span>One Accord<small className="brand-sub">Newlife Choir</small></span></a>
          <button className="btn small menu-toggle" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? 'Close' : 'Menu'}</button>
        </div>
        <div className="menu-main">
          <a className={'nav' + (section === 'sunday' || section === '' ? ' on' : '')} href="#/"><Music />Services &amp; songs</a>
          <a className={'nav' + (section === 'events' ? ' on' : '')} href="#/events"><Star />Upcoming events</a>
          <a className={'nav' + (section === 'schedule' ? ' on' : '')} href="#/schedule"><Calendar />Rehearsals &amp; attendance</a>
          <a className={'nav' + (section === 'roster' ? ' on' : '')} href="#/roster"><Users />Roster</a>
          <a className={'nav' + (section === 'library' ? ' on' : '')} href="#/library"><Book />Song library</a>
          {ctx.staff && <a className={'nav' + (section === 'admin' ? ' on' : '')} href="#/admin"><Gear />{ctx.admin ? 'Admin' : 'Leader tools'}</a>}
        </div>
        <div className="menu-months">
          <div className="row" style={{ justifyContent: 'space-between', padding: '0 4px 6px 10px', flexWrap: 'nowrap' }}>
            <span className="eyebrow" style={{ padding: 0 }}>Months</span>
            <span className="row" style={{ gap: 2, flexWrap: 'nowrap' }}>
              <button className="tiny" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>
              <b style={{ fontSize: 13 }}>{year}</b>
              <button className="tiny" aria-label="Next year" onClick={() => setYear(year + 1)}>›</button>
            </span>
          </div>
          {yearMonths.map((m) => {
            const colorIdx = Number(m.slice(5, 7)) - 1;
            return (
              <button key={m} className={'nav' + (m === shownMonth && (section === 'sunday' || section === '') ? ' on' : '')} onClick={() => { setMonth(m); const first = (sundays || []).filter((s) => monthKey(s.date) === m).sort((a, b) => a.date.localeCompare(b.date))[0]; if (first) go('sunday/' + first.id); }}>
                <span className="pip" style={{ background: MONTH_COLORS[colorIdx] }} />{monthName(m).replace(/ \d{4}$/, '')}
              </button>
            );
          })}
          {!yearMonths.length && <div className="empty">No services in {year} yet.</div>}
        </div>
        <div className="menu-me">
          {ctx.me && <div className="nav" style={{ cursor: 'default' }}><Users />{ctx.me.name}{ctx.leader && <span className="badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>Leader</span>}</div>}
          {!ctx.admin && <a className="nav" href="#/roles"><Gear />My roles</a>}
          <button className="nav" onClick={ctx.logout}><Out />Sign out</button>
        </div>
      </nav>
      {(section === 'sunday' || section === '' || onEvent) && (
        <nav className="sundays" aria-label="Sundays">
          <div className="eyebrow">{shownMonth ? monthName(shownMonth) : ''}</div>
          {inMonth.map((s) => (
            <a key={s.id} className={'nav' + (current?.id === s.id ? ' on' : '')} href={'#/sunday/' + s.id}>
              <span style={{ fontWeight: 600 }}>{dayLabel(s.date)}</span>
              {s.kind === 'event'
                ? <span className="sub" style={{ color: 'var(--accent)', fontWeight: 600 }}>★ {s.title || 'Event'}</span>
                : <span className="sub" style={next?.id === s.id ? { color: 'var(--accent)' } : null}>{next?.id === s.id ? 'Next service' : s.subtitle || (s.date < today ? 'Past' : '')}</span>}
            </a>
          ))}
        </nav>
      )}
      <main className="main">
        {canBack && (
          <div style={{ padding: '10px 32px 0' }}>
            <button className="btn small" onClick={goBack}><Back width={16} />Back</button>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}

