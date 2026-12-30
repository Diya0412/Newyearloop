import { useState } from 'react';
import { Award, CalendarDays, Check, Lock } from 'lucide-react';
import { formatDate, dates } from '../../../shared/calendar.js';
import { api, number } from '../helpers.js';
import { Dialog, Track } from './parts.jsx';

const scoreLabel = reward => reward.points < reward.target && reward.target - reward.points < .005 ?
  '<' + number(reward.target) : number(reward.points);

const windowText = reward => reward.start ? formatDate(reward.start + '-01', { day: 'numeric', month: 'short' }) + ' – ' +
  formatDate(dates(reward.end).at(-1), { day: 'numeric', month: 'short' }) : 'Year-end recognition';

export function RewardJourney({ report, compact = false }) {
  const active = report.rewards[Math.max(0, Math.min(3, report.quarter))];
  return <section className={'card reward-journey' + (compact ? ' compact-journey' : '')}>
    <div className="section-head"><div><h2>Quarterly reward journey</h2>
      <p className="quiet">{scoreLabel(active)} / {number(active.target)} pts · Q{active.index + 1}</p></div>
      {compact && <a href="#rewards">View rewards</a>}</div>
    <div className="journey-steps">{report.rewards.map(reward =>
      <div key={reward.index} className={'journey-step ' + reward.status.toLowerCase().replaceAll(' ', '-')}>
        <b>Q{reward.index + 1}</b>
        <small>{['Mar', 'Jun', 'Sep', 'Dec'][reward.index]}</small>
        <span className="journey-dot">
          {['Earned', 'Available', 'Redeemed', 'Expired'].includes(reward.status) ? <Check size={13} /> :
            reward.status === 'Upcoming' ? <Lock size={11} /> : null}
        </span>
        <strong>{scoreLabel(reward)} pts</strong>
        <small>Goal {number(reward.target)}</small>
        <span className="quiet">{reward.status}</span>
      </div>)}</div>
  </section>;
}

export function Rewards({ data, run, busy }) {
  const [confirm, setConfirm] = useState(false);
  const reward = data.report.rewards.find(r => r.status === 'Available');
  const eligibleToday = !!data.today.length && data.today.every(task => !task.done);
  return <>
    <header className="page-header"><div><h1>Rewards</h1><p className="subhead">A fresh points window each quarter</p></div></header>
    <RewardJourney report={data.report} />
    <div className="reward-cards">
      {data.report.rewards.map(item => <section className="card reward-card" key={item.index}>
        <div className="section-head"><h2>Quarter {item.index + 1}</h2><span className="chip">{item.status}</span></div>
        <div className="coin-line">{item.start ? <i className="coin" aria-hidden="true" /> : <Award size={42} className="accent" />}
          <div><h3>{item.start ? 'Rest-day token' : 'Perfect final quarter'}</h3><p className="quiet">{windowText(item)}</p></div></div>
        <Track value={item.points} max={item.target} label={'Quarter ' + (item.index + 1) + ' points'} />
        <p><b>{scoreLabel(item)} / {number(item.target)} pts</b><span className="quiet"> · 3,000 available</span></p>
        {item.used ? <p className="quiet">Redeemed {formatDate(item.used, { day: 'numeric', month: 'long' })}</p> :
          item.status === 'Available' ? <button className="primary" disabled={!eligibleToday} onClick={() => setConfirm(true)}>Redeem for today</button> :
          item.status === 'In progress' ? <p className="quiet">{number(Math.max(0, item.target - item.points))} pts to threshold. Finalizes at quarter close.</p> : null}
        {item.status === 'Available' && !eligibleToday && <p className="quiet">Choose a planned day before you complete any tasks.</p>}
      </section>)}
    </div>
    {reward && confirm && <Dialog title="Take today as a rest day?" onClose={() => setConfirm(false)}>
      <p><CalendarDays size={17} /> {formatDate(data.date)}</p>
      <p>This uses your Q{reward.index + 1} token and preserves your streak. Today’s tasks are exempt from the monthly score and stay unchecked.</p>
      <div className="actions"><button onClick={() => setConfirm(false)}>Cancel</button>
        <button className="primary" disabled={busy} onClick={async () => {
          if (await run(() => api('/holiday', {}), 'Rest day redeemed.')) setConfirm(false);
        }}>Confirm redemption</button></div>
    </Dialog>}
  </>;
}

export function RewardPopup({ reward, dismiss }) {
  return <Dialog title={reward.start ? 'Rest-day token unlocked' : 'Perfect final quarter'} onClose={dismiss} className="centered">
    <i className="coin large-coin" aria-hidden="true" />
    <p className="chip brass">{scoreLabel(reward)} / {number(reward.target)} pts</p>
    <p>Quarter {reward.index + 1} milestone complete</p>
    <p className="quiet">{windowText(reward)}</p>
    <a href="#rewards" className="button primary" onClick={dismiss}>View rewards</a>
  </Dialog>;
}
