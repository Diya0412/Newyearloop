import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import rateLimit from 'express-rate-limit';
import { User } from './models.js';

export const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
export const text = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const isProd = process.env.NODE_ENV === 'production';

export function requireLogin(req, res, next) {
  try {
    req.userId = jwt.verify(req.cookies.token, process.env.JWT_SECRET).id;
    next();
  } catch {
    res.status(401).json({ error: 'Please log in.' });
  }
}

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
  if (password.length < 8 || password.length > 72)
    return res.status(400).json({ error: 'Password must be 8 to 72 characters.' });
  if (await User.exists({ email }))
    return res.status(409).json({ error: 'This email already has an account. Log in instead.' });

  const token = crypto.randomBytes(32).toString('hex');
  await User.create({
    name: text(b.name, 60), email,
    password: await bcrypt.hash(password, 12),
    verifyHash: sha(token),
  });
  try {
    await sendVerifyMail(email, `${process.env.APP_URL}/api/auth/verify?token=${token}`);
  } catch (err) {
    await User.deleteOne({ email });   // let the person try again
    throw err;
  }
  res.status(201).json({ message: 'Check your email to confirm your account, then log in.' });
}));

auth.get('/verify', wrap(async (req, res) => {
  await User.updateOne({ verifyHash: sha(text(req.query.token)) },
    { verified: true, $unset: { verifyHash: 1 } });
  res.redirect(process.env.APP_URL);
}));

auth.post('/login', wrap(async (req, res) => {
  const user = await User.findOne({ email: text(req.body.email).toLowerCase() });
  const ok = user && await bcrypt.compare(String(req.body.password), user.password);
  if (!ok) return res.status(401).json({ error: 'Email or password is wrong.' });
  if (!user.verified) return res.status(403).json({ error: 'Confirm your email first.' });

  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie('token', token, { httpOnly: true, secure: isProd, sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000 });
  res.json({ message: 'Logged in' });
}));

auth.post('/logout', (req, res) => res.clearCookie('token').json({ message: 'Logged out' }));
