import { useEffect, useState } from 'react';

// Round button that appears after scrolling down and goes straight back to the top.
export default function ToTop() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const look = () => setOn(window.scrollY > 500);
    look();
    window.addEventListener('scroll', look, { passive: true });
    return () => window.removeEventListener('scroll', look);
  }, []);
  if (!on) return null;
  const calm = document.documentElement.dataset.motion === 'off' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <button type="button" className="to-top" aria-label="Back to the top" title="Back to the top" onClick={() => window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' })}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V6M5.5 12L12 5.5 18.5 12" /></svg>
    </button>
  );
}
