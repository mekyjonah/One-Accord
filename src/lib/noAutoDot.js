// Phone keyboards turn two spaces into ". ". In a song sheet the spaces place the numbers above the words,
// so that dot is taken out again. A dot the person types is kept (then the cursor stands right behind the dot).
export function noAutoDot(el, before) {
  const now = el.value;
  const c = el.selectionStart;
  if (c == null || c !== el.selectionEnd || now.slice(c - 2, c) !== '. ') return now;
  const head = now.slice(0, c - 2), tail = now.slice(c);
  // The keyboard replaced " " with ". ", or took the space away first and then put ". " in.
  if (before !== head + ' ' + tail && before !== head + tail) return now;
  const fixed = head + '  ' + tail;
  el.value = fixed;
  el.setSelectionRange(c, c);
  return fixed;
}
