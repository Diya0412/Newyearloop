import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './helpers.js';
import Auth from './components/Auth.jsx';
import Onboarding from './components/Onboarding.jsx';
import Dashboard from './components/Dashboard.jsx';
import { Brand } from './components/parts.jsx';

function initialTheme() {
  try { return localStorage.getItem('yearloop-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); }
  catch { return 'light'; }
}

export default function App() {
  const [data, setData] = useState(undefined);
  const [problem, setProblem] = useState('');
  const [theme, setTheme] = useState(initialTheme);
  const request = useRef(0);
  const load = useCallback(async ({ quiet = false } = {}) => {
    const id = ++request.current;
    try {
      const result = await api('/me');
      if (id === request.current) { setProblem(''); setData(result); }
      return result;
    } catch (error) {
      if (id === request.current && error.status === 401) { setProblem(''); setData(null); }
      else if (id === request.current && !quiet) setProblem(error.message);
      return null;
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!data) return;
    const refresh = () => { if (!document.hidden) load({ quiet: true }); };
    const interval = setInterval(refresh, 45000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', refresh); };
  }, [!!data, load]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('yearloop-theme', theme); } catch { /* Optional preference persistence. */ }
  }, [theme]);
  if (problem) return <main className="splash"><Brand /><section className="card" role="alert">
    <h1>Can’t connect</h1><p>{problem}</p><button className="primary" onClick={() => load()}>Try again</button>
  </section></main>;
  if (data === undefined) return <main className="splash" role="status"><Brand /><p>Loading your journal…</p></main>;
  if (!data) return <Auth load={load} theme={theme} setTheme={setTheme} />;
  if (!data.user.topics.length) return <Onboarding user={data.user} load={load} theme={theme} setTheme={setTheme} />;
  return <Dashboard data={data} load={load} theme={theme} setTheme={setTheme} />;
}
