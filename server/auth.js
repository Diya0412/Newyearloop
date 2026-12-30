import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import rateLimit from 'express-rate-limit';
import { isValidObjectId } from 'mongoose';
import { User } from './models.js';

export const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
export const text = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const isProd = process.env.NODE_ENV === 'production';

export const approvalMode = process.env.APPROVAL_MODE || 'manual';
const cookieOptions = { httpOnly: true, secure: isProd, sameSite: 'strict' };

export const requireLogin = wrap(async (req, res, next) => {
  let claims;
  try {
    claims = jwt.verify(req.cookies.token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ error: 'Please log in.' });
  }
  const user = Number.isInteger(claims?.exp) && isValidObjectId(claims?.id) && await User.findById(claims.id)
    .select('-password -verifyHash -verifyExpires');
  if (!user?.verified || (claims.version ?? 0) !== user.sessionVersion)
    return res.status(401).json({ error: 'Please log in.' });
  req.user = user;
  req.userId = user._id;
  next();
});

async function sendVerifyMail(email, link) {
  if (!process.env.SMTP_HOST) {
    if (!isProd) console.log('Verify link:', link);
    return;
  }
  const mailer = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await mailer.sendMail({ from: process.env.MAIL_FROM, to: email,
    subject: 'Confirm your Yearloop account', text: `Open this link to start: ${link}` });
}

export const auth = Router();
auth.use(['/signup', '/login'], rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 }));

auth.post('/signup', wrap(async (req, res) => {
  const b = req.body;
  const email = text(b.email).toLowerCase();
  const password = typeof b.password === 'string' ? b.password : '';

  if (!text(b.name) || !/^\S+@\S+\.\S+$/.test(email))
    return res.status(400).json({ error: 'Enter your name and a valid email.' });
  const allowed = (process.env.ALLOWED_EMAIL || '').trim().toLowerCase();
  if (allowed && email !== allowed) return res.status(403).json({ error: 'Sign up is closed.' });
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72)
    return res.status(400).json({ error: 'Password must be 8 to 72 characters.' });
  const pendingResponse = approvalMode === 'manual'
    ? { pending: true, message: 'If this address is eligible, the account will await approval from the owner.' }
    : { message: 'If this address is eligible, you will receive an email to confirm your account.' };
  const token = approvalMode === 'email' ? crypto.randomBytes(32).toString('hex') : null;
  const passwordHash = await bcrypt.hash(password, 12);
  let user;
  try {
    user = await User.create({
      name: text(b.name, 60), email, password: passwordHash, verified: false,
      ...(token ? { verifyHash: sha(token), verifyExpires: new Date(Date.now() + 86400000) } : {}),
    });
  } catch (error) {
    if (error.code === 11000) return res.status(201).json(pendingResponse);
    throw error;
  }
  if (!token) return res.status(201).json(pendingResponse);
  try {
    await sendVerifyMail(email, `${process.env.APP_URL}/api/auth/verify?token=${token}`);
  } catch (err) {
    await User.deleteOne({ _id: user._id, verified: false });   // let the person try again
    throw err;
  }
  res.status(201).json(pendingResponse);
}));

auth.get('/verify', wrap(async (req, res) => {
  if (approvalMode !== 'email') return res.sendStatus(404);
  const token = text(req.query.token);
  if (!/^[a-f0-9]{64}$/.test(token)) return res.sendStatus(400);
  await User.updateOne({ verifyHash: sha(token), $or: [
    { verifyExpires: { $gt: new Date() } }, { verifyExpires: { $exists: false } },
  ] }, { verified: true, $unset: { verifyHash: 1, verifyExpires: 1 } });
  res.redirect(process.env.APP_URL);
}));

auth.post('/login', wrap(async (req, res) => {
  const user = await User.findOne({ email: text(req.body.email).toLowerCase() });
  const ok = user && await bcrypt.compare(String(req.body.password), user.password);
  if (!ok) return res.status(401).json({ error: 'Email or password is wrong.' });
  if (!user.verified) return res.status(403).json({
    code: 'PENDING_APPROVAL',
    error: approvalMode === 'email' ? 'Confirm your email first.' : 'Your account is awaiting approval from the owner.',
  });

  const token = jwt.sign({ id: user.id, version: user.sessionVersion }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '7d' });
  res.cookie('token', token, { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });
  res.json({ message: 'Logged in' });
}));

auth.get('/mode', (req, res) => res.json({ mode: approvalMode }));
auth.post('/logout', requireLogin, wrap(async (req, res) => {
  await User.updateOne({ _id: req.userId }, { $inc: { sessionVersion: 1 } });
  res.clearCookie('token', cookieOptions).json({ message: 'Logged out' });
}));
