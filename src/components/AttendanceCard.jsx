import { useState } from 'react';
import { useRows } from '../lib/useData.js';
import { upsertAttendance } from '../lib/db.js';
import { dayLabel, todayISO } from '../lib/dates.js';
import { statusOf, isMine, absenceOf } from '../lib/alerts.js';
import { choirEvent } from '../lib/sundays.js';
import { comesToRehearsal, nextRehearsal } from '../lib/rehearsals.js';
import { NotComingDialog, LABEL, COLOR } from '../pages/Schedule.jsx';
import RehearsalActions, { RehearsalNews } from './RehearsalActions.jsx';
import { Users } from './Icons.jsx';

// Home: say with one tap if you come to the next rehearsal and the next service.
export default function AttendanceCard({ ctx }) {
  const { rows: rehearsals } = useRows('rehearsals');
  const { rows: sundays } = useRows('sundays');
  const { rows: att } = useRows('attendance');
  const { rows: abs } = useRows('absences');
  const today = todayISO();
  const service = (sundays || []).filter((s) => s.date >= today && choirEvent(s)).sort((a, b) => a.date.localeCompare(b.date))[0];
  const { rows: parts } = useRows('sunday_parts', { sunday_id: service?.id || '__none__' });
  const [warn, setWarn] = useState(null);
  if (!rehearsals || !sundays || !att || !abs) return null;
  const me = ctx.me;
  const reh = !me || comesToRehearsal(me) || ctx.can('rehearsals') ? nextRehearsal(rehearsals, today) : null;
  const list = [reh && { ...reh, kind: 'rehearsal' }, service && { ...service, kind: 'sunday' }].filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
  if (!list.length) return null;
  const answer = (e, status) => {
    const mine = e.kind === 'sunday' ? (parts || []).filter((p) => isMine(p.singer, me)) : [];
    if (status === 'no' && mine.length) setWarn({ event: e, parts: mine });
    else upsertAttendance({ member_id: me.id, event_id: e.id, status, note: '' });
  };
  return (
    <section className="todo-card attend-card">
      <div className="todo-head"><a className="todo-eyebrow" href="#/roster/attend"><Users /><span>ATTENDANCE</span> <b aria-hidden="true">›</b></a><a href="#/roster/attend">All days ›</a></div>
      {list.map((e) => {
        const people = ctx.members.filter((m) => m.active !== false && (e.kind === 'sunday' || comesToRehearsal(m)));
        const count = (x) => people.filter((m) => statusOf(m, e, att, abs) === x).length;
        const st = me && statusOf(me, e, att, abs);
        const asked = me && (e.kind === 'sunday' || comesToRehearsal(me));
        return (
          <div key={e.id} className="attend-row">
            <div><b><span>{e.kind === 'sunday' ? 'Service' : 'Rehearsal'}</span> · {e.date === today ? 'Today' : dayLabel(e.date)}{e.time && ' · ' + e.time}</b>{e.title && <small className="muted">{e.title}</small>}<RehearsalNews r={e} /></div>
            {asked && (absenceOf(me, e.date, abs)
              ? <span style={{ color: COLOR.no, fontSize: 14 }}>You’re away</span>
              : <div className="attend-btns" role="group" aria-label="Are you coming?">{['yes', 'maybe', 'no'].map((x) => <button key={x} className="btn" aria-pressed={st === x} onClick={() => answer(e, x)} style={st === x ? { background: COLOR[x], borderColor: COLOR[x], color: '#fff' } : null}>{LABEL[x]}</button>)}</div>)}
            {(ctx.admin || ctx.can('rehearsals')) && <small className="muted"><b>{count('yes')}</b> <span>coming</span> · <b>{count('maybe')}</b> <span>maybe</span> · <b>{count('no')}</b> <span>not</span> · <b>{count(null)}</b> <span>no answer yet</span></small>}
            {e.kind === 'rehearsal' && <RehearsalActions ctx={ctx} r={e} />}
          </div>
        );
      })}
      {warn && <NotComingDialog ctx={ctx} warn={warn} onClose={() => setWarn(null)} />}
    </section>
  );
}
