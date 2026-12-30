import { useState } from 'react';
import { api } from '../helpers.js';
import { Brand, ThemeSwitch } from './parts.jsx';

const questions = [
  ['vision', 'What would make 2027 a success?', 'Describe your year-end vision.'],
  ['m3', 'What would you like to achieve by March?', 'Your three-month checkpoint'],
  ['m6', 'What would you like to achieve by June?', 'Your six-month checkpoint'],
  ['m9', 'What would you like to achieve by September?', 'Your nine-month checkpoint'],
  ['m12', 'What would you like to achieve by December?', 'Your twelve-month checkpoint'],
  ['topics', 'What topics do you want to work on?', 'Enter your own topics, separated by commas.'],
  ['monthGoal', 'What is your first monthly goal?', 'Choose an achievable target for your first month.'],
];

export default function Onboarding({ user, load, theme, setTheme }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [key, title, hint] = questions[step];
  const last = step === questions.length - 1;
  async function next(event) {
    event.preventDefault();
    if (!answers[key]?.trim()) return setError('Enter an answer to continue.');
    setError('');
    if (!last) return setStep(step + 1);
    setBusy(true);
    try { await api('/goals', answers); await load(); }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  return <main className="onboarding">
    <header><Brand /><ThemeSwitch theme={theme} setTheme={setTheme} /></header>
    <form className="card setup-card" onSubmit={next}>
      <p className="quiet">{step === 0 ? 'Welcome, ' + user.name + '.' : 'Step ' + (step + 1) + ' of ' + questions.length}</p>
      <progress aria-label="Setup progress" value={step + 1} max={questions.length} />
      <h1>{title}</h1>
      <label>{hint}
        <textarea key={key} rows={4} maxLength={key === 'topics' ? 2400 : 500}
          value={answers[key] || ''} onChange={event => setAnswers({ ...answers, [key]: event.target.value })} required />
      </label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="actions">
        {step > 0 && <button type="button" onClick={() => { setStep(step - 1); setError(''); }}>Back</button>}
        <button className="primary" disabled={busy}>{last ? 'Save and start planning' : 'Continue'}</button>
      </div>
    </form>
    <button onClick={async () => { await api('/auth/logout', {}); await load(); }}>Sign out</button>
  </main>;
}
