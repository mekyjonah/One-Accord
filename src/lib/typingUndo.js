// Undo for what is typed but not saved yet. Remembers every text box on the page (also the notes with bold and colours),
// so the ↶ ↷ buttons first take back the typing and only then the saved changes (db.js).
const TEXT = new Set(['text', 'search', 'tel', 'url', 'email', 'number']);
const boxOf = (t) => {
  if (!(t instanceof Element)) return null;
  if (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && TEXT.has(t.type)) || (t.tagName === 'SELECT' && 'undo' in t.dataset)) return t;
  return t.closest('[contenteditable="true"]');
};
const rich = (el) => el.isContentEditable;
const read = (el) => (rich(el) ? el.innerHTML : el.value);
const caret = (el) => { try { return el.selectionEnd ?? null; } catch { return null; } };

const last = new WeakMap(); // box -> { v, c } before the next key
const done = []; const undone = []; // { el, a, b, ca, cb, t }
const MAX = 300;
let own = false;
const listeners = new Set();
const tell = () => listeners.forEach((f) => f());
export const onTyping = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const typingState = () => ({ canUndo: done.length > 0, canRedo: undone.length > 0 });
export function clearTyping() { done.length = 0; undone.length = 0; tell(); }

const note = (e) => { const el = boxOf(e.target); if (el) last.set(el, { v: read(el), c: caret(el) }); };
// Listening on the window: the boxes themselves have finished with the key by then.
window.addEventListener('focusin', note);
window.addEventListener('beforeinput', note, true);
window.addEventListener('input', (e) => {
  const el = boxOf(e.target);
  if (!el || own) return;
  const was = last.get(el);
  const now = { v: read(el), c: caret(el) };
  last.set(el, now);
  if (!was || was.v === now.v) return;
  const letter = now.v.length === was.v.length + 1 && /\p{L}$/u.test(e.data || '');
  const top = done[done.length - 1];
  const t = Date.now();
  // Letters of one word go together; numbers, brackets and spaces one by one.
  if (letter && top?.letter && top.el === el && top.b === was.v && t - top.t < 1500) Object.assign(top, { b: now.v, cb: now.c, t });
  else { done.push({ el, a: was.v, ca: was.c, b: now.v, cb: now.c, t, letter }); if (done.length > MAX) done.shift(); }
  undone.length = 0;
  tell();
});
window.addEventListener('hashchange', () => setTimeout(() => { prune(done, 'b', 0); prune(undone, 'a', 0); tell(); }));

// Steps that no longer fit are dropped: the box is gone, holds something else, or was saved since (then db.js undoes it).
function prune(list, side, savedAt) {
  while (list.length) {
    const s = list[list.length - 1];
    if (s.el.isConnected && read(s.el) === s[side] && (s.el === document.activeElement || s.t > savedAt)) return s;
    list.pop();
  }
  return null;
}
function put(el, v, c) {
  own = true;
  try {
    if (rich(el)) el.innerHTML = v;
    else {
      const proto = { TEXTAREA: HTMLTextAreaElement, SELECT: HTMLSelectElement }[el.tagName] || HTMLInputElement;
      Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, v);
    }
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    if (el === document.activeElement) {
      if (rich(el)) { const s = window.getSelection(); s.selectAllChildren(el); s.collapseToEnd(); }
      else if (c != null) { try { el.setSelectionRange(c, c); } catch { /* number or e-mail box */ } }
    }
  } finally { own = false; }
  last.set(el, { v: read(el), c });
}
export function undoTyping(savedAt = 0) {
  const s = prune(done, 'b', savedAt);
  if (s) { done.pop(); put(s.el, s.a, s.ca); undone.push(s); }
  tell();
  return !!s;
}
export function redoTyping() {
  const s = prune(undone, 'a', 0);
  if (s) { undone.pop(); put(s.el, s.b, s.cb); s.letter = false; done.push(s); }
  tell();
  return !!s;
}
