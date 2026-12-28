import { useEffect, useState } from 'react';
import { useServiceTime, startOfDay } from '../lib/programme.js';
import { longLabel } from '../lib/dates.js';

// Countdown hero: the next service in big letters with a live countdown.
const pad = (n) => String(n).padStart(2, '0');
function startOf(s, usual) {
  const m = /(\d{1,2})[:.h](\d{2})/.exec(startOfDay(s, usual));
  return new Date(`${s.date}T${m ? pad(+m[1]) + ':' + m[2] : '10:00'}:00`);
}
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const AV = ['#E2B867', '#9FB6E6', '#7FD1B9', '#F09AAE', '#C9A7E8'];

export default function HomeHero({ next, parts, myNext, isSunday }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const usual = useServiceTime();
  if (!next) return null;
  const start = startOf(next, usual);
  let left = Math.max(0, start.getTime() - now);
  const d = Math.floor(left / 864e5); left -= d * 864e5;
  const h = Math.floor(left / 36e5); left -= h * 36e5;
  const m = Math.floor(left / 6e4); left -= m * 6e4;
  const sec = Math.floor(left / 1000);
  const started = start.getTime() <= now;
  const over = now - start.getTime() > 4 * 36e5; // nobody writes down when a service ends
  const people = [...new Set((parts || []).filter((p) => p.singer).flatMap((p) => p.singer.split(/,|&|\/| and /i).map((x) => x.trim()).filter(Boolean)))];
  const mine = myNext && myNext.s.id === next.id ? myNext : null;
  return (
    <a className="hero-card" href={'#/sunday/' + next.id}>
      <span className="hero-glow g1" /><span className="hero-glow g2" /><span className="hero-glow g3" />
      <div className="hero-in">
        <div className="hero-eyebrow">{started && !over ? <><span className="pulse">●</span> SERVICE IS ON</> : isSunday ? 'TODAY' : next.kind === 'event' ? 'NEXT EVENT' : 'NEXT SERVICE'}</div>
        <div className="hero-title">{next.kind === 'event' && next.title ? next.title : longLabel(next.date)}</div>
        {next.kind === 'event' && next.title && <div className="hero-sub">{longLabel(next.date)}</div>}
        {!started && (
          <div className="hero-count" role="timer" aria-label={`${d} days ${h} hours ${m} minutes until the service`}>
            {d > 0 && <span><b>{d}</b><small>{d === 1 ? 'day' : 'days'}</small></span>}
            <span><b>{pad(h)}</b><small>hours</small></span>
            <span><b>{pad(m)}</b><small>min</small></span>
            {d === 0 && <span><b>{pad(sec)}</b><small>sec</small></span>}
          </div>
        )}
        {mine && <div className="hero-mine">You: {mine.part.name}{mine.part.band_key ? ' · Key ' + mine.part.band_key : ''}</div>}
        <div className="hero-foot">
          <span className="hero-avs" aria-label={people.length ? 'Serving: ' + people.join(', ') : undefined}>
            {people.slice(0, 6).map((p, i) => <span key={p} className="hero-av" style={{ background: AV[i % AV.length] }} title={p}>{initials(p)}</span>)}
            {people.length > 6 && <span className="hero-av more">+{people.length - 6}</span>}
          </span>
          <span className="hero-btn">Open the service ›</span>
        </div>
      </div>
    </a>
  );
}
