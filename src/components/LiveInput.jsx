import { useEffect, useRef, useState } from 'react';
import { saveField } from '../lib/db.js';
import { splitNames } from '../lib/alerts.js';
import { fold } from '../lib/sheet.js';

// A text box that saves when you leave it, never loses your typing when someone else
// changes the same box, and asks which version to keep if that happens.
export function LiveInput({ table, id, field, value, ...rest }) {
  const [v, setV] = useState(value || '');
  const focused = useRef(false);
  const orig = useRef(value || '');
  useEffect(() => { if (!focused.current) setV(value || ''); }, [value]);
  return (
    <input {...rest} value={v} onChange={(e) => setV(e.target.value)}
      onFocus={() => { focused.current = true; orig.current = value || ''; }}
      onBlur={async () => { focused.current = false; const nv = v.trim(); if (nv !== orig.current) { const ok = await saveField(table, id, field, orig.current, nv); if (!ok) setV(value || ''); } }} />
  );
}

// Names that are not in the member list (typo?) don't get reminders.
export function unknownNames(singer, members) {
  const known = new Set(members.map((m) => fold(m.name)));
  return (singer || '').split(/\s*(?:,|&|\/|\band\b)\s*/i).map((x) => x.trim()).filter((x) => x && !known.has(fold(x)));
}

export function SingerInput({ part, members, style, ...rest }) {
  const unknown = unknownNames(part.singer, members);
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: style?.flex, minWidth: 0 }}>
      <LiveInput table="sunday_parts" id={part.id} field="singer" value={part.singer} list="member-names" className="input" style={{ ...style, flex: undefined, width: '100%', ...(unknown.length ? { borderColor: '#C98A8A' } : null) }} {...rest} />
      {!!unknown.length && <span style={{ fontSize: 12, color: 'var(--danger)' }}>Not in the member list: {unknown.join(', ')}. Check the spelling, or they get no reminders.</span>}
    </span>
  );
}
