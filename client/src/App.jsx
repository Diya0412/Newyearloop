import { useEffect, useState } from 'react';
import { api, today } from './helpers.js';
import Auth from './components/Auth.jsx';
import Onboarding from './components/Onboarding.jsx';
import Dashboard from './components/Dashboard.jsx';

export default function App() {
  const [data, setData] = useState(undefined);
  const [problem, setProblem] = useState('');
  const load = () => api(`/me?today=${today()}`)
    .then(d => { setProblem(''); setData(d); })
    .catch(err => {
      // 401 only means "not logged in". Anything else is a real problem, so show it.
      setProblem(err.status === 401 ? '' : err.message);
      setData(null);
    });
  useEffect(() => { load(); }, []);
  if (problem) return (
    <main className="card" role="alert">
      <h2>Can’t connect</h2>
      <p>{problem}</p>
      <button onClick={load}>Try again</button>
    </main>
  );
  if (data === undefined) return <div className="loader" aria-label="Loading" />;
  if (!data) return <Auth load={load} />;
  if (!data.user.topics.length) return <Onboarding name={data.user.name} load={load} />;
  return <Dashboard data={data} load={load} />;
}
