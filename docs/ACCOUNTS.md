# Members, friends and ranked play

> **On hold since 28 December 2026** by the owner's decision P3 ([einsun/OWNER_DECISIONS.md](einsun/OWNER_DECISIONS.md)). Everything below describes code that is kept but switched off: the app is built without `VITE_MEMBERS=on` and the server runs without `MEMBERS=on`. Do not switch it on, set up Firebase or ask for its values without the owner's explicit approval.

Playing never needs an account. Members get a friend list, statistics that follow them, and ranked games.

## Parts
- **Sign-in:** Firebase Authentication (free Spark plan), by Google or by email and password. `apps/web/src/account/auth.ts` talks to its web address directly, so no Google library is loaded. Passwords go only to Google. The email address must be confirmed.
- **Server:** the Worker checks the signature, project, age and confirmed address of each token (`apps/server/src/accounts/auth.ts`). It never receives a password and does not store the address.
- **Database:** Cloudflare D1. The Worker creates its own tables in numbered steps (`database.ts`); steps are added, never edited.
- **Lounge:** one Durable Object that knows who is online. It shows friends to each other, passes on invitations, pairs players and lists open rooms. Nothing about people is written to disk there.
- **Results:** a room reports each finished game with an id that is unique for ever. One transaction stores the result, both ratings and the totals. If the database does not answer, the room keeps the result and tries again every minute. A repeat changes nothing.

## Rules
- Rating is Elo, starts at 1200, step 32, rounded to whole points, separate for each game. It changes only in ranked games made by the matchmaker, never in rooms made by a player.
- Ranked: 10 minutes for each side from the start, no undo, pause or rematch. A player away for 60 seconds may be claimed against.
- Matching: "anyone" pairs at once. "Similar skill" and ranked accept a difference of 100 points, 50 more for every 5 seconds of waiting, and anyone after a minute.
- The monthly leaderboard lists members who played ranked in the month, by their current rating. Months follow Thai time.
- Games against the AI are counted by the device itself and kept apart, because the server cannot check them.
- A guest's AI results on a device move to the first account that signs in there.
- Single results are deleted after 90 days, totals stay. Deleting an account removes the profile, friends, ratings, totals and reports, and unlinks its results.
- Go's matched games, ranked or not, use a 9×9 board, Chinese rules, komi 7.5 and 10 minutes for each side. In ranked games the clock runs from the start. An agreed score must be answered within 2 minutes: accepted, changed or played on. A repetition that ends without a result counts for nobody.
- Poker and Dummy have no rating. They count hands: a poker hand is won by gaining chips, a Dummy round by winning it. The gain is in big blinds or points. Hands with a computer player at the table are kept apart. A sitting is reported when the member gets up or the table closes.
- Looking for a card table: any open table with a free seat, or a new one as soon as two people look. "Similar skill" uses the average gain from 50 poker hands or 10 Dummy rounds on, drawn towards the middle while hands are few. With fewer hands it looks for any table and says so.

## Administration
`#/admin` is for the owner alone; the button is in the owner's account. It shows members, games of the last 7 days, the app's own count of the day's budget, open reports, pairs who play ranked unusually often, and problems by kind. The owner can stop new online rooms of a game. To open it, put the owner's user id from Firebase (Authentication, Users) in `OWNER` in `apps/server/wrangler.jsonc`. For everyone else the server answers as if the address did not exist.

Nothing is punished automatically. Cloudflare's real usage is not shown, because reading it needs an account token that this project does not hold.

## Backup and restore
- D1 keeps restore points for the last 7 days on the free plan ([source](https://developers.cloudflare.com/d1/reference/time-travel/)). From a computer signed in to the owner's Cloudflare account: `npx wrangler d1 time-travel restore <database> --timestamp=<time>`.
- The administration page saves all tables as a file. It holds personal data, so it never belongs in this repository, and it should be deleted after 90 days. `node scripts/restore-members.ts backup.json > restore.sql` turns it into SQL, and `npx wrangler d1 execute <database> --remote --file=restore.sql` puts it back. Members who deleted their account after the backup must be removed again.
- `restore.test.ts` restores a backup on a used and on an empty SQLite database and compares every row. It has not been done on the real database.

## Setting up sign-in
The build needs two public values, set in `.github/workflows/pages.yml`: `VITE_FIREBASE_KEY` and `VITE_GOOGLE_CLIENT`. The server needs `AUTH_PROJECT` in `apps/server/wrangler.jsonc`. While they are empty, sign-in is not shown and every token is refused; matching with anyone and open rooms work for guests.

## Testing
`e2e/identity-server.ts` stands in for Firebase and Google. It makes a new signing key on each start, and only the test server trusts it. `accounts-api-online.spec.ts` tests the server alone, `members-online.spec.ts` the app.

## Free limits
Firebase on 26 December 2026: 3,000 active users a day, 1,000 confirmation mails and 150 password mails a day. D1: 5 million rows read and 100,000 written a day. Estimate: a ranked game writes about 12 rows, a casual one between members about 6. No usage has been measured on the account.
