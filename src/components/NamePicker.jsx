import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRows } from '../lib/useData.js';
import { insert, update, saveField } from '../lib/db.js';
import { activeMembers, singers, splitNames, statusOf } from '../lib/alerts.js';
import { isSongPart, isMediaPart, mixerOf } from '../lib/sundays.js';
import { rolesOf } from '../lib/perms.js';
import { dayLabel } from '../lib/dates.js';
import { fold } from '../lib/sheet.js';
import { unknownNames } from './LiveInput.jsx';
import { Plus } from './Icons.jsx';

const short = (n) => n.replace(/ songs$/i, '');
// "Sandra & Violet" -> ['Sandra', 'Violet'], spelled as written
const namesIn = (singer) => (singer || '').split(/\s*(?:,|&|\/|\band\b)\s*/i).map((x) => x.trim()).filter(Boolean);
const MIXER = /Mixer:\s*[^\n<]*/i;

// The name(s) of one part on one day, as a box that is always wide enough: tap it to change or add names.
// part may be a part that doesn't exist on that day yet ({ name, color, position, kind } without an id):
// it is added to the day as soon as a name is saved.
export function NameBox({ part, service, dayParts, members, className = '' }) {
  const [open, setOpen] = useState(false);
  const unknown = unknownNames(part.singer, members);
  const label = `${dayLabel(service.date)}, ${short(part.name)}: ${part.singer || 'add name'}`;
  return (
    <>
      <button type="button" className={`name-box${part.singer ? '' : ' empty'}${part.id ? '' : ' extra'}${unknown.length ? ' unknown' : ''} ${className}`} aria-label={label} onClick={() => setOpen(true)}>
        {part.singer ? <span data-no-translate="">{part.singer}</span> : <><Plus width={14} height={14} /><span>Add name</span></>}
      </button>
      {!!unknown.length && <span className="name-unknown no-print"><span>Not in the member list:</span> {unknown.join(', ')}</span>}
      {open && <NamePicker part={part} service={service} dayParts={dayParts} members={members} onClose={() => setOpen(false)} />}
    </>
  );
}

function NamePicker({ part, service, dayParts, members, onClose }) {
  const [start] = useState(part.singer || ''); // what was there when the box was opened
  const [chosen, setChosen] = useState(() => namesIn(start));
  const [mixer, setMixer] = useState(() => mixerOf(part));
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { rows: absences } = useRows('absences');
  const { rows: attendance } = useRows('attendance');
  useEffect(() => {
    const f = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onClose]);

  const everyone = activeMembers(members);
  const fitting = isSongPart(part) ? singers(members) : everyone.filter((m) => rolesOf(m).includes(part.kind));
  const rest = everyone.filter((m) => !fitting.includes(m));
  const has = (name) => chosen.some((n) => fold(n) === fold(name));
  const toggle = (name) => setChosen(has(name) ? chosen.filter((n) => fold(n) !== fold(name)) : [...chosen, name]);
  const withTyped = () => [...chosen, ...namesIn(other).filter((n) => !has(n))];
  const addOther = () => { setChosen(withTyped()); setOther(''); };
  const hint = (m) => {
    if (statusOf(m, service, attendance || [], absences || []) === 'no') return { text: 'Not coming', bad: true };
    const also = dayParts.filter((p) => p.id !== part.id && splitNames(p.singer).includes(fold(m.name)));
    return also.length ? { text: also.map((p) => short(p.name)).join(', ') } : null;
  };

  const save = async () => {
    const names = withTyped();
    const singer = names.join(' & ');
    const notes = part.notes || '';
    const keepMixer = names.some((n) => fold(n) === fold(mixer)) ? mixer : '';
    setBusy(true); setError('');
    try {
      if (!part.id) {
        if (singer) await insert('sunday_parts', { sunday_id: service.id, name: part.name, color: part.color, position: part.position, kind: part.kind || 'choir', singer, band_key: '', notes: keepMixer ? 'Mixer: ' + keepMixer : '' });
      } else {
        if (fold(singer) !== fold(namesIn(start).join(' & ')) && !(await saveField('sunday_parts', part.id, 'singer', start, singer))) { onClose(); return; }
        if (isMediaPart(part) && keepMixer !== mixerOf(part)) {
          const line = keepMixer ? 'Mixer: ' + keepMixer : '';
          await update('sunday_parts', part.id, { notes: MIXER.test(notes) ? notes.replace(MIXER, () => line).trim() : [notes, line].filter(Boolean).join('\n') });
        }
      }
      onClose();
    } catch (e) { setError(e.message || String(e)); setBusy(false); }
  };

  const chips = (list) => (
    <div className="np-chips">
      {list.map((m) => {
        const h = hint(m);
        return (
          <button type="button" key={m.id} className={'np-chip' + (has(m.name) ? ' on' : '')} aria-pressed={has(m.name)} onClick={() => toggle(m.name)}>
            <span data-no-translate="">{m.name}</span>
            {h && <small className={h.bad ? 'bad' : ''}>{h.text}</small>}
          </button>
        );
      })}
    </div>
  );

  // Drawn on top of the page, outside the scrolling table.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="np-title" className="overlay" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="login cal-dialog name-picker">
        <div>
          <div className="muted" style={{ fontSize: 13 }}>{dayLabel(service.date)}{service.title ? ` · ${service.title}` : ''}</div>
          <h2 id="np-title" className="roster-part" style={{ margin: 0, color: part.color }}>{short(part.name)}</h2>
        </div>
        <div className="np-chosen" aria-live="polite">
          {chosen.length ? chosen.map((n) => <button type="button" key={n} className="np-name" aria-label={'Remove ' + n} onClick={() => toggle(n)}><span data-no-translate="">{n}</span><span aria-hidden="true">×</span></button>) : <span className="muted">Nobody yet. Tap a name below.</span>}
        </div>
        {isMediaPart(part) && !!chosen.length && (
          <label className="field"><span>On the mixer</span>
            <select className="input" value={chosen.find((n) => fold(n) === fold(mixer)) || ''} onChange={(e) => setMixer(e.target.value)}>
              <option value="">Nobody</option>
              {chosen.map((n) => <option key={n} value={n} data-no-translate="">{n}</option>)}
            </select>
          </label>
        )}
        <div className="np-list">
          {chips(fitting)}
          {!!rest.length && <>{!!fitting.length && <div className="muted" style={{ fontSize: 13, margin: '12px 0 6px' }}>Everyone else</div>}{chips(rest)}</>}
        </div>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input className="input" value={other} onChange={(e) => setOther(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOther(); } }} placeholder="Another name…" aria-label="Another name" />
          <button type="button" className="btn" disabled={!other.trim()} onClick={addOther}>Add</button>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary" disabled={busy} onClick={save}>Save</button>
        </div>
      </div>
    </div>, document.body);
}
