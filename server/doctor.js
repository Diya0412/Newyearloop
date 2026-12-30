// Run "npm run doctor" inside server to find out why the app is not working.
import net from 'net';

const ok = m => console.log('  OK    ' + m);
const bad = m => { console.log('  FAIL  ' + m); process.exitCode = 1; };

const [major, minor] = process.versions.node.split('.').map(Number);
if (major > 20 || (major === 20 && minor >= 19)) ok(`Node ${process.versions.node}`);
else { bad(`Node ${process.versions.node} is too old. Install 20.19 or newer.`); process.exit(1); }

const packages = ['bcryptjs', 'cookie-parser', 'dotenv', 'express', 'express-rate-limit',
  'csv-parse', 'helmet', 'jsonwebtoken', 'mongoose', 'nodemailer'];
const missing = [];
for (const name of packages) {
  try { await import(name); } catch { missing.push(name); }
}
if (missing.length) {
  bad(`Missing packages: ${missing.join(', ')}. Run: npm install`);
  process.exit(1);
}
ok('Packages installed');

const { envFile } = await import('./env.js');
const { envProblems, mongoHint } = await import('./checks.js');
const { fatal, warn } = envProblems(envFile);
fatal.forEach(bad);
warn.forEach(m => console.log('  WARN  ' + m));
if (!fatal.length) ok('Settings found');

if (process.env.MONGO_URI) {
  const { default: mongoose } = await import('mongoose');
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 });
    ok('MongoDB connected');
    await mongoose.disconnect();
  } catch (err) {
    bad(mongoHint(err));
    console.log('        ' + err.name);
  }
}

const port = Number(process.env.PORT) || 5000;
const free = await new Promise(done => {
  const s = net.createServer();
  s.once('error', () => done(false));
  s.listen(port, () => s.close(() => done(true)));
});
if (free) ok(`Port ${port} is free (the server is not running right now)`);
else {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(3000) });
    const h = await res.json();
    if (h.ok) ok(`Your server is running on port ${port}`);
    else bad(`Server is running but: ${h.reason}`);
  } catch {
    bad(`Another program is using port ${port}. Put PORT=5001 in .env, then restart both terminals.`);
  }
}
