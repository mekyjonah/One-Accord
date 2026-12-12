import { useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';

const COLORS = ['#2A2622', '#6B2E6B', '#A3262A', '#2D7A5C', '#2F6A9E', '#B4602B'];
const clean = (html) => DOMPurify.sanitize(html || '', { ALLOWED_TAGS: ['b', 'strong', 'i', 'em', 'u', 'br', 'div', 'p', 'span', 'font', 'ul', 'ol', 'li', 'mark'], ALLOWED_ATTR: ['style', 'color', 'size'] });

export function RichView({ html }) {
  return <div className="rich-view" dangerouslySetInnerHTML={{ __html: clean(html) }} />;
}

// OneNote-like notes: bold, italic, underline, colour, highlight, size, lists.
export function RichEditor({ html, onSave, placeholder }) {
  const ref = useRef(null);
  const focused = useRef(false);
  const orig = useRef('');
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (ref.current && !focused.current && ref.current.innerHTML !== clean(html)) ref.current.innerHTML = clean(html);
  }, [html]);
  const cmd = (c, v) => (e) => { e.preventDefault(); document.execCommand(c, false, v); };
  return (
    <div>
      {active && <div className="toolbar" role="toolbar" aria-label="Text formatting">
        <button onMouseDown={cmd('bold')} aria-label="Bold"><b>B</b></button>
        <button onMouseDown={cmd('italic')} aria-label="Italic"><i>I</i></button>
        <button onMouseDown={cmd('underline')} aria-label="Underline"><u>U</u></button>
        <button onMouseDown={cmd('fontSize', '2')} aria-label="Small text">A−</button>
        <button onMouseDown={cmd('fontSize', '5')} aria-label="Large text">A+</button>
        <button onMouseDown={cmd('hiliteColor', '#FFF1A8')} aria-label="Highlight">H</button>
        <button onMouseDown={cmd('insertUnorderedList')} aria-label="Bullet list">•</button>
        {COLORS.map((c) => <button key={c} className="swatch" style={{ background: c }} onMouseDown={cmd('foreColor', c)} aria-label={`Text colour ${c}`} />)}
      </div>}
      <div
        ref={ref}
        className="rich"
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onFocus={() => { focused.current = true; orig.current = html || ''; setActive(true); }}
        onBlur={() => { focused.current = false; setActive(false); const v = clean(ref.current.innerHTML); if (v !== clean(orig.current)) Promise.resolve(onSave(v, orig.current)).then((ok) => { if (ok === false && ref.current) ref.current.innerHTML = clean(html); }); }}
      />
    </div>
  );
}
