import { useEffect, useState } from 'react';

// A short welcome when the app opens: the logo rises with a gold ring, then fades away.
// Once per opening (not on every page), skipped for "calm screen" and reduced motion. Tap to skip.
function shouldShow() {
  try {
    if (sessionStorage.getItem('oa-splash')) return false;
    sessionStorage.setItem('oa-splash', '1');
  } catch { /* private mode */ }
  if (document.documentElement.dataset.motion === 'off') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  const h = window.location.hash;
  return !/^#\/(stage|prompter|present)/.test(h);
}

export default function Splash() {
  const [phase, setPhase] = useState(() => (shouldShow() ? 'in' : 'gone'));
  useEffect(() => {
    if (phase !== 'in') return;
    const a = setTimeout(() => setPhase('out'), 1700);
    const b = setTimeout(() => setPhase('gone'), 2300);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [phase]);
  if (phase === 'gone') return null;
  return (
    <div className={'splash' + (phase === 'out' ? ' out' : '')} onClick={() => setPhase('gone')} aria-hidden="true">
      <div className="splash-glow" />
      <div className="splash-logo">
        <span className="splash-ring" /><span className="splash-ring r2" />
        <img src="/icon.svg" alt="" width="112" height="112" />
      </div>
      <div className="splash-name">One Accord</div>
      <div className="splash-line" />
    </div>
  );
}
