import { useEffect, useState } from 'react';
import { undo, redo, historyState, onHistory } from '../lib/db.js';
import { t } from '../lib/i18n.js';

// ↶ ↷ buttons: take back (or redo) your last changes made on this phone.
export default function UndoBar({ back = null }) {
  const [st, setSt] = useState(historyState);
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => onHistory(setSt), []);
  useEffect(() => { if (!toast) return undefined; const id = setTimeout(() => setToast(''), 2200); return () => clearTimeout(id); }, [toast]);

  const run = async (kind) => {
    if (busy) return;
    setBusy(true);
    try {
      const done = await (kind === 'undo' ? undo() : redo());
      setToast(done ? (kind === 'undo' ? 'Undone' : 'Redone') : kind === 'undo' ? 'Nothing to undo' : 'Nothing to redo');
    } catch (e) {
      setToast(t('Error: ') + (e?.message || e));
    } finally { setBusy(false); }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const el = document.activeElement;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return; // let boxes undo their own typing
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); run('undo'); }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); run('redo'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <>
      <div className="nav-pill" role="group" aria-label="Back, undo and redo">
        {back && <><button type="button" className="np-back" onClick={back}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Back</button><i aria-hidden="true" /></>}
        <button type="button" aria-label="Undo" title="Undo" disabled={!st.canUndo || busy} onClick={() => run('undo')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 010 12h-3" /></svg></button>
        <i aria-hidden="true" />
        <button type="button" aria-label="Redo" title="Redo" disabled={!st.canRedo || busy} onClick={() => run('redo')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 14l5-5-5-5" /><path d="M20 9H10a6 6 0 000 12h3" /></svg></button>
      </div>
      {toast && <div className="undo-toast" role="status">{toast}</div>}
    </>
  );
}
