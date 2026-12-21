import { useState } from 'react';
import { usePushState, enablePush, disablePush, testPush } from '../lib/push.js';
import { useLocal } from '../lib/useData.js';

// "Notifications on this phone": each phone has to allow them once.
export default function NotifyCard({ compact = false }) {
  const [state, refresh] = usePushState();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useLocal('choir-notify-hint-hidden', false);
  if (!state || (compact && (hidden || state !== 'off'))) return null;
  const run = async (fn, ok) => { setBusy(true); setMsg(''); try { await fn(); setMsg(ok); } catch (e) { setMsg(e.message); } finally { setBusy(false); refresh(); } };
  return (
    <section className={'card notify-card' + (compact ? ' compact' : '')}>
      <h2>🔔 Reminders on this phone</h2>
      {state === 'on' && <p>Notifications are <b>on</b> for this phone. You get the reminders the admin has switched on.</p>}
      {state === 'off' && <p>Get a reminder on your phone when it is your turn, when your song list is still empty, for rehearsals and the song of the week.</p>}
      {state === 'denied' && <p>Notifications are blocked for this app. Open the phone settings › Apps (or the browser’s site settings) › One Accord › Notifications, allow them, then come back here.</p>}
      {state === 'ios-install' && <p>On iPhone, first add the app to your home screen: open this page in Safari, tap the Share button (square with an arrow), then “Add to Home Screen”. Open One Accord from the home screen and come back here.</p>}
      {state === 'unsupported' && <p>This browser cannot show notifications. Try Chrome on Android, or the app from the home screen on iPhone.</p>}
      {state === 'demo' && <p className="muted">Not available in the demo.</p>}
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {state === 'off' && <button className="btn primary" disabled={busy} onClick={() => run(enablePush, 'Done. Notifications are on.')}>Turn on notifications</button>}
        {state === 'on' && <button className="btn" disabled={busy} onClick={() => run(testPush, 'Sent. It should appear in a few seconds.')}>Send me a test</button>}
        {state === 'on' && !compact && <button className="btn ghost" disabled={busy} onClick={() => run(disablePush, 'Notifications are off for this phone.')}>Turn off</button>}
        {compact && <button className="btn ghost" onClick={() => setHidden(true)}>Not now</button>}
      </div>
      {msg && <p role="status" className="sow-msg">{msg}</p>}
    </section>
  );
}
