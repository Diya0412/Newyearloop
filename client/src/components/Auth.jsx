import { useEffect, useState } from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { api } from '../helpers.js';
import { Brand, Dialog, ThemeSwitch } from './parts.jsx';

export default function Auth({ load, theme, setTheme }) {
  const [register, setRegister] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState('');
  const [mode, setMode] = useState('manual');
  useEffect(() => { api('/auth/mode').then(result => setMode(result.mode)).catch(() => {}); }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const fields = Object.fromEntries(new FormData(event.currentTarget));
      const result = await api(register ? '/auth/signup' : '/auth/login', fields);
      if (!register) await load();
      else {
        setRegister(false);
        if (result.pending) setPending(result.message);
        else setMessage(result.message);
      }
    } catch (error) {
      if (error.code === 'PENDING_APPROVAL') setPending(error.message);
      else setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth">
    <section className="auth-art">
      <Brand />
      <h1>Make 2027<br />count.</h1>
    </section>
    <section className="auth-body">
      <form onSubmit={submit} key={String(register)}>
        <h2>{register ? 'Create your account' : 'Welcome back'}</h2>
        {register && <label>Your name<input name="name" autoComplete="name" maxLength={60} required /></label>}
        <label>Email<input name="email" type="email" autoComplete="username" placeholder="Enter your email" required /></label>
        <label>Password
          <span className="password">
            <input name="password" type={show ? 'text' : 'password'} placeholder="Enter your password"
              autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} maxLength={72} required />
            <button className="icon-button" type="button" aria-label={show ? 'Hide password' : 'Show password'}
              onClick={() => setShow(!show)}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </span>
        </label>
        {message && <p role="status" className="form-message">{message}</p>}
        <button className="primary wide" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="text-button wide" onClick={() => { setRegister(!register); setMessage(''); setShow(false); }}>
          {register ? 'Back to sign in' : 'Create account'}
        </button>
        <p className="quiet auth-note">{mode === 'manual' ? 'Access requires owner approval.' : 'Access requires email confirmation.'}</p>
      </form>
      <div className="auth-theme"><ThemeSwitch theme={theme} setTheme={setTheme} /></div>
    </section>
    {pending && <Dialog title={mode === 'manual' ? 'Approval pending' : 'Check your email'} onClose={() => setPending('')} className="centered">
      <ShieldCheck size={36} className="accent" />
      <p>{pending} You can sign in once access is granted.</p>
      <button className="primary" onClick={() => setPending('')}>Back to sign in</button>
    </Dialog>}
  </main>;
}
