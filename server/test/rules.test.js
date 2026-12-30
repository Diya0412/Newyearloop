import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dates, MONTH_KEYS } from '../../shared/calendar.js';
import { effectiveDate, summarize } from '../score.js';
import { validatePlan } from '../plan.js';

test('2027 has 365 unique dates and uses the 4 AM local cutoff', () => {
  assert.equal(new Set(MONTH_KEYS.flatMap(dates)).size, 365);
  assert.equal(dates('2027-02').length, 28);
  assert.equal(dates('2027-04').length, 30);
  assert.equal(effectiveDate(new Date('2026-12-31T22:29:59.999Z')), '2026-12-31');
  assert.equal(effectiveDate(new Date('2026-12-31T22:30:00.000Z')), '2027-01-01');
  assert.equal(effectiveDate(new Date('2027-12-31T22:29:59.999Z')), '2027-12-31');
  assert.equal(effectiveDate(new Date('2027-12-31T22:30:00.000Z')), '2028-01-01');
  assert.equal(effectiveDate(new Date('2027-03-14T07:59:59Z'), 'America/New_York'), '2027-03-13');
  assert.equal(effectiveDate(new Date('2027-03-14T08:00:00Z'), 'America/New_York'), '2027-03-14');
});

test('ratio calculations have the exact cap and no unplanned points', () => {
  for (const count of [10, 31, 100, 333]) {
    const tasks = Array.from({ length: count }, () => ({ date: '2027-01-02', done: true }));
    assert.equal(summarize(tasks, [], '2027-01-02').months[0].points, 1000);
  }
  assert.equal(summarize([], [], '2027-01-02').months[0].points, 0);
  const tasks = Array.from({ length: 10 }, (_, i) => ({ date: '2027-01-02', done: i === 0 }));
  assert.equal(summarize(tasks, [], '2027-01-02').months[0].points, 100);
});

test('quarter rewards finalize after the last open day at exact thresholds', () => {
  const full = ['2027-01-01', '2027-02-01', '2027-03-01'].map(date => ({ date, done: true }));
  const atTarget = [...full, { date: '2027-03-01', done: false }];
  assert.equal(summarize(atTarget, [], '2027-03-31').rewards[0].status, 'In progress');
  assert.equal(summarize(atTarget, [], '2027-04-01').rewards[0].status, 'Available');
  assert.equal(summarize(atTarget, [], '2027-07-01').rewards[0].status, 'Expired');
  assert.equal(summarize(atTarget, ['2027-04-02'], '2027-04-03').rewards[0].status, 'Redeemed');
  assert.equal(summarize([...atTarget, { date: '2027-03-01', done: false }], [], '2027-04-01').rewards[0].status, 'Missed');
  assert.equal(summarize([], [], '2026-12-31').rewards[0].status, 'Upcoming');
  assert.equal(summarize(atTarget, [], '2027-04-01').rewards[1].points, 0);
});

test('rest and no-plan days preserve streak while partial finalized days break it', () => {
  const tasks = [
    { date: '2027-01-01', done: true }, { date: '2027-01-03', done: true },
    { date: '2027-01-04', done: false }, { date: '2027-01-05', done: true },
    { date: '2027-01-06', done: true }, { date: '2027-01-06', done: false },
  ];
  const onDay = summarize(tasks, ['2027-01-04'], '2027-01-06');
  assert.equal(onDay.streak, 3);
  assert.equal(onDay.months[0].total, 5);
  assert.equal(onDay.months[0].done, 4);
  assert.equal(onDay.months[0].points, 800);
  assert.equal(summarize(tasks, ['2027-01-04'], '2027-01-07').streak, 0);
  assert.equal(summarize(tasks, ['2027-01-04'], '2027-01-07').bestStreak, 3);
});

test('CSV rejects invalid data, accepts quoted fields and retains legacy header', () => {
  const month = '2027-02';
  const header = 'date,category,task\n';
  const line = '2027-02-04,Reading,"Read chapter one, then write ""notes""."';
  assert.equal(validatePlan({ month, csv: header + line, categories: 1 }).tasks[0].title, 'Read chapter one, then write "notes".');
  assert.equal(validatePlan({ month, csv: 'date,topic,task,minutes\n2027-02-02,Reading,Chapter,25' }).tasks[0].minutes, 25);
  for (const invalid of [
    '2027-02-29,Reading,Read', '2028-02-04,Reading,Read', '2027-03-04,Reading,Read',
    '2027-02-03,,Read', '2027-02-03,Reading,', line + '\n' + line, '2027-02-03,Reading,"unclosed',
    '2027-02-03,Reading,Read,false', '2027-02-03,Reading,\uFFFD',
  ]) assert.throws(() => validatePlan({ month, csv: header + invalid }), { status: 400 });
  assert.throws(() => validatePlan({ month, csv: header + line, categories: 2 }), { status: 400 });
  assert.throws(() => validatePlan({ month, csv: header + 'x'.repeat(512001) }), { status: 400 });
  const fixture = fs.readFileSync(new URL('../fixtures/january-2027-example.csv', import.meta.url), 'utf8');
  assert.equal(validatePlan({ month: '2027-01', csv: fixture, categories: 2 }).tasks.length, 62);
});
