import { useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Download, FileUp, Lock, Pencil } from 'lucide-react';
import { FIRST, LAST, MONTH_KEYS, MONTHS, YEAR, formatDate, monthIndex, monthWeeks } from '../../../shared/calendar.js';
import { api, byDate, downloadReport, number, percent } from '../helpers.js';
import { DayBars, Dialog, Empty, Legend, PointsTrend, Ring, StatusCell, Track } from './parts.jsx';
import Plan from './Plan.jsx';
import { RewardJourney } from './Rewards.jsx';

export const monthHref = month => '#month/' + month;
export const activeMonth = date => date < FIRST ? MONTH_KEYS[0] : date > LAST ? MONTH_KEYS[11] : date.slice(0, 7);

export function TaskList({ list, date, data, month, run, busy }) {
  const [editing, setEditing] = useState(null);
  const [title, setTitle] = useState('');
  const isRest = data.user.holidays.includes(date);
  const open = date === data.date && date >= FIRST && date <= LAST && !isRest;
  if (isRest) return <p className="quiet">Rest day redeemed. Your streak is preserved.</p>;
  if (!list.length) return <p className="quiet">No tasks scheduled for this day.</p>;
  return <>
    <ul className="task-list">
      {list.map(task => <li key={task._id} className={task.done ? 'task done' : 'task'}>
        <label>
          <input type="checkbox" checked={task.done} disabled={busy || task.done || !open}
            onChange={() => run(() => api('/tasks/' + task._id, {}, 'PATCH'),
              result => result.changed ? 'Task complete · +' + number(result.pointsDelta) + ' pts' : 'Task already complete.')} />
          <span className="task-check" aria-hidden="true">{task.done && <Check size={15} />}</span>
          <span className="task-topic"><i />{task.topic}</span>
          <span className="task-title">{task.title}</span>
          <span className="task-value">{number(month.total ? 1000 / month.total : 0)} pts</span>
        </label>
        {!task.done && task.date >= data.date && <button className="icon-button edit-task"
          aria-label={'Edit ' + task.title} onClick={() => { setEditing(task); setTitle(task.title); }}>
          <Pencil size={16} />
        </button>}
      </li>)}
    </ul>
    {editing && <Dialog title="Edit task title" onClose={() => setEditing(null)}>
      <form onSubmit={async event => {
        event.preventDefault();
        if (await run(() => api('/tasks/' + editing._id + '/edit', { title }, 'PATCH'), 'Task updated.')) setEditing(null);
      }}>
        <label>Task<input value={title} onChange={event => setTitle(event.target.value)} maxLength={200} required /></label>
        <p className="quiet">The date, category and point value stay the same.</p>
        <div className="actions"><button type="button" onClick={() => setEditing(null)}>Cancel</button>
          <button className="primary" disabled={busy || !title.trim()}>Save title</button></div>
      </form>
    </Dialog>}
  </>;
}

function MonthControls({ month, locked, onImport, zone }) {
  const i = monthIndex(month);
  return <header className="page-header month-header">
    <div className="heading-controls">
      <a className="button icon-button" aria-label="Previous month" aria-disabled={i === 0}
        href={i > 0 ? monthHref(MONTH_KEYS[i - 1]) : undefined}><ChevronLeft size={18} /></a>
      <a className="button icon-button" aria-label="Next month" aria-disabled={i === 11}
        href={i < 11 ? monthHref(MONTH_KEYS[i + 1]) : undefined}><ChevronRight size={18} /></a>
      <h1>{MONTHS[i]} {YEAR}</h1>
      <select aria-label="Select month" value={month} onChange={event => { location.hash = monthHref(event.target.value); }}>
        {MONTH_KEYS.map((key, index) => <option key={key} value={key}>{MONTHS[index]} {YEAR}</option>)}
      </select>
    </div>
    <div className="actions">
      <button onClick={onImport}>{locked ? <Lock size={15} /> : <FileUp size={15} />}{locked ? 'Import locked' : 'Import plan'}</button>
      <span className="quiet cutoff" title={zone}><Clock3 size={15} /> Tracks until 4 AM</span>
    </div>
  </header>;
}

export function DailyRing({ tasks }) {
  const done = tasks.filter(task => task.done).length;
  return <Ring percent={percent(done, tasks.length)} value={done + ' / ' + tasks.length} label="Today" />;
}

function MonthMatrix({ month, tasks, date, onPick }) {
  const groups = useMemo(() => byDate(tasks), [tasks]);
  const topics = [...new Set(tasks.map(task => task.topic))];
  const weeks = monthWeeks(month.month);
  const dayHead = day => formatDate(day.date, { weekday: 'short' }).slice(0, 2);
  return <section className="card matrix-card" aria-label="Monthly planner">
    <div className="matrix-scroll" tabIndex={0} aria-label="Scroll to see all dates">
      <table className="matrix">
        <caption className="sr-only">Plan and daily completion by category</caption>
        <colgroup><col className="category-column" />{month.days.map(day => <col key={day.date} />)}</colgroup>
        <thead>
          <tr><th className="sticky-label chart-label" scope="row">Daily completion</th>
            <th colSpan={month.days.length} className="chart-cell"><DayBars compact days={month.days} onPick={day => onPick({ date: day })} /></th>
          </tr>
          <tr><th className="sticky-label" scope="col">Habit / Goal</th>{weeks.map((days, i) =>
            <th colSpan={days.length} className="week-group" scope="colgroup" key={i}>Week {i + 1}</th>)}</tr>
          <tr><th className="sticky-label" scope="col">Category</th>{month.days.map(day =>
            <th key={day.date} scope="col" className={date === day.date ? 'today-cell' : ''}>
              <button onClick={() => onPick({ date: day.date })} aria-label={formatDate(day.date)}>
                {day.date.slice(-2)}<small>{dayHead(day)}</small>
              </button>
            </th>)}</tr>
        </thead>
        <tbody>{topics.map(topic => {
          const eligible = tasks.filter(t => t.topic === topic && month.days.find(day => day.date === t.date)?.status !== 'rest');
          return <tr key={topic}><th className="sticky-label category-name" scope="row">
            <i /> <span>{topic}</span><small>{percent(eligible.filter(t => t.done).length, eligible.length)}%</small>
          </th>{month.days.map(day => {
            const cell = (groups.get(day.date) || []).filter(task => task.topic === topic);
            const count = cell.filter(task => task.done).length;
            let status = 'unplanned';
            if (cell.length) status = ['rest', 'future'].includes(day.status) ? day.status :
              count === cell.length ? 'complete' : count ? 'partial' : day.date < date ? 'missed' : 'open';
            const label = topic + ' · ' + day.date + ' · ' + status + ' · ' + count + '/' + cell.length;
            return <td key={day.date} className={date === day.date ? 'today-cell' : ''}>
              {cell.length ? <button onClick={() => onPick({ date: day.date, topic })} title={label} aria-label={label}>
                <StatusCell status={status} />
              </button> : <StatusCell status="unplanned" />}
            </td>;
          })}</tr>;
        })}</tbody>
      </table>
    </div>
    <Legend />
  </section>;
}

export function Tracker({ data, monthKey, initialDay, run, busy }) {
  const month = data.report.months[monthIndex(monthKey)];
  const tasks = data.tasks.filter(task => task.date.slice(0, 7) === monthKey);
  const initialDate = monthKey + '-' + initialDay;
  const [picker, setPicker] = useState(month.days.some(day => day.date === initialDate) ? { date: initialDate } : null);
  const [importing, setImporting] = useState(false);
  const locked = monthKey <= data.date.slice(0, 7);
  const count = status => month.days.filter(day => day.status === status).length;
  return <>
    <MonthControls month={monthKey} locked={locked} onImport={() => setImporting(true)} zone={data.timeZone} />
    <div className="tracker-stats">
      <section className="card month-progress">
        <Ring percent={percent(month.done, month.total)} label="Monthly completion" segmented />
        <dl><div><dt>Complete days</dt><dd>{count('complete')} / {month.days.length}</dd></div>
          <div><dt>Partial days</dt><dd>{count('partial')}</dd></div><div><dt>Missed days</dt><dd>{count('missed')}</dd></div></dl>
      </section>
      <section className="card today-progress"><DailyRing tasks={data.today} /></section>
      <section className="card points-card">
        <div><strong className="metric">{number(month.points)}</strong> <span>/ 1,000 pts</span></div>
        <span className="chip brass">Current streak: {data.streak} days</span>
        <PointsTrend month={month} through={data.date} />
      </section>
    </div>
    {month.planned ? <MonthMatrix month={month} tasks={tasks} date={data.date} onPick={setPicker} /> :
      <section className="card"><Empty title="No plan for this month" icon={CalendarDays}>
        {locked ? 'The import window closed at the start of this month.' : 'Import a CSV to add your categories and daily tasks.'}
      </Empty>{!locked && <div className="center-actions"><button className="primary" onClick={() => setImporting(true)}><FileUp size={16} /> Import plan</button></div>}</section>}
    <RewardJourney report={data.report} compact />
    <div className="actions"><a href={'#reports/' + monthKey} className="button">View report</a>
      <button onClick={() => downloadReport([month], monthKey)}><Download size={16} /> Export month</button></div>
    {importing && <Plan month={monthKey} locked={locked} planned={month.planned} onClose={() => setImporting(false)} run={run} />}
    {picker && <Dialog title={formatDate(picker.date, { weekday: 'long', month: 'long', day: 'numeric' })}
      onClose={() => setPicker(null)} className="task-dialog">
      <p className="quiet">{picker.topic || 'All categories'} · {picker.date === data.date ? 'Open until 4 AM' :
        picker.date > data.date ? 'Upcoming' : 'Locked'}</p>
      <TaskList list={tasks.filter(task => task.date === picker.date && (!picker.topic || task.topic === picker.topic))}
        date={picker.date} data={data} month={month} run={run} busy={busy} />
    </Dialog>}
  </>;
}

export function Overview({ data, run, busy }) {
  const monthKey = activeMonth(data.date);
  const month = data.report.months[monthIndex(monthKey)];
  const todayDone = data.today.filter(task => task.done).length;
  const total = data.today.length;
  const rest = data.user.holidays.includes(data.date);
  const reward = data.report.rewards[Math.max(0, Math.min(3, data.report.quarter))];
  const first = Math.max(0, month.days.findIndex(d => d.date === data.date) - 3);
  const week = month.days.slice(Math.min(first, month.days.length - 7), Math.min(first, month.days.length - 7) + 7);
  return <>
    <header className="page-header"><div><h1>{'Welcome, ' + data.user.name.split(' ')[0] + '.'}</h1>
      <p className="subhead">{formatDate(data.date)}</p></div><span className="quiet cutoff"><Clock3 size={16} /> {data.timeZone} · 4 AM cutoff</span></header>
    <section className="card overview-stats">
      <DailyRing tasks={data.today} />
      <div><span className="quiet">Points earned today</span><strong className="metric">{number(rest ? 0 : month.total ? 1000 * todayDone / month.total : 0)} pts</strong></div>
      <div><span className="quiet">Monthly points</span><p><strong className="metric">{number(month.points)}</strong> / 1,000</p>
        <Track value={month.points} max={1000} label="Monthly points" /></div>
      <div><span className="quiet">Current streak</span><strong className="chip brass">{data.streak} days</strong>
        <small className="quiet">Best: {data.report.bestStreak} days</small></div>
    </section>
    <div className="overview-grid">
      <section className="card checklist">
        <div className="section-head"><h2>Complete your day</h2><span className="quiet">{todayDone} / {total} tasks</span></div>
        <Track value={todayDone} max={total || 1} label="Daily tasks complete" />
        <h3 className="checklist-heading">Today’s checklist</h3>
        {data.date < FIRST ? <Empty icon={CalendarDays} title="Planning mode" href={monthHref(monthKey)} action="Prepare January">
          Tracking opens on 1 January 2027 at 4 AM. You can prepare all twelve months now.
        </Empty> : data.date > LAST ? <Empty title="Your 2027 journey is complete" href="#year" action="Review your year">
          See your year’s results and checkpoints.
        </Empty> : !total && !rest ? <Empty title="No tasks for today" href={monthHref(monthKey)} action="Open month">
          {month.planned ? 'There are no scheduled tasks on this date.' : 'This month has no imported plan.'}
        </Empty> : <TaskList list={data.today} date={data.date} data={data} month={month} run={run} busy={busy} />}
      </section>
      <aside className="overview-side">
        <section className="card compact-reward"><div className="section-head"><h2>Quarterly reward</h2><a href="#rewards">View rewards</a></div>
          <div className="coin-line"><i className="coin" aria-hidden="true" /><div><strong>{number(reward.points)} / {number(reward.target)} pts</strong>
            <Track value={reward.points} max={reward.target} label="Quarterly reward points" />
            <p className="quiet">{reward.status} · Q{reward.index + 1}</p></div></div>
        </section>
        <section className="card"><h2>Points trend</h2><PointsTrend month={month} through={data.date} /></section>
        <section className="card"><div className="section-head"><h2>{MONTHS[monthIndex(monthKey)]} {YEAR}</h2>
          <a href={monthHref(monthKey)}>Open tracker</a></div>
          <div className="week-strip">{week.map(day => <a href={monthHref(monthKey) + '/' + day.date.slice(-2)}
            key={day.date} className={day.date === data.date ? 'current-day' : ''} title={day.status}>
            <small>{formatDate(day.date, { weekday: 'short' })}</small><StatusCell status={day.status} /><b>{Number(day.date.slice(-2))}</b>
          </a>)}</div>
        </section>
      </aside>
    </div>
  </>;
}
