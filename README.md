# Yearloop

My new year project: plan the month with AI, tick tasks daily, earn points.
Stack: MongoDB, Express, React (Vite), Node 20.11 or newer.

## Quick start
You need Node and MongoDB running locally (or a MongoDB Atlas link).

    cd server
    npm install
    cp .env.example .env      # Windows: copy .env.example .env
    node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
    # paste that output into JWT_SECRET in .env
    npm run dev

In a second terminal:

    cd client
    npm install
    npm run dev

Open http://localhost:5173, sign up, then click the verify link printed in the server terminal.

## Not working?
Run `npm run doctor` inside server. It names the problem.
With the server running you can also open http://localhost:5000/api/health (use your PORT).
Restart the server after editing .env.

## Database
- Local: install MongoDB Community Server and start it. Keep the default MONGO_URI.
- Atlas: create a free cluster, add a database user, allow your server's IP under Network Access,
  then copy the connection string into MONGO_URI (add /yearloop before the ?).

Collections are created on their own.

## Hosting (Render + Atlas)
1. Push to GitHub:

       git init
       git add .
       git commit -m "first version"
       git branch -M main
       git remote add origin YOUR_REPO_URL
       git push -u origin main

2. On Render create a Web Service from the repo.
   - Build: `cd client && npm install && npm run build && cd ../server && npm install`
   - Start: `cd server && npm start`
3. Add env variables: NODE_ENV=production (set it for runtime), MONGO_URI, JWT_SECRET,
   APP_URL (your Render URL, no slash at the end) and all SMTP values.
   If the build says vite is not found, use `npm install --include=dev` for the client.
4. Email: Render's free plan blocks the usual mail ports. Use a provider that offers
   port 2525 (Brevo does) and verify your sender address there.

## What I did and why
- JWT sits in an httpOnly cookie, so page scripts can't read it.
- Passwords are hashed with bcrypt. The email token is stored hashed too.
- Login and signup are rate limited. Inputs are forced to strings to stop query injection.
- One server serves both API and React in production, so no CORS setup.
- You can only tick today's tasks, so points can't be filled in later.

## Rules
- Each month is 1000 points: done tasks / total tasks x 1000.
- Months are grouped in threes, starting from your first plan.
- 2500 in the first group unlocks one day off in the next. After that you need 2700.
- A day off keeps your streak.
- Check-in popups show in month 3, 6, 9 and 12.

## To add next
Password reset, resend verification email, history calendar, badges, tests.
A very small plan makes points easy, so be honest with yourself.

## Folder map (where to change things)
- server/score.js: points, streak and day off rules
- server/report.js: reports and badges (add a badge by adding one line)
- server/server.js: API routes; server/auth.js: login and email
- client/src/components: one file per screen part
- client/src/config.js: photos (placeholders from picsum.photos, use your own)

## Secrets
Real values live only in server/.env, which git ignores. Commit .env.example, never .env.
