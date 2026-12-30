import { useState } from 'react';
import { Clipboard, FileUp, Lock } from 'lucide-react';
import { dates, MONTHS, monthIndex } from '../../../shared/calendar.js';
import { api, number } from '../helpers.js';
import { Dialog } from './parts.jsx';

function promptFor(month, count) {
  const name = MONTHS[monthIndex(month)];
  const last = dates(month).at(-1);
  return `Help me create an achievable daily plan for YEARLOOP.

Month: ${name} 2027
Date range: ${month}-01 through ${last} (inclusive)
Distinct categories: ${count}

First ask me for exactly ${count} topic names. For each one, ask my current level, desired monthly outcome and prerequisites. Ask about my available time, commitments, unavailable days, routines, rest preferences and what a useful completed task looks like. Wait for my answers and help me agree on measurable targets before scheduling anything.

After we agree, make a dated plan for this month only. Each task should be a clear measurable action I can complete in a day. Schedule realistically. Leave intentional days off empty. Use exactly the agreed categories, spelled consistently.
Return only a UTF-8 CSV file or CSV code block. The exact header is date,category,task. Use one task per row, ISO dates (YYYY-MM-DD) within the date range and nonempty category and task fields. Quote fields containing commas, double quotes or newlines and escape quotes by doubling them. Do not repeat rows. Sort by date. Keep category names within 60 and task titles within 200 characters. Include no personal data, scores, completion flags or extra columns. YEARLOOP calculates the score.`;
}

export default function Plan({ month, locked, planned, onClose, run }) {
  const [count, setCount] = useState(2);
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const validCount = Number.isInteger(count) && count >= 1 && count <= 60;
  const prompt = validCount ? promptFor(month, count) : '';
  const body = { month, csv, categories: count };
  async function readFile(file) {
    if (!file) return;
    setPreview(null);
    setMessage('');
    try {
      if (!/\.csv$/i.test(file.name) || file.size > 512000) throw new Error('Choose a .csv file under 512 KB.');
      setCsv(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
    } catch (error) {
      setCsv('');
      setMessage(error instanceof TypeError ? 'The file must be valid UTF-8.' : error.message);
    }
  }
  async function validate(event) {
    event.preventDefault();
    setPending(true);
    setMessage('');
    try { setPreview(await api('/plan/preview', body)); setConfirmed(false); }
    catch (error) { setPreview(null); setMessage(error.message); }
    finally { setPending(false); }
  }
  async function save() {
    setPending(true);
    try {
      if (await run(() => api('/plan', { ...body, replace: confirmed }), 'Plan saved.')) onClose();
    } finally { setPending(false); }
  }
  return <Dialog title={'Plan ' + MONTHS[monthIndex(month)] + ' 2027'} onClose={onClose} className="plan-dialog">
    {locked ? <p><Lock size={16} /> Upload closed at 4 AM on the first day of this month.</p> : <>
      <form onSubmit={validate}>
        <label>Number of topics
          <input type="number" min={1} max={60} value={count || ''} required onChange={event => {
            setCount(Number(event.target.value)); setPreview(null);
          }} />
        </label>
        <details className="prompt">
          <summary>Build a prompt for your AI</summary>
          <p className="quiet">Copy this prompt into your preferred AI chat. Discuss your goals and availability, then bring the CSV back here.</p>
          <textarea aria-label="Generated AI prompt" rows={7} value={prompt} readOnly />
          <button type="button" disabled={!validCount} onClick={async () => {
            try { await navigator.clipboard.writeText(prompt); setMessage('Prompt copied.'); }
            catch { setMessage('Select the text above and copy it manually.'); }
          }}><Clipboard size={15} /> Copy prompt</button>
        </details>
        <label className="drop-zone" onDragOver={event => event.preventDefault()} onDrop={event => {
          event.preventDefault(); readFile(event.dataTransfer.files[0]);
        }}>
          <FileUp size={22} /> Drop or choose a CSV
          <input type="file" accept=".csv,text/csv" onChange={event => readFile(event.target.files[0])} />
        </label>
        <label>Or paste CSV
          <textarea rows={4} value={csv} onChange={event => { setCsv(event.target.value); setPreview(null); }}
            placeholder="date,category,task" spellCheck={false} required />
        </label>
        <button disabled={pending || !validCount} className={preview ? '' : 'primary'}>
          {pending ? 'Working…' : 'Validate and preview'}
        </button>
      </form>
      {message && <p className="form-message" role="status">{message}</p>}
      {preview && <section className="plan-preview">
        <h3>Review your plan</h3>
        <p>{preview.tasks.length} tasks · {preview.categories.length} categories · {number(preview.pointsPerTask)} points per task</p>
        <p className="quiet">{preview.categories.join(', ')}</p>
        <div className="preview-list" tabIndex={0} aria-label="Preview tasks">
          {Object.entries(preview.tasks.reduce((groups, task) => {
            (groups[task.date] ||= []).push(task);
            return groups;
          }, {})).sort(([a], [b]) => a.localeCompare(b)).map(([date, tasks]) =>
            <section key={date}><h4>{date}</h4><ul>{tasks.map(task =>
              <li key={task.topic + task.title}><b>{task.topic}</b> · {task.title}</li>)}</ul></section>)}
        </div>
        {planned && <label className="check-label"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
          Replace the existing plan for this month.</label>}
        <button className="primary" disabled={pending || (planned && !confirmed)} onClick={save}>Confirm import</button>
      </section>}
    </>}
  </Dialog>;
}
