import { useEffect, useState } from 'react';
import { usePushState, enablePush } from '../lib/push.js';

// Notifications are required (Bea): the app stays closed until this phone has them on.
// Only a phone/browser that technically cannot receive notifications may go on.
export default function NotifyGate({ children }) {
  const [state, refresh] = usePushState();
  const [later, setLater] = useState(() => sessionStorage.getItem('oa-notify-later') === '1');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', again); window.addEventListener('focus', again);
    return () => { document.removeEventListener('visibilitychange', again); window.removeEventListener('focus', again); };
  }, []); // eslint-disable-line
  if (state === null) return null;
  if (state === 'on' || state === 'demo' || state === 'unsupported' || (state === 'ios-install' && later)) return children;
  const turnOn = async () => { setBusy(true); setMsg(''); try { await enablePush(); } catch (e) { setMsg(e.message); } finally { setBusy(false); refresh(); } };
  return (
    <div className="notify-gate">
      <div className="notify-gate-card">
        <img src="./icon.svg" alt="" width={64} height={64} style={{ borderRadius: 16 }} />
        <h1>Turn on notifications</h1>
        {state === 'off' && <p>One Accord needs notifications to remind you of your turns, song lists, rehearsals, swaps and messages from the church. Please allow them to continue.</p>}
        {state === 'denied' && <p>Notifications are blocked for One Accord on this phone. Open the phone settings › Apps (or the browser’s site settings) › One Accord › Notifications, choose <b>Allow</b>, then come back here.</p>}
        {state === 'ios-install' && <p>On iPhone, One Accord must be on your home screen first. Open this page in <b>Safari</b> (if you are in another app or browser, choose “Open in Safari”). In Safari tap the Share button (square with an arrow), scroll down, tap <b>Add to Home Screen</b> and <b>Add</b>. Then open One Accord from the home screen.</p>}
        {state === 'off' && <button className="btn primary big" disabled={busy} onClick={turnOn}>{busy ? 'One moment…' : 'Turn on notifications'}</button>}
        {state === 'denied' && <button className="btn primary big" onClick={() => { setMsg(''); refresh(); }}>I have allowed them, check again</button>}
        {state === 'ios-install' && <button className="btn ghost" onClick={() => { sessionStorage.setItem('oa-notify-later', '1'); setLater(true); }}>I can’t do this now, open the app</button>}
        {msg && <p role="status" className="notify-gate-msg">{msg}</p>}
      </div>
    </div>
  );
}
