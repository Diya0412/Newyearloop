import { useEffect } from 'react';

export const Ring = ({ percent, label }) => (
  <figure className="ringbox">
    <div className="ring" style={{ '--p': percent }}><span>{percent}%</span></div>
    <figcaption>{label}</figcaption>
  </figure>
);

export function Popup({ title, children, button, onClose, party }) {
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title}>
      {party && Array.from({ length: 40 }, (_, i) =>
        <i className="confetti" key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 10) / 10}s` }} />)}
      <div className="modal">
        <h2>{title}</h2>
        {children}
        <button autoFocus onClick={onClose}>{button}</button>
      </div>
    </div>
  );
}
