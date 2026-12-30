import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import express from 'express';
import mongoose from 'mongoose';
import { User } from '../models.js';

const mongoUri = process.env.YEARLOOP_TEST_MONGO_URI;

test('legacy email mode confirms a signup and accepts the password', {
  skip: !mongoUri && 'Set YEARLOOP_TEST_MONGO_URI to a local replica set.',
}, async context => {
  assert.match(mongoUri, /^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/[a-z_]+\?replicaSet=[\w-]+$/);
  process.env.APPROVAL_MODE = 'email';
  process.env.JWT_SECRET = randomUUID();
  process.env.NODE_ENV = 'development';
  delete process.env.SMTP_HOST;
  delete process.env.ALLOWED_EMAIL;
  const { auth, requireLogin } = await import('../auth.js');
  await mongoose.connect(mongoUri, { dbName: 'yearloop_mail_test_' + randomUUID().replaceAll('-', '') });
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/api/auth', auth);
  app.get('/api/me', requireLogin, (req, res) => res.json({ verified: req.user.verified }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  process.env.APP_URL = 'http://127.0.0.1:' + server.address().port;
  const consoleLog = context.mock.method(console, 'log', () => {});
  const account = { name: 'Legacy account', email: 'legacy@example.test', password: 'local-mail-test' };
  const post = endpoint => fetch(process.env.APP_URL + '/api/auth/' + endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(account),
  });

  try {
    await User.init();
    assert.equal((await post('signup')).status, 201);
    assert.equal((await post('login')).status, 403);
    const link = consoleLog.mock.calls.find(call => call.arguments[0] === 'Verify link:')?.arguments[1];
    assert.ok(link, 'Verify link was created');
    const confirmed = await fetch(link, { redirect: 'manual' });
    assert.equal(confirmed.status, 302);
    const login = await post('login');
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const me = await fetch(process.env.APP_URL + '/api/me', { headers: { Cookie: cookie } });
    assert.deepEqual(await me.json(), { verified: true });
  } finally {
    await new Promise(resolve => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
