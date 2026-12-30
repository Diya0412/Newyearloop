import { useState } from 'react';
import { api, parseCsv } from '../helpers.js';

const prompt = (month, n) => `You are my coach. Plan ${month} with exactly ${n} topics.
First ask me to name my ${n} topics. Then, one topic at a time, ask my level, goal, days per week and minutes per day. Show a draft and change it until I say "final".
Then reply with ONLY a CSV code block with header: date,topic,task,minutes
Rules: dates are YYYY-MM-DD and cover all of ${month}. One small task per row. Use the same short topic name each time. Quote any value containing a comma.`;

export default function Plan({ month, locked, count, run }) {
  const [n, setN] = useState(4);
  const [csv, setCsv] = useState('');
  if (locked) return <section className="card muted"><h2>Upload locked</h2><p>{month} has started. You can still edit unfinished tasks.</p></section>;
  return (
    <section className="card">
      <h2>{count ? 'Replace' : 'Plan'} {month}</h2>
      <label>1. How many topics? <input type="number" min="1" max="12" value={n} onChange={e => setN(e.target.value)} /></label>
      <button onClick={() => run(() => navigator.clipboard.writeText(prompt(month, n)), 'Prompt copied. Paste it into any AI chat.')}>2. Copy prompt</button>
      <label>3. Upload the CSV <input type="file" accept=".csv,text/csv" onChange={async e => setCsv(await e.target.files[0]?.text() || '')} /></label>
      <textarea rows="5" value={csv} onChange={e => setCsv(e.target.value)} placeholder="or paste it here" aria-label="CSV" />
      <button className="primary" onClick={() => run(() => api('/plan', { month, rows: parseCsv(csv) }), 'Plan saved')}>Save plan</button>
    </section>
  );
}
