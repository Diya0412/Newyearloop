import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, Shield, Users } from 'lucide-react';
import { MONTHS, monthIndex } from '../../../shared/calendar.js';
import { api, number } from '../helpers.js';
import { AnnualWheel, DayBars, Empty, Legend } from './parts.jsx';
import { Insight, Rollup } from './Report.jsx';

export default function Community({ currentMonth }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [list, setList] = useState(null);
  const [alias, setAlias] = useState(null);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [detailsError, setDetailsError] = useState('');
  const [retry, setRetry] = useState(0);
  const [month, setMonth] = useState(monthIndex(currentMonth));
  useEffect(() => {
    const request = new AbortController();
    setError('');
    setList(null);
    const handle = setTimeout(() => {
      api('/community?page=' + page + '&q=' + encodeURIComponent(search), undefined, undefined, request.signal)
        .then(setList).catch(reason => { if (reason.name !== 'AbortError') setError(reason.message); });
    }, 180);
    return () => { clearTimeout(handle); request.abort(); };
  }, [page, search, retry]);
  useEffect(() => {
    if (!alias) return;
    const request = new AbortController();
    setProfile(null);
    setDetailsError('');
    api('/community/' + encodeURIComponent(alias), undefined, undefined, request.signal)
      .then(setProfile).catch(reason => { if (reason.name !== 'AbortError') setDetailsError(reason.message); });
    return () => request.abort();
  }, [alias, retry]);

  const selected = profile?.alias === alias ? profile : null;
  return <>
    <header className="page-header"><div><h1>Community</h1><p className="subhead">Member progress</p></div>
      <span className="chip green"><Shield size={14} /> Personal details hidden</span></header>
    <div className={'community-grid' + (alias ? ' showing-member' : '')}>
      <aside className="card member-list">
        <h2>Members</h2>
        <label className="search"><Search size={16} /><input type="search" aria-label="Search by public alias" placeholder="Search members"
          value={search} onChange={event => { setPage(1); setSearch(event.target.value); setAlias(null); }} /></label>
        {error ? <p role="alert">{error} <button onClick={() => setRetry(retry + 1)}>Retry</button></p> :
          !list ? <p role="status" className="quiet">Loading members…</p> :
          !list.members.length ? <p className="quiet">No members found.</p> :
          list.members.map(member => <button className="member-row" aria-pressed={alias === member.alias} key={member.alias}
            onClick={() => setAlias(member.alias)}><i className="avatar abstract" aria-hidden="true" />{member.alias}<ChevronRight size={15} /></button>)}
        {(page > 1 || list?.more) && <div className="actions">
          <button className="icon-button" disabled={page <= 1} onClick={() => { setPage(page - 1); setAlias(null); }} aria-label="Previous page"><ChevronLeft size={17} /></button>
          <span>Page {page}</span>
          <button className="icon-button" disabled={!list?.more} onClick={() => { setPage(page + 1); setAlias(null); }} aria-label="Next page"><ChevronRight size={17} /></button>
        </div>}
      </aside>
      <div className="member-detail">
        {alias && <button className="back-members" onClick={() => setAlias(null)}><ChevronLeft size={16} /> Back to members</button>}
        {!alias ? <section className="card"><Empty title="Select a member" icon={Users}>
          Browse yearly and quarterly progress using public aliases.
        </Empty></section> : detailsError ? <section className="card"><p role="alert">{detailsError}</p><button onClick={() => setRetry(retry + 1)}>Retry</button></section> :
          !selected ? <p role="status">Loading member progress…</p> : <>
            <section className="card">
              <header className="member-title"><i className="avatar abstract" aria-hidden="true" /><div>
                <h2>{selected.alias}</h2><p className="quiet">Pseudonymous profile</p></div></header>
              <Rollup points={selected.points} rate={Math.round(selected.rate * 100)} streak={selected.streak} best={selected.bestStreak} />
            </section>
            <div className="community-insights">
              <section className="card">
                <AnnualWheel months={selected.months} value={Math.round(selected.rate * 100) + '%'} label="Annual completion" />
                <Legend />
              </section>
              <section className="card">
                <h2>Monthly completion</h2><p className="quiet">Rate and points earned</p>
                {selected.months.map((entry, i) => <Insight key={entry.month} label={MONTHS[i]}
                  value={Math.round(entry.rate * 100)} max={100} suffix="%" detail={number(entry.points) + " pts"} />)}
              </section>
              <section className="card">
                <h2>Quarterly rewards</h2>
                {selected.rewards.map(reward => <div className="community-reward" key={reward.index}>
                  <b>Q{reward.index + 1} · {reward.status}</b><p className="quiet">{number(reward.points)} / {number(reward.target)} pts</p>
                </div>)}
              </section>
            </div>
            <section className="card"><div className="section-head"><h2>Daily completion</h2>
              <select value={month} aria-label="Member report month" onChange={event => setMonth(Number(event.target.value))}>
                {MONTHS.map((label, i) => <option key={label} value={i}>{label}</option>)}
              </select></div>
              <DayBars days={selected.months[month].days} /></section>
          </>}
      </div>
    </div>
  </>;
}
