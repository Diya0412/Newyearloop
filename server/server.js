import { envFile } from './env.js';   // keep this first
import { envProblems, mongoFailureDetails, mongoHint } from './checks.js';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'node:fs';
import { auth } from './auth.js';
import { protectedRoutes } from './routes.js';
import { startRenderEgressDiagnostics } from './render-egress.js';

const app = express();
app.set('trust proxy', process.env.NODE_ENV === 'production' ? Number(process.env.TRUST_PROXY_HOPS ?? 1) : false);
app.use(helmet());
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use(express.json({ limit: '600kb' }));
app.use(cookieParser());
// Open /api/health in the browser to see what is wrong.
let dbReason = 'Still connecting to the database.';
const dbUp = () => mongoose.connection.readyState === 1;
app.get('/api/health', (req, res) => res.status(dbUp() ? 200 : 503)
  .json(dbUp() ? { ok: true } : { ok: false, reason: dbReason }));
app.use('/api', (req, res, next) => dbUp() ? next() : res.status(503).json({ error: dbReason }));
app.use('/api/auth', auth);

app.use('/api', protectedRoutes());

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
  if (err.code === 11000) return res.status(409).json({ error: 'That entry already exists.' });
  if (err.status >= 400 && err.status < 500)
    return res.status(err.status).json({ error: err.type ? 'Invalid request body or size.' : err.message });
  console.error('Request failed:', err.name, err.code || '');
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
    console.error('Could not connect to MongoDB:', err.name, JSON.stringify(mongoFailureDetails(err)));
    console.error('Fix:', dbReason, '(trying again in 5 seconds)');
    setTimeout(connectDb, 5000);
  }
}
startRenderEgressDiagnostics(dbUp);
connectDb();
