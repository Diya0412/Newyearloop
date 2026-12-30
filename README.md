# YEARLOOP 2027

A private MERN journal for monthly plans, daily task tracking, and quarterly rewards. The React app has an overview, monthly tracker, annual calendar, reports, rewards, anonymous member progress, and settings. Light and dark themes use your system preference until you select one.

## Start locally

Use Node.js 20.19 or newer and MongoDB Atlas or a local MongoDB replica set. Plan replacement, task changes, day-off redemption, and account deletion use MongoDB transactions. A standalone MongoDB server cannot perform these writes.

For a local replica set, create an empty directory named `mongo-data`. Start MongoDB in one terminal and initialize the replica set from a second terminal:

```text
mongod --dbpath ./mongo-data --replSet rs0 --bind_ip 127.0.0.1
mongosh --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27017'}]})"
```

From the project root in PowerShell:

```powershell
Set-Location server
npm ci
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Add the generated value to `JWT_SECRET` in `server/.env`. If you already have a local `.env`, keep it and review the settings below. On macOS/Linux use `cp .env.example .env` to create a missing file. Then start the API:

```text
npm run doctor
npm run dev
```

In a second terminal from the project root:

```text
cd client
npm ci
npm run dev
```

Open `http://localhost:5173`. Vite forwards `/api` to the backend port in `server/.env`. The API health endpoint defaults to `http://localhost:5000/api/health`. Restart the API after editing its settings. The doctor connects to the MongoDB URI you configure, so use an isolated database when checking local changes.

### Environment settings

| Setting | Purpose |
| --- | --- |
| `MONGO_URI` | Server-side MongoDB connection string. Default example uses a local replica set. An Atlas URI should include the intended database name. |
| `JWT_SECRET` | High-entropy signing secret, stored only on the server. Production rejects example and short secrets. Rotating it ends existing sessions. |
| `APP_URL` | App origin without a trailing slash. The development default is `http://localhost:5173`. Use your HTTPS origin on a host. |
| `PORT` | Express port. Defaults to `5000`. |
| `NODE_ENV` | Set to `production` for HTTPS secure cookies. Use `development` locally. |
| `APPROVAL_MODE` | `manual` by default. Set to `email` to restore the supplied codebase’s verification-link flow. |
| `ALLOWED_EMAIL` | Optional existing signup allowlist for a single email address. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Mail settings for email verification mode. Development without SMTP prints a local verification link. |
| `CHALLENGE_TIME_ZONE` | Fixed IANA timezone for 4 AM boundaries. Defaults to `Asia/Kolkata`. |
| `TZ_OFFSET` | Legacy fixed UTC offset in minutes. If present, it takes precedence over the IANA timezone. |
| `TRUST_PROXY_HOPS` | Proxy hop count in production. Defaults to one for the previous hosted configuration. Use zero for direct connections. |

Keep populated `.env` files out of Git and release archives. Rotate any password or signing key shared outside your secret store before deploying. Set a restricted Atlas database user and IP allowlist.

### Approve a disposable account

Sign up with a disposable email and password in your local app. In the development database, use MongoDB Compass or `mongosh` as the owner to set the account's existing `verified` field to `true`. For example, connect to the **test instance** and run:

```javascript
use yearloop
db.users.updateOne({ email: "local-tester@example.test" }, { $set: { verified: true } })
```

Sign in with the disposable account. To revoke approval and existing sessions together, set `verified` to false and increment `sessionVersion` for the intended account. The user can sign out in Settings, which increments the account's session version and signs out all devices. Account deletion requires the current password and removes the user and their tasks in one transaction. Backups follow the operator’s separate retention policy.

## Plan and track

- Prepare any month before its first day opens at 4 AM in the challenge timezone. The planner can generate a prompt for a selected topic count to use with an external AI. No external AI service receives your account data from YEARLOOP.
- Import UTF-8 CSV with the header `date,category,task`. The legacy `date,topic,task,minutes` format is accepted. Put one task on each row with an ISO date in the selected month. Use standard CSV quotes around fields containing commas, quotes, or newlines. Uploads allow 1,000 tasks, up to 60 categories, and 512 KB. Category names allow 60 characters and task titles allow 200. See the provided January fixture in `server/fixtures`.
- Preview validation runs on the server before writing. A replacement also needs confirmation. A user can edit the title of an unfinished task on an open or future day. The original one-way task checks are retained.
- At 03:59:59 the previous date is still open. At 04:00 the server opens the new day and closes the previous one. The tracking window runs from 1 January 2027 at 04:00 through the instant before 1 January 2028 at 04:00.
- Each month is worth up to 1,000 points. The score is `1000 × completed eligible tasks ÷ eligible tasks`. Empty months earn zero. Every task within a month has equal weight. UI formatting rounds displayed values to at most two decimal places. Annual task completion uses aggregate counts and annual points have a separate 12,000 cap.
- A complete planned day adds to the streak. A missed or partial closed day breaks it. Unplanned days and redeemed rest days are neutral. An open partial day does not break an existing streak.
- Quarterly targets are 2,500, 2,600, 2,700, and 3,000. The previous quarter finalizes when its last day closes. Q1–Q3 unlock one rest-day token for the following quarter. Redeem it on a planned open day before completing a task. As in the original scoring implementation, exempt tasks leave the point denominator and remain unchecked. This can change that month’s point-per-task value. Q4 awards year-end recognition.
- Community exposes a random public alias and aggregate progress through a server-side allowlist. Detailed activity patterns can still be recognizable. Approved members are visible by default, and Settings lets them opt out. Task titles, categories, goals, email, and internal identifiers stay within the private account. Membership is paginated and search only matches aliases.
- Reports offer monthly, quarterly, and yearly filters and CSV or browser print export. Quarter reviews record a private reflection. Theme selection persists in the browser.

## Architecture and compatibility

- `server/auth.js` preserves bcrypt email/password credentials, the existing `verified` field, and the JWT cookie. Existing verified users and their password hashes remain usable. In manual mode, signups await owner approval and the public verification link route is disabled. Set `APPROVAL_MODE=email` to retain the original verification-link workflow.
- `server/models.js` keeps the original `users` and `tasks` collections. New profile fields, import metadata, and aliases are additive. Stable random aliases are assigned in small batches when approved users browse Community.
- `server/routes.js` extends the existing `/api/me`, goals, plan, task, holiday, account, and checkpoint endpoints. It adds plan preview, community stats, and visibility settings. Protected routes check current approval and scope private records to the authenticated account. Transactions serialize changes for each account.
- `server/score.js`, `server/report.js`, and `server/plan.js` own date boundaries, distinct task scoring, privacy-safe reports, and CSV validation. `shared/calendar.js` provides calendar constants for server and client.
- `client/src/components` contains the responsive screens and data-driven charts. Express serves the built React app on the same origin in production.

## Verification

From the project root:

```text
npm test --prefix server
npm run build --prefix client
```

To enable the HTTP integration test, set the URI of your **local replica set**. The suite creates and drops a separate randomly named test database and uses an injected application clock. It never reads the app’s `.env`.

PowerShell:

```powershell
$env:YEARLOOP_TEST_MONGO_URI = "mongodb://127.0.0.1:27017/yearloop_test?replicaSet=rs0"
npm test --prefix server
```

The rule suite covers the year boundaries, DST, exact point ratios, reward finalization, streaks, and the CSV fixture. The HTTP suite exercises approval, invalid sessions, database-backed imports, ownership, concurrent checking and redemption, privacy, logout, and deletion. Browser smoke checks use disposable accounts. Production Atlas and hosted SMTP delivery require separate verification with your deployment configuration.

## Deploy

The included `render.yaml` creates a Render Free Node web service for both React and Express. Connect your repository to a Render Blueprint and enter the rotated Atlas URI as `MONGO_URI` during setup. Render generates its own JWT signing secret and supplies the default HTTPS app URL. Add Render’s outbound addresses to the Atlas network access list and keep the Atlas database user limited to YEARLOOP. The Free service can sleep when idle.

For a manual web service, use these commands from the repository root:

- Build `npm ci --prefix client --include=dev && npm run build --prefix client && npm ci --prefix server --omit=dev`.
- Start `npm start --prefix server`.
- Configure the runtime settings above, including `NODE_ENV=production`, HTTPS `APP_URL`, a rotated `JWT_SECRET`, and the Atlas URI. Enable SMTP only if using email approval. A provider on port 2525 can work on hosts that block standard SMTP ports.
- Check `/api/health` and verify sign-in with a disposable account in staging first.
