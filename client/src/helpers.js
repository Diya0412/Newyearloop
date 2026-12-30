export async function api(url, body, method, signal) {
  let response;
  try {
    response = await fetch('/api' + url, {
      method: method || (body ? 'POST' : 'GET'),
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body && JSON.stringify(body), signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Cannot reach YEARLOOP. Check your connection and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.error || 'Request failed (' + response.status + '). Try again.'), {
      status: response.status, code: data.code,
    });
  }
  return data;
}

export const number = value => (value || 0).toLocaleString('en', { maximumFractionDigits: 2 });
export const percent = (done, total) => total ? Math.round(100 * done / total) : 0;
export const byDate = tasks => Map.groupBy ? Map.groupBy(tasks, task => task.date) : tasks.reduce((map, task) => {
  if (!map.has(task.date)) map.set(task.date, []);
  map.get(task.date).push(task);
  return map;
}, new Map());

export function downloadReport(months, label) {
  const csvCell = text => {
    const raw = String(text);
    const safe = /^[\s]*[=+@-]|^[\t\r]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const lines = [['month', 'points', 'completed_tasks', 'scored_tasks', 'complete_days',
    'partial_days', 'missed_days', 'rest_days']];
  for (const month of months) {
    const count = status => month.days.filter(day => day.status === status).length;
    lines.push([month.month, Number(month.points.toFixed(2)), month.done, month.total,
      month.completeDays, count('partial'), count('missed'), count('rest')]);
  }
  const url = URL.createObjectURL(new Blob([lines.map(line => line.map(csvCell).join(',')).join('\r\n')],
    { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'yearloop-' + label + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
