import { useState } from 'react';
import { useRows } from '../lib/useData.js';
import { dayLabel } from '../lib/dates.js';
import { getLocale } from '../lib/i18n.js';

const STATUS = { pending: 'Waiting for an answer', accepted: 'Swapped', declined: 'Declined', cancelled: 'Cancelled' };
const when = (iso) => new Date(iso).toLocaleDateString(getLocale(), { day: 'numeric', month: 'short', year: 'numeric' });

// Every swap request and what became of it. Members see their own; the admin and roster planners see everyone's.
export default function SwapHistory({ ctx }) {
  const all = ctx.can('roster');
  const [who, setWho] = useState(all ? '' : ctx.me?.id || '');
  const { rows, error } = useRows('swap_log');
  if (error) return <p className="muted">The swaps could not be loaded. Please try again later.</p>;
  if (!rows) return <p className="muted">Loading…</p>;
  const list = rows.filter((w) => !who || w.from_member === who || w.to_member === who).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const done = list.filter((w) => w.status === 'accepted');
  // How often with whom: for one person the other names, for everyone the pairs
  const count = {};
  done.forEach((w) => { const k = who ? (w.from_member === who ? w.to_name : w.from_name) : [w.from_name, w.to_name].sort((a, b) => a.localeCompare(b)).join(' & '); count[k] = (count[k] || 0) + 1; });
  const pairs = Object.entries(count).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return (
    <>
      {all && (
        <label className="card row swap-who">
          <b>Show the swaps of</b>
          <select className="input" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Person">
            <option value="">Everyone</option>
            {[...ctx.members].sort((a, b) => a.name.localeCompare(b.name)).map((m) => <option key={m.id} value={m.id} data-no-translate="">{m.name}</option>)}
          </select>
        </label>
      )}
      {!list.length && <p className="muted">No swaps yet. When someone asks another person to take over, it stays here.</p>}
      {!!pairs.length && (
        <section className="card swap-sum">
          <b>{who ? 'Swapped with' : 'Who swapped with whom'}</b>
          <ul>{pairs.map(([n, c]) => <li key={n}><span data-no-translate="">{n}</span> <b>{c}×</b></li>)}</ul>
        </section>
      )}
      {list.map((w) => (
        <article key={w.id} className="card swap-row">
          <div className="row">
            <b data-no-translate="">{w.from_name} → {w.to_name}</b>
            <span className={'badge swap-' + w.status}>{STATUS[w.status] || w.status}</span>
          </div>
          <div><span data-no-translate="">{w.part_name}</span>{w.service_date && <> · {dayLabel(w.service_date)} {w.service_date.slice(0, 4)}</>}{w.service_name && <span className="muted" data-no-translate=""> · {w.service_name}</span>}</div>
          <small className="muted"><span>Asked on</span> {when(w.created_at)}{w.answered_at && <> · <span>answered on</span> {when(w.answered_at)}</>}</small>
        </article>
      ))}
    </>
  );
}
