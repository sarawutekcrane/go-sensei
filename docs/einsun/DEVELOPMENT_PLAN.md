# Development Plan — controlled incremental delivery
> **Updated 26 December 2026 (P1 in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** games are released to the one production website as soon as they are finished and tested. Approval per game, separate preview sites and waiting for acceptance, wherever this file mentions them, no longer apply.
>
> **Updated 28 December 2026 (P2 in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** coaching, lessons, puzzles, Go's offline mode and board coordinates are removed; app-wide settings are only on the settings page; the next hand at a card table is started by hand. P2 wins wherever this file says otherwise.
>
> **Updated 28 December 2026 (P3 in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** people play with a nickname of 1 to 8 characters. Accounts, friends, statistics, ratings, leaderboards, Ranked and matching by skill are on hold, with their code kept, until the owner approves their return. Requirements and tests about them do not apply meanwhile.
**v1.0, 26 Dec 2026; planning only.** Read PROJECT_HOME before using. Owner must explicitly authorize work; no GitHub change or Production release from this document alone. Claude primary developer, ChatGPT advisor/reviewer.

## Work order and gates
| Phase | Deliverable | Exit gate / parallel only if independent |
|---|---|---|
| P0 Baseline | Inspect current repo/docs, AGENTS, prior evidence, Go live UI & Worker, routes, dependencies, free account status, build config. Record known-good commit/URLs and Go feature/test inventory. | Identify exact baseline; no rewrite, no guessed readiness. Owner if route-root conflict, costs or permission issues. |
| P1 Minimal hub | Original bilingual mobile 2D shell, game registry, lazy routes with legacy-Go compatibility, shared styles/settings, offline manifest/cache strategy, room/rules interfaces and safe test isolation. | Existing Go paths/regression pass; hub navigation doesn't replace Go features; no broken/disallowed direct URL. |
| P2 Othello | Rules/AI + complete gameplay UI/local, optional common clock, online rooms, required controls. | Full rules/contract tests, AI local, browser and online/reconnect tests; released to production when these pass. |
| P3 Thai checkers | Confirm authoritative Thai rules; Thai engine/AI and UI; reuse shared protocol. | Legal capture, promotion, terminal, draw fixtures verified; same release gates. |
| P4 Makruk | Confirm standard source and counting profile; correct Thai engine/AI, counting UI. | Counting transitions/check etc. verified; same release gates. |
| P5 Chess | Verify standard source and free Stockfish-compatible implementation, Web Worker, lightweight load. | Standard special moves/draw/AI/promotion tests, same gates. |
| P6 Poker | Trusted multiplayer hidden-state architecture, 2–6 seats, virtual chips, verified NLHE profile, bots. | Privacy, legal betting, side pots, conservation, reconnection, seat changes, no money; preview/release gates. |
| P7 Thai Dummy | Owner-approved Rule v1.0, confirm DR-I operational edges, implement state machine and score ledger with test fixtures before UI. | All D.1–D.30 tested including overlapping penalties/score/ties and hidden-state safety; preview/release gates. |
| P7b Thai Pok Deng | Owner-approved Rule v1.1 (PD.1–PD.64) on the shared card table. | Fixtures T01–T28, privacy, eight seats on every screen size; released when these pass (P1.2). |
| P7c Bingo | Two corrections first (PRE-BG), then the owner-approved Rules v1.0 (BG.1–BG.50) on the shared table. | Fixtures T01–T30, no ball or card told early, one to four cards on every screen size; released when these pass (P1.2). |
| P8 Shared completion | Membership verified auth, friends/presence, rating, matching, summaries/90d cleanup, leaderboard, reports/admin, backup, PWA management and quota guard. | Introduce dependencies earlier when required (auth before Ranked, scoped rooms before online etc.). Full approved functionality complete and integrated. |

P8 is a roll-up, not a reason to defer security, authentication required for a feature, shared persistence or regression. Guest offline/eligible Casual can preview without registration. Once a game is playable, show Owner preview and known limitations; do not claim complete if features unready. Each new game is released once its gates pass (P1.2). Routine updates within approved scope after evidence and compatibility checks may proceed. Never enable secret/card APIs, unverified Ranked or paid plan to accelerate preview. Do not wait for full SRS implementation across seven games before delivering useful previews.

## Per slice workflow
1. Read relevant decision IDs and relevant rules; inspect existing implementation/evidence; choose minimal compatible change. Define acceptance fixtures and license/security needs. Rule ambiguity impacting gameplay: one targeted Owner question, other independent work continues in correct sequence; do not sidestep blockers without reporting.
2. Implement engine and deterministic tests, integrate playable UI; then applicable local/offline AI (five levels) and shared online room; verify common state and privacy. Implement baseline safety while coding; avoid big migrations.
3. Run scoped tests and regression critical Go/existing games; capture exact source revision, command, environment, expected vs observed, skipped/failures, test artifacts. Reuse prior evidence only if same behavior/revision scope or justified unaffected; do not repeat all suites without risk basis. Fix root cause before repeatedly rerunning.
4. Browser automation on representative Desktop/phone presets/touch; real Chrome/Edge/mobile/Safari where available, label emulation distinctly; independent clients/devices when possible; offline/online, external app switch when available. No unsupported blanket compatibility claim. Verify performance and free budgets using bounded tests.
5. Test locally and in CI with separate storage, then release to the production site. Show link, exact commit/build identifiers, capabilities, pass/fail, unsupported cases, and status. If F.7 online AI unavailable optimize then disable only that mode, show incomplete. If essential function/security incorrect, hide feature; only safe slice preview allowed.
6. Before release: verify deployment toggles/config, migrate compatibly, canary/limited release where supported and monitor actual logs/health; if canary unavailable do a gated reversible release. Revert last known-good app config/version when smoke fails or risk; if DB migration incompatible, use tested recovery plan and stop/ask for data-impacting action. No paid deployment.
7. Update status/traceability/known issues and move next approved task without waiting for routine decisions.

## Owner intervention only when necessary
- Start authorization; changes to scope, game rules, earlier Go functions, old URL incompatible route resolution; ambiguity from DR-I if affects expected behavior.
- Paid signup/upgrade/card/payment (prohibited unless new explicit Owner change), sensitive identity/auth account permissions, destructive data change, protected secrets/availability or load beyond approved limits.
- Inability to meet approved rules/security/performance and available alternative materially changes scope; evidence and least-cost options first.

Claude chooses implementation details, licensed libraries, code layout, schema/index/protocol, routine tests and scoped fixes. Keep one author per change; ChatGPT independently reviews evidence when supplied; no need to require manual Owner execution of routine tests. No artificial handoff limits, extra documentation/retests without evidence benefit. Keep milestone reporting short, record failures/skips and exact test context. No claims of live success from screenshots or build green alone.

## Required milestone report
```text
Game/phase | status: NOT STARTED / IN PROGRESS / PREVIEW PARTIAL / PREVIEW READY / RELEASE APPROVAL PENDING / RELEASED / BLOCKED
Commit/version | branch/env | verified preview/live link (or none)
Delivered requirement IDs and enabled/disabled modes | known gaps
Tests: executed/passed/failed/skipped, environment, artifact link
Go/existing-game regression | quota/performance measured and limits | security/secret/license result
Rollback target and data compatibility | Owner decisions required (if any)
Next authorized step
```
No invented dates, percentages, tests or capacity numbers. Status stays pending for any required AI/online/platform capability unavailable.
