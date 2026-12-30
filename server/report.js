import { addMonths, monthPoints, streak } from './score.js';

export function buildReport(user, tasks, today) {
  const start = '2027-01';
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = addMonths(start, i);
    const list = tasks.filter(t => t.date.startsWith(month) && !user.holidays.includes(t.date));
    const done = list.filter(t => t.done);
    const topics = {};
    for (const t of list) {
      topics[t.topic] ??= { done: 0, total: 0 };
      topics[t.topic].total++;
      if (t.done) topics[t.topic].done++;
    }
    return { month, points: monthPoints(tasks, user.holidays, month), done: done.length,
      total: list.length, hours: Math.round(done.reduce((s, t) => s + t.minutes, 0) / 60), topics };
  });
  const quarters = [0, 1, 2, 3].map(q =>
    months.slice(q * 3, q * 3 + 3).reduce((s, m) => s + m.points, 0));

  const days = {};   // date -> share of tasks finished, used by the month map
  for (const t of tasks.filter(t => t.date.startsWith(today.slice(0, 7)))) {
    const list = tasks.filter(x => x.date === t.date);
    days[t.date] = list.filter(x => x.done).length / list.length;
  }

  const doneCount = tasks.filter(t => t.done).length;
  const badges = [
    ['First step', 'Finish one task', doneCount >= 1],
    ['Full circle', 'Finish every task in a day', Object.values(days).includes(1)],
    ['Seven strong', 'Reach a 7 day streak', streak(tasks, user.holidays, today) >= 7],
    ['Century', 'Finish 100 tasks', doneCount >= 100],
    ['750 club', 'Score 750 in a month', months.some(m => m.points >= 750)],
  ].map(([name, how, earned]) => ({ name, how, earned }));

  return { months, quarters, days, badges, xp: doneCount * 10 };
}
