# Project Status
Central status of EinsUn Game Center. Go's own evidence and limits are in [../STATUS.md](../STATUS.md). Dates are Asia/Bangkok.

## Now
| Milestone | Status |
|---|---|
| 1 Shared foundation | Done: game picker, new name, per-game loading and offline storage, preview flag |
| 2 Othello | In progress |
| 3 Accounts and online services | Not started |
| 4 Thai checkers · 5 Makruk · 6 Chess · 7 Poker · 8 Thai Dummy | Not started |
| 9 Final integration | Not started |

Production has Go only. No new game has been approved for release.

## How the foundation works
- `apps/web/src/games.ts` lists the games and whether each is open. A closed game's code is left out of the production build. The preview build (`VITE_PREVIEW=1`) opens games that are waiting for approval.
- Each game is one entry module in `apps/web/src/games/`. It loads when opened, and the service worker then stores that game's files. Settings can remove them; saved games are kept.
- Players who had the site before this change keep Go offline without opening it again.

## Evidence
| Date | What | Result |
|---|---|---|
| 26 Dec 2026 | Browser tests at phone and desktop size, production build | 80 passed |
| 26 Dec 2026 | Upgrade in one browser from the built baseline `0d8dc57` with a saved game, then network off | New home page, saved game and Go all opened |

## Open owner decisions
- First release of Othello, once its preview is ready.
- Before each game starts: Thai checkers and Makruk rule choices, poker rule profile, Dummy DR-I1 to DR-I7.

## Next
Othello: rules, AI, local play, online rooms, preview.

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
