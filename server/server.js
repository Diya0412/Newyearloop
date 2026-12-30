import { envFile } from './env.js';   // keep this first
import { envProblems, mongoHint } from './checks.js';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import path from 'path';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import { User, Task } from './models.js';
import { auth, requireLogin, wrap, text } from './auth.js';
import { buildReport } from './report.js';
import { monthPoints, streak, holidayInfo } from './score.js';

const app = express();
app.set('trust proxy', 1);
// Allow the photos from picsum, keep every other default protection.
app.use(helmet({ contentSecurityPolicy: { directives: {
  imgSrc: ["'self'", 'data:', 'https://picsum.photos', 'https://fastly.picsum.photos'] } } }));
app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());
// Open /api/health in the browser to see what is wrong.
let dbReason = 'Still connecting to the database.';
const dbUp = () => mongoose.connection.readyState === 1;
app.get('/api/health', (req, res) => res.status(dbUp() ? 200 : 503)
  .json(dbUp() ? { ok: true } : { ok: false, reason: dbReason }));
app.use('/api', (req, res, next) => dbUp() ? next() : res.status(503).json({ error: dbReason }));
app.use('/api/auth', auth);

// The day changes at 4 AM. The server decides the date, in India time by default.
const todayFrom = () => new Date(Date.now() + (Number(process.env.TZ_OFFSET || 330) - 240) * 60000)
  .toISOString().slice(0, 10);

app.get('/api/me', requireLogin, wrap(async (req, res) => {
  const user = await User.findById(req.userId).select('-password -verifyHash');
  if (!user) return res.status(401).json({ error: 'Please log in.' });
  const tasks = await Task.find({ user: user._id });
  const today = todayFrom(req);
  res.json({
    user,
    date: today,
    tasks,
    today: tasks.filter(t => t.date === today),
    points: monthPoints(tasks, user.holidays, today.slice(0, 7)),
    streak: streak(tasks, user.holidays, today),
    holiday: holidayInfo(user, tasks, today),
    report: buildReport(user, tasks, today),
  });
}));

// Saved from the pop-ups shown after the first login.
app.post('/api/goals', requireLogin, wrap(async (req, res) => {
  const b = req.body;
  const topics = text(b.topics, 500).split(',').map(t => t.trim()).filter(Boolean).slice(0, 20);
  const goals = ['monthGoal', 'm3', 'm6', 'm9', 'm12'].map(k => text(b[k]));
  if (!topics.length || goals.some(g => !g))
    return res.status(400).json({ error: 'Please answer every question.' });
  const [monthGoal, m3, m6, m9, m12] = goals;
  await User.updateOne({ _id: req.userId }, { topics, monthGoal, milestones: { m3, m6, m9, m12 } });
  res.json({ ok: true });
}));

app.post('/api/plan', requireLogin, wrap(async (req, res) => {
  const month = text(req.body.month, 7);
  if (!/^2027-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ error: 'Pick a month in 2027.' });
  if (month <= todayFrom().slice(0, 7))
    return res.status(400).json({ error: 'This month has started, so upload is locked. You can still edit tasks.' });
  const rows = Array.isArray(req.body.rows) ? req.body.rows.slice(0, 1000) : [];
  const tasks = rows.map(r => ({
    user: req.userId, date: text(r?.date, 10), topic: text(r?.topic, 60),
    title: text(r?.task, 200), minutes: Math.min(Math.max(Number(r?.minutes) || 30, 5), 600),
  })).filter(t => t.date.startsWith(month + '-') && !isNaN(Date.parse(t.date))
    && new Date(t.date).toISOString().startsWith(t.date) && t.topic && t.title);
  if (!tasks.length) return res.status(400).json({ error: `No usable rows for ${month}.` });
  await Task.deleteMany({ user: req.userId, date: { $regex: `^${month}` } });
  await Task.insertMany(tasks);
  res.json({ added: tasks.length });
}));

// Ticking is for today only and cannot be undone.
app.patch('/api/tasks/:id', requireLogin, wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const today = todayFrom();
  const task = today.startsWith('2027') && await Task.findOneAndUpdate(
    { _id: req.params.id, user: req.userId, date: today }, { done: true }, { new: true });
  if (!task) return res.status(400).json({ error: 'You can only tick today’s tasks, from 1 January 2027.' });
  res.json(task);
}));

app.patch('/api/tasks/:id/edit', requireLogin, wrap(async (req, res) => {
  const title = text(req.body.title, 200);
  const task = title && mongoose.isValidObjectId(req.params.id) && await Task.findOneAndUpdate(
    { _id: req.params.id, user: req.userId, done: false, date: { $gte: todayFrom() } }, { title });
  if (!task) return res.status(400).json({ error: 'Only unfinished tasks from today onward can be edited.' });
  res.json({ ok: true });
}));

// Deleting needs the password again. It removes the user and every task.
app.delete('/api/account', rateLimit({ windowMs: 15 * 60000, limit: 5 }), requireLogin, wrap(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user || !await bcrypt.compare(String(req.body.password || ''), user.password))
    return res.status(400).json({ error: 'Wrong password.' });
  await Task.deleteMany({ user: user._id });
  await user.deleteOne();
  res.clearCookie('token').json({ message: 'Account deleted' });
}));

app.post('/api/holiday', requireLogin, wrap(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) return res.sendStatus(401);
  const today = todayFrom(req);
  const tasks = await Task.find({ user: user._id });
  if (!holidayInfo(user, tasks, today).available)
    return res.status(400).json({ error: 'No day off available right now.' });
  user.holidays.push(today);
  await user.save();
  res.json({ message: 'Enjoy your day off.' });
}));

app.post('/api/seen', requireLogin, wrap(async (req, res) => {
  await User.updateOne({ _id: req.userId }, { $addToSet: { seen: Number(req.body.month) || 0 } });
  res.json({ ok: true });
}));

// In production Express also serves the built React app.
const dist = path.resolve(import.meta.dirname, '../client/dist');
app.use(express.static(dist));
app.use('/api', (req, res) => res.status(404).json({ error: `No such API route: ${req.originalUrl}` }));
app.get(/^(?!\/api).*/, (req, res) => {
  const page = path.join(dist, 'index.html');
  if (fs.existsSync(page)) return res.sendFile(page);
  res.status(404).type('text').send(
    'The API server is running. On your laptop open http://localhost:5173 (run "npm run dev" in client).\n' +
    'For production, run "npm run build" in client first.');
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something broke on our side. Try again.' });
});

const { MONGO_URI, PORT = 5000 } = process.env;
const { fatal, warn } = envProblems(envFile);
warn.forEach(m => console.warn('Warning:', m));
if (fatal.length) {
  fatal.forEach(m => console.error('Cannot start:', m));
  process.exit(1);
}

// Start listening first, so the browser can be told why the database is down.
const server = app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
server.on('error', err => {
  console.error(err.code === 'EADDRINUSE'
    ? `Port ${PORT} is already in use. Close the other program or set PORT=5001 in server/.env.`
    : err.message);
  process.exit(1);
});

mongoose.connection.on('connected', () => console.log('MongoDB connected'));
mongoose.connection.on('disconnected', () => { dbReason = 'Lost the database connection. Reconnecting.'; });
async function connectDb() {
  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 8000 });
  } catch (err) {
    dbReason = mongoHint(err);
    console.error('Could not connect to MongoDB:', err.message);
    console.error('Fix:', dbReason, '(trying again in 5 seconds)');
    setTimeout(connectDb, 5000);
  }
}
connectDb();
