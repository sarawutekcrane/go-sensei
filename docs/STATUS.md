# Status

## Checklist
- [x] Phase 0: repository, CI, GitHub Pages, playable board
- [x] Phase 0: offline KataGo feasibility in the browser
- [x] Phase 1: local two-player play, both rule profiles, scoring, tests
- [ ] Phase 2: offline AI opponent, capability screen, five levels, fallback engine are done; real-device tests on iPad and Android are open
- [x] Phase 3: 11 Thai/English lessons, 8 puzzles and the AI Coach are done and work offline. There is no coach during online games with a friend, by the owner's decision
- [ ] Phase 4: guest rooms with reconnection are live on the owner's Cloudflare account (see `ONLINE.md`). Accounts and online game history are open
- [ ] Phase 5: online analysis, performance (SGF import and export are done)
- [ ] Phase 6: release candidate

## Offline AI
The real KataGo engine (full tree search, v1.15.3, CPU WebAssembly, 10-block g170 network) runs in a worker inside the browser. WebGPU is not used yet. The install is 12.3 MB, once.

Measured on the owner's iPhone on 26 December 2026 (model and iOS version not given), using an in-app speed test that has since been removed at the owner's request:

| Board | First search | Each further visit |
|---|---|---|
| 9×9 | 51 ms | 11 ms |
| 13×13 | 194 ms | 13 ms |
| 19×19 | 213 ms | 21 ms |

The owner also reported that playing the AI works in Airplane Mode. At these speeds the Balanced limit of 64 visits takes about 1.5 s on 19×19.

Measured in Chromium on a 4-core cloud machine, one thread:

| Board | First search | Each further visit |
|---|---|---|
| 9×9 | 47 ms | 22 ms |
| 13×13 | 329 ms | 30 ms |
| 19×19 | 365 ms | 44 ms |

Levels 1–4 use 8–50 visits, level 5 uses 24, 64 or 200 depending on the device-effort setting.

Engine memory was about 270 MB for the whole process under Node after using all three board sizes. Memory on iOS has not been measured.

Level order on 9×9, colours alternating, using `scripts/calibrate.ts`: level 2 beat 1 in 4 of 4, 3 beat 2 in 4 of 4, 4 beat 3 in 8 of 8, 5 beat 4 in 4 of 5. The samples are small: they show the order, not a rank. A light-engine level 3 beat an earlier, slightly stronger KataGo level 1 in 4 of 4. Every engine move in these games was checked by our rules engine.

Browser tests cover: one download only, cold start and play with the network off, changing level without a download, refusing a damaged file, repairing only the missing file, and no requests to other sites.

The light engine is a small Monte Carlo search written for this project. It is not KataGo and is weak on 13×13 and 19×19.

## AI Coach
The coach uses the installed KataGo on the device, online or offline alike, and sends nothing. It has three settings: off, hints (names only the area and the kind of move) and full (up to three moves with reasons). It is offered in games against AI, in two-player games on one device, and as a review of any saved game.

- Reasons are only facts proved by the rules engine: captures, saving stones, atari, connections, cuts, and early corner or side moves. When there is none, the coach says so.
- A review searches 16 visits per position (8 on 19×19) and lists up to six moves that lost at least four points. By the iPhone's measured speed, a 200-move 19×19 review should take about 75 seconds; this is a calculation, not a measurement. The result is saved with the game.
- These short searches can be wrong, and the screen says so.

## Game clocks
Any game can be timed: main time for each player, then optional byo-yomi periods. It is off unless chosen, and fixed once the game starts.

- Each player's first turn and the counting are free. Running out of time loses the game.
- On one device the clock stands still while the game is closed or the screen is off. Against AI only the player is timed, because the engine's speed depends on the device.
- Online the server keeps the time and ends the game even if both players have left. Each turn starts half a second late to allow for the network.
- Taking back a move does not give time back.

## Lessons and puzzles
Text and positions are in `packages/lessons`. Each task states its goal (capture, connect, live, kill and so on), and the unit tests recompute the full set of correct moves with the rules engine and a small capture search. A lesson fails its test if it accepts a wrong move or rejects a right one. Tasks with a "point" goal (centre, cut, empty corner) are plain instructions and are not proved this way. The search looks six moves deep near the group, which is enough for these small closed shapes.

## Low-spec devices
- When the browser reports 4 GB of memory or less, the device-effort setting starts at Lite (at most 24 visits or about 3 s per move). Safari does not report memory. The player can change it.
- If KataGo cannot run in a game, the player can finish the same game with the light engine. The screen and the SGF then name both engines.

## Mobile layout
- Portrait: the board uses the full width at 320, 375, 390 and 430 px. Landscape: it uses the full height.
- While playing, only turn, captures, pass, undo, zoom and move confirmation are on screen. Resign and display options are in the menu, which opens over the match and leaves it unchanged.
- Android: also checked at 360×640, 412×915 and 915×412. Browsers from before 2022 (Chromium 91 to 107) lack some layout units, so there are fallbacks; these were checked once by removing the newer CSS in the browser, not on an old browser.
- `e2e/screens.spec.ts` opens every screen at 320×568 and 568×320 in Thai and English and fails if anything sticks out or a button is too low to tap.
- Every size above, plus tablet and desktop, is checked by `e2e/local-game.spec.ts`.

## Not tested
- Online rooms on real phones or a real mobile network. On 26 December 2026 two browsers played full games on the live site and the Cloudflare server, including a lost reply and a reload.
- KataGo's memory use on iOS, and whether iOS keeps the installed files over weeks.
- Samsung, other Android phones and low-spec devices. The layout is tested at common Android sizes (360 and 412 px wide), thinking time is capped by the device-effort setting, and the light engine needs no install, but nothing was measured on such a phone. The owner will provide one later.
- iPad. The "phone" test project is Chromium with an iPhone screen size, not Safari.

## Not implemented yet
- Notification when it is your turn in an online game.
- Seki detection, SGF files with custom starting positions.
