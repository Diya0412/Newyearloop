import { parse } from 'csv-parse/sync';
import { dates, MONTH_KEYS } from '../shared/calendar.js';

export function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

export function validatePlan({ month, csv, rows, categories } = {}) {
  if (!MONTH_KEYS.includes(month)) throw httpError(400, 'Choose a month in 2027.');
  if (csv !== undefined) {
    if (typeof csv !== 'string' || Buffer.byteLength(csv, 'utf8') > 512_000 || /[\u0000\uFFFD]/.test(csv))
      throw httpError(400, 'Upload a UTF-8 CSV under 512 KB.');
    const source = csv.trim().replace(/^```(?:csv)?[ \t]*\r?\n/i, '').replace(/\r?\n```$/, '');
    let records;
    try {
      records = parse(source, { bom: true, skip_empty_lines: true, info: true });
    } catch (error) {
      throw httpError(400, 'Invalid CSV on line ' + (error.lines || 1) + '. Check quotes and column counts.');
    }
    const header = records.shift()?.record.join(',');
    if (header !== 'date,category,task' && header !== 'date,topic,task,minutes') {
      throw httpError(400, 'Use the header date,category,task (or the legacy date,topic,task,minutes).');
    }
    rows = records.map(({ record: [date, topic, task, minutes], info }) => ({
      date, topic, task, minutes, line: info.lines,
    }));
  }
  if (!Array.isArray(rows) || !rows.length || rows.length > 1000)
    throw httpError(400, 'A plan needs between 1 and 1,000 tasks.');
  const seen = new Set();
  const topics = new Set();
  const validDates = new Set(dates(month));
  const clean = value => typeof value === 'string' ? value.trim() : '';
  const tasks = rows.map((row, i) => {
    const date = clean(row?.date);
    const topic = clean(row?.category ?? row?.topic);
    const title = clean(row?.task);
    const minutes = row?.minutes === undefined ? 30 : Number(row.minutes);
    const line = csv !== undefined ? row.line : i + 2;
    if (!validDates.has(date) || !topic || topic.length > 60 || !title || title.length > 200 ||
        !Number.isInteger(minutes) || minutes < 5 || minutes > 600) {
      throw httpError(400, 'Line ' + line + ' has an invalid date, category, task, or duration.');
    }
    const key = JSON.stringify([date, topic.toLowerCase(), title.toLowerCase()]);
    if (seen.has(key)) throw httpError(400, 'Duplicate task on line ' + line + '.');
    seen.add(key);
    topics.add(topic);
    return { date, topic, title, minutes };
  });
  if (topics.size > 60 || (categories !== undefined && categories !== topics.size))
    throw httpError(400, 'The plan has ' + topics.size + ' distinct categories. Match your selected count (up to 60).');
  return { month, tasks, categories: [...topics], pointsPerTask: 1000 / tasks.length };
}
