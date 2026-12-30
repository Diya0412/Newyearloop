import { summarize } from './score.js';

export function buildReport(user, tasks, today) {
  const report = summarize(tasks, user.holidays, today);
  for (const month of report.months) {
    month.topics = Object.create(null);
    let minutes = 0;
    for (const task of tasks) {
      if (task.date.slice(0, 7) !== month.month || user.holidays.includes(task.date)) continue;
      const topic = month.topics[task.topic] ??= { done: 0, total: 0 };
      topic.total++;
      if (task.done) {
        topic.done++;
        minutes += task.minutes || 0;
      }
    }
    month.hours = Math.round(minutes / 60);
  }
  const doneCount = tasks.filter(task => task.done).length;
  const badges = [
    ['First step', 'Finish one task', doneCount >= 1],
    ['Full circle', 'Finish every task in a planned day', report.months.some(month => month.completeDays)],
    ['Seven strong', 'Reach a 7-day streak', report.bestStreak >= 7],
    ['Century', 'Finish 100 tasks', doneCount >= 100],
    ['750 club', 'Score 750 in a month', report.months.some(month => month.points >= 750)],
  ].map(([name, how, earned]) => ({ name, how, earned: Boolean(earned) }));
  return { ...report, quarters: report.rewards.map(reward => reward.points),
    days: Object.fromEntries(report.months.find(month => month.month === today.slice(0, 7))?.days
      .filter(day => day.total).map(day => [day.date, day.count / day.total]) || []),
    badges, xp: doneCount * 10 };
}

export function publicReport(user, tasks, today) {
  const { months, rewards, streak, bestStreak } = summarize(tasks, user.holidays, today);
  return {
    streak, bestStreak,
    months: months.map(({ month, days, points, done, total, state, completeDays }) => ({
      month, points, rate: total ? done / total : 0, completeDays, state,
      days: days.map(({ date, count, total, status }) => ({
        date, status, rate: total ? count / total : 0,
      })),
    })),
    rewards: rewards.map(({ index, points, target, status }) => ({ index, points, target, status })),
    points: months.reduce((sum, m) => sum + m.points, 0),
    rate: months.reduce((sum, m) => sum + m.done, 0) / (months.reduce((sum, m) => sum + m.total, 0) || 1),
  };
}
