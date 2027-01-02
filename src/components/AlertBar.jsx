import { useAlerts } from '../lib/alerts.js';
import { useInbox } from '../lib/inbox.js';
import { dayLabel } from '../lib/dates.js';
import { useLocal } from '../lib/useData.js';
import { X } from './Icons.jsx';
import { rpc, update, remove } from '../lib/db.js';

const box = (bg, fg) => ({ background: bg, color: fg, padding: '10px 32px', fontSize: 14, display: 'flex', alignItems: 'center', gap: 12, justifyContent: 'space-between', flexWrap: 'nowrap', borderBottom: '1px solid rgba(0,0,0,.05)' });

// In-app reminders. (Phone notifications come once the app has its own website.)
export default function AlertBar({ ctx }) {
  const a = useAlerts(ctx);
  const unread = useInbox(ctx)?.unread || [];
  const [hidden, setHidden] = useLocal('choir-hidden-alerts', []);
  if (!a) return null;
  const out = [];
  // New messages stay here until they are read (hidden while the Inbox itself is open)
  if (unread.length && !/^#\/inbox/.test(window.location.hash)) out.push(
    <div key="inbox" style={box('var(--info-soft)', 'var(--info-ink)')} role="status">
      <span><b>{unread.length === 1 ? 'You have a new message in your Inbox.' : `You have ${unread.length} new messages in your Inbox.`}</b> {unread[0].title}</span>
      <a className="btn small" href="#/inbox">Open inbox</a>
    </div>);
  const group = (list) => Object.values(list.reduce((acc, x) => { (acc[x.service.id] = acc[x.service.id] || { service: x.service, parts: [], note: x.note }).parts.push(x.part); return acc; }, {}));
  const clashIds = new Set(a.myClashes.map((c) => c.service.id));
  const week = a.myWeek.filter((x) => !clashIds.has(x.service.id));
  if (week.length) {
    const id = 'week-' + week.map((x) => x.part.id).join('-');
    if (!hidden.includes(id)) out.push(
      <div key={id} style={box('var(--accent-soft)', 'var(--accent-ink)')} role="status">
        <span><b>You’re ministering this week:</b> {group(week).map((g) => `${dayLabel(g.service.date)} (${g.parts.map((p) => p.name).join(', ')})`).join('; ')}. Can’t make it? Answer in <a href="#/roster/attend">Roster › Rehearsals &amp; attendance</a>.</span>
        <button className="tiny" aria-label="Hide" onClick={() => setHidden([...hidden, id])}><X width={16} /></button>
      </div>);
  }
  group(a.myClashes).forEach((c) => out.push(
    <div key={'clash-' + c.service.id} style={box('var(--danger-soft)', 'var(--danger-ink)')} role="alert">
      <span><b>You said you’re not coming on {dayLabel(c.service.date)}, but you’re scheduled for {c.parts.map((p) => p.name).join(' and ')}.</b> Have you told your choir leader and handed your part to someone? {c.note && <i>({c.note})</i>}</span>
      <a className="btn small" href="#/roster/attend">Check</a>
    </div>));
  a.incoming.forEach((x) => out.push(
    <div key={'swap-' + x.swap.id} style={box('var(--info-soft)', 'var(--info-ink)')} role="alert">
      <span><b>{x.swap.from_name} asks you to take over {x.part.name}</b> on {dayLabel(x.service.date)}.</span>
      <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
        <button className="btn small primary" onClick={() => rpc('accept_swap', { p_id: x.swap.id })}>Accept</button>
        <button className="btn small" onClick={() => update('swap_requests', x.swap.id, { status: 'declined' })}>Decline</button>
      </span>
    </div>));
  a.declined.forEach((x) => out.push(
    <div key={'dec-' + x.swap.id} style={box('var(--danger-soft)', 'var(--danger-ink)')} role="status">
      <span><b>{x.to?.name || 'They'} can’t take over {x.part.name}</b> on {dayLabel(x.service.date)}. You’re still scheduled. Ask someone else in the Roster.</span>
      <button className="tiny" aria-label="Hide" onClick={() => remove('swap_requests', x.swap.id)}><X width={16} /></button>
    </div>));
  if (ctx.can('roster')) {
    const n = a.doubles.length + a.notComing.length;
    if (n) out.push(
      <div key="admin" style={box('var(--warn-soft)', 'var(--warn-ink)')} role="status">
        <span><b>{n} {n === 1 ? 'thing needs' : 'things need'} your attention</b> in the coming services: {[a.doubles.length && `${a.doubles.length} planned twice`, a.notComing.length && `${a.notComing.length} scheduled but not coming`].filter(Boolean).join(', ')}.</span>
        <a className="btn small" href="#/admin/alerts">See</a>
      </div>);
  }
  return out.length ? <div>{out}</div> : null;
}
