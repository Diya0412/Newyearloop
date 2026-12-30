import { useState } from 'react';

const Bar = ({ label, value, max, text }) => (
  <div className="bar">
    <span>{label}</span>
    <div><i style={{ width: `${max ? (value / max) * 100 : 0}%` }} /></div>
    <b>{text ?? value}</b>
  </div>
);

export default function Report({ report }) {
  const [view, setView] = useState('Monthly');
  const [index, setIndex] = useState(0);
  const month = report.months[index];

  return (
    <section className="card">
      <div className="tabs">
        {['Monthly', 'Quarterly', 'Yearly'].map(v =>
          <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}
        <button onClick={() => window.print()}>Save as PDF</button>
      </div>

      {view === 'Monthly' && <>
        <label>Month
          <select value={index} onChange={e => setIndex(Number(e.target.value))}>
            {report.months.map((m, i) => <option key={m.month} value={i}>{m.month}</option>)}
          </select>
        </label>
        <p>{month.points} points, {month.done} of {month.total} tasks, about {month.hours} hours.</p>
        {Object.entries(month.topics).map(([name, t]) =>
          <Bar key={name} label={name} value={t.done} max={t.total} text={`${t.done}/${t.total}`} />)}
      </>}

      {view === 'Quarterly' && report.quarters.map((q, i) =>
        <Bar key={i} label={`Quarter ${i + 1}`} value={q} max={3000} />)}

      {view === 'Yearly' && report.months.map(m =>
        <Bar key={m.month} label={m.month} value={m.points} max={1000} />)}
    </section>
  );
}
