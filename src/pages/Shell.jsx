import { useState, useEffect } from 'react';
import { useRows, go, useCanGoBack, goBack, useYear, setDefaultYear, useChoirName, takeMenuAfterBack } from '../lib/useData.js';
import { monthKey, monthName, dayLabel, MONTH_COLORS, todayISO } from '../lib/dates.js';
import { defaultSunday } from '../lib/sundays.js';
import UndoBar from '../components/UndoBar.jsx';
import Online from '../components/Online.jsx';
import ToTop from '../components/ToTop.jsx';
import { useInbox } from '../lib/inbox.js';
import { useTodo } from '../lib/todo.js';
import { Cross, Book, Gear, Out, Users, Back, Star, Calendar, Up, Down, Home, More, Audio, Mic } from '../components/Icons.jsx';

const initials = (n = '') => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '•';
export default function Shell({ ctx, route, children }) {
  const { rows: sundays } = useRows('sundays');
  const current = route[0] === 'sunday' ? (route[1] ? sundays?.find((s) => s.id === route[1]) : defaultSunday(sundays)) : null;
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
  // One year for every page. Until someone picks a year, it is the year of the next service.
  const [year, setYear] = useYear();
  useEffect(() => { if (next) setDefaultYear(Number(next.date.slice(0, 4))); }, [next?.id]); // eslint-disable-line
  const yearMonths = months.filter((m) => m.startsWith(String(year)));
  const choirName = useChoirName();
  const [menuOpen, setMenuOpen] = useState(false);
  const [meOpen, setMeOpen] = useState(false);
  const phone = useMedia('(max-width: 900px)');
  const inbox = useInbox(ctx);
  const todo = useTodo(ctx);
  const unread = inbox?.unread.length || 0;
  const todoOpen = (todo || []).filter((t) => t.auto && !t.key.startsWith('msg')).length;
  // Number on the app icon (installed app): new messages + open to-dos
  useEffect(() => {
    const n = unread + todoOpen;
    try { if (navigator.setAppBadge) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {}); } catch { /* not supported */ }
  }, [unread, todoOpen]);
  useScrollHints();
  useEffect(() => { setMenuOpen(takeMenuAfterBack()); }, [route.join('/')]); // eslint-disable-line

  return (
    <div className="shell">
      <nav className={'months' + (menuOpen ? ' open' : '')} aria-label="Main menu">
        <div className="brand-row">
          <a className="brand" href="#/"><span className="brand-medal"><img src="./icon.svg" alt="" width={30} height={30} style={{ borderRadius: 8 }} /></span><span><span className="brand-title">One Accord</span>{choirName && <small className="brand-sub">{choirName}</small>}</span></a>
          <button className="btn small menu-toggle" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
            <span className="mt-ic" aria-hidden="true">{menuOpen
              ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 7h16M7 12h10M4 17h16" /></svg>}</span>
            {unread > 0 && !menuOpen && <span className="mt-count" aria-label={unread + ' new messages'}>{unread}</span>}
            <span className="mt-avatar" aria-hidden="true">{initials(ctx.myName)}</span>
            <span className="mt-label">{menuOpen ? 'Close' : 'Menu'}</span>
          </button>
          <span className="brand-orn" aria-hidden="true" />
          <span className="brand-sparkles" aria-hidden="true" />
          <span className="brand-sheen" aria-hidden="true" />
        </div>
        <div className="menu-main">
          <button className="nav" aria-expanded={meOpen} onClick={() => setMeOpen(!meOpen)} style={{ fontWeight: 700 }}>
            <Users />{ctx.myName}{ctx.leader && <span className="badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>Leader</span>}
            <span style={{ marginLeft: 'auto', display: 'flex' }}>{meOpen ? <Up width={14} /> : <Down width={14} />}</span>
          </button>
          {meOpen && (
            <div className="me-sub">
              <a className="nav" href="#/settings"><Gear />Settings</a>
              <button className="nav" onClick={ctx.logout}><Out />Sign out</button>
            </div>
          )}
          <a className={'nav area-home' + (section === '' ? ' on' : '')} href="#/"><Home />Home</a>
          <a className={'nav area-home' + (section === 'inbox' ? ' on' : '')} href="#/inbox"><Star />Inbox{unread > 0 && <span className="count">{unread}</span>}</a>
          <a className={'nav area-sched' + (section === 'services' ? ' on' : '')} href="#/services"><Calendar />Schedule</a>
          <a className={'nav area-events' + (section === 'calendar' ? ' on' : '')} href="#/calendar"><Calendar />Church calendar</a>
          <a className={'nav area-roster' + (section === 'roster' || section === 'schedule' ? ' on' : '')} href="#/roster"><Calendar />Roster &amp; attendance</a>
          <a className={'nav area-songs' + (section === 'mysongs' ? ' on' : '')} href="#/mysongs"><Star />My notes</a>
          {ctx.vocal && <a className={'nav area-songs' + (section === 'vocal' ? ' on' : '')} href="#/vocal"><Mic />Vocal training</a>}
          <a className={'nav area-songs' + (section === 'audio' ? ' on' : '')} href="#/audio"><Audio />My audio</a>
          <a className={'nav area-songs' + (section === 'library' ? ' on' : '')} href="#/library"><Book />Song library</a>
          <a className={'nav area-songs' + (section === 'favorites' ? ' on' : '')} href="#/favorites"><Star />Favourite lists</a>
          <a className={'nav area-bible' + (section === 'bible' ? ' on' : '')} href="#/bible"><Cross />Bible</a>
          <a className={'nav area-events' + (section === 'events' ? ' on' : '')} href="#/events"><Star />Upcoming events</a>
          {ctx.staff && <a className={'nav' + (section === 'admin' && route[1] !== 'report' ? ' on' : '')} href="#/admin"><Gear />{ctx.admin ? 'Admin tools' : 'Leader tools'}</a>}
          {ctx.can('report') && <a className={'nav' + (section === 'admin' && route[1] === 'report' ? ' on' : '')} href="#/admin/report"><Users />Faithfulness report</a>}
        </div>
        <div className="menu-months">
          <div className="row" style={{ justifyContent: 'space-between', padding: '0 4px 6px 10px', flexWrap: 'nowrap' }}>
            <span className="eyebrow" style={{ padding: 0 }}>Services</span>
            <span className="row" style={{ gap: 2, flexWrap: 'nowrap' }}>
              <button className="tiny" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>
              <b style={{ fontSize: 13 }}>{year}</b>
              <button className="tiny" aria-label="Next year" onClick={() => setYear(year + 1)}>›</button>
            </span>
          </div>
          {yearMonths.map((m) => {
            const colorIdx = Number(m.slice(5, 7)) - 1;
            return (
              <button key={m} className={'nav' + (m === shownMonth && section === 'sunday' ? ' on' : '')} onClick={() => { setMonth(m); const first = (sundays || []).filter((s) => monthKey(s.date) === m).sort((a, b) => a.date.localeCompare(b.date))[0]; if (first) go('sunday/' + first.id); }}>
                <span className="pip" style={{ background: MONTH_COLORS[colorIdx] }} />{monthName(m).replace(/ \d{4}$/, '')}
              </button>
            );
          })}
          {!yearMonths.length && <div className="empty">No services in {year} yet.</div>}
        </div>
      </nav>
      {(section === 'sunday' || onEvent) && (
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
        <div className="main-top">
          <UndoBar back={canBack ? goBack : null} />
          <Online ctx={ctx} />
        </div>
        {children}
      </main>
      <ToTop />
      {phone && (
        <nav className="tabbar" aria-label="Main sections">
          <a className={'area-home' + (section === '' ? ' on' : '')} href="#/"><Home width={22} height={22} /><span>Home</span></a>
          <a className={'area-sched' + (section === 'services' ? ' on' : '')} href="#/services"><Calendar width={22} height={22} /><span>Schedule</span></a>
          <a className={'tab-sunday' + (section === 'sunday' ? ' on' : '')} href={next ? '#/sunday/' + next.id : '#/sunday'} aria-label={next?.date === today ? 'Today’s service' : 'Next service'}><span className="tab-sunday-disc"><SundayIcon /></span><span>{next?.date === today ? 'Today' : 'Service'}</span></a>
          <a className={'area-roster' + (section === 'roster' || section === 'schedule' ? ' on' : '')} href="#/roster"><Users width={22} height={22} /><span>Roster</span></a>
          <a className={'area-bible' + (section === 'bible' ? ' on' : '')} href="#/bible"><Cross width={22} height={22} /><span>Bible</span></a>
          
        </nav>
      )}
    </div>
  );
}


function useMedia(q) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => { const mq = window.matchMedia(q); const on = () => setM(mq.matches); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on); }, [q]);
  return m;
}

// Rows of tabs or chips that scroll sideways get a soft fade on the side where more is hidden.
const SCROLLERS = '.seg, .monthbar, .letters, .sundays';
function useScrollHints() {
  useEffect(() => {
    const mark = (el) => {
      const more = el.scrollWidth - el.clientWidth > 2;
      el.classList.toggle('more-right', more && el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
      el.classList.toggle('more-left', more && el.scrollLeft > 2);
    };
    const all = () => document.querySelectorAll(SCROLLERS).forEach(mark);
    const onScroll = (e) => { if (e.target instanceof Element && e.target.matches(SCROLLERS)) mark(e.target); };
    let raf = 0;
    const mo = new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(all); });
    mo.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', all);
    all();
    return () => { mo.disconnect(); document.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', all); };
  }, []);
}

// A small sun rising over a line: "Sunday"
const SundayIcon = () => <svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M4 18h16" /><path d="M7.5 18a4.5 4.5 0 0 1 9 0" /><path d="M12 6.5v2.5M5.6 10.6l1.6 1.6M18.4 10.6l-1.6 1.6" /></svg>;
