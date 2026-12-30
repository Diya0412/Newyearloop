import { useState } from 'react';
import { api } from '../helpers.js';
import { Ring, Popup } from './parts.jsx';
import Report from './Report.jsx';
import Plan from './Plan.jsx';

export const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const key = m => `2027-${String(m + 1).padStart(2, '0')}`;
const length = m => new Date(2027, m + 1, 0).getDate();
const share = list => (list.length ? list.filter(t => t.done).length / list.length : 0);

function YearWheel({ tasks }) {
  const days = MONTHS.flatMap((_, m) => Array.from({ length: length(m) }, (_, d) => `${key(m)}-${String(d + 1).padStart(2, '0')}`));
  const done = days.filter(d => share(tasks.filter(t => t.date === d)) === 1).length;
  return (
    <svg className="wheel" viewBox="-130 -130 260 260" role="img" aria-label={`${done} perfect days of 365`}>
      {days.map((d, i) => {
        const s = share(tasks.filter(t => t.date === d));
        return <line key={d} y1="-70" y2="-102" transform={`rotate(${i * 360 / 365})`} style={{ opacity: s ? 0.35 + s * 0.65 : 1 }} className={s ? 'on' : ''}><title>{d}: {Math.round(s * 100)}%</title></line>;
      })}
      {MONTHS.map((n, m) => <text key={n} transform={`rotate(${m * 30 + 15}) translate(0 -112)`}>{n.slice(0, 3)}</text>)}
      <text className="big" y="6">{done}</text><text y="24">perfect days</text>
    </svg>
  );
}

function Quests({ list, date, today, run }) {
  if (!list.length) return <p className="muted">No tasks for this day.</p>;
  const edit = (t, title) => title.trim() && title !== t.title && run(() => api(`/tasks/${t._id}/edit`, { title }, 'PATCH'), 'Task updated');
  return list.map(t => (
    <div className={t.done ? 'task done' : 'task'} key={t._id}>
      <input type="checkbox" aria-label={t.title} checked={t.done} disabled={t.done || date !== today || !today.startsWith('2027')}
        onChange={() => run(() => api(`/tasks/${t._id}`, {}, 'PATCH'), 'Done. Locked in.')} />
      <span>
        {!t.done && date >= today
          ? <input key={t.title} defaultValue={t.title} aria-label="Edit task" onBlur={e => edit(t, e.target.value)} />
          : t.title}
        <small>{t.topic}, {t.minutes} min</small>
      </span>
    </div>
  ));
}

function Month({ tasks, today, run }) {
  const [m, setM] = useState(today.startsWith('2027') ? Number(today.slice(5, 7)) - 1 : 0);
  const [day, setDay] = useState(1);
  const list = tasks.filter(t => t.date.startsWith(key(m)));
  const days = Array.from({ length: length(m) }, (_, i) => `${key(m)}-${String(i + 1).padStart(2, '0')}`);
  const on = d => list.filter(t => t.date === d);
  const picked = days[Math.min(day, days.length) - 1];
  const topics = [...new Set(list.map(t => t.topic))];
  return (<>
    <select value={m} onChange={e => setM(Number(e.target.value))} aria-label="Month">
      {MONTHS.map((n, i) => <option key={n} value={i}>{n} 2027</option>)}
    </select>
    <section className="card">
      <h2>Daily progress</h2>
      <svg className="line" viewBox={`0 0 ${days.length * 10} 60`} preserveAspectRatio="none" role="img" aria-label="Daily completion">
        <polyline points={days.map((d, i) => `${i * 10 + 5},${55 - share(on(d)) * 50}`).join(' ')} />
      </svg>
      <div className="weeks">{[0, 1, 2, 3, 4].map(w =>
        <Ring key={w} percent={Math.round(share(list.filter(t => Math.floor((Number(t.date.slice(8)) - 1) / 7) === w)) * 100)} label={`Week ${w + 1}`} />)}</div>
    </section>
    {list.length > 0 && <section className="card scroll">
      <table><thead><tr><th>Topic</th>{days.map((d, i) =>
        <th key={d}><button className={d === picked ? 'sel' : ''} onClick={() => setDay(i + 1)}>{i + 1}</button></th>)}</tr></thead>
        <tbody>{topics.map(topic => <tr key={topic}><th>{topic}</th>{days.map((d, i) => {
          const cell = on(d).filter(t => t.topic === topic);
          return <td key={d}>{cell.length > 0 && <button aria-label={`${topic} ${d}`} className={`dot ${share(cell) === 1 ? 'full' : share(cell) ? 'half' : ''}`} onClick={() => setDay(i + 1)} />}</td>;
        })}</tr>)}</tbody></table>
    </section>}
    <section className="card"><h2>{MONTHS[m]} {Number(picked.slice(8))}</h2><Quests list={on(picked)} date={picked} today={today} run={run} /></section>
    <Plan key={m} month={key(m)} locked={key(m) <= today.slice(0, 7)} count={list.length} run={run} />
  </>);
}

function Rewards({ holiday, badges }) {
  const { totals, targets, quarter, journeyMonth } = holiday;
  const started = holiday.date >= '2027';
  return (<>
    <ol className="road">{totals.map((p, q) => {
      const won = p >= targets[q], missed = started && q < quarter && !won;
      return (
        <li key={q} className={`card ${won ? 'won' : ''} ${missed ? 'missed' : ''}`}>
          <h3>Month {(q + 1) * 3} reward</h3>
          <div className="track"><i style={{ width: `${Math.min(100, p * 100 / targets[q])}%` }} /></div>
          <p><b>{p}</b> of {targets[q]} points</p>
          <p className="muted">{won ? (q < 3 ? 'Earned: one day off next quarter' : 'Year champion') : missed ? 'Missed. The next quarter starts fresh.' : q === quarter ? 'In progress' : 'Upcoming'}</p>
        </li>);
    })}</ol>
    <p className="muted">You are in month {journeyMonth}.</p>
    <section className="badges">{badges.map(b => (
      <div key={b.name} className={b.earned ? 'medal earned' : 'medal'}><i aria-hidden="true" /><h3>{b.name}</h3><p>{b.how}</p></div>))}</section>
  </>);
}

const ICONS = {
  Home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', Month: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',
  Year: 'M12 3a9 9 0 1 0 .1 0M12 8a4 4 0 1 0 .1 0', Rewards: 'M7 4h10v5a5 5 0 0 1-10 0zM12 14v6M8 20h8',
  Account: 'M12 4a4 4 0 1 0 .1 0M4 21c1-9 15-9 16 0',
};
const RANKS = ['Starter', 'Builder', 'Challenger', 'Achiever', 'Master', 'Legend'];

function Account({ user, run }) {
  const [password, setPassword] = useState('');
  const [sure, setSure] = useState(false);
  return (<>
    <section className="card"><h2>{user.name}</h2><p className="muted">{user.email}</p>
      <button onClick={() => run(() => api('/auth/logout', {}))}>Log out</button></section>
    <section className="card danger"><h2>Delete account</h2>
      <p>This permanently removes your account, tasks, points and rewards.</p>
      <label>Your password <input type="password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      {sure
        ? <><button className="red" onClick={() => run(() => api('/account', { password }, 'DELETE'))}>Yes, delete forever</button> <button onClick={() => setSure(false)}>Cancel</button></>
        : <button disabled={!password} onClick={() => setSure(true)}>Delete account</button>}
    </section>
  </>);
}

export default function Dashboard({ data, load }) {
  const { user, tasks, date, points, streak, holiday, report } = data;
  const [tab, setTab] = useState('Home');
  const [note, setNote] = useState('');
  const [party, setParty] = useState(false);
  const todays = data.today;
  const percent = Math.round(share(todays) * 100);
  const month = holiday.journeyMonth;
  const checkIn = date >= '2027' && month % 3 === 0 && !user.seen.includes(month);

  async function run(action, success = '') {
    try {
      await action(); setNote(success);
      if (success.startsWith('Done') && todays.filter(t => !t.done).length === 1) setParty(true);
      await load();
    } catch (err) { setNote(err.message); }
  }
  const daysLeft = Math.ceil((Date.parse('2027-01-01') - Date.parse(date)) / 86400000);

  return (
    <div className="app">
      <nav>
        <strong>Yearloop</strong>
        {Object.entries(ICONS).map(([t, d]) => <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => { setTab(t); setNote(''); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>{t}</button>)}
      </nav>
      <main className="page" key={tab}>
        <h1>{tab === 'Home' ? `Your move, ${user.name}` : tab}</h1>
        <p role="status" className="muted">{note}</p>
        {tab === 'Home' && <>
          <section className="card hero">
            <b>Level {Math.floor(report.xp / 200) + 1}: {RANKS[Math.min(5, Math.floor(report.xp / 1000))]}</b>
            <div className="track"><i style={{ width: `${(report.xp % 200) / 2}%` }} /></div>
            <small>{report.xp % 200} / 200 XP to next level. {todays.filter(t => !t.done).length} quests left today.</small>
          </section>
          {daysLeft > 0 && <p className="banner">{daysLeft} days until 2027. Set up January in the Month tab.</p>}
          <div className="grid">
            <section className="card"><YearWheel tasks={tasks} /></section>
            <section className="card">
              <div className="weeks"><Ring percent={percent} label="Today" /><Ring percent={Math.round(points / 10)} label={`${points} / 1000`} /></div>
              <p>Streak <b>{streak}</b> days. Quarter <b>{holiday.windowPoints}/{holiday.target}</b></p>
              {holiday.available && !user.holidays.includes(date) && <button className="primary" onClick={() => run(() => api('/holiday', {}), 'Enjoy your day off')}>Take today off</button>}
              <h2>Today</h2>
              {user.holidays.includes(date) ? <p>Day off. Your streak is safe.</p> : <Quests list={todays} date={date} today={date} run={run} />}
            </section>
          </div>
        </>}
        {tab === 'Month' && <Month tasks={tasks} today={date} run={run} />}
        {tab === 'Year' && <>
          <div className="year">{MONTHS.map((n, m) => {
            const list = tasks.filter(t => t.date.startsWith(key(m)));
            return <div className="card" key={n}><Ring percent={Math.round(share(list) * 100)} label={n} /><small>{list.length ? `${list.length} tasks` : 'Not planned'}</small></div>;
          })}</div>
          <Report report={report} />
        </>}
        {tab === 'Account' && <Account user={user} run={run} />}
        {tab === 'Rewards' && <Rewards holiday={{ ...holiday, date }} badges={report.badges} />}
      </main>
      {party && <Popup party title="All tasks complete" button="Collect" onClose={() => setParty(false)}><p>You closed today’s ring.</p></Popup>}
      {checkIn && !party && <Popup title={`Month ${month} check-in`} button="I’ve read it" onClose={() => run(() => api('/seen', { month }))}>
        <blockquote>{user.milestones['m' + month]}</blockquote></Popup>}
    </div>
  );
}
