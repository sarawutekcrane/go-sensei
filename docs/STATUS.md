# Status

## Checklist
- [x] Phase 0: repository, CI, GitHub Pages, playable board
- [ ] Phase 0: offline KataGo feasibility in the browser (runs under Node; browser integration in progress)
- [x] Phase 1: local two-player play, both rule profiles, scoring, tests
- [ ] Phase 2: offline AI opponent, capability screen, difficulty levels, fallback engine
- [ ] Phase 3: online AI Coach, Thai lessons, puzzles
- [ ] Phase 4: guest rooms, accounts, reconnection (needs an approved hosting provider)
- [ ] Phase 5: online analysis, SGF import, performance
- [ ] Phase 6: release candidate

## Mobile layout
- Portrait: the board uses the full width at 320, 375, 390 and 430 px. Landscape: it uses the full height.
- While playing, only turn, captures, pass, undo, zoom and move confirmation are on screen. Resign and display options are in the menu, which opens over the match and leaves it unchanged.
- Every size above, plus tablet and desktop, is checked by `e2e/local-game.spec.ts`.

## Not tested
- Any real iPhone or iPad. The "phone" test project is Chromium with an iPhone screen size, not Safari.

## Not implemented yet
- Game clocks, SGF import, seki detection.
