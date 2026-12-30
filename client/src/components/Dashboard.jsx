import { useEffect, useRef, useState } from 'react';
import { BarChart3, CalendarDays, CheckCircle2, CircleGauge, House, LogOut, Menu, Settings,
  Shield, Trophy, Users } from 'lucide-react';
import { MONTH_KEYS, monthIndex } from '../../../shared/calendar.js';
import { api } from '../helpers.js';
import { Brand, Dialog, NoticeContext, ThemeSwitch } from './parts.jsx';
import { activeMonth, monthHref, Overview, Tracker } from './Tracker.jsx';
import Report, { Checkpoint, YearView } from './Report.jsx';
import { RewardPopup, Rewards } from './Rewards.jsx';
import Community from './Community.jsx';

const navigation = [
  ['overview', 'Overview', 'Home', House], ['month', 'Monthly tracker', 'Tracker', CalendarDays],
  ['year', 'Year view', 'Year', CircleGauge], ['rewards', 'Rewards', 'Rewards', Trophy],
  ['reports', 'Reports', 'Reports', BarChart3], ['community', 'Community', 'Community', Users],
  ['settings', 'Settings', 'Settings', Settings],
];

function SettingsPage({ data, run, busy, theme, setTheme }) {
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const { user } = data;
  return <>
    <header className="page-header"><div><h1>Settings</h1><p className="subhead">Your account and preferences</p></div></header>
    <div className="settings-grid">
      <section className="card"><h2>Profile</h2><p>{user.name}<br /><span className="quiet">{user.email}</span></p>
        <button disabled={busy} onClick={() => run(() => api('/auth/logout', {}))}><LogOut size={16} /> Sign out</button></section>
      <section className="card"><h2>Appearance</h2><ThemeSwitch theme={theme} setTheme={setTheme} />
        <p className="quiet">Tracking timezone: {data.timeZone}. The tracking day starts at 4 AM.</p></section>
      <section className="card">
        <h2>Community privacy</h2>
        <p className="quiet">Approved members see your progress under a public alias. Activity patterns may still be recognizable.</p>
        <label className="check-label"><input type="checkbox" checked={user.communityVisible} disabled={busy}
          onChange={event => run(() => api('/privacy', { visible: event.target.checked }, 'PATCH'), 'Visibility saved.')} />
          Show my aggregate progress in Community</label>
      </section>
      <section className="card danger"><h2>Delete account</h2>
        <p>Delete your account, plans, goals and reward history permanently.</p>
        <button onClick={() => { setPassword(''); setDeleting(true); }}>Delete account</button></section>
    </div>
    <section className="card goal-editor">
      <h2>Goals and checkpoints</h2>
      <form onSubmit={event => {
        event.preventDefault();
        run(() => api('/goals', Object.fromEntries(new FormData(event.currentTarget))), 'Goals saved.');
      }}>
        <label>Year-end vision<textarea name="vision" defaultValue={user.vision || user.milestones?.m12} maxLength={500} rows={3} required /></label>
        <div className="settings-grid">{[3, 6, 9, 12].map(month =>
          <label key={month}>{month}-month checkpoint<textarea name={'m' + month} defaultValue={user.milestones?.['m' + month]}
            maxLength={500} rows={2} required /></label>)}</div>
        <label>Monthly goal<textarea name="monthGoal" defaultValue={user.monthGoal} maxLength={500} rows={2} required /></label>
        <label>Topics, separated by commas<input name="topics" defaultValue={user.topics.join(', ')} maxLength={2400} required /></label>
        <button className="primary" disabled={busy}>Save goals</button>
      </form>
    </section>
    {deleting && <Dialog title="Permanently delete your account?" onClose={() => setDeleting(false)}>
      <p>This action removes your records and ends all active sessions.</p>
      <form onSubmit={async event => {
        event.preventDefault();
        if (await run(() => api('/account', { password }, 'DELETE'))) setDeleting(false);
      }}>
        <label>Confirm your password<input type="password" autoComplete="current-password"
          value={password} onChange={event => setPassword(event.target.value)} required /></label>
        <div className="actions"><button type="button" onClick={() => setDeleting(false)}>Cancel</button>
          <button className="destructive" disabled={busy || !password}>Delete permanently</button></div>
      </form>
    </Dialog>}
  </>;
}

export default function Dashboard({ data, load, theme, setTheme }) {
  const [hash, setHash] = useState(location.hash.slice(1));
  const [more, setMore] = useState(false);
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);
  const mutating = useRef(false);
  const [dismissed, setDismissed] = useState([]);
  const [page, requestedMonth, day] = hash.split('/');
  const section = navigation.some(([id]) => id === page) ? page : 'overview';
  const month = MONTH_KEYS.includes(requestedMonth) ? requestedMonth : activeMonth(data.date);
  const latestReward = data.report.rewards.find(reward => ['Available', 'Earned'].includes(reward.status) &&
    !data.user.rewardSeen?.includes(reward.index) && !dismissed.includes(reward.index));
  const latestReview = data.report.rewards.findLast(reward => data.date.slice(0, 7) > MONTH_KEYS[reward.index * 3 + 2] &&
    !data.user.seen.includes(reward.index * 3 + 3) && !dismissed.includes('q' + reward.index));

  useEffect(() => {
    function onHash() { setHash(location.hash.slice(1)); setMore(false); setNote(null); window.scrollTo(0, 0); }
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), note.error ? 10000 : 4500);
    return () => clearTimeout(timer);
  }, [note]);

  async function run(action, success) {
    if (mutating.current) return false;
    mutating.current = true;
    setBusy(true);
    setNote(null);
    try {
      const result = await action();
      const refreshed = await load({ quiet: true });
      const message = typeof success === 'function' ? success(result) : success;
      if (message) setNote({ message: refreshed ? message : message + ' Refresh to see the new state.' });
      if (data.today.length && data.today.some(task => !task.done) && refreshed?.today.length &&
          data.date === refreshed.date && refreshed.today.every(task => task.done))
        setNote({ message: 'Today’s checklist is complete. ' + (message || '') });
      return true;
    } catch (error) {
      setNote({ message: error.message, error: true });
      if (error.status === 401 || error.status === 409) await load({ quiet: true });
      return false;
    } finally {
      setBusy(false);
      mutating.current = false;
    }
  }

  const navLink = ([id, label, mobile, Icon], short = false) => <a key={id}
    href={id === 'month' ? monthHref(month) : '#' + id} aria-current={section === id ? 'page' : undefined}
    onClick={() => setMore(false)}><Icon size={19} />{short ? mobile : label}</a>;
  const props = { data, run, busy };
  const promptCheckpoint = section === 'overview' && !latestReward && latestReview;
  const openCheckpoint = promptCheckpoint ? promptCheckpoint.index : null;

  return <NoticeContext.Provider value={note}><div className="app">
    <aside className="sidebar">
      <a className="brand-link" href="#overview"><Brand /></a>
      <nav aria-label="Main navigation">{navigation.map(item => navLink(item))}</nav>
      <div className="sidebar-footer">
        <ThemeSwitch theme={theme} setTheme={setTheme} />
        <a className="sidebar-profile" href="#settings"><i className="avatar" aria-hidden="true" /><span>
          <b>{data.user.name}</b><small>YEARLOOP member</small></span><Shield size={16} /></a>
      </div>
    </aside>
    <div className="mobile-header"><a className="brand-link" href="#overview"><Brand /></a>
      <button className="icon-button" onClick={() => setMore(true)} aria-label="Open navigation"><Menu size={23} /></button></div>
    <main className="page" id="main">
      {section === 'overview' && <Overview {...props} />}
      {section === 'month' && <Tracker key={month + (day || '')} monthKey={month} initialDay={day} {...props} />}
      {section === 'year' && <YearView data={data} />}
      {section === 'rewards' && <Rewards {...props} />}
      {section === 'reports' && <Report key={month} initialMonth={monthIndex(month)} {...props} />}
      {section === 'community' && <Community currentMonth={month} />}
      {section === 'settings' && <SettingsPage {...props} theme={theme} setTheme={setTheme} />}
    </main>
    <nav className="bottom-nav" aria-label="Mobile navigation">
      {navigation.slice(0, 4).map(item => navLink(item, true))}
      <button aria-haspopup="dialog" onClick={() => setMore(true)} aria-current={navigation.slice(4).some(([id]) => id === section) ? 'page' : undefined}><Menu size={19} />More</button>
    </nav>
    {more && <Dialog title="Navigation" onClose={() => setMore(false)} className="mobile-menu">
      <nav aria-label="More pages">{navigation.slice(4).map(item => navLink(item))}</nav>
      <ThemeSwitch theme={theme} setTheme={setTheme} />
    </Dialog>}
    {note && <div className={'toast' + (note.error ? ' toast-error' : '')} role={note.error ? 'alert' : 'status'}>
      {!note.error && <CheckCircle2 size={20} />}{note.message}</div>}
    {section === 'overview' && latestReward && <RewardPopup reward={latestReward} dismiss={() => {
      setDismissed([...dismissed, latestReward.index]);
      run(() => api('/reward-seen', { index: latestReward.index }));
    }} />}
    {openCheckpoint !== null && <Checkpoint {...props} index={openCheckpoint} close={() => {
      setDismissed([...dismissed, 'q' + openCheckpoint]);
      run(() => api('/seen', { month: 3 * (openCheckpoint + 1) }));
    }} />}
  </div></NoticeContext.Provider>;
}
