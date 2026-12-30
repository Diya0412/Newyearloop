import { useState } from 'react';
import { ArrowUpRight, Download, Printer } from 'lucide-react';
import { MONTHS, MONTH_KEYS, YEAR, formatDate, monthIndex, monthWeeks } from '../../../shared/calendar.js';
import { api, downloadReport, number, percent } from '../helpers.js';
import { AnnualWheel, DayBars, Dialog, Legend, Ring, Track } from './parts.jsx';
import { monthHref } from './Tracker.jsx';
import { RewardJourney } from './Rewards.jsx';

export function Rollup({ points, rate, streak, best }) {
  return <div className="rollup">
    <div><span className="quiet">Year completion</span><strong className="metric">{rate}%</strong><Track value={rate} max={100} label="Year completion" /></div>
    <div><span className="quiet">Year points</span><strong className="metric">{number(points)}</strong><span className="quiet">of 12,000 pts</span></div>
    <div><span className="quiet">Current streak</span><strong className="metric">{streak} days</strong></div>
    <div><span className="quiet">Best streak</span><strong className="metric">{best} days</strong></div>
  </div>;
}

export function YearView({ data }) {
  const { months, streak, bestStreak } = data.report;
  const done = months.reduce((sum, m) => sum + m.done, 0);
  const total = months.reduce((sum, m) => sum + m.total, 0);
  const points = months.reduce((sum, m) => sum + m.points, 0);
  const completeDays = months.reduce((sum, m) => sum + m.completeDays, 0);
  return <>
    <header className="page-header"><div><h1>Your year, in motion.</h1><p className="subhead">{YEAR}</p></div>
      <button onClick={() => downloadReport(months, YEAR)}><Download size={16} /> Export report</button></header>
    <div className="year-grid">
      <section className="card annual-card">
        <AnnualWheel months={months} value={percent(done, total) + '%'} label="Task completion" />
        <Legend />
        <details className="annual-list">
          <summary>View calendar as a list</summary>
          <ol>{months.flatMap(month => month.days).map(day => <li key={day.date}>
            <a href={monthHref(day.date.slice(0, 7)) + '/' + day.date.slice(-2)}>
              {formatDate(day.date, { day: 'numeric', month: 'long' })}</a>
            <span>{day.status} · {day.count} / {day.total} tasks</span>
          </li>)}</ol>
        </details>
      </section>
      <section className="month-tiles" aria-label="2027 months">
        {months.map((month, i) => <a className="card month-tile" key={month.month} href={monthHref(month.month)}>
          <div><h3>{MONTHS[i]}</h3><ArrowUpRight size={15} /></div>
          <div className="month-tile-data"><Ring small percent={percent(month.done, month.total)} />
            <div><b>{number(month.points)} pts</b><span className={'chip ' + (month.planned ? 'green' : '')}>{month.state}</span></div></div>
        </a>)}
      </section>
    </div>
    <div className="year-bottom">
      <RewardJourney report={data.report} compact />
      <section className="card annual-summary"><h2>Year at a glance</h2>
        <dl><div><dt>Points</dt><dd>{number(points)} / 12,000</dd></div><div><dt>Best streak</dt><dd>{bestStreak} days</dd></div>
          <div><dt>Current streak</dt><dd>{streak} days</dd></div><div><dt>Tasks completed</dt><dd>{done} / {total}</dd></div>
          <div><dt>Complete days</dt><dd>{completeDays} / 365</dd></div></dl>
      </section>
    </div>
  </>;
}

export function Checkpoint({ data, index, close, run, busy }) {
  const month = index * 3 + 3;
  const reward = data.report.rewards[index];
  const [reflection, setReflection] = useState(data.user.reflections[month] || '');
  return <Dialog title={['March', 'June', 'September', 'December'][index] + ' checkpoint'} onClose={close}>
    <p className="quiet">{reward.status} · {number(reward.points)} / {number(reward.target)} pts</p>
    <blockquote>{data.user.milestones['m' + month] || 'No goal recorded for this checkpoint.'}</blockquote>
    <label>Reflection<textarea rows={4} value={reflection} maxLength={500}
      onChange={event => setReflection(event.target.value)} placeholder="What worked this quarter? What would you change?" /></label>
    <div className="actions"><button onClick={close}>Close</button>
      <button className="primary" disabled={busy} onClick={async () => {
        if (await run(() => api('/seen', { month, reflection }), 'Checkpoint saved.')) close();
      }}>Save review</button></div>
  </Dialog>;
}

export default function Report({ data, initialMonth, run, busy }) {
  const [view, setView] = useState('Monthly');
  const [index, setIndex] = useState(initialMonth);
  const [quarter, setQuarter] = useState(Math.max(0, Math.min(3, data.report.quarter)));
  const [review, setReview] = useState(null);
  const monthly = data.report.months[index];
  const months = view === 'Monthly' ? [monthly] : view === 'Quarterly' ?
    data.report.months.slice(3 * quarter, 3 * quarter + 3) : data.report.months;
  const points = months.reduce((sum, month) => sum + month.points, 0);
  const done = months.reduce((sum, month) => sum + month.done, 0);
  const total = months.reduce((sum, month) => sum + month.total, 0);
  const days = months.flatMap(month => month.days);
  const count = status => days.filter(day => day.status === status).length;
  const elapsed = days.filter(day => day.date < data.date && day.total && day.status !== 'rest');
  const elapsedDone = elapsed.reduce((sum, day) => sum + day.count, 0);
  const elapsedTotal = elapsed.reduce((sum, day) => sum + day.total, 0);
  const bestMonth = months.filter(month => month.points > 0).sort((a, b) => b.points - a.points)[0];
  return <>
    <header className="page-header"><div><h1>Reports</h1><p className="subhead">Progress across your 2027 plan</p></div>
      <div className="actions">
        <button onClick={() => downloadReport(months, view === 'Monthly' ? monthly.month : view === 'Quarterly' ? 'Q' + (quarter + 1) : YEAR)}><Download size={16} /> Export CSV</button>
        <button onClick={() => window.print()}><Printer size={16} /> Print</button>
      </div></header>
    <div className="report-controls">
      <div className="segmented-controls">{['Monthly', 'Quarterly', 'Yearly'].map(label =>
        <button key={label} aria-pressed={view === label} onClick={() => setView(label)}>{label}</button>)}</div>
      {view === 'Monthly' && <select aria-label="Report month" value={index} onChange={event => setIndex(Number(event.target.value))}>
        {MONTHS.map((name, i) => <option key={name} value={i}>{name} {YEAR}</option>)}</select>}
      {view === 'Quarterly' && <select aria-label="Report quarter" value={quarter} onChange={event => setQuarter(Number(event.target.value))}>
        {[0, 1, 2, 3].map(i => <option key={i} value={i}>Quarter {i + 1}</option>)}</select>}
    </div>
    <section className="card report-metrics"><div className="rollup">
      <div><span className="quiet">Task completion</span><strong className="metric">{percent(done, total)}%</strong><span>{done} / {total} eligible tasks</span></div>
      <div><span className="quiet">Points earned</span><strong className="metric">{number(points)}</strong><span>of {number(months.length * 1000)} pts</span></div>
      <div><span className="quiet">Closed planned days</span><strong className="metric">{elapsedTotal ? percent(elapsedDone, elapsedTotal) + '%' : '—'}</strong><span>{elapsedDone} / {elapsedTotal} tasks</span></div>
      <div><span className="quiet">Complete days</span><strong className="metric">{count('complete')}</strong><span>{count('partial')} partial · {count('missed')} missed</span></div>
    </div></section>
    <div className="report-grid">
      <section className="card">
        <h2>{view === 'Monthly' ? 'Daily completion' : 'Points by month'}</h2>
        {view === 'Monthly' ? <><DayBars days={monthly.days} /><Legend /></> : months.map(month =>
          <Insight key={month.month} label={MONTHS[monthIndex(month.month)]} value={month.points} max={1000} suffix=" pts" />)}
      </section>
      <section className="card">
        <h2>{view === 'Monthly' ? 'Category insights' : 'Consistency'}</h2>
        {view === 'Monthly' ? Object.keys(monthly.topics).length ? Object.entries(monthly.topics).map(([name, topic]) =>
          <Insight key={name} label={name} value={topic.done} max={topic.total} fraction />) :
          <p className="quiet">Import a plan to see category results.</p> : months.map(month =>
            <Insight key={month.month} label={MONTHS[monthIndex(month.month)]} value={month.completeDays}
              max={month.days.filter(day => day.date <= data.date && day.total && day.status !== 'rest').length} fraction />)}
        <p className="quiet">{count('rest')} redeemed rest days · {count('unplanned')} no-plan days</p>
        {view !== 'Monthly' && bestMonth && <p className="quiet">{MONTHS[monthIndex(bestMonth.month)]} earned the most points in this period ({number(bestMonth.points)}).</p>}
      </section>
    </div>
    {view === 'Monthly' && <section className="card"><h2>Weekly completion</h2>
      {monthWeeks(monthly.month).map((weekDates, i) => {
        const week = monthly.days.filter(day => weekDates.includes(day.date) && day.date <= data.date && day.status !== 'rest');
        return <Insight key={i} label={'Week ' + (i + 1)} value={week.reduce((sum, day) => sum + day.count, 0)}
          max={week.reduce((sum, day) => sum + day.total, 0)} fraction />;
      })}</section>}
    <section className="card">
      <h2>Checkpoint reviews</h2>
      <div className="checkpoint-row">{data.report.rewards.map((reward, i) => <button
        key={i} disabled={data.date.slice(0, 7) <= MONTH_KEYS[3 * i + 2]} onClick={() => setReview(i)}>
        {MONTHS[3 * i + 2]} checkpoint
      </button>)}</div>
    </section>
    {review !== null && <Checkpoint data={data} index={review} close={() => setReview(null)} run={run} busy={busy} />}
  </>;
}

export function Insight({ label, value, max, suffix = '', fraction = false, detail }) {
  return <div className="insight"><span>{label}</span><Track value={value} max={max || 1} label={label} />
    <b>{fraction ? value + ' / ' + max : number(value) + suffix}{detail && <small>{detail}</small>}</b></div>;
}
