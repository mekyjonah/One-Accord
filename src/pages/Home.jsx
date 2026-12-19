import { useMemo, useState } from 'react';
import { useRows, go } from '../lib/useData.js';
import { store } from '../lib/store.js';
import { defaultSunday } from '../lib/sundays.js';
import { useAlerts, isMine, statusOf } from '../lib/alerts.js';
import { dayLabel, longLabel, todayISO } from '../lib/dates.js';
import { fold } from '../lib/sheet.js';
import { useBibleIndex, parseRef, formatRef, defaultVersion } from '../lib/bible.js';
import { Search, Music, Calendar, Cross, Star, Users, Screen, Away, Audio } from '../components/Icons.jsx';

// Home: what this person needs next, in plain words. One search box finds everything.
const hour = new Date().getHours();
const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

// Quick start: the same four boxes for everyone, then one box for each of the person's jobs.
const ROLE_BUTTONS = {
  choir: { label: 'Sunday songs', sub: 'The song lists of the next service', icon: Music, view: 'choir' },
  band: { label: 'Band sheets', sub: 'Songs with chords and keys', icon: Music, view: 'band' },
  media: { label: 'Service plan', sub: 'The whole service in order', icon: Screen, view: 'media' },
  moderator: { label: 'Service plan', sub: 'In order, with Start and timers', icon: Calendar, view: 'moderator' },
  pastor: { label: 'My sermon', sub: 'Title, readings, outline', icon: Cross, view: 'pastor' },
};

export default function Home({ ctx }) {
  const { rows: sundays } = useRows('sundays');
  const { rows: songs } = useRows('songs');
  const { rows: rehearsals } = useRows('rehearsals');
  const { rows: att } = useRows('attendance');
  const { rows: abs } = useRows('absences');
  const next = defaultSunday(sundays);
  const { rows: nextParts } = useRows('sunday_parts', { sunday_id: next?.id || '__none__' });
  const { rows: allParts } = useRows('sunday_parts');
  const alerts = useAlerts(ctx);
  const idx = useBibleIndex();
  const [q, setQ] = useState('');
  const today = todayISO();

  const openSunday = (view) => { if (view) store.set('choir-view', JSON.stringify(view)); if (next) go('sunday/' + next.id); };

  // My next turn (any role) from today on
  const myNext = useMemo(() => {
    if (!ctx.me || !sundays || !allParts) return null;
    const byId = Object.fromEntries(sundays.map((s) => [s.id, s]));
    return allParts.filter((p) => byId[p.sunday_id]?.date >= today && isMine(p.singer, ctx.me))
      .map((p) => ({ part: p, s: byId[p.sunday_id] })).sort((a, b) => a.s.date.localeCompare(b.s.date))[0] || null;
  }, [ctx.me, sundays, allParts, today]);

  // To do
  const todo = [];
  if (alerts) {
    alerts.incoming.forEach((x) => todo.push({ key: 'sw' + x.swap.id, color: 'var(--blue)', text: `${x.swap.from_name} asks you to take over ${x.part.name} on ${dayLabel(x.service.date)}`, href: '#/roster' }));
    alerts.myClashes.forEach((c) => todo.push({ key: 'cl' + c.part.id, color: 'var(--danger)', text: `You're not coming on ${dayLabel(c.service.date)} but you lead ${c.part.name}. Ask someone to swap`, href: '#/roster' }));
  }
  const nextReh = (rehearsals || []).filter((r) => r.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (ctx.me && nextReh && att && abs && !statusOf(ctx.me, nextReh, att, abs)) todo.push({ key: 'reh', color: 'var(--blue)', text: `Are you coming to the rehearsal on ${dayLabel(nextReh.date)}${nextReh.time ? ' at ' + nextReh.time : ''}?`, href: '#/roster/attend' });
  if (myNext && myNext.part.kind !== 'moderator' && myNext.part.kind !== 'pastor' && myNext.s.date <= addWeek(today)) todo.push({ key: 'songs', color: 'var(--gold)', text: `Check the songs for ${myNext.part.name} on ${dayLabel(myNext.s.date)}`, href: '#/sunday/' + myNext.s.id });
  if (ctx.staff && alerts?.doubles?.length) todo.push({ key: 'dbl', color: 'var(--danger)', text: `${alerts.doubles.length} ${alerts.doubles.length === 1 ? 'person is' : 'people are'} planned twice in one service`, href: '#/admin' });

  const results = useSearch(q, { songs, members: ctx.members, sundays, idx });
  const roleKeys = ctx.roles.length ? ctx.roles : ['choir'];
  const myAway = ctx.me ? (abs || []).filter((a) => a.member_id === ctx.me.id && a.end_date >= today).sort((a, b) => a.start_date.localeCompare(b.start_date))[0] : null;
  const isSunday = next && next.date === today;

  return (
    <div className="home">
      <header className="home-head">
        <div className="muted">{greeting}</div>
        <h1>{ctx.admin ? 'Admin' : ctx.me?.name || 'Welcome'}</h1>
      </header>

      <label className="home-search">
        <Search width={18} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search songs, people, Bible…" aria-label="Search everything" />
      </label>

      {q.trim() ? <Results results={results} q={q} /> : (
        <>
          {next && (
            <a className="home-next" href={'#/sunday/' + next.id}>
              <div className="eyebrow" style={{ padding: 0 }}>{isSunday ? 'Today' : 'Next service'}</div>
              <div className="home-next-title">{longLabel(next.date)}</div>
              <div className="muted small">{summary(nextParts)}</div>
              {myNext && myNext.s.id === next.id && <div className="home-mine">You: {myNext.part.name}{myNext.part.band_key ? ' · Key ' + myNext.part.band_key : ''}</div>}
              <span className="home-open">Open the service ›</span>
            </a>
          )}

          {!!todo.length && (
            <section>
              <h2 className="home-h">To do</h2>
              <div className="home-todo">
                {todo.map((t) => <a key={t.key} href={t.href}><i style={{ background: t.color }} /><span>{t.text}</span><b>›</b></a>)}
              </div>
            </section>
          )}

          <section>
            <h2 className="home-h">Quick start</h2>
            <div className="home-roles">
              <a className="home-role role-notes" href="#/mysongs"><Star width={22} height={22} /><b>My notes</b><small>Song ideas, favourites, voice notes</small></a>
              <a className="home-role role-roster" href="#/roster/mine"><Calendar width={22} height={22} /><b>When do I serve?</b><small>{myNext ? `Next: ${dayLabel(myNext.s.date)}, ${myNext.part.name}` : 'My roster'}</small></a>
              <a className="home-role role-bible" href="#/bible"><Cross width={22} height={22} /><b>Bible</b><small>Read, search and mark verses</small></a>
              <a className="home-role role-away" href="#/roster/attend/away"><Away width={22} height={22} /><b>My absence</b><small>{myAway ? `Away ${shortRange(myAway)}` : 'Tell the choir when you’re away'}</small></a>
              {roleKeys.filter((r) => !(r === 'media' && roleKeys.includes('moderator'))).map((r) => { const b = ROLE_BUTTONS[r]; if (!b) return null; const I = b.icon; return (
                <button key={r} className={'home-role role-' + r} onClick={() => openSunday(b.view)}><I width={22} height={22} /><b>{b.label}</b><small>{b.sub}</small></button>
              ); })}
            </div>
          </section>

          <section>
            <h2 className="home-h">Everything</h2>
            <div className="home-links">
              <a href="#/services"><Calendar /><span>Schedule</span></a>
              <a href="#/library"><Music /><span>Song library</span></a>
              <a href="#/audio"><Audio /><span>Audio</span></a>
              <a href="#/roster"><Users /><span>Roster &amp; attendance</span></a>
              <a href="#/bible"><Cross /><span>Bible</span></a>
              <a href="#/events"><Star /><span>Upcoming events</span></a>
              {ctx.staff && <a href="#/admin"><Users /><span>{ctx.admin ? 'Admin tools' : 'Leader tools'}</span></a>}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

const addWeek = (iso) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + 7); return d.toISOString().slice(0, 10); };
function summary(parts) {
  if (!parts) return '';
  const mod = parts.find((p) => p.kind === 'moderator')?.singer; const pas = parts.find((p) => p.kind === 'pastor')?.singer;
  return [mod && 'Moderator ' + mod, pas && (/^pastor\b/i.test(pas) ? pas : 'Pastor ' + pas)].filter(Boolean).join(' · ') || 'Tap to see the song lists';
}

function useSearch(q, { songs, members, sundays, idx }) {
  return useMemo(() => {
    const t = fold(q.trim());
    if (t.length < 2) return null;
    const songHits = (songs || []).filter((s) => !s.archived && (fold(s.title).includes(t) || fold(s.lyrics || '').includes(t))).slice(0, 8);
    const people = (members || []).filter((m) => m.active !== false && fold(m.name).includes(t)).slice(0, 6);
    const days = (sundays || []).filter((s) => fold(dayLabel(s.date) + ' ' + longLabel(s.date) + ' ' + (s.title || '')).includes(t)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
    const ref = parseRef(q, idx || null);
    return { songs: songHits, people, days, ref: ref && { ref, label: formatRef(ref, idx) } };
  }, [q, songs, members, sundays, idx]);
}

function Results({ results, q }) {
  if (!results) return <p className="muted small">Type at least two letters.</p>;
  const { songs, people, days, ref } = results;
  const none = !songs.length && !people.length && !days.length && !ref;
  const openBible = () => { store.set('bible-pos', JSON.stringify({ v: defaultVersion(), b: ref.ref.book, c: ref.ref.chapter, ...(ref.ref.from ? { verse: ref.ref.from } : null) })); go('bible'); };
  return (
    <div className="home-results">
      {none && <p className="muted">Nothing found for “{q}”. Try fewer letters.</p>}
      {ref && <><h3 className="res-h res-bible">Bible</h3><button className="res" onClick={openBible}><span className="res-ic res-bible-bg"><Cross width={16} /></span><span>{ref.label}<small>Open in the Bible</small></span></button></>}
      {!!people.length && <><h3 className="res-h res-people">People</h3>{people.map((m) => <a key={m.id} className="res" href="#/roster/person"><span className="res-ic res-people-bg">{m.name.slice(0, 1)}</span><span>{m.name}<small>See turns in By person</small></span></a>)}</>}
      {!!songs.length && <><h3 className="res-h res-songs">Songs</h3>{songs.map((s) => <a key={s.id} className="res" href={'#/library/' + s.id}><span className="res-ic res-songs-bg"><Music width={16} /></span><span>{s.title}<small>{[s.language, s.default_key && 'Key ' + s.default_key].filter(Boolean).join(' · ') || 'Song'}</small></span></a>)}</>}
      {!!days.length && <><h3 className="res-h res-roster">Sundays &amp; events</h3>{days.map((s) => <a key={s.id} className="res" href={'#/sunday/' + s.id}><span className="res-ic res-roster-bg"><Calendar width={16} /></span><span>{s.kind === 'event' ? s.title || 'Event' : longLabel(s.date)}<small>{s.kind === 'event' ? dayLabel(s.date) : 'Service'}</small></span></a>)}</>}
    </div>
  );
}

function shortRange(a) {
  const f = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return a.start_date === a.end_date ? f(a.start_date) : `${f(a.start_date)} – ${f(a.end_date)}`;
}
