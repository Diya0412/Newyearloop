import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import cookies from 'cookie-parser';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { User, Task } from '../models.js';

const localUri = process.env.YEARLOOP_TEST_MONGO_URI;

test('approval, imports, server date, ownership, rewards and account lifecycle through HTTP',
  { skip: !localUri && 'Set YEARLOOP_TEST_MONGO_URI to a local replica set.' }, async () => {
    assert.match(localUri, /^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/[a-z_]+\?replicaSet=[\w-]+$/,
      'Tests are restricted to one local MongoDB replica set');
    process.env.JWT_SECRET = randomUUID();
    process.env.APPROVAL_MODE = 'manual';
    process.env.NODE_ENV = 'development';
    delete process.env.ALLOWED_EMAIL;
    const { auth } = await import('../auth.js');
    const { protectedRoutes } = await import('../routes.js');
    await mongoose.connect(localUri, { dbName: 'yearloop_test_' + randomUUID().replaceAll('-', '') });
    let date = '2026-12-31';
    let clockSequence = [];
    const app = express();
    app.use(express.json(), cookies());
    app.use('/auth', auth);
    app.use(protectedRoutes(() => clockSequence.shift() || date));
    app.use((error, req, res, next) => res.status(error.status || 500).json({ error: error.message }));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const addr = 'http://127.0.0.1:' + server.address().port;
    async function request(path, options = {}) {
      const { body, method, cookie } = options;
      const response = await fetch(addr + path, {
        method: method || (body ? 'POST' : 'GET'),
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: body && JSON.stringify(body),
      });
      return { status: response.status, json: await response.json().catch(() => ({})),
        cookie: response.headers.get('set-cookie')?.split(';')[0] };
    }

    try {
      await Promise.all([User.init(), Task.init()]);
      const password = 'local-test-passphrase';
      const a = { name: 'Private Name A', email: 'a@example.test', password };
      const b = { name: 'Private Name B', email: 'b@example.test', password };
      const signup = await request('/auth/signup', { body: { ...a, verified: true, role: 'admin' } });
      assert.equal(signup.status, 201);
      assert.equal(signup.cookie, undefined);
      const duplicateSignup = await request('/auth/signup', { body: a });
      assert.equal(duplicateSignup.status, signup.status);
      assert.deepEqual(duplicateSignup.json, signup.json);
      const pending = await request('/auth/login', { body: a });
      assert.equal(pending.status, 403);
      assert.equal(pending.cookie, undefined);
      assert.equal((await request('/me')).status, 401);
      assert.equal((await request('/community')).status, 401);
      const aUser = await User.findOne({ email: a.email });
      assert.equal(aUser.verified, false);
      await User.updateOne({ _id: aUser.id }, { verified: true });
      assert.equal((await request('/auth/signup', { body: b })).status, 201);
      await User.updateOne({ email: b.email }, { verified: true });
      const bUser = await User.findOne({ email: b.email });
      const { cookie } = await request('/auth/login', { body: a });
      const bCookie = (await request('/auth/login', { body: b })).cookie;
      assert.ok(cookie && bCookie);
      const expired = jwt.sign({ id: aUser.id }, process.env.JWT_SECRET, { expiresIn: -1 });
      assert.equal((await request('/me', { cookie: 'token=' + expired })).status, 401);
      assert.equal((await request('/goals', { cookie, body: {
        topics: 'Learning, Reading', monthGoal: 'Read', m3: '1', m6: '2', m9: '3', m12: '4',
      } })).status, 200);
      const csv = 'date,category,task\n2027-01-01,Learning,Private review\n2027-01-02,Learning,Private analysis';
      const body = { month: '2027-01', csv };
      assert.equal((await request('/plan/preview', { cookie, body })).json.tasks.length, 2);
      assert.equal((await request('/plan', { cookie, body })).status, 200);
      assert.equal((await request('/plan', { cookie, body })).status, 409);
      assert.equal((await request('/plan', { cookie, body: { ...body, replace: true, csv: csv + '\nwrong,row,no' } })).status, 400);
      const tasks = (await request('/me', { cookie })).json.tasks;
      assert.equal(tasks.length, 2);
      const tick = (task, token = cookie) => request('/tasks/' + task._id, { cookie: token, body: {}, method: 'PATCH' });
      assert.equal((await tick(tasks[0])).status, 409);
      date = '2027-01-01';
      assert.equal((await request('/plan', { cookie, body: { ...body, replace: true } })).status, 409);
      assert.equal((await tick(tasks[0], bCookie)).status, 404);
      assert.equal((await tick(tasks[1])).status, 404);
      const checks = await Promise.all([tick(tasks[0]), tick(tasks[0])]);
      assert.deepEqual(checks.map(r => r.status), [200, 200]);
      assert.deepEqual(checks.map(r => r.json.pointsDelta).sort((a, b) => a - b), [0, 500]);
      assert.equal((await request('/me', { cookie })).json.points, 500);
      date = '2027-01-02';
      assert.equal((await tick(tasks[0])).status, 404);
      assert.equal((await tick(tasks[1])).status, 200);
      assert.equal((await request('/me', { cookie })).json.points, 1000);
      const feb = { month: '2027-02', csv: 'date,category,task\n2027-02-15,Learning,Read' };
      clockSequence = ['2027-01-31', '2027-02-01'];
      assert.equal((await request('/plan', { cookie, body: feb })).status, 409);
      assert.equal(await Task.countDocuments({ user: aUser._id, date: '2027-02-15' }), 0);

      const directory = await request('/community', { cookie: bCookie });
      assert.equal(directory.json.members.length, 1);
      const detail = '/community/' + encodeURIComponent(directory.json.members[0].alias);
      const { json: stats } = await request(detail, { cookie: bCookie });
      assert.equal(stats.points, 1000);
      assert.doesNotMatch(JSON.stringify(stats), /private|learning|example\.test|_id|title|topic/i);
      await request('/privacy', { cookie, method: 'PATCH', body: { visible: false } });
      assert.equal((await request(detail, { cookie: bCookie })).status, 404);

      await Task.insertMany(['2027-02-03', '2027-03-05', '2027-04-01'].map(dt =>
        ({ user: aUser._id, date: dt, title: 'Test', topic: 'Learning', done: dt < '2027-04-01' })));
      date = '2027-04-01';
      const redemptions = await Promise.all([
        request('/holiday', { cookie, body: {} }), request('/holiday', { cookie, body: {} }),
      ]);
      assert.deepEqual(redemptions.map(r => r.status).sort(), [200, 409]);
      const rest = (await request('/me', { cookie })).json;
      assert.equal(rest.report.rewards[0].status, 'Redeemed');
      assert.equal((await tick(rest.today[0])).status, 409);

      assert.equal((await request('/auth/logout', { cookie, body: {} })).status, 200);
      assert.equal((await request('/me', { cookie })).status, 401);
      const aCookie = (await request('/auth/login', { body: a })).cookie;
      await User.updateOne({ _id: aUser._id }, { verified: false });
      assert.equal((await request('/me', { cookie: aCookie })).status, 401);
      assert.equal((await request('/community', { cookie: aCookie })).status, 401);
      assert.equal((await request('/account', { cookie: bCookie, method: 'DELETE', body: { password: 'wrong' } })).status, 400);
      assert.equal((await request('/account', { cookie: bCookie, method: 'DELETE', body: { password } })).status, 200);
      assert.equal(await User.exists({ _id: bUser._id }), null);
      assert.equal((await request('/me', { cookie: bCookie })).status, 401);
    } finally {
      await new Promise(resolve => server.close(resolve));
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });
