# Later

[![CI](https://github.com/sabareeshwaran1302/Later/actions/workflows/ci.yml/badge.svg)](https://github.com/sabareeshwaran1302/Later/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2f5d50.svg)](LICENSE)

Later watches scholarship, internship and college notice pages. It finds each new
notice, lets you confirm the last date, and reminds you 7 days and 1 day before
it closes.

Most site monitors compare the full page text and tell you "something changed".
Later only looks at the notice list you choose. Each link in that list is one
notice, so a new scholarship appears as a title, link and last date, not as a
diff.

## What it does

- **Watches a list, not a page.** You paste a page URL, Later shows the link
  groups it found, and you pick the list with the notices.
- **Ignores noise.** Visitor counters, ads, reordering and tracking parameters
  do not create alerts. Only new or removed notices do.
- **One check for shared pages.** If five students follow the same page, the
  worker checks it once and saves the result for all of them.
- **Keywords per follower.** A watch can match words such as `scholarship`,
  `internship` or `second year`. An empty keyword list means every notice.
- **Deadline help.** Dates near words like "last date", "apply by" or "closes"
  are shown as suggestions. You confirm the date before reminders start.
- **Reminders and retries.** Emails go out for new notices and for confirmed
  deadlines at 7 days and 1 day. A failed send is kept and tried again.
- **A broken page is not a silent failure.** If a page stops returning the
  selected list, the watch is marked "Needs attention" and old notices stay on
  your board.
- **Live dashboard.** New notices, removals and status changes appear without a
  refresh, using Server-Sent Events.
- **Public pages.** Pages added by any student are listed so others can follow
  them in one click.

## How it works

1. You paste a public notice page link.
2. Later fetches the page and suggests the sections that look like notice lists.
3. You pick one section and optional keywords. The notices already on the page
   become the starting point; no alerts are sent for them.
4. The worker checks the page on its interval (15 minutes to once a day).
5. Each link in the selected section becomes an item with a cleaned title, full
   URL and a SHA-256 fingerprint.
6. An unknown fingerprint is a new notice. A missing fingerprint is marked
   removed.
7. New notices that match a follower's keywords create an alert row and an
   email. The unique key on `(user_id, item_id, type)` stops duplicate alerts.
8. If the section returns zero links where it had notices before, or the
   selector is missing, Later records a fault instead of removing everything.
9. You move notices between **New**, **Saved**, **Applied** and **Ignored** on
   the board, and confirm the last date.
10. A minute-by-minute sweep creates 7-day and 1-day reminders for confirmed
    deadlines on New and Saved notices.

Checks are periodic, not instant. A new notice can take up to one interval to
appear.

