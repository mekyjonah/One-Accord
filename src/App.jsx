import { useEffect, useState } from 'react';
import { refreshPushOwner } from './lib/push.js';
import { currentSession, signOut, DEMO, seedDemo, rpc, forgetSavedLists, gatherForOffline, joinOnline } from './lib/db.js';
import { useHashRoute, useLocal, go, useRows, openAt } from './lib/useData.js';
import { demoSeed } from './lib/seed.js';
import Login, { MemberLogin } from './pages/Login.jsx';
import Settings from './pages/Settings.jsx';
import Inbox from './pages/Inbox.jsx';
import InboxPopup from './components/InboxPopup.jsx';
import Bible from './pages/Bible.jsx';
import Home from './pages/Home.jsx';
import Services from './pages/Services.jsx';
import AudioPage from './pages/AudioPage.jsx';
import MySongs from './pages/MySongs.jsx';
import Vocal from './pages/Vocal.jsx';
import { doesVocal } from './lib/alerts.js';
import EventsPage from './pages/Events.jsx';
import CalendarPage from './pages/Calendar.jsx';
import Roster from './pages/Roster.jsx';
import Shell from './pages/Shell.jsx';
import SundayPage from './pages/SundayPage.jsx';
import SongPage from './pages/SongPage.jsx';
import Library from './pages/Library.jsx';
import { TodoPage, ComingPage, SongWeekPage } from './pages/HomeLists.jsx';
import Favorites from './pages/Favorites.jsx';
import Admin from './pages/Admin.jsx';
import Presenter, { Stage } from './pages/Presenter.jsx';
import AlertBar from './components/AlertBar.jsx';
import { ALL_PERMS, isStaffPerm, ALL_ROLES, rolesOf } from './lib/perms.js';
import Teleprompter from './pages/Teleprompter.jsx';
import { usePrefs } from './lib/prefs.js';
import { clearHistory } from './lib/db.js';
import { clearTyping } from './lib/typingUndo.js';
import Splash from './components/Splash.jsx';
import Notices, { NoConnection } from './components/Notices.jsx';

seedDemo(demoSeed);
// Look of the top bar: 'crest' (centred logo on ivory), 'ivory' (logo left on ivory) or 'night' (dark jewel band)
document.documentElement.dataset.topbar = 'glass';

// Every time the app is opened it starts on Home (Bea, Dec 2026). Only the projector/stage screens keep their address.
try {
  if (!sessionStorage.getItem('oa-opened')) {
    sessionStorage.setItem('oa-opened', '1');
    if (!/^#\/(stage|prompter|present)\b/.test(window.location.hash) && window.location.hash.replace(/^#\/?/, '')) openAt('#/');
  }
} catch { /* private mode: nothing to remember */ }

// Re-draw everything when the language changes (dates and day names follow the language).
export default function App() {
  const { lang } = usePrefs();
  return <><Splash /><AppInner key={lang} /><Notices /></>;
}

function AppInner() {
  const [session, setSession] = useState(undefined);
  const [stuck, setStuck] = useState(false); // no internet while looking up who is signed in
  const [fs, setFs] = useLocal('choir-font-size', 16);
  const route = useHashRoute();
  const [me, setMe] = useLocal('choir-me', null);
  const { rows: members, error: membersError, reload: reloadMembers } = useRows('members');
  const { rows: settingsRows } = useRows('settings');

  const findSession = () => currentSession().then((s) => { setSession(s); setStuck(false); }).catch(() => setStuck(true));
  useEffect(() => { findSession(); }, []); // eslint-disable-line
  useEffect(() => { if (!stuck) return undefined; window.addEventListener('online', findSession); return () => window.removeEventListener('online', findSession); }, [stuck]); // eslint-disable-line
  useEffect(() => { if (session) reloadMembers(); }, [session]); // eslint-disable-line
  // Check with the server that this phone still belongs to that person (signed out by the admin, or "Not active").
  useEffect(() => {
    if (!session || session.admin || !me) return;
    rpc('my_member').then((id) => { if (id !== me) { setMe(null); forgetSavedLists(); } }).catch(() => {});
  }, [session, me, members]); // eslint-disable-line
  useEffect(() => { document.documentElement.style.setProperty('--fs', fs + 'px'); }, [fs]);
  useEffect(() => { if (session && (session.admin || me)) { refreshPushOwner(); gatherForOffline(); } }, [session, me]);

  // Tell the others "I'm in the app" and see who else is (everyone may, Bea 1 Jan 2027).
  const [online, setOnline] = useState(null);
  const isAdmin = !!session?.admin;
  const onlineKey = isAdmin ? 'admin' : session && me ? me : '';
  useEffect(() => { if (!onlineKey) return undefined; const leave = joinOnline(onlineKey, setOnline); return () => { leave(); setOnline(null); }; }, [onlineKey]);

  if (session === undefined) return stuck ? <NoConnection onRetry={findSession} /> : null;
  if (!session) return <Login onDone={() => currentSession().then(setSession)} />;
  if (route[0] === 'stage') return <Stage sundayId={route[1]} />;
  const logout = async () => { clearHistory(); clearTyping(); await signOut(); setMe(null); setSession(null); go(''); };
  if (!session.admin && !members) return membersError ? <NoConnection onRetry={reloadMembers} /> : null;
  const meMember = members?.find((m) => m.id === me) || null;
  if (!session.admin && !meMember) {
    return <MemberLogin members={members} onDone={(m) => { setMe(m); go(''); }} onCancel={logout} />;
  }

  // Roles are given by the admin / leaders (Admin › Members); a person switches only between their own.
  const leaderLike = !session.admin && meMember?.active !== false && (meMember?.permissions || []).length > 0;
  const myRoles = session.admin ? ALL_ROLES : ALL_ROLES.filter((r) => rolesOf(meMember).includes(r) || (r === 'moderator' && leaderLike));

  const leader = !session.admin && meMember && meMember.active !== false && (meMember.permissions || []).some(isStaffPerm);
  const perms = session.admin ? ALL_PERMS : meMember && meMember.active !== false ? (meMember.permissions || []) : [];
  const ctx = {
    admin: session.admin, roles: myRoles,
    // The name people see for this person (the admin can set a name in Admin › Name & passwords).
    myName: session.admin ? (settingsRows?.find((r) => r.id === 'admin_name')?.value || 'Admin') : meMember?.name || '', fs, me: meMember, members: members || [],
    vocal: session.admin || doesVocal(meMember), // the vocal training is only for the choir (and the admin)
    perms, leader, can: (p) => perms.includes(p), staff: perms.some(isStaffPerm),
    // Leaders, the admin and people with the Moderate right may prepare every service; planned moderators their own.
    prepAll: session.admin || perms.length > 0,
    bigger: () => setFs(Math.min(26, fs + 2)), smaller: () => setFs(Math.max(12, fs - 2)),
    logout, online, onlineKey,
  };

  if (route[0] === 'prompter') return <Teleprompter ctx={ctx} sundayId={route[1]} />;
  let page;
  if (route[0] === 'schedule') page = <Roster ctx={ctx} sub="attend" />;
  else if (route[0] === 'settings' || route[0] === 'roles') page = <Settings ctx={ctx} />;
  else if (route[0] === 'events') page = <EventsPage ctx={ctx} />;
  else if (route[0] === 'calendar') page = <CalendarPage ctx={ctx} startDay={route[1]} />;
  else if (route[0] === 'bible') page = <Bible ctx={ctx} />;
  else if (route[0] === 'services') page = <Services ctx={ctx} />;
  else if (route[0] === 'mysongs' || route[0] === 'mynotes') page = <MySongs ctx={ctx} />;
  else if (route[0] === 'inbox') page = <Inbox key={route[1] || ''} ctx={ctx} sub={route[1]} />;
  else if (route[0] === 'todo') page = <TodoPage ctx={ctx} />;
  else if (route[0] === 'coming') page = <ComingPage />;
  else if (route[0] === 'songweek') page = <SongWeekPage ctx={ctx} />;
  else if (route[0] === 'favorites') page = <Favorites ctx={ctx} forDay={route[1]} forPart={route[2]} />;
  else if (route[0] === 'audio') page = <AudioPage ctx={ctx} />;
  else if (route[0] === 'vocal' && ctx.vocal) page = <Vocal ctx={ctx} lesson={route[1]} />;
  else if (route[0] === 'loops') page = <AudioPage ctx={ctx} openLoops />;
  else if (route[0] === 'roster') page = <Roster ctx={ctx} sub={route[1]} who={route[2]} />;
  else if (route[0] === 'present') page = <Presenter ctx={ctx} sundayId={route[1]} />;
  else if (route[0] === 'library') page = route[1] ? <SongPage ctx={ctx} songId={route[1]} /> : <Library ctx={ctx} />;
  else if (route[0] === 'admin' && ctx.staff) page = <Admin ctx={ctx} tab={route[1] || 'alerts'} />;
  else if (route[0] === 'sunday' && route[2] === 'song') page = <SongPage ctx={ctx} sundayId={route[1]} index={Number(route[3])} edit={route[4] === 'edit'} />;
  else if (route[0] === 'sunday') page = <SundayPage ctx={ctx} sundayId={route[1] || null} />;
  else page = <Home ctx={ctx} />;

  return (
    <Shell ctx={ctx} route={route}>
      {DEMO && <div style={{ background: 'var(--warn-soft)', color: 'var(--warn-ink)', fontSize: 13, padding: '8px 32px' }}>Demo mode: changes are saved only on this device until the database is connected.</div>}
      {route[0] !== 'present' && <AlertBar ctx={ctx} />}
      {page}
      {route[0] !== 'present' && route[0] !== 'inbox' && <InboxPopup ctx={ctx} />}
    </Shell>
  );
}
