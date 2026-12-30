// All the game rules live here, so you can change them in one place.
export const addMonths = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

export const monthsBetween = (a, b) => {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return (by - ay) * 12 + (bm - am);
};

// A month is worth 1000 points, shared equally by all its tasks.
export function monthPoints(tasks, holidays, month) {
  const list = tasks.filter(t => t.date.startsWith(month) && !holidays.includes(t.date));
  if (!list.length) return 0;
  return Math.round((list.filter(t => t.done).length * 1000) / list.length);
}

export function streak(tasks, holidays, today) {
  const days = {};
  for (const t of tasks) {
    if (t.date <= today) days[t.date] = (days[t.date] ?? true) && t.done;
  }
  let count = 0;
  const day = new Date(today);
  const first = Object.keys(days).sort()[0];
  while (first && day.toISOString().slice(0, 10) >= first) {
    const key = day.toISOString().slice(0, 10);
    if (!holidays.includes(key)) {
      if (days[key]) count++;
      else if (key !== today) break;   // today is still in progress
    }
    day.setUTCDate(day.getUTCDate() - 1);
  }
  return count;
}

// 2027 only. Each quarter starts from zero. Hitting its target gives one day off in the next quarter.
export const START = '2027-01';
export const TARGETS = [2500, 2600, 2700, 3000];
export function holidayInfo(user, tasks, today) {
  const index = Math.min(11, Math.max(0, monthsBetween(START, today.slice(0, 7))));
  const q = Math.floor(index / 3);
  const totals = [0, 1, 2, 3].map(w => [0, 1, 2].reduce(
    (sum, i) => sum + monthPoints(tasks, user.holidays, addMonths(START, w * 3 + i)), 0));
  const used = user.holidays.some(d => d >= START && Math.floor(monthsBetween(START, d.slice(0, 7)) / 3) === q);
  return { available: today.startsWith('2027') && q > 0 && totals[q - 1] >= TARGETS[q - 1] && !used,
    windowPoints: totals[q], target: TARGETS[q], journeyMonth: index + 1, quarter: q, totals, targets: TARGETS };
}
