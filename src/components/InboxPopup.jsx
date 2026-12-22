import { useState } from 'react';
import { useInbox, markRead } from '../lib/inbox.js';

// When the app opens: the newest unread encouragement from the admin as a pop-up.
export default function InboxPopup({ ctx }) {
  const box = useInbox(ctx);
  const [skipped, setSkipped] = useState(() => { try { return JSON.parse(sessionStorage.getItem('oa-inbox-later') || '[]'); } catch { return []; } });
  if (!box) return null;
  const m = box.unread.find((x) => x.kind === 'encourage' && !skipped.includes(x.id)) || box.unread.find((x) => !skipped.includes(x.id));
  if (!m) return null;
  const later = () => { const s = [...skipped, m.id]; setSkipped(s); sessionStorage.setItem('oa-inbox-later', JSON.stringify(s)); };
  const done = () => { markRead(ctx, m); later(); };
  return (
    <>
      <div className="am-scrim" onClick={later} />
      <div className={'inbox-pop' + (m.kind === 'encourage' ? ' encourage' : '')} role="dialog" aria-modal="true" aria-label="Message">
        <div className="inbox-pop-eyebrow">{m.kind === 'encourage' ? '✦ A word for your week' : 'New message'}</div>
        {m.title && <h2>{m.title}</h2>}
        <p>{m.body}</p>
        <small>{m.author_name || 'Admin'}</small>
        <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
          <a className="btn ghost" href="#/inbox" onClick={later}>Open inbox</a>
          <button className="btn primary" onClick={done}>{m.kind === 'encourage' ? 'Amen 🙏' : 'Got it'}</button>
        </div>
      </div>
    </>
  );
}
