# Later

Watches scholarship, internship and college notice pages, and reminds students
before the last date.

## How it works

1. Paste a notice page link.
2. Pick the notice list from the sections Later finds.
3. Later saves the current notices as the starting point.
4. The worker checks the page on a schedule.
5. New notices create an alert and an email.
6. Confirm the last date to get reminders 7 days and 1 day before it closes.

## Stack

- React, TypeScript and Tailwind CSS
- Node.js and Express
- PostgreSQL
- Cheerio for parsing
- node-cron for scheduling
- Server-Sent Events for live updates
- Nodemailer for email

## Local setup

```bash
npm install
cp .env.example .env
docker compose up -d
npm run migrate
npm run dev
```

The API starts on port 4000 and the dashboard on port 5173. More notes will be
added as the dashboard is finished.
