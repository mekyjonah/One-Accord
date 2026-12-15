import { useState } from 'react';
import { signIn, rpc, DEMO } from '../lib/db.js';
import { useChoirName } from '../lib/useData.js';

export default function Login({ onDone }) {
  const [pw, setPw] = useState('');
  const [admin, setAdmin] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const choirName = useChoirName();
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await signIn(admin, pw); onDone(); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="center">
      <form className="login" onSubmit={submit}>
        <div className="row" style={{ gap: 12 }}>
          <img src="./icon.svg" alt="" width={56} height={56} style={{ borderRadius: 14, boxShadow: '0 4px 14px rgba(62,26,69,.25)' }} />
          <div>
            <h1 style={{ margin: 0, fontSize: 22 }}>One Accord</h1>
            <div className="muted" style={{ fontSize: 14 }}>{choirName ? choirName + ' · ' : ''}songs for every Sunday</div>
          </div>
        </div>
        <label className="field">{admin ? 'Admin password' : 'Choir password'}
          <input className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        </label>
        {err && <div className="error" role="alert">{err}</div>}
        <button className="btn primary" disabled={busy || !pw}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <button type="button" className="btn ghost small" onClick={() => setAdmin(!admin)}>{admin ? 'I’m in the choir, band or media team' : 'I’m the admin'}</button>
      </form>
    </div>
  );
}

export function MemberLogin({ members, onDone, onCancel }) {
  const [sel, setSel] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const list = [...members].filter((m) => m.active !== false).sort((a, b) => a.name.localeCompare(b.name));
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const ok = await rpc('redeem_member_code', { p_member: sel, p_code: code.trim() }); if (ok === false) throw new Error('Wrong or expired code'); onDone(sel); }
    catch { setErr('That code doesn’t match your name, or it was already used. Ask the admin for a new code.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="center">
      <form className="login" onSubmit={submit}>
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: 22 }}>Who are you?</h1>
          <div className="muted" style={{ fontSize: 14 }}>Choose your name and type your personal code. <b>No code yet? Ask the admin for one.</b> Each code works once.</div>
        </div>
        <label className="field">Your name
          <select className="input" value={sel} onChange={(e) => setSel(e.target.value)}>
            <option value="">Choose your name…</option>
            {list.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label className="field">Your code from the admin
          <input className="input" inputMode="numeric" autoComplete="one-time-code" placeholder="6 digits" value={code} onChange={(e) => setCode(e.target.value)} style={{ letterSpacing: '0.2em', fontSize: 18 }} />
        </label>
        {err && <div className="error" role="alert">{err}</div>}
        <button className="btn primary" disabled={!sel || code.trim().length < 6 || busy}>{busy ? 'Checking…' : 'Continue'}</button>
        {DEMO && <div className="muted" style={{ fontSize: 12 }}>Demo: sign in as admin, open Admin › Members and tap “New sign-in code”.</div>}
        <button type="button" className="btn ghost small" onClick={onCancel}>Back to the start</button>
        {!list.length && <div className="muted" style={{ fontSize: 13 }}>The admin hasn’t added any members yet.</div>}
      </form>
    </div>
  );
}
