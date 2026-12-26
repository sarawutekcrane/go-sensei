# Status

## Checklist
- [x] Phase 0: repository, CI, GitHub Pages, playable board
- [x] Phase 0: offline KataGo feasibility in the browser
- [x] Phase 1: local two-player play, both rule profiles, scoring, tests
- [ ] Phase 2: offline AI opponent, capability screen, five levels, fallback engine are done; real-device tests on iPhone and iPad are open
- [ ] Phase 3: 11 Thai/English lessons and 8 puzzles are done and work offline; online AI Coach is open (needs an approved server or a decision to run it another way)
- [ ] Phase 4: guest rooms, accounts, reconnection (needs an approved hosting provider)
- [ ] Phase 5: online analysis, SGF import, performance
- [ ] Phase 6: release candidate

## Offline AI
The real KataGo engine (full tree search, v1.15.3, CPU WebAssembly, 10-block g170 network) runs in a worker inside the browser. WebGPU is not used yet. The install is 12.3 MB, once.

Measured in Chromium on a 4-core cloud machine, one thread. **These are not iPhone numbers**; the "measure speed" button in Offline AI setup gives them on a real device.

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

## Lessons and puzzles
Text and positions are in `packages/lessons`. Each task states its goal (capture, connect, live, kill and so on), and the unit tests recompute the full set of correct moves with the rules engine and a small capture search. A lesson fails its test if it accepts a wrong move or rejects a right one. Tasks with a "point" goal (centre, cut, empty corner) are plain instructions and are not proved this way. The search looks six moves deep near the group, which is enough for these small closed shapes.

## Mobile layout
- Portrait: the board uses the full width at 320, 375, 390 and 430 px. Landscape: it uses the full height.
- While playing, only turn, captures, pass, undo, zoom and move confirmation are on screen. Resign and display options are in the menu, which opens over the match and leaves it unchanged.
- Every size above, plus tablet and desktop, is checked by `e2e/local-game.spec.ts`.

## Not tested
- KataGo on Safari: speed, memory and whether iOS keeps the installed files. Offline start from the live site with Airplane Mode.
- Any real iPhone or iPad. The "phone" test project is Chromium with an iPhone screen size, not Safari.

## Not implemented yet
- Game clocks, SGF import, seki detection.
