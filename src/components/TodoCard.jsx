import { useLocal } from '../lib/useData.js';
import { useTodo } from '../lib/todo.js';

// The To do list. Home shows the first few (max); tapping the heading opens the page with all of them.
export default function TodoCard({ ctx, max }) {
  const todo = useTodo(ctx) || [];
  const [done, setDone] = useLocal('choir-todo-done', {});
  const isDone = (t) => !t.auto && !!done[t.key];
  const open = todo.filter((t) => !isDone(t));
  const list = max ? [...open, ...todo.filter(isDone)].slice(0, max) : todo;
  const count = open.length ? `${open.length} open` : 'All done';
  return (
    <section className="todo-card">
      <div className="todo-head">{max ? <a className="todo-eyebrow" href="#/todo"><span>TO DO</span> <b aria-hidden="true">›</b></a> : <span />}<span className="todo-count">{count}</span></div>
      {!open.length && <p className="todo-done">Nothing waiting for you. Enjoy your day ✓</p>}
      {list.map((t) => (
        <div key={t.key} className={'todo-item' + (isDone(t) ? ' done' : '')}>
          {t.auto ? <span className="todo-check must" title="Goes away by itself once it is done" style={{ borderColor: t.color, background: t.color }}>!</span>
            : <button className="todo-check" aria-pressed={isDone(t)} aria-label={isDone(t) ? 'Mark as not done' : 'Mark as done'} onClick={() => setDone({ ...done, [t.key]: !isDone(t) })} style={{ borderColor: t.color }}>{isDone(t) ? '✓' : ''}</button>}
          <a href={t.href}><span>{t.text}</span><b>›</b></a>
        </div>
      ))}
      {max && todo.length > max && <a className="todo-more" href="#/todo">See the full list ›</a>}
    </section>
  );
}
