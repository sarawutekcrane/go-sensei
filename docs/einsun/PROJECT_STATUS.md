# Project Status
Central status of EinsUn Game Center. Go's own evidence and limits are in [../STATUS.md](../STATUS.md). Dates are Asia/Bangkok.

## Now
| Milestone | Development | Owner testing |
|---|---|---|
| 1 Shared foundation | Completed and live | Awaiting consolidated feedback |
| 2 Othello | Completed and live | Ready for owner testing |
| 3 Accounts and online services | Online rooms, open rooms and matching with anyone are live. Accounts, statistics and Ranked are built and on hold (P3) | Ready for owner testing with a nickname |
| 4 Thai checkers | Completed and live | Ready for owner testing |
| 5 Makruk | Completed and live | Ready for owner testing |
| 6 Chess | Completed and live | Ready for owner testing |
| 7 Poker | Completed and live | Ready for owner testing |
| 8 Thai Dummy | Completed and live | Ready for owner testing |
| 9 Final integration | Completed; its member parts are on hold (P3) | Ready for owner testing |
| 10 Owner feedback of 28 December | Feedback corrections completed | Ready for owner testing, above all turning the phone |
| 11 Nickname only | Completed and live | Ready for owner testing |
| 12 Thai Pok Deng | Completed and live | Ready for owner testing |
| 13 Board games in landscape | Completed and live | Ready for owner testing |
| 14 Pok Deng: cards turned up by hand | Completed and live | Ready for owner testing |
| 15 Naming the dealer, nicknames in every game (PRE-BG) | Completed and live | Ready for owner testing |
| 16 Bingo, the ninth game (BG) | Completed and live | Ready for owner testing |
| 17 Name and link previews (P6) | Completed and live | Ready for owner testing |
| 18 Bingo's announcements can be heard (P7) | Completed and live | Ready for owner testing |
| 19 Winner's effect and sound in every game (P8) | Completed | Ready for owner testing |

The owner's first list of eleven improvements (28 December 2026, P2) is built; see [FEEDBACK.md](FEEDBACK.md). Owner acceptance is completed for no new game yet. All games are on https://sarawutekcrane.github.io/go-sensei/ (P1.1).

## How it is built
- `apps/web/src/games.ts` lists the games and whether each is open. A game that is not open is shown as in development and has no code on the site.
- Each game is one entry module in `apps/web/src/games/`. It loads when opened, and the service worker then stores that game's files, except Go's, which needs a connection to open (P2.4). Settings can remove them; saved games are kept.
- `BoardScreen.tsx` is the screen of every running board game: a bar, the board and the controls when upright, and the board between two equal panels on its side (P4). Both are the same elements moved by the style sheet, so a turn builds nothing anew. `MatchScreen.tsx` is the screen of the card tables. Both hold the page still and give the measured size of the screen to the style sheet, so nothing depends on browser bars. `useWide` and the style sheet share one limit for landscape.
- `settings.tsx` holds what applies to the whole app, `play-options.tsx` the choices the games' setup screens share, in one order.
- `swipe.ts` leads from a game's first screens back to all games.
- `apps/web/src/boards` holds the screens every two-player board game shares: setup, play, result, online room, options. A game adds its rules, board, AI worker and texts.
- `packages/board` holds the room rules for those games. On the server each game has its own Durable Object class and storage, and all of them together may open 200 rooms a day (`ROOM_BUDGET`), an estimate that keeps most of the free plan for Go.
- `packages/cards` holds cards and the table for several people and computer players; `apps/web/src/tables` the screens. Poker, Thai Dummy, Thai Pok Deng and Bingo use them. On this device and on the server the same table code runs. The server deals and sends each person only what their seat may see.
- Card tables may make 40,000 steps a day together (`STEP_BUDGET`). A step stores about one of the free plan's 100,000 rows; this is an estimate, not a measurement. When the steps are used up, tables stop between hands until 00:00 UTC.
- Board games save in their own database, `einsun-boards`, card tables in `einsun-tables`. Go's saved games are not touched.

## Membership on hold (P3)
- One switch for the app, `VITE_MEMBERS`, and one for the server, `MEMBERS`. Both are off unless they say "on". Without them the build leaves out the members' screens and Firebase's addresses, and the server answers 404 to every address for members and the owner.
- Code, database tables, the backup script and their tests are kept. `E2E_MEMBERS=1 npx playwright test --project online` switches them on locally and shows that they still work.
- Rooms and tables report no result to the database, because only a member has an id. Nothing is counted on the device either.
- The database stays connected for one thing: the list of games whose new online rooms are paused (`paused`), read at most once a minute. The owner can change it in Cloudflare's own console. The daily clean-up of old rows stays too, so that what was promised about keeping data holds.

## Othello: what is included
Standard 8×8; AI with five levels or one that adapts, and three speeds; two players on one device; private online rooms with code and link, undo, pause and rematch by consent, and the waiting time the host chose; no clock, 5, 10 or 30 minutes, or 1 to 180 minutes; legal moves on or off; full screen; automatic skip with a notice; disc counts, last move and number of legal moves; saved games; offline play.

Known limits: levels have no rating. The AI was written for this project, because the free engines found (Edax, Egaroucid) are GPL programs without a ready browser build. Not tried on a real iPhone or iPad. iPhones offer no vibration and no full screen to web pages. 

## Thai checkers: what is included
Everything Othello has, and also: pieces moved by tapping or dragging; captures with several jumps, stop by stop or at once by tapping the last square; a notice when a capture is compulsory; draws by agreement, on one device and online; a button that turns the board; ranked play for members. Rules and their sources: [../RULES.md](../RULES.md).

Known limits: levels have no rating. The AI was written for this project, because no free engine that plays Thai rules was found. Not tried on a real iPhone or iPad.

## Makruk: what is included
Everything Thai checkers has, and also: original 2D pieces; check shown on the Khun; automatic promotion with a ringed shell; the pieces each side has taken; the board count started and stopped by the weaker side; the piece count, run by the app; both with the current number and limit.

Known limits: as for Thai checkers. Fairy-Stockfish plays Makruk, but its browser build needs shared memory, which GitHub Pages does not allow, so the AI was written for this project.

## Chess: what is included
Everything Makruk has except its counting, and also: Stockfish 19 (small network) as the opponent; the choice of piece on promotion; draw claims, and automatic draws after FIDE's rules; the difference in material, with a switch.

Known limits: levels have no rating. Level 1 to 3 are made weaker partly by random moves. Not tried on a real iPhone or iPad.

## Poker: what is included
No-limit Texas Hold'em with play chips; 2 to 6 seats with people and computer players of five levels in any mix; starting chips, usual or own blinds, free refills; 15, 30 or 60 seconds for an action, or no clock; three AI speeds; the host starts each hand and changes computer players between hands, until the table is closed; joining and leaving without disturbing a hand; tables by link or from the list of open rooms; the name of the own hand, poker terms with Thai explanations, original card pictures; after each hand everyone's hand, gain or loss and chips; offline play against computer players.

Known limits: levels have no rating. The AI was written for this project, because no free engine was found that runs in a browser and on the server's free plan. Not tried on a real iPhone or iPad.

## Thai Dummy: what is included
The owner's rules 1.0; 2 to 4 seats with people and computer players of five levels in any mix; one round, to a target (500 unless changed) or until the host closes the table; the same turn times, tables by link, open tables, starting hands, joining and leaving as poker; the hand sorted by rank or suit or moved by dragging; discards in order with those that can be taken marked, and the head marked; only allowed actions can be pressed; ways to take, to add and to knock are offered as cards; public penalties shown as they happen; an account for each player after the round with points on the table, head, speto, knock, multiplier, hand and penalties; offline play against computer players.

Known limits: as for poker. Level 5 looks ahead by playing out possible deals, which can take up to about a quarter of a second on a fast computer and longer on an old phone.

## Thai Pok Deng: what is included
The owner's rules 1.2; 2 to 8 seats, one of them the dealer, with people and computer players of five levels in any mix; first dealer chosen or random, fixed or changing each round, either direction; one round, a number of rounds or until the host closes the table; equal or individual amounts, always within what a player and the dealer can pay; free refills if the host allows them; no clock, usual times or 5 to 600 seconds; own cards turned up by tapping, and nothing goes on before everyone has done so (P5); the dealer may turn up other hands before choosing; everyone's hand, points, deng and chips after each round, with the net gain at this table; offline play against computer players.

Known limits: levels have no rating, and since there is little to decide in this game they are close together: level 5 is hardly stronger than level 4. The AI was written for this project. Not tried on a real iPhone or iPad.

## Bingo: what is included
The owner's rules 1.0, 75 balls; alone, or 2 to 8 seats with people and computer players; 1 to 4 cards each, with or without the free square; balls every 8, 5, 3 or 2 to 60 seconds, or drawn by hand by the host or whoever the host names; one line, two lines, corners, X, plus and full card, chosen or by lot, any, all or in stages; marking and calling by hand or by itself, the same for the whole table; 3 to 30 seconds for others to confirm; joint winners; a pause that everyone at a private table agrees to; the numbers spoken in Thai or English with recordings that are part of the site, with a button to try them; three looks of the cards and three levels of ball animation in the settings; private tables with code and link, and open ones; saved rounds; offline play.

Known limits: a phone plays sounds only after a tap on the page, so after a reload the numbers are silent until the first tap. The recordings were made with computer voices; see `THIRD_PARTY_NOTICES.md` for the open question about the Thai one before any commercial use. With four cards on the smallest phones the squares are about 5 mm, so cards can be enlarged one at a time. Not tried on a real iPhone or iPad.

## Final integration: what is included
Hands at card tables in the members' statistics and in this device's results against the AI; finding a card table, for members also by skill; Go with matchmaking, ranked play, open rooms and a leaderboard; the owner's administration page; warnings and limits before the day's budget is used up; a backup that is tested to restore; a mark on the home page for games with something unfinished. See [../ACCOUNTS.md](../ACCOUNTS.md).

The member parts are on hold (P3).

Known limits: the member parts were only tested with a stand-in on a local server. Cloudflare's real usage is not read. Speed and the free limits were not tested under load.

## Evidence
| Date | What | Result |
|---|---|---|
| 26 Dec 2026 | Foundation: browser tests at phone and desktop size | 80 passed |
| 26 Dec 2026 | Foundation: upgrade in one browser from the built baseline `0d8dc57` with a saved game, then network off | New home page, saved game and Go all opened |
| 26 Dec 2026 | Othello rules: positions counted to depth 7 against published numbers, shortest game | Match |
| 26 Dec 2026 | Othello AI: each level against the one below | 36 of 40, 38 of 40, 20 of 20, 6 of 6 won |
| 26 Dec 2026 | Othello in the browser: local, AI offline, clock, options, seven screen sizes; two and three players online on a local server | Passed |
| 26 Dec 2026 | Othello on the live site: 29 checks at phone size, one whole online game each of Othello and Go | Passed |
| 26 Dec 2026 | Accounts, friends, invitations, matching, ranked, leaderboards and open rooms, with a stand-in for sign-in | Passed |
| 26 Dec 2026 | Accounts release on the live server: database made, guest matching and open rooms | Passed |
| 26 Dec 2026 | Thai checkers AI: each level against the one below | L2 30 won 1 drawn of 40, L3 39 of 40, L4 7 won 1 drawn of 8, L5 5 of 6 |
| 26 Dec 2026 | Thai checkers in the browser: whole games on one device and online, drag, AI offline, draw offers, seven screen sizes | Passed |
| 26 Dec 2026 | Makruk rules against Fairy-Stockfish: 297,880 positions of random games, and move counts to depth 3 | Match |
| 26 Dec 2026 | Makruk AI: each level against the one below | L2 27 won 12 drawn of 40, L3 36 won 4 drawn of 40, L4 10 won 1 drawn of 12, L5 3 of 3 |
| 26 Dec 2026 | Makruk in the browser: whole games on one device and online, counting, AI offline, seven screen sizes | Passed |
| 26 Dec 2026 | Chess rules: move counts of five positions against published numbers | Match |
| 26 Dec 2026 | Chess levels: each against the one below | L2 19 won 1 drawn of 20, L3 16 of 16, L4 8 of 8; L5 3 of 3 |
| 26 Dec 2026 | Chess in the browser: whole games on one device and online, promotion, castling, claims, Stockfish offline, seven screen sizes | Passed |
| 26 Dec 2026 | Chess on the live site: whole games at phone size, and online rooms of chess and Go | 20 passed |
| 26 Dec 2026 | Poker AI for two players, the same deals from both seats, in big blinds per 100 hands | L2 over L1 +39 ± 16, L3 over L2 +48 ± 20, L4 over L3 +50 ± 19, L5 over L4 +58 ± 24 |
| 26 Dec 2026 | Poker in the browser: hands against the AI, reload, raises, changing seats, six screen sizes; three people and an AI online, with every message from the server checked for closed cards | Passed |
| 26 Dec 2026 | Thai Dummy rules: the fixtures of GAME_RULES 7.6 and whole rounds with 2 to 4 players at every level | 24 passed |
| 26 Dec 2026 | Thai Dummy AI for two players, the same deals from both seats, in points a round | L2 over L1 +18 ± 3, L3 over L2 +15 ± 3, L4 over L3 +17 ± 3, L5 over L4 +29 ± 20 |
| 26 Dec 2026 | Thai Dummy in the browser: whole rounds against the AI, sorting and dragging, allowed actions, six screen sizes; two people and an AI online, with every message from the server checked for closed cards | Passed |
| 26 Dec 2026 | Thai Dummy, poker, Othello, Go and the home page on the live site | 42 passed |
| 26 Dec 2026 | Members' database: results and sittings count once; a backup restored on a used and an empty database | Passed |
| 26 Dec 2026 | Ranked Go, card statistics, finding a table and the administration page in the browser, on a local server with a stand-in for sign-in | Passed |
| 28 Dec 2026 | Owner feedback, cards against the version before on eight phone sizes with full tables | Poker 21 to 23% wider in portrait and 38 to 52% in landscape; Dummy 22 to 26% and 21 to 36% |
| 28 Dec 2026 | Owner feedback, turning the phone in Chromium and in WebKitGTK 2.52, on the version before | One clean layout for each turn; the fault the owner saw did not appear, so its likely causes were removed without proof |
| 28 Dec 2026 | Owner feedback, in the browser: FEEDBACK list 1 to 11 and online rooms on a local server | Passed, see ACCEPTANCE_CRITERIA, AC-FB |
| 28 Dec 2026 | Owner feedback on the live site, version `bcf88f4`: 28 checks at phone size and 8 with online rooms | 36 passed |
| 28 Dec 2026 | Nickname: the rule itself (1 and 8 characters, Thai spelling, what is refused), the page that asks, two people with one name, an invitation without a name, matching, the server's own check and closed member addresses | Passed on a local server |
| 28 Dec 2026 | The members' code that is on hold, switched on locally | 11 passed |
| 28 Dec 2026 | Nickname on the live site, version `3d73099`: asking, keeping and changing the name, two people with one name, no way into accounts, matching with anyone, open rooms, a card table | 8 passed |
| 28 Dec 2026 | Thai Pok Deng rules: the owner's fixtures and whole rounds with 2 to 8 players at every level | 30 passed |
| 28 Dec 2026 | Thai Pok Deng AI, gain in amounts a round against the level below, as player and as dealer | L2 +0.08 and +0.25, L3 +0.04 and +0.10, L4 +0.01 and +0.10, L5 none and +0.01 |
| 28 Dec 2026 | All games before the release of Thai Pok Deng: unit tests; browser tests at phone and desktop size and online on a local server | 263 and 191 passed |
| 28 Dec 2026 | All games before the release of the landscape layout: unit tests; browser tests at phone and desktop size and online on a local server | 263 and 217 passed |
| 28 Dec 2026 | Thai Pok Deng on the live site, version `76a74aa`: rounds against the AI, eight seats on eight screen sizes, a table with two people and two computer players, the home page, poker online | 13 passed |
| 28 Dec 2026 | Landscape layout on the live site, version `def72e7`: five games on phone, tablet and desktop sizes, turning, Go and Othello online | 38 passed |
| 28 Dec 2026 | Pok Deng cards turned up by hand, before the release: unit tests; all browser tests at phone and desktop size and online on a local server | 270 and 221 passed |
| 28 Dec 2026 | Pok Deng with cards turned up by hand on the live site, version `928821c`, with poker and Dummy | 22 passed |
| 28 Dec 2026 | PRE-BG on the live site, version `f409bd2`: Pok Deng, nicknames and Othello online | 22 passed |
| 28 Dec 2026 | Bingo, before the release: unit tests of all games; all browser tests at phone and desktop size and online on a local server | 299 and 240 passed |
| 28 Dec 2026 | Bingo on the live site, version `12c355b`, with the home page, Pok Deng, poker and Othello online | 18 passed; one of them after a correction to the test, which had looked for the open table before the server had listed it |
| 28 Dec 2026 | Name and link previews (P6), before the release: unit tests, and all browser tests | 299 and 244 passed |
| 28 Dec 2026 | Name and link previews on the live site, version `5f6ef39` | 5 passed |
| 28 Dec 2026 | Bingo's 75 numbers in each language, transcribed from the files by speech recognition | Every Thai number recognised, each with three different pauses around it; every English one except B 4, heard as "before" |
| 28 Dec 2026 | The announcements (P7), before the release: unit tests, and all browser tests | 299 and 250 passed |
| 28 Dec 2026 | Bingo's sound output recorded while Chromium played: by hand and by itself, Thai and English, computer and phone size, turned, without internet | 24 numbers and 4 tries of the button: each heard once, on time and without overlap |
| 28 Dec 2026 | The announcements on the live site, version `54818af`: Bingo, the home page and Pok Deng online; and the sound output recorded again, one of three times at an online table | 20 passed; 21 of 21 heard |
| 28 Dec 2026 | Winner's effect and sound (P8), before the release: unit tests, and all browser tests | 299 and 273 passed |

## Rollback
Revert the merge commit. Before the release of 28 December (P2) this holds for the board games and settings, but a poker or Dummy table left open by the newer version may not open in the older one; a new table does. Tables of the older version open in the newer one (tried in both directions). The site then returns to the version before. Leave the `migrations` and Durable Object bindings in `apps/server/wrangler.jsonc` when reverting: Cloudflare refuses to deploy without a class that holds rooms. For Pok Deng these are the binding `POKDENG_ROOMS`, the class `PokDengRoom` and migration `v9`. A Pok Deng round that is waiting for cards to be turned up cannot go on in a version from before P5; close such a table and open a new one.

## Open owner decisions
- Whether and when membership returns, after the games work satisfactorily (P3.4). Nothing is needed from the owner for it now.
- Asked before each game starts: the Thai checkers move limit for a draw (asked), Dummy DR-I1 to DR-I7 (asked).

## Next
Nothing is waiting. The next work comes from the owner's testing.

---

# Archive: initial documentation checkpoint
**2026-12-26 (Asia/Bangkok) | v1.0 | status: DOCUMENTED / AWAITING OWNER START AUTHORIZATION**
This file records conversation evidence only. No live code, account, quota, branch, build, deployment, preview, tests or source licenses were independently rechecked during document preparation. No new source changes, repository writes, or Deploy were made.

## Known facts vs verification
| Item | Status / evidence |
|---|---|
| Owner requirements | 269 unique requirement IDs (229 main + 10 final + 30 Dummy), confirmed by Owner in conversation and translated into OWNER_DECISIONS.md; documentation consistency audit complete |
| Go Sensei | Existing project; preserve features; Owner previously passed Worker URL to Claude to continue. Latest code, live UI and end-to-end success not confirmed in this package. |
| Repo | sarawutekcrane/go-sensei identified in deployment screenshots and prior read-only package inspection; actual branch/head and status to check. |
| Cloudflare | Prior screenshots: successful build #7dfc9641 (about 46 sec), root apps/server, deploy command npm run deploy, Production URL enabled; preview disabled. Historical evidence only; current endpoint/account plan/usage not verified. No credentials collected. |
| D1/auth/member & other shared modules | Planned, exact existing implementation unknown until baseline. |
| New game requirements | All six scoped; Dummy v1.0 approved. Focused rule-edge interpretations recorded in GAME_RULES for confirmation before implementing material unsettled behavior. |
| Cost | Owner mandates free only. Quotas/provider must be verified; no spend or capacity guaranty. |
| Tests/releases | No tests executed against project code during documentation request; no new game implemented/deployed, none claimed ready. |

## Delivery board
| Work item | Status | Next evidence |
|---|---|---|
| P0 Go baseline | PENDING AUTHORIZATION | Read docs/config/commit/last status; live route mapping and regression baseline |
| P1 Hub | NOT STARTED | Approved compatible routing, shared shell/test isolation and local navigation |
| P2 Othello | NOT STARTED | Rule source/fixtures; complete local, AI and online preview |
| P3 Thai checkers | NOT STARTED | Thai rule source/fixtures; engine/AI suitability |
| P4 Makruk | NOT STARTED | Counting rule reference/fixtures |
| P5 Chess | NOT STARTED | Standard rule edition and suitable licensed engine |
| P6 Poker | NOT STARTED | No-limit profile, private state invariants, secure mixed-room proof |
| P7 Thai Dummy | NOT STARTED | Owner-approved D profile, DR-I clarification, score tests |
| P8 Shared completion | NOT STARTED | Assess existing shared capabilities; auth/Ranked/stats/admin/quota/retention |
| First new Production activation | NOT AUTHORIZED | Owner approval for each game after applicable gates |

## Open checks — do not treat as missing user requirements
- Actual Go direct-link vs homepage URL collision (SRS §4), current live Go availability, existing Go feature list and existing rating/time controls; retain unchanged unless approved.
- Rules source verification for Thai checkers/Makruk/Chess/Poker and Othello terminal convention; only material ambiguity to Owner. Dummy operational edge DR-I1–7 before affected engine behavior.
- Actual free account plan/current metering, authentication provider/email lifecycle, online bot capacity, D1/DO storage/migrations, timeout default/Casual TTL, Elo K/rounding, card stat/outcome definitions, month boundary, privacy/deletion retention.
- Owner identity mapping for admin, auth/permission setup with explicit approval as needed.
- Real mobile & Safari test availability, audio/haptic/fullscreen/PWA support and Video Call co-use; distinguish real, emulated, unavailable.
- No start, no repository upload and no deployment authorized by preparation. Owner may transfer this package to Claude and give separate explicit authorization.

## Status register template (append on later authorized work)
| Date/time (Asia/Bangkok) | Phase/game | Requirement IDs | Status | Commit/build/env | Evidence/tests pass/fail/skips | Owner decision/gap | Next step |
|---|---|---|---|---|---|---|---|
| 2026-12-26 | Documentation | 1–8, F.1–10, D.1–30 | Documented | None (not code) | Review only; no runtime test | Await Owner start | P0 after approval |

Use milestone reports as DEVELOPMENT_PLAN specifies. Record prior/known tests separate from new results. Don't overwrite known-good evidence with unverified claims, expose tokens, or promise unlimited free capacity.
