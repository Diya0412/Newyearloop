import { Router } from 'express';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { User, Task } from './models.js';
import { requireLogin, wrap, text } from './auth.js';
import { buildReport, publicReport } from './report.js';
import { challengeDate } from './score.js';
import { validatePlan, httpError } from './plan.js';
import { FIRST, LAST, MONTH_KEYS } from '../shared/calendar.js';

export function protectedRoutes(todayFrom = challengeDate) {
  const routes = Router();
  routes.use(requireLogin);

  // Lock writes for a given owner before reading the task snapshot. A simultaneous
  // plan replacement, redemption, edit or deletion retries on a fresh snapshot.
  async function writeAs(req, callback) {
    return mongoose.connection.transaction(async session => {
      const owner = await User.findOneAndUpdate(
        { _id: req.userId, verified: true, $expr: { $eq: [{ $ifNull: ['$sessionVersion', 0] }, req.user.sessionVersion] } },
        { $inc: { mutationVersion: 1 } }, { returnDocument: 'after', session },
      );
      if (!owner) throw httpError(401, 'Please log in.');
      return callback(owner, session);
    });
  }

  routes.get('/me', wrap(async (req, res) => {
    const user = req.user;
    const tasks = await Task.find({ user: req.userId, date: { $gte: FIRST, $lte: LAST } })
      .sort({ date: 1, _id: 1 }).select('date topic title minutes done').lean();
    const date = todayFrom();
    const report = buildReport(user, tasks, date);
    const reward = report.rewards[report.quarter];
    const available = report.rewards[report.quarter - 1]?.status === 'Available';
    const profile = {
      _id: user.id, name: user.name, email: user.email, topics: user.topics, vision: user.vision,
      verified: user.verified, startMonth: user.startMonth,
      monthGoal: user.monthGoal, milestones: user.milestones, seen: user.seen, rewardSeen: user.rewardSeen,
      holidays: user.holidays, communityVisible: user.communityVisible,
      reflections: user.reflections?.toJSON() || {},
    };
    res.json({
      user: profile, date, tasks, today: tasks.filter(t => t.date === date),
      points: report.months.find(m => m.month === date.slice(0, 7))?.points || 0,
      streak: report.streak, timeZone: process.env.TZ_OFFSET === undefined ?
        process.env.CHALLENGE_TIME_ZONE || 'Asia/Kolkata' : 'UTC offset ' + process.env.TZ_OFFSET + ' min',
      holiday: { available, quarter: report.quarter, totals: report.quarters, targets: report.rewards.map(r => r.target),
        windowPoints: reward?.points || 0, target: reward?.target || 0,
        journeyMonth: Math.max(0, MONTH_KEYS.indexOf(date.slice(0, 7)) + 1) },
      report,
    });
  }));

  routes.post('/goals', wrap(async (req, res) => {
    const body = req.body;
    const topics = [...new Set(text(body.topics, 2400).split(',').map(t => t.trim()).filter(Boolean))];
    const goals = ['monthGoal', 'm3', 'm6', 'm9', 'm12'].map(k => text(body[k], 500));
    if (!topics.length || topics.length > 60 || goals.some(goal => !goal))
      throw httpError(400, 'Enter 1–60 categories and answer each goal.');
    const [monthGoal, m3, m6, m9, m12] = goals;
    await User.updateOne({ _id: req.userId }, {
      topics, monthGoal, vision: text(body.vision, 500) || m12, milestones: { m3, m6, m9, m12 },
    });
    res.json({ ok: true });
  }));

  function futureMonth(month) {
    if (month <= todayFrom().slice(0, 7))
      throw httpError(409, 'This month has started. Plan import is locked.');
  }
  routes.post('/plan/preview', wrap(async (req, res) => {
    const plan = validatePlan(req.body);
    futureMonth(plan.month);
    res.json(plan);
  }));
  routes.post('/plan', wrap(async (req, res) => {
    const { month, tasks } = validatePlan(req.body);
    await writeAs(req, async (_owner, session) => {
      futureMonth(month);
      const filter = { user: req.userId, date: { $regex: '^' + month + '-' } };
      if (req.body.csv !== undefined && !req.body.replace && await Task.exists(filter).session(session))
        throw httpError(409, 'Confirm that you want to replace your existing plan.');
      await Task.deleteMany(filter, { session });
      await Task.insertMany(tasks.map(task => ({ ...task, user: req.userId })), { session });
      await User.updateOne({ _id: req.userId }, { $set: {
        ['planImports.' + month]: {
          importedAt: new Date(), taskCount: tasks.length,
          categoryCount: new Set(tasks.map(task => task.topic)).size,
        },
      } }, { session });
      futureMonth(month);
    });
    res.json({ added: tasks.length });
  }));

  routes.patch('/tasks/:id', wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw httpError(404, 'Task unavailable.');
    const task = await writeAs(req, async (owner, session) => {
      const date = todayFrom();
      if (date < FIRST || date > LAST || owner.holidays.includes(date))
        throw httpError(409, 'There is no open tracking day.');
      const task = await Task.findOne({ _id: req.params.id, user: req.userId, date }).session(session);
      if (!task) throw httpError(404, 'Only your tasks on the open day can be checked.');
      const changed = !task.done;
      let pointsDelta = 0;
      if (changed) {
        const count = await Task.countDocuments({ user: req.userId, date: {
          $regex: '^' + date.slice(0, 7) + '-', $nin: owner.holidays,
        } }).session(session);
        task.done = true;
        await task.save({ session });
        pointsDelta = count ? 1000 / count : 0;
      }
      if (date !== todayFrom()) throw httpError(409, 'That tracking day closed. Refresh to continue.');
      return { ...task.toObject(), changed, pointsDelta };
    });
    res.json(task);
  }));

  routes.patch('/tasks/:id/edit', wrap(async (req, res) => {
    const title = text(req.body.title, 200);
    if (!title || !mongoose.isValidObjectId(req.params.id)) throw httpError(400, 'Enter a valid task title.');
    await writeAs(req, async (owner, session) => {
      const date = todayFrom();
      const task = await Task.findOneAndUpdate({
        _id: req.params.id, user: req.userId, done: false,
        date: { $gte: date > FIRST ? date : FIRST, $lte: LAST, $nin: owner.holidays },
      }, { title }, { returnDocument: 'after', session });
      if (!task || task.date < todayFrom()) throw httpError(409, 'Only open or future unfinished tasks can be edited.');
    });
    res.json({ ok: true });
  }));

  routes.post('/holiday', wrap(async (req, res) => {
    await writeAs(req, async (owner, session) => {
      const date = todayFrom();
      const tasks = await Task.find({ user: req.userId }).session(session);
      const report = buildReport(owner, tasks, date);
      const reward = report.rewards[report.quarter - 1];
      const todayTasks = tasks.filter(task => task.date === date);
      if (date < FIRST || date > LAST || reward?.status !== 'Available' ||
          !todayTasks.length || todayTasks.some(task => task.done))
        throw httpError(409, 'Use a token on a planned, open day before completing any tasks.');
      owner.holidays.addToSet(date);
      await owner.save({ session });
      if (date !== todayFrom()) throw httpError(409, 'That tracking day closed. Refresh to continue.');
    });
    res.json({ message: 'Rest day redeemed.' });
  }));

  routes.post('/reward-seen', wrap(async (req, res) => {
    const index = req.body.index;
    if (![0, 1, 2, 3].includes(index) || todayFrom().slice(0, 7) <= MONTH_KEYS[3 * index + 2])
      throw httpError(409, 'That quarter has not closed.');
    await User.updateOne({ _id: req.userId }, { $addToSet: { rewardSeen: index } });
    res.json({ ok: true });
  }));

  routes.post('/seen', wrap(async (req, res) => {
    const month = Number(req.body.month);
    if (![3, 6, 9, 12].includes(month) || todayFrom().slice(0, 7) <= MONTH_KEYS[month - 1])
      throw httpError(409, 'That checkpoint has not closed.');
    const reflection = text(req.body.reflection, 500);
    await User.updateOne({ _id: req.userId }, { $addToSet: { seen: month },
      ...(typeof req.body.reflection === 'string' ? { $set: { ['reflections.' + month]: reflection } } : {}) });
    res.json({ ok: true });
  }));

  routes.patch('/privacy', wrap(async (req, res) => {
    if (typeof req.body.visible !== 'boolean') throw httpError(400, 'Choose a visibility setting.');
    await User.updateOne({ _id: req.userId }, { communityVisible: req.body.visible });
    res.json({ ok: true });
  }));

  routes.get('/community', rateLimit({ windowMs: 60000, limit: 90 }), wrap(async (req, res) => {
    // Small bounded batches backfill older approved accounts without exposing internal IDs.
    const missing = await User.find({ verified: true, publicAlias: { $exists: false } }).select('_id').limit(50);
    for (const member of missing) {
      await User.updateOne({ _id: member._id, publicAlias: { $exists: false } },
        { publicAlias: 'Member ' + randomBytes(6).toString('hex').toUpperCase() });
    }
    const search = text(req.query.q, 24).toUpperCase().replace(/^MEMBER\s*/i, '');
    if (search && !/^[0-9A-F]+$/.test(search)) return res.json({ members: [], more: false });
    const page = Math.min(1000, Math.max(1, Math.floor(Number(req.query.page) || 1)));
    const filter = { verified: true, communityVisible: { $ne: false }, _id: { $ne: req.userId },
      publicAlias: { $regex: '^Member ' + search } };
    const result = await User.find(filter).sort({ publicAlias: 1 }).skip((page - 1) * 20).limit(21).select('publicAlias');
    res.json({ members: result.slice(0, 20).map(member => ({ alias: member.publicAlias })), more: result.length > 20 });
  }));

  routes.get('/community/:alias', wrap(async (req, res) => {
    const alias = req.params.alias;
    if (!/^Member [0-9A-F]{12}$/.test(alias)) throw httpError(404, 'Member unavailable.');
    const filter = { publicAlias: alias, verified: true, communityVisible: { $ne: false } };
    const member = await User.findOne(filter).select('holidays');
    if (!member) throw httpError(404, 'Member unavailable.');
    const tasks = await Task.find({ user: member._id, date: { $gte: FIRST, $lte: LAST } }).select('date done');
    if (!await User.exists(filter)) throw httpError(404, 'Member unavailable.');
    res.json({ alias, ...publicReport(member, tasks, todayFrom()) });
  }));

  routes.delete('/account', rateLimit({ windowMs: 900000, limit: 5 }), wrap(async (req, res) => {
    await writeAs(req, async (owner, session) => {
      if (typeof req.body.password !== 'string' || !await bcrypt.compare(req.body.password, owner.password))
        throw httpError(400, 'Wrong password.');
      await Task.deleteMany({ user: owner._id }, { session });
      await owner.deleteOne({ session });
    });
    res.clearCookie('token').json({ message: 'Account deleted.' });
  }));
  return routes;
}
