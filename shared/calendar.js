export const YEAR = 2027;
export const TARGETS = [2500, 2600, 2700, 3000];
export const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(YEAR, i, 1)));
export const monthKey = i => YEAR + '-' + String(i + 1).padStart(2, '0');
export const monthIndex = month => Number(month.slice(5, 7)) - 1;
export const dates = month => {
  const count = new Date(Date.UTC(YEAR, monthIndex(month) + 1, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => month + '-' + String(i + 1).padStart(2, '0'));
};
export const MONTH_KEYS = MONTHS.map((_, i) => monthKey(i));
export const FIRST = monthKey(0) + '-01';
export const LAST = dates(monthKey(11)).at(-1);
export const formatDate = (date, options) => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', ...(options || { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
}).format(new Date(date + 'T00:00:00Z'));

export function monthWeeks(month) {
  const weeks = [];
  for (const date of dates(month)) {
    if (!weeks.length || new Date(date + 'T00:00:00Z').getUTCDay() === 1) weeks.push([]);
    weeks.at(-1).push(date);
  }
  return weeks;
}
