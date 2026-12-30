import { useState } from 'react';
import { api } from '../helpers.js';

const questions = [
  ['topics', 'What are you working on?', 'Workout, AIML, web dev, Java'],
  ['monthGoal', 'What must happen this month?', 'Finish Java basics and train 4 days a week'],
  ['m3', 'Picture three months from now.', 'Your 3 month goal'],
  ['m6', 'And at six months?', 'Your 6 month goal'],
  ['m9', 'Nine months in?', 'Your 9 month goal'],
  ['m12', 'One year. Who have you become?', 'Your 12 month goal'],
];

export default function Onboarding({ name, load }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [error, setError] = useState('');
  const [key, title, hint] = questions[step];
  const last = step === questions.length - 1;

  async function next(e) {
    e.preventDefault();
    if (!answers[key]?.trim()) return setError('Write an answer to continue.');
    setError('');
    if (!last) return setStep(step + 1);
    try { await api('/goals', answers); await load(); }
    catch (err) { setError(err.message); }
  }

  return (
    <div className="overlay onboarding" role="dialog" aria-modal="true" aria-label={title}>
      <form className="modal" key={step} onSubmit={next}>
        <p>{step === 0 ? `Welcome, ${name}.` : `Question ${step + 1} of ${questions.length}`}</p>
        <progress value={step + 1} max={questions.length} />
        <h2>{title}</h2>
        <textarea autoFocus rows="3" maxLength="300" placeholder={hint} aria-label={title}
          value={answers[key] || ''} onChange={e => setAnswers({ ...answers, [key]: e.target.value })} />
        <p role="alert">{error}</p>
        {step > 0 && <button type="button" className="link" onClick={() => setStep(step - 1)}>Back</button>}
        <button>{last ? 'Begin my year' : 'Next'}</button>
      </form>
    </div>
  );
}
