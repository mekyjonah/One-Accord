import { useEffect, useState } from 'react';
import { reloadEverything, isOffline } from '../lib/db.js';
import { X } from './Icons.jsx';

const onStage = () => /^#\/stage\b/.test(window.location.hash); // never on the projector

// Says so when a change was not saved or the internet is gone. Without this, a tap would simply do nothing.
export default function Notices() {
  const [offline, setOffline] = useState(navigator.onLine === false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const failed = (e) => { if (e.reason?.notSaved) { e.preventDefault(); setMsg(e.reason.message); } else if (isOffline(e.reason)) setOffline(true); };
    const load = (e) => { if (e.detail) setOffline(true); };
    const on = () => setOffline(false); const off = () => setOffline(true);
    window.addEventListener('unhandledrejection', failed);
    window.addEventListener('oa-load-failed', load);
    window.addEventListener('oa-load-ok', on);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('unhandledrejection', failed);
      window.removeEventListener('oa-load-failed', load);
      window.removeEventListener('oa-load-ok', on);
      window.removeEventListener('online', on); window.removeEventListener('offline', off);
    };
  }, []);
  useEffect(() => { if (!msg) return undefined; const id = setTimeout(() => setMsg(''), 9000); return () => clearTimeout(id); }, [msg]);
  if (onStage() || (!msg && !offline)) return null;
  return (
    <div className="notices">
      {msg && <div className="notice bad" role="alert"><span>{msg}</span><button className="tiny" aria-label="Hide" onClick={() => setMsg('')}><X width={16} /></button></div>}
      {offline && !msg && (
        <div className="notice" role="status"><span>No internet. You may see old information, and changes are not saved.</span>
          <button className="btn small" onClick={() => { setOffline(navigator.onLine === false); reloadEverything(); }}>Try again</button></div>
      )}
    </div>
  );
}

// Shown instead of an empty page when the app opens without internet.
export function NoConnection({ onRetry }) {
  return (
    <div className="center no-connection">
      <div className="login">
        <h1 style={{ margin: 0, fontSize: 22 }}>No internet</h1>
        <div className="muted">The app can’t reach your church’s songs and roster. You are still signed in. Please check your connection.</div>
        <button className="btn primary" onClick={onRetry}>Try again</button>
      </div>
    </div>
  );
}
