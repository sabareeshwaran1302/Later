# Later

Watches scholarship, internship and college notice pages, and reminds students
before the last date.

## What it does

- Watches one chosen notice list instead of the whole page text.
- Ignores counters, reordering and tracking parameters.
- Checks a shared page once for every follower.
- Filters notices by keywords for each student.
- Suggests last dates from the notice text and waits for you to confirm them.
- Sends reminders 7 days and 1 day before a confirmed deadline.
- Marks broken pages as "Needs attention" and keeps old notices.
- Updates the dashboard live with Server-Sent Events.
- Lists public pages so other students can follow them.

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

The API starts on port 4000 and the dashboard on port 5173. The demo notice page
is at `/demo/notices.html`. Full setup, API and test notes are coming in the
final README.
