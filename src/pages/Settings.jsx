import { useLocal } from '../lib/useData.js';
import { usePrefs, setPref, resetPrefs } from '../lib/prefs.js';
import { LANGS } from '../lib/i18n.js';
import { ROLE_NAMES } from '../lib/perms.js';
import { Out } from '../components/Icons.jsx';
import NotifyCard from '../components/NotifyCard.jsx';

const THEMES = [
  ['light', 'Light', 'Ivory paper with plum ink.', '#FBF7F0', '#3E1C3E'],
  ['dark', 'Dark', 'Deep plum with gold, easy on the eyes at night.', '#1A1219', '#E2B867'],
  ['contrast', 'High contrast', 'Strong black and white with yellow, for weak eyes.', '#000', '#FFE14D'],
];
const ZOOMS = [[100, 'Normal'], [115, 'Bigger'], [130, 'Biggest']];

function Choice({ on, onClick, children, label }) {
  return <button type="button" className={'role' + (on ? ' on' : '')} aria-pressed={on} aria-label={label} onClick={onClick}>{children}</button>;
}

export default function Settings({ ctx }) {
  const p = usePrefs();
  const [view, setView] = useLocal('choir-view', ctx.roles[0]);
  const startView = ctx.roles.includes(view) ? view : ctx.roles[0];

  return (
    <>
      <div className="topbar"><h1>Settings</h1></div>
      <div className="content settings">
        <section className="card">
          <h2>Account</h2>
          <p>Signed in as <b data-no-translate>{ctx.admin ? 'Admin' : ctx.me?.name}</b>{ctx.leader && <> · <span className="badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>Leader</span></>}</p>
          <h3>Roles</h3>
          <div className="role-chips">{ctx.roles.map((r) => <span key={r} className="chip on">{ROLE_NAMES[r]}</span>)}{!ctx.roles.length && <span className="chip warn">No role yet</span>}</div>
          <p className="muted small">{ctx.admin ? 'As admin you see every view.' : 'Only the admin and leaders can change your roles. Ask them if something is missing.'}</p>
          {ctx.roles.length > 1 && (
            <>
              <h3>Start view</h3>
              <p className="muted small">Which view opens first on a service day.</p>
              <div className="seg" role="group" aria-label="Start view">
                {ctx.roles.map((r) => <button key={r} className={startView === r ? 'on' : ''} aria-pressed={startView === r} onClick={() => setView(r)}>{ROLE_NAMES[r]}</button>)}
              </div>
            </>
          )}
        </section>

        <NotifyCard />

        <section className="card">
          <h2>Colours</h2>
          <div className="role-grid three">
            {THEMES.map(([id, name, desc, bg, ink]) => (
              <Choice key={id} on={p.theme === id} onClick={() => setPref('theme', id)}>
                <span className="theme-swatch" style={{ background: bg, color: ink }}>Aa</span>
                <span><b>{name}</b><span>{desc}</span></span>
              </Choice>
            ))}
          </div>
        </section>

        <section className="card">
          <h2>Text size in the whole app</h2>
          <div className="seg" role="group" aria-label="Text size in the whole app">
            {ZOOMS.map(([z, name]) => <button key={z} className={p.zoom === z ? 'on' : ''} aria-pressed={p.zoom === z} onClick={() => setPref('zoom', z)}>{name}</button>)}
          </div>
          <h3>Song text size</h3>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" onClick={ctx.smaller}>A− <span>Smaller text</span></button>
            <b style={{ minWidth: 48, textAlign: 'center' }}>{ctx.fs}px</b>
            <button className="btn" onClick={ctx.bigger}>A+ <span>Bigger text</span></button>
          </div>
        </section>

        <section className="card">
          <h2>Language</h2>
          <div className="seg" role="group" aria-label="Language" data-no-translate>
            {LANGS.map((l) => <button key={l.id} lang={l.id} className={p.lang === l.id ? 'on' : ''} aria-pressed={p.lang === l.id} onClick={() => setPref('lang', l.id)}>{l.label}</button>)}
          </div>
          <p className="muted small">Song words stay as they are.</p>
        </section>

        <section className="card">
          <h2>Songs and screen</h2>
          <label className="row toggle-row">
            <input type="checkbox" checked={p.translations} onChange={(e) => setPref('translations', e.target.checked)} />
            <span>Show translations under songs</span>
          </label>
          <label className="row toggle-row">
            <input type="checkbox" checked={!p.motion} onChange={(e) => setPref('motion', !e.target.checked)} />
            <span>Calm screen: fewer animations</span>
          </label>
        </section>

        <section className="card">
          <h2>Undo and redo</h2>
          <p className="muted small">Use the ↶ and ↷ buttons at the top to undo or redo your last changes on this phone.</p>
        </section>

        <p className="muted small">These settings are saved on this phone only.</p>
        <div className="row" style={{ gap: 10 }}>
          <button className="btn" onClick={() => { resetPrefs(); }}>Reset my settings</button>
          <button className="btn" onClick={ctx.logout}><Out />Sign out</button>
        </div>
      </div>
    </>
  );
}
