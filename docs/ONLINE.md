# Online rooms

Two friends play on separate devices through a room link. No account is needed. The server is a Cloudflare Worker in `apps/server` with one Durable Object per room; the owner chose Cloudflare's free plan on 26 December 2026.

## How it works
- The server decides everything. It replays the game with `packages/rules`, takes the player's colour from their seat and refuses illegal, late or out-of-turn commands. Room logic is in `packages/online` and has no Cloudflare code.
- Match settings are fixed when the room is created.
- Each command carries an id and the position's version. After a lost connection the client sends an unconfirmed command again with the same id, and the server plays it only once.
- Taking back a move and ending with no result need the other player's consent. Both players must accept the same dead stones before a score counts.
- In a timed game the server measures every turn on its own clock and sets an alarm for the moment the time runs out. Time keeps running while a player is disconnected.
- A finished game is copied to both devices.
- A room can be listed for anyone to join. Rooms made by the matchmaker also have a waiting limit for a player who is away, and a limit for answering an agreed score.

## Rooms of the other board games
`packages/board` has the rules of a room for any two-player board game, and `apps/server/src/board-room.ts` its Durable Object. Each game has its own class, address (`/othello/rooms`) and storage; Go keeps its older room and address. They differ from Go's rooms:
- Taking back, pausing and a rematch need the other player's consent. A rematch stays in the room and swaps sides, up to 20 games.
- The clock is a total for each side and stops during a pause.
- The host sets how long a disconnected player is waited for. After that the other player may end the game and win, or go on waiting.
- All of them together may open `ROOM_BUDGET` rooms a day. When it is used up, new rooms wait until 00:00 UTC and Go's rooms still open.

## Card tables
- Addresses `/poker/rooms`, `/dummy/rooms`, `/pokdeng/rooms` and `/bingo/rooms`. `card-room.ts` runs the table of `packages/cards`: seats, deals, turns, computer players and time.
- No hand starts by itself. The host starts the first and each next one; when the host stays away longer than the waiting time, another person becomes the host.
- A person gets a view made for their seat. The deck and the closed cards of others are never sent.
- A table stores each step once. Waits under 10 seconds use a timer in memory, with an alarm as a spare.
- Tables take their steps from a shared daily budget, `STEP_BUDGET`, 300 at a time. From 80% on, no new table with computer players opens. Players are told when 80% of the day's rooms are used.
- At a bingo table the server draws the balls and keeps the time. Marks go back only to their owner and are stored at most every five seconds; a restart of the server can lose marks of the last seconds, which the player's device sends again.
- A table without people closes, and is deleted a day after its last change.

## Link previews
The preview data is in `apps/web/index.html`, the picture is `apps/web/public/share-1.png`, drawn by `scripts/share-image.ts`. LINE, Facebook, WhatsApp, X and others keep a preview they have made for days or longer; only they can renew it, Facebook through its Sharing Debugger. A changed picture gets a new file name.

## Privacy and limits
- A player is known only by a random secret kept on their device. The server stores its SHA-256, never the secret. No name, email or address is stored. Clearing the browser's data loses access to unfinished rooms.
- A room has two seats. Others cannot watch, and a room code is one of about 10^15.
- Only our own site may call the server from a browser. Creating rooms, joining and messages are rate-limited.
- An unused invitation is deleted after a day, a room 30 days after its last change.
- Free plan on 26 December 2026 ([source](https://developers.cloudflare.com/durable-objects/platform/pricing)): 100,000 requests a day, with 20 incoming messages counted as one request. Over the limit, requests fail until 00:00 UTC.

## Local use
```
npm run dev -w @go-sensei/server
VITE_ONLINE_URL=http://localhost:8787 npm run dev
```
`npm run test:e2e` starts both by itself.

## Deployment
- Server: https://go-sensei.sarawut-ekcrane.workers.dev, on the owner's free Cloudflare account. Cloudflare builds it from this repository (root directory `apps/server`, deploy command `npm run deploy`).
- Site: `VITE_ONLINE_URL` in the build step of `.github/workflows/pages.yml` holds the server's address. Without it the site is built with online rooms switched off.
- Live test: `E2E_URL=https://sarawutekcrane.github.io/go-sensei/ E2E_ONLINE_URL=https://go-sensei.sarawut-ekcrane.workers.dev npx playwright test --project online`. The whole file creates more rooms than the limit of 10 a minute, so run it in parts with `-g`.
