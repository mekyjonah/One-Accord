import { useEffect, useState } from 'react';
import { useLocal } from '../lib/useData.js';
import { useProgramme, useTemplate, plannedTimes, hhmm } from '../lib/programme.js';
import { X } from './Icons.jsx';

// Notes from the moderator to media and band ("Skip song 3"). New ones stay until hidden; older than 4 hours go away.
export function LiveNoteBar({ sundayId, dark }) {
  const { notes } = useProgramme(sundayId);
  const [hidden, setHidden] = useLocal('choir-hidden-notes', []);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60000); return () => clearInterval(t); }, []);
  const fresh = notes.filter((n) => Date.now() - new Date(n.created_at).getTime() < 4 * 3600e3 && !hidden.includes(n.id));
  if (!fresh.length) return null;
  return (
    <div className={'live-notes' + (dark ? ' dark' : '')} role="alert">
      {fresh.slice(0, 3).map((n) => (
        <div key={n.id} className="live-note">
          <span><b>Moderator{n.from_name ? ` (${n.from_name})` : ''}:</b> {n.text} <span className="muted" style={{ fontSize: 12 }}>{new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></span>
          <button className="tiny" aria-label="Hide note" onClick={() => setHidden([...hidden.slice(-50), n.id])}><X width={16} /></button>
        </div>
      ))}
    </div>
  );
}

// The running order for media and band: what's on now and what comes next, updated live.
export function RunningOrderMini({ sundayId, parts }) {
  const { items, live } = useProgramme(sundayId);
  const tpl = useTemplate();
  const [open, setOpen] = useLocal('choir-ro-open', false);
  if (!items.length) return null;
  const times = plannedTimes(items, tpl.start);
  const partsById = Object.fromEntries(parts.map((p) => [p.id, p]));
  const cur = items.findIndex((x) => x.id === live?.item_id);
  const name = (it) => partsById[it.part_id]?.name || it.title || 'Untitled';
  return (
    <section className="card ro-mini" style={{ marginBottom: 18 }}>
      <button className="ro-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <b>Running order</b>
        <span className="muted" style={{ fontSize: 14 }}>
          {cur >= 0 ? <>Now: <b style={{ color: 'var(--ink)' }}>{name(items[cur])}</b>{items[cur + 1] && <> · next: {name(items[cur + 1])}</>}</> : `${hhmm(times[0].start)} – ${hhmm(times.at(-1).end)} · ${items.length} items`}
        </span>
        <span className="chev">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <ol className="ro-list">
          {items.map((it, i) => {
            const p = partsById[it.part_id];
            return (
              <li key={it.id} className={i === cur ? 'now' : i < cur ? 'past' : ''}>
                <span className="prog-time">{hhmm(times[i].start)}</span>
                <span className="dot" style={{ background: p?.color || '#C9BFB4' }} />
                <span style={{ flex: 1 }}>{name(it)}{(p?.singer || it.person) && <span className="muted"> · {p ? p.singer : it.person}</span>}</span>
                {i === cur && <span className="badge" style={{ background: 'var(--ok-soft)', color: 'var(--ok-ink)' }}>Now</span>}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
