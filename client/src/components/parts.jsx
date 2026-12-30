import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Check, Moon, Sun, X } from 'lucide-react';
import { MONTHS, YEAR, formatDate } from '../../../shared/calendar.js';
import { number } from '../helpers.js';

export function Brand() {
  return <div className="brand"><i aria-hidden="true" />
    <span>YEARLOOP<small>{YEAR}</small></span>
  </div>;
}

export function ThemeSwitch({ theme, setTheme }) {
  return <div className="theme-switch" aria-label="Appearance">
    <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun size={14} /> Light</button>
    <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={14} /> Dark</button>
  </div>;
}

export function Ring({ percent, label, value, segmented = false, small = false }) {
  return <figure className={'ringbox' + (small ? ' small-ring' : '')}>
    <div className={'ring' + (segmented ? ' segmented' : '')} style={{ '--p': percent + '%' }}>
      <div><strong>{value ?? (percent + '%')}</strong>{label && <small>{label}</small>}</div>
    </div>
  </figure>;
}

export function Track({ value, max, label }) {
  return <div className="track" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(max, value)}
    aria-label={label}><i style={{ width: Math.min(100, 100 * value / max) + '%' }} /></div>;
}

export const NoticeContext = createContext(null);

export function Dialog({ title, onClose, children, className = '' }) {
  const notice = useContext(NoticeContext);
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    dialog.showModal();
    return () => { dialog.close(); previous?.focus?.(); };
  }, []);
  return <dialog ref={ref} aria-labelledby={id} className={'modal ' + className}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <button type="button" className="icon-button close" aria-label="Close" onClick={onClose}><X size={18} /></button>
    <h2 id={id}>{title}</h2>
    {children}
    {notice?.error && <p className="form-message error" role="alert">{notice.message}</p>}
  </dialog>;
}

export function Empty({ title, children, href, action, icon: Icon }) {
  return <div className="empty">
    {Icon && <Icon size={24} />}
    <h3>{title}</h3><p>{children}</p>
    {href && <a className="button" href={href}>{action}<ArrowRight size={16} /></a>}
  </div>;
}

export function Legend() {
  return <div className="legend">{[
    ['complete', 'Complete'], ['partial', 'Partial'], ['missed', 'Missed'],
    ['future', 'Future'], ['unplanned', 'No plan'], ['rest', 'Rest'],
  ].map(([status, label]) => <span key={status}><i className={'cell ' + status} />{label}</span>)}</div>;
}

export function AnnualWheel({ months, value, label }) {
  const [active, setActive] = useState(null);
  const allDays = months.flatMap(month => month.days);
  const point = (radius, angle) => {
    const rad = angle * Math.PI / 180;
    return [radius * Math.sin(rad), -radius * Math.cos(rad)];
  };
  const arc = (radius, from, to) => 'M' + point(radius, from).join(' ') + ' A' + radius + ' ' +
    radius + ' 0 0 1 ' + point(radius, to).join(' ');
  const monthGap = 1.45;
  const spacing = (360 - monthGap * months.length) / allDays.length;
  return <figure className="wheel-figure">
    <svg className="wheel" viewBox="-154 -154 308 308" role="img" aria-label="Annual calendar. See month cards for totals.">
      {allDays.map((day, index) => {
        const monthOffset = (Number(day.date.slice(5, 7)) - 1) * monthGap;
        const angle = monthOffset + index * spacing;
        const rate = day.rate ?? (day.total ? day.count / day.total : 0);
        return <g key={day.date} onPointerEnter={() => setActive(day)} onPointerLeave={() => setActive(null)}>
          {[66, 76, 86, 96, 106, 116].map((radius, band) =>
            <path key={radius} d={arc(radius, angle + 0.09, angle + spacing - 0.12)}
              className={day.status === 'complete' || day.status === 'partial' && band < rate * 6 ? day.status :
                ['partial', 'complete'].includes(day.status) ? 'unplanned' : day.status} />)}
          <title>{day.date} · {day.status} · {Math.round(rate * 100)}%</title>
        </g>;
      })}
      {months.map((month, i) => {
        const start = months.slice(0, i).reduce((sum, part) => sum + part.days.length, 0);
        const [x, y] = point(136, i * monthGap + (start + month.days.length / 2) * spacing);
        return <text key={month.month} x={x} y={y} dy="0.3em">{MONTHS[i].slice(0, 3)}</text>;
      })}
      <circle r="55" className="wheel-center" />
      <text className="wheel-value" y="1">{value}</text>
      <text className="wheel-caption" y="21">{label}</text>
    </svg>
    <figcaption aria-live="off">{active ? formatDate(active.date, { day: 'numeric', month: 'short' }) + ' · ' +
      active.status : 'Each spoke represents one day'}</figcaption>
  </figure>;
}

export function DayBars({ days, onPick, selected, compact = false }) {
  return <div className={'day-bars' + (compact ? ' compact' : '')}>
    {days.map(day => {
      const rate = day.rate ?? (day.total ? day.count / day.total : 0);
      const label = day.date + ' · ' + Math.round(rate * 100) + '% · ' + day.status;
      return <div className="day-bar" key={day.date}>
        {onPick ? <button type="button" title={label} aria-label={label}
          aria-pressed={selected === day.date} onClick={() => onPick(day.date)}>
          <i className={day.status} style={{ height: Math.max(4, 100 * rate) + '%' }} />
        </button> : <span title={label} aria-label={label}>
          <i className={day.status} style={{ height: Math.max(4, 100 * rate) + '%' }} />
        </span>}
        {!compact && <small>{Number(day.date.slice(-2))}</small>}
      </div>;
    })}
  </div>;
}

export function PointsTrend({ month, through }) {
  let cumulative = 0;
  const days = month?.days.filter(day => day.date <= through) || [];
  if (!days.some(day => day.total && day.status !== 'rest'))
    return <p className="quiet chart-empty">Points will appear once tracking begins.</p>;
  const points = days.map((day, i) => {
    if (day.status !== 'rest') cumulative += day.count;
    return [8 + i / (month.days.length - 1) * 284, 80 - (cumulative / (month.total || 1)) * 70];
  });
  return <svg viewBox="0 0 300 88" className="trend" role="img"
    aria-label={'Monthly points through ' + through + ': ' + number(month.points)}>
    <path d={'M' + points.map(point => point.join(' ')).join(' L') + ' L' + points.at(-1)[0] + ' 80 L8 80 Z'} />
    <polyline points={points.map(point => point.join(',')).join(' ')} />
    {points.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.2" />)}
  </svg>;
}

export function StatusCell({ status }) {
  return <i aria-hidden="true" className={'cell ' + status}>{status === 'complete' && <Check size={11} />}</i>;
}
