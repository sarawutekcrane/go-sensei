# EinsUn Game Center: permanent project instructions

The project began as Go Sensei and is now a center for nine games. `docs/einsun/PROJECT_HOME.md` leads to the approved requirements, `docs/einsun/OWNER_DECISIONS.md` is the authority (its last section is the newest), and `docs/einsun/PROJECT_STATUS.md` says what is done and what comes next. Update the status with every feature.

For Go, `Go-Sensei-Claude-Code-GitHub-Master-Prompt-EN.md` is the first specification; where it asks for teaching, coaching or offline Go, owner decision P2 replaces it. This file holds the rules that apply to every change.

## Scope and safety
- Work only in `sarawutekcrane/go-sensei`. Never read or change the owner's other repositories.
- The repository and site are public: no credentials, personal data, device logs or private notes.
- Ask the owner first for paid services, hosting providers, destructive operations, a licence for the owner's code, native/App Store work and material rule or scope changes. Each new game is released once it is finished and tested, without asking (P1.2). Payments are not approved.
- Never force-push. Roll back with `git revert` or by re-running a known-good deployment.
- Before adding a third-party engine, model or asset, record its source, licence, version and SHA-256 in `THIRD_PARTY_NOTICES.md`.
- Report to the owner in Thai. UI is Thai first with an English option: every string goes in `apps/web/src/messages.ts` with both.

## Product rules
- People play with a nickname of 1 to 8 Thai or English letters and digits (P3). It is only shown and never decides who someone is.
- Accounts, sign-in, friends, statistics, ratings, leaderboards, Ranked and matching by skill are on hold. Keep their code and tables, keep them switched off (`VITE_MEMBERS`, `MEMBERS`), record nothing about players, and do not ask for Firebase values. Only the owner's explicit approval brings them back.
- There is no coaching, hint, lesson, puzzle or move review in any game (owner decision, 28 December 2026). Legal-move marks, compulsory captures and check notices stay.
- KataGo runs only in the browser, loads by itself when the player chooses AI, and shows its progress. Go has no offline mode; the other eight games keep theirs.
- App-wide settings are only on the settings page (`settings.tsx`). A game's setup and menu have only choices about how it is played, from `play-options.tsx` where games share them.
- Boards have no coordinates. Showing legal moves can be switched off in every game that has them.
- At card tables no hand starts by itself; the host starts it.
- Name engines honestly. A fallback engine is never called KataGo. Never give an uncalibrated level a kyu/dan rating.
- Difficulty is separate from the installed model; changing it never triggers a download.
- Rules cannot change during a game. Do not present an estimate as an official score.
- Do not claim a device, feature or URL works until it was tested. iPhone/iPad results need a real device.
- Original interface and assets only.

- All games are on the one site. A game stays closed in `apps/web/src/games.ts` until it is finished and tested; then it is opened without waiting for the owner.
- Card games use play chips and points only.

## Layout
- `apps/web/src/BoardScreen.tsx`: the screen of every running board game, also of Go. On its side the board is centred between two equal panels (P4). `MatchScreen.tsx`: the screen of card tables. Size boards and cards from their `--aw` and `--ah`, not from `dvh`.
- `apps/web/src/win.ts`: the winner's effect and sound of every game (P8); `effects.ts` makes the short sounds.
- `apps/web/src/games/<game>.tsx`: the entry of each game, loaded on demand and stored offline as one pack.
- `apps/web/src/boards`: screens shared by the two-player board games other than Go.
- `packages/board`: what those games' rules look like, and their online rooms. `packages/othello`, `packages/checkers`, `packages/makruk`: rules and AI. `packages/chess`: rules; the opponent is Stockfish in `apps/web/public/stockfish`, spoken to by `boards/stockfish.ts`. `boards/MoveBoard.tsx` moves pieces by tap or drag.
- `apps/web/src/tables`: screens shared by the card games; `Card.tsx` draws the cards.
- `packages/cards`: cards and the table for several people and computer players. `packages/poker`, `packages/dummy`, `packages/pokdeng`: rules and AI. `packages/bingo`: the ninth game on the same table, where everyone acts at once (`live` in `table.ts`); `apps/web/src/speech.ts` speaks its numbers from the recordings in `voice/`, never with the voices of the device. Closed cards never leave the server except to their owner.
- `packages/rules`: pure deterministic rules, scoring and SGF. No DOM, no network. Interpretations are in `docs/RULES.md`.
- `packages/ai`: engine-independent opponent code: levels, KataGo queries and move selection, the light fallback engine. No DOM.
- `packages/online`: room logic and messages shared by server and client. No Cloudflare code, no DOM.
- `apps/server`: the Cloudflare Worker for online rooms and members. See `docs/ONLINE.md` and `docs/ACCOUNTS.md`.
- `apps/web/src/nickname.tsx` and `packages/board/src/nickname.ts`: the nickname and its rule.
- `apps/web/src/account` and `members`, `apps/server/src/accounts`: sign-in, member data and their screens, on hold. `account/lounge.ts` also finds games for everyone.
- `apps/web/src/ai`: engine loading and storage, workers, providers. The KataGo pack is defined in `engine-manifest.ts`.
- `apps/web`: React + Vite PWA, served from `/go-sensei/`, hash routing. `src/sw.template.js` is the service worker.
- `e2e`: Playwright tests against the production build.
- `docs/STATUS.md`: phase checklist, evidence and known limits. Update it with every feature.

Keep UI, rules, AI and networking separate. Pin dependencies exactly and commit the lockfile.

## Commands
```
npm ci
npm run dev          # http://localhost:5173/go-sensei/
npm run typecheck
npm test             # unit tests
npm run build
node scripts/calibrate.ts k2 k1 4   # play levels against each other with real KataGo
E2E_MEMBERS=1 npx playwright test --project online   # the code on hold, switched on locally
npm run test:e2e     # needs a build first; E2E_URL=<site> tests a deployed site
```

## Autonomous delivery (standing owner authorization, 26 December 2026)
The owner authorizes Claude Code to implement, test, commit, push, open pull requests and merge verified changes into `main` of `sarawutekcrane/go-sensei` without asking each time, subject to available permissions. Ask only when a permission or a material decision really requires it.

For every completed playable improvement:
1. Run the required tests and verify the build.
2. Make sure existing working functionality is preserved.
3. Merge into `main` through a pull request once CI passes.
4. Let GitHub Actions build and deploy to GitHub Pages, and follow the workflow until it finishes.
5. Verify that the live website works: https://sarawutekcrane.github.io/go-sensei/
6. Report to the owner in Thai: deployed version, commit, test results and remaining limitations.

If a deployment fails, investigate and fix it within the approved scope. Never force-push, bypass security controls or use paid services without approval. `main` always holds the last playable version.

## Mobile-first layout
- Phones come first: check 320, 375, 390 and 430 px wide, portrait and landscape, with safe areas.
- During play the board fills the screen width (in landscape the height, centred between a panel on each side) and the page does not scroll. Only essential information and frequent controls stay visible; everything else goes in the menu sheet.
- Home, setup, game, scoring, result, replay and settings are separate screens. Match settings are chosen before play and stay locked.
- Opening a menu never resets or permanently covers the match.
