import { useEffect, useRef, useState } from 'react';

// For the admin and leaders with the members right: how many people have the app open right now. Tap for the names.
export default function Online({ ctx }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (e.key === 'Escape' || (e.type === 'pointerdown' && !box.current?.contains(e.target))) setOpen(false); };
    window.addEventListener('pointerdown', away); window.addEventListener('keydown', away);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', away); };
  }, [open]);
  if (!ctx.online?.length) return null;
  const others = ctx.online.filter((k) => k !== ctx.onlineKey).map((k) => ({ k, name: k === 'admin' ? 'Admin' : ctx.members.find((m) => m.id === k)?.name }))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  return (
    <div className="online" ref={box}>
      <button type="button" className="online-chip" aria-expanded={open} onClick={() => setOpen(!open)}><i aria-hidden="true" /><b>{ctx.online.length}</b> <span>online</span></button>
      {open && (
        <div className="online-list" role="dialog" aria-label="In the app right now">
          <b>In the app right now</b>
          <ul>
            {ctx.online.includes(ctx.onlineKey) && <li><i aria-hidden="true" /><span>You</span></li>}
            {others.map((o) => <li key={o.k}><i aria-hidden="true" />{o.name ? <span data-no-translate="">{o.name}</span> : <span>Someone new</span>}</li>)}
          </ul>
          <small className="muted">Only the admin and leaders for the members see this list. A person disappears when they close the app or put it in the background.</small>
        </div>
      )}
    </div>
  );
}
