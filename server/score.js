import { dates, FIRST, LAST, MONTH_KEYS, monthIndex, TARGETS } from '../shared/calendar.js';

export function effectiveDate(now = new Date(), zone = 'Asia/Kolkata', offset) {
  if (offset !== undefined) {
    return new Date(+now + (Number(offset) - 240) * 60000).toISOString().slice(0, 10);
  }
  const fields = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  return new Date(Date.UTC(+fields.year, +fields.month - 1, +fields.day - (+fields.hour < 4 ? 1 : 0)))
    .toISOString().slice(0, 10);
}

export function challengeDate() {
  return effectiveDate(new Date(), process.env.CHALLENGE_TIME_ZONE || 'Asia/Kolkata', process.env.TZ_OFFSET);
}

export function summarize(tasks, holidays, today) {
  const grouped = new Map();
  for (const task of tasks) {
    if (!grouped.has(task.date)) grouped.set(task.date, []);
    grouped.get(task.date).push(task);
  }
  const rests = new Set(holidays);
  let current = 0;
  let best = 0;
  const months = MONTH_KEYS.map(month => {
    const days = dates(month).map(date => {
      const list = grouped.get(date) || [];
      const count = list.filter(t => t.done).length;
      let status = 'unplanned';
      if (rests.has(date)) status = 'rest';
      else if (list.length) {
        if (date > today) status = 'future';
        else if (count === list.length) status = 'complete';
        else if (count) status = 'partial';
        else status = date < today ? 'missed' : 'open';
      }
      if (status === 'complete') best = Math.max(best, ++current);
      if (date < today && (status === 'missed' || status === 'partial')) current = 0;
      return { date, count, total: list.length, status };
    });
    const eligible = days.filter(day => day.status !== 'rest');
    const total = eligible.reduce((sum, day) => sum + day.total, 0);
    const done = eligible.reduce((sum, day) => sum + day.count, 0);
    const planned = days.some(day => day.total);
    const state = month < today.slice(0, 7) ? 'Closed' :
      month === today.slice(0, 7) ? 'In progress' : planned ? 'Plan ready' : 'Not planned';
    return { month, state, planned, days, done, total, points: total ? 1000 * done / total : 0,
      completeDays: days.filter(day => day.status === 'complete').length };
  });

  const quarter = today < FIRST ? -1 : today > LAST ? 4 : Math.floor(monthIndex(today) / 3);
  const rewards = TARGETS.map((target, index) => {
    const period = months.slice(3 * index, 3 * index + 3);
    const points = period.reduce((sum, month) => sum + month.points, 0);
    // Cross-multiply the three task ratios so threshold comparisons do not round.
    const denoms = period.map(month => BigInt(month.total || 1));
    const denominator = denoms.reduce((product, n) => product * n, 1n);
    const earned = period.reduce((sum, month, i) =>
      sum + 1000n * BigInt(month.done) * (denominator / denoms[i]), 0n);
    const met = earned >= BigInt(target) * denominator;
    const start = MONTH_KEYS[3 * index + 3];
    const end = MONTH_KEYS[3 * index + 5];
    const used = start && holidays.find(date => date.slice(0, 7) >= start && date.slice(0, 7) <= end);
    let status = index > quarter ? 'Upcoming' : index === quarter ? 'In progress' : met ? 'Earned' : 'Missed';
    if (status === 'Earned' && start) {
      if (used) status = 'Redeemed';
      else if (today.slice(0, 7) > end) status = 'Expired';
      else status = 'Available';
    }
    return { index, points, target, status, met, start, end, used };
  });
  return { months, rewards, quarter, streak: current, bestStreak: best };
}
