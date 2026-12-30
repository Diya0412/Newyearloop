import { useState } from 'react';
import { api } from '../helpers.js';
import { images } from '../config.js';

export default function Auth({ load }) {
  const [isNew, setNew] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const switchMode = () => { setNew(!isNew); setMessage(''); };

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const form = Object.fromEntries(new FormData(e.target));
      const res = await api(isNew ? '/auth/signup' : '/auth/login', form);
      if (isNew) { switchMode(); setMessage(res.message); } else await load();
    } catch (err) { setMessage(err.message); }
    setBusy(false);
  }

  const field = (name, label, type = 'text', required = true) => (
    <label>{label}<input name={name} type={type} required={required} /></label>
  );

  return (
    <main className="auth">
      <section style={{ backgroundImage: `linear-gradient(#0d1f2bbb, #0d1f2bee), url(${images.login})` }}>
        <div className="orbit" aria-hidden="true"><b /><b /><b /></div>
        <h1>Your year is the game. Play it daily.</h1>
        <p>Plan with AI, close your rings, earn your days off.</p>
      </section>
      <form onSubmit={submit} key={String(isNew)}>
        <h2>{isNew ? 'Create your account' : 'Welcome back'}</h2>
        <div>
          {isNew && field('name', 'Your name')}
          {field('email', 'Email', 'email')}
          {field('password', 'Password (8 or more characters)', show ? 'text' : 'password')}
          <button type="button" className="link" onClick={() => setShow(!show)}>
            {show ? 'Hide password' : 'Show password'}
          </button>
        </div>
        <button disabled={busy}>
          {busy ? 'Please wait' : isNew ? 'Create account' : 'Log in'}
        </button>
        <p role="status" className="note">{message}</p>
        <button type="button" className="link" onClick={switchMode}>
          {isNew ? 'I already have an account' : 'New here? Create an account'}
        </button>
      </form>
    </main>
  );
}
