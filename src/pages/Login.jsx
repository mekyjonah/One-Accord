import { useState } from 'react';
import { signIn, rpc, DEMO, isOffline, churchCode, registerChurch } from '../lib/db.js';
import { useChoirName } from '../lib/useData.js';

export default function Login({ onDone }) {
  const [pw, setPw] = useState('');
  const [admin, setAdmin] = useState(false);
  const [code, setCode] = useState(churchCode());
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [register, setRegister] = useState(false);
  const choirName = useChoirName();
  if (register) return <RegisterChurch onDone={onDone} onCancel={() => setRegister(false)} />;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await signIn(admin, pw, code); onDone(); } catch (x) { setErr(x.message); } finally { setBusy(false); }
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
        {!DEMO && (
          <label className="field">Church code
            <input className="input" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="e.g. newlife" value={code} onChange={(e) => setCode(e.target.value.toLowerCase().replace(/\s+/g, ''))} />
          </label>
        )}
        <label className="field">{admin ? 'Admin password' : 'Church password'}
          <input className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        </label>
        {err && <div className="error" role="alert">{err}</div>}
        <button className="btn primary" disabled={busy || !pw}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <button type="button" className="btn ghost small" onClick={() => setAdmin(!admin)}>{admin ? 'I’m a member (choir, band, media…)' : 'I’m the admin'}</button>
        {!DEMO && <button type="button" className="btn ghost small" onClick={() => setRegister(true)}>Register a new church</button>}
      </form>
    </div>
  );
}

const slug = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);

function RegisterChurch({ onDone, onCancel }) {
  const [f, setF] = useState({ name: '', code: '', email: '', adminPassword: '', membersPassword: '' });
  const [codeTouched, setCodeTouched] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value, ...(k === 'name' && !codeTouched ? { code: slug(e.target.value) } : {}) }));
  const ok = f.name.trim().length > 1 && /^[a-z0-9-]{3,30}$/.test(f.code) && f.email.includes('@') && f.adminPassword.length >= 8 && f.membersPassword.length >= 6;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await registerChurch(f); onDone(); } catch (x) { setErr(x.message); setBusy(false); }
  };
  return (
    <div className="center">
      <form className="login" onSubmit={submit}>
        <h1 style={{ margin: 0, fontSize: 22 }}>Register a new church</h1>
        <div className="muted" style={{ fontSize: 14 }}>Your church gets its own songs, roster, members and storage. Nobody from another church can see them.</div>
        <label className="field">Church name
          <input className="input" value={f.name} onChange={set('name')} placeholder="e.g. Grace Chapel Berlin" autoFocus />
        </label>
        <label className="field">Church code <small className="muted">members type this when they sign in</small>
          <input className="input" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={f.code} onChange={(e) => { setCodeTouched(true); setF((x) => ({ ...x, code: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })); }} placeholder="e.g. grace-berlin" />
        </label>
        <label className="field">Your email <small className="muted">only to contact you about your account</small>
          <input className="input" type="email" autoComplete="email" value={f.email} onChange={set('email')} />
        </label>
        <label className="field">Admin password <small className="muted">only for you, at least 8 characters</small>
          <input className="input" type="password" autoComplete="new-password" value={f.adminPassword} onChange={set('adminPassword')} />
        </label>
        <label className="field">Church password <small className="muted">shared with your members, at least 6 characters</small>
          <input className="input" type="password" autoComplete="new-password" value={f.membersPassword} onChange={set('membersPassword')} />
        </label>
        {err && <div className="error" role="alert">{err}</div>}
        <button className="btn primary" disabled={busy || !ok}>{busy ? 'Creating your church…' : 'Create church'}</button>
        <button type="button" className="btn ghost small" onClick={onCancel}>Back to sign in</button>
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
    catch (x) { setErr(isOffline(x) ? 'No internet. Please check your connection and try again.' : 'That code doesn’t match your name, or it was already used. Ask the admin for a new code.'); }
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
