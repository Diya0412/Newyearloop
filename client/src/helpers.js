export const today = () => new Date(Date.now() - 4 * 3600000).toLocaleDateString('en-CA');   // YYYY-MM-DD

export async function api(url, body, method) {
  let res;
  try {
    res = await fetch('/api' + url, {
      method: method || (body ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the app. Check that both terminals are running and you are online.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(
    new Error(data.error || `Request failed (${res.status}). Try again.`), { status: res.status });
  return data;
}

export const buildPrompt = user => `You are my study and fitness coach.
My topics (${user.topics.length}): ${user.topics.join(', ')}
This month's goal: ${user.monthGoal}
My 12 month goal: ${user.milestones.m12}

First, ask me about EACH of the ${user.topics.length} topics one by one: my level, my target for this month, days per week and time per day. Wait for my answers. Then show a draft and change it until I say "final".

After I say "final", reply with ONLY a CSV code block with this header:
date,topic,task,minutes
Rules: date is YYYY-MM-DD, starting ${today()} and covering one month. One small task per row. Put double quotes around any task that has a comma. No extra text.`;

export function parseCsv(input) {
  const lines = input.replace(/```(csv)?/g, '').trim().split(/\r?\n/).filter(Boolean);
  const split = line => (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || [])
    .map(c => c.replace(/,$/, '').trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
  const head = split(lines.shift() || '').map(h => h.toLowerCase());
  if (!['date', 'topic', 'task', 'minutes'].every(h => head.includes(h)))
    throw new Error('First line must be: date,topic,task,minutes');
  return lines.map(line => {
    const cells = split(line);
    return Object.fromEntries(head.map((h, i) => [h, cells[i]]));
  });
}
