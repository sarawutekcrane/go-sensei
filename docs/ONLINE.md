# Online rooms

Two friends play on separate devices through a room link. No account is needed. The server is a Cloudflare Worker in `apps/server` with one Durable Object per room; the owner chose Cloudflare's free plan on 26 December 2026.

## How it works
- The server decides everything. It replays the game with `packages/rules`, takes the player's colour from their seat and refuses illegal, late or out-of-turn commands. Room logic is in `packages/online` and has no Cloudflare code.
- Match settings are fixed when the room is created.
- Each command carries an id and the position's version. After a lost connection the client sends an unconfirmed command again with the same id, and the server plays it only once.
- Taking back a move and ending with no result need the other player's consent. The AI Coach needs it too: the server records the agreement, both players see that the coach is on, and either can end it. The coach itself runs on each player's device. Both players must accept the same dead stones before a score counts.
- A finished game is copied to both devices.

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
