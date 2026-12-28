# Acceptance Criteria & Traceability
> **Updated 26 December 2026 (P1 in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** games are released to the one production website as soon as they are finished and tested. Approval per game, separate preview sites and waiting for acceptance, wherever this file mentions them, no longer apply.
>
> **Updated 28 December 2026 (P2 in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** coaching, lessons, puzzles, Go's offline mode and board coordinates are removed; app-wide settings are only on the settings page; the next hand at a card table is started by hand. P2 wins wherever this file says otherwise.
>
> **Updated 28 December 2026 (P3 in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** people play with a nickname of 1 to 8 characters. Accounts, friends, statistics, ratings, leaderboards, Ranked and matching by skill are on hold, with their code kept, until the owner approves their return. Requirements and tests about them do not apply meanwhile.
**v1.0 | 26 Dec 2026.** Requirements are approved decisions, not evidence that implementation exists. Attach actual test command, commit, environment, result/artifact for each applicable criterion. No passing status until executed; not-run/blocked distinct from passed. Criteria map every ID range in OWNER_DECISIONS; use exact ID mapping in test reports.

## Shared criteria
| Test group | Trace IDs | Required checks / expected outcome |
|---|---|---|
| AC-01 Web shell, branding, navigation | 1.1–1.8, 7.3,7.9–7.10,F.1 | One game picker; old Go URL/deep links tested; exact brand; Thai/English, themes, readable mobile/desktop/portrait/landscape; install supported PWA, download only selected game, offline start/save/relaunch only cached game, offline errors and version upgrade. No paid plan. |
| AC-02 Accounts & permissions | 2.1–2.3,2.11,6.11–6.16,6.19–6.20,7.8,F.8 | Guest can play eligible mode; member Google/email valid, verify/reset/logout/account linking, session expire/revoke; no cross-account access, avatar preset/provider, friend request/accept/remove/block/invite and privacy; Guest import deduped no Ranked; account deletion and anonymized stats; no secrets logged. |
| AC-03 Room & matching | 2.4–2.12,6.4–6.7,F.2,F.4–F.6,7.5 | Independent clients create/join private by code/link and public matching, reject unauthorized/expired/duplicate joins, no viewer/chat/tournament endpoints; skill/random, friend Casual; ranked only human members matched centrally; rematch new ID; host disconnect transfer, correct grace (Ranked 60s), reconnection exact room/turn/version, safe seat changes/depletion. |
| AC-04 AI and learning | 3.1–3.12,7.7,F.7 | Five distinguishable levels per supported engine, choices/adaptive/speed, per-bot seat levels, legal outcomes and time bounds, no secret information; no bot-vs-bot spectator; existing Go learning preserved, new-game exclusions respected. Test free-online bot limits; unavailable mode disabled and marked incomplete. |
| AC-05 Common interactions | 5.1–5.19,F.9 | Untimed default/new games no increment, optional custom clock server authority, resign confirm, draw rules, consensual eligible undo/pause, no Ranked pause/undo, no hidden-info reversals; save/resume, sound/haptic toggles, click/tap/drag, orientation/fullscreen, turn and connection hints, exit confirm, results/rematch, persisted per-game settings, adaptive saver + override. Test actual supported environment; note unsupported browser features. |
| AC-06 Stats/Elo/leaderboards | 6.1–6.21,F.2,F.3,F.8 | New board ratings 1200, correct Elo & atomic match outcome, duplicate/replay no delta, AI/Guest/Casual no ranked change, independent per game; monthly participant current Rating, all-time leaderboard; card stats no Elo/transferable chip/points, win/loss/tie calculations; summary 90-day expiry and safe aggregates, privacy and deletion. No achievements/detailed replay. |
| AC-07 Architecture/platform | 7.1–7.12,7.16–7.21,F.7,F.10 | Existing repo/Worker reused; distinct game modules/rule adapters; SQLite DO/WSS hibernation where valid; D1 storage/migration/backup-restore; lazy route/offline version management; measured quotas, warnings/fallback and no paid plan. Test isolation, feature flags, safe logs, rollbacks, license notices, original assets. |
| AC-08 Security/Admin | 7.13–7.15,7.17,6.19–6.20,F.8 | Invalid/malformed/cross-room commands rejected server-side; credential/session/role auth; forged wins/Rating/chip fails; rate limits; private card/deck not exposed by payloads/log/cache/AI/reconnect; admin only Owner, appropriate report handling; privacy/retention/restore deletion; abuse indicators not false certainty. |
| AC-09 Delivery quality | 8.1–8.22,F.10 | One writer, scope/risk controls, phase order, actual browser E2E and impacted regression, no invented success, production link & evidence, rollback, current docs/status, no paid spend. |

## Game-specific criteria
Applicable common groups also required. Verify references/source/edition, engine license, game tests before respective feature activation.
| Group | Trace IDs | Minimum cases |
|---|---|---|
| AC-GO | 8.2,7.3,F.1,1.1,3.3–3.12 | Capture actual baseline (not assumed); existing links, UI, AI, learning, rules, online rooms, local save, existing timer/rating/history behavior where present; run impacted regression and critical flows; no rewrite or regressions. |
| AC-OTH | 4.1.1–4.1.12 | Standard initial positions/turn, directional flips, multiple flips, illegal placement, legal-count/last-move/disc counts, automatic pass, both can't move/full board, winner/tie, side choices, themes/animations/toggles, single game, optional clock, 5 AI levels; no history/advanced training. |
| AC-THC | 4.2.1–4.2.15 | Exact cited Thai profile: mandatory capture, branching/chained captures, invalid noncapture, legal choice, king move/capture/promote/removal timing, blocked/empty side/draw; board/themes/toggles, no coordinate number/history/training. |
| AC-MAK | 4.3.1–4.3.18 | Exact Thai setup and all pieces, legal/illegal moves, check/self-check/mate, promoted pawn, both counting types eligibility/start/stop/reset/limits/timing and valid end; captured pieces/UI, reconnect and eligible undo restores counters; no nonapproved variant/history. |
| AC-CHS | 4.4.1–4.4.19 | Standard setup, turn/king safety; both castle sides/attacked transit, en passant immediate/timing/pin, 4 promotions, mate/stalemate, repetition claim/automatic and dead position/clock adjudication per verified source; material display/captures/coordinate/theme, no PGN/FEN/history/advanced training. |
| AC-PKR | 4.5.1–4.5.22 | 2–6 seats, equal configurable stacks and valid blinds/no automatic increase; dealer including heads-up; all phases/hand ranks/ties/wheel; check/bet/call/raise/fold/all-in, min/short raise/reopen, insufficient stack, folds/dead chips/side pot/odd chip/uncalled return, early win, no double award, chips conserved (except approved boundary refill); clock check/fold, join/leave/refill/add bots between rounds, host transfer/close, scopes and privacy, card visuals/rank toggle/results, no history or cash-out; next table resets. |
| AC-DMY | 4.6.1–4.6.28,D.1–D.30 | Full approved profile. Run all fixtures in GAME_RULES §7.6 plus testing matrix below, not partial smoke results. All modes, correct scoring visible, AI cannot use secret data, timeout/host/seat flows. |

## Dummy detailed matrix
| Test | Decision IDs | Expected |
|---|---|---|
| DM-SETUP | D.1–D.5,4.6.1–4.6.5 | Profile v1.0 only; random dealer, counterclockwise, 52 distinct cards, 11/9/7 hands, correct head and stock 29/24/23; opening dealer draws only; successor correct including vacant seat per verified policy. |
| DM-ACQUIRE | D.6–D.7,D.13 | Exactly one acquisition, suffix incl target; valid immediate target meld uses ≥1 pre-held card; invalid attempt atomic; legal final knock-only opportunity, no stock recycling. |
| DM-MELD | D.8–D.9,D.14,4.6.18–4.6.22 | First birth gating, dark exception terminal only, strict rank/suit/A rules; no rearrangement; legal extension and contributor ownership; reserved discard. |
| DM-KNOCK | D.10–D.13,D.16–D.17 | One final facedown, valid own group for dark, prior-turn birth snapshot, all credited personal cards same suit excluding knock card; ordinary/speto final value; normal/dark/color/both, no duplicate terminal. |
| DM-SCORE | D.15–D.19,D.24,4.6.26,4.6.28 | Replacement head values 50/100, no double count, speto 50, base values, multipliers exactly 1/2/2/4, loss double only un-born when other knocks, penalties outside multipliers, negative allowed, detailed ledger display. Verify exact numeric fixtures. |
| DM-PENALTY | D.20–D.25 | Public dummy/full-set detection independent of hidden cards; next-turn actual head-support/foolish; priority one 50 event vs upgrade, separate distinct events and speto-other-owner 50; self layoff no penalty. |
| DM-RESULT | D.26–D.28,4.6.6,4.6.14 | Separate knocker/almost score ranking; no-knock top score, ties; target 500 customizable, tie continuation to unique qualified lead, continuous close safe. |
| DM-TIME | D.29–D.30,F.4–F.6 | Phase-aware legal automated turn, no double draw, substitute after grace until round ends, no overlap reconnect, final opportunity ends safely, host transfer and new seats at boundary. |
| DM-PRIV | 4.6.4–4.6.13,4.6.15–4.6.16,F.7 | 2–4 humans/bots, bot labeled own-view only; no hands in lobby/logs/resync of other player; legal buttons, discard order, sort/drag, animation/themes; no advanced training; offline and online performance as enabled; no real money. |

## Verification modes and release checklist
- Unit/invariant tests: deterministic game engine, terminal/score arithmetic (test RNG seed only in test), property/fuzz where meaningful (card conservation, legal actions, turn ownership, score idempotency).
- Integration: isolated DO/D1/state, auth/permission, race/duplicate/version/disconnect, resume and expiry, schema migration, feature toggles, quota failures. No prod credentials in fixtures.
- Browser end-to-end: separate participants, play until actual outcome; test mobile viewport portrait/landscape and desktop, tap/drag/key interactions; no broken layout/scroll-hidden essential actions, route/back, offline/install readiness, app background/Video Call coexistence where supported. Use Chrome/Edge/Safari/physical devices where available; label simulated browser vs real; record not verified.
- Scope/perf: representative active/idle rooms and device AI levels, measured request/CPU/memory/storage/build/DO-duration envelope, no unrestricted load against live or free capacity. Qualify exact concurrency. Use no-cost test tools.
- Regression: Go existing URLs & critical workflows, all previously released affected shared flows; reuse exact evidence only where relevant and unchanged. Failed/skipped tests cannot count as passed.
- Ready for owner testing: open on the production site, runnable actual game, enabled scope and disabled items, logs/evidence link and known gaps. Screen exists ≠ complete. F.7 incomplete when online AI disabled.
- Production gate for each new game (standing approval, P1.2): all required applicable safety/rules gates, release readiness and rollback/backup tested, no paid services, no secrets, compatible migrations, verify live smoke and report. If Owner elects limited release of safe slice, document incomplete scope; never silently mark full acceptance.
- Completion: all required contract tests passed (or explicit Owner-approved scope change), all intended modes end-to-end; unavailable capability not complete. Maintain matrix by requirement IDs and environment.

## Owner feedback of 28 December 2026
| Group | Decision | Checked by |
|---|---|---|
| AC-FB-1 | P2.1 | `playing.spec.ts` card and table widths; `poker.spec.ts` and `dummy.spec.ts`: a full table on eight screen sizes; pictures of a 12-card hand |
| AC-FB-2 | P2.2 | `playing.spec.ts`: in all seven games the first tap after a turn works, chosen pieces and cards are kept, the board is not made anew |
| AC-FB-3 | P2.3 | No coach code or text left; check and compulsory capture tests of each game |
| AC-FB-4 | P2.4 | `katago.spec.ts`: loads only when AI is chosen, progress, once only, damaged or failed download, light engine as a named substitute; `hub.spec.ts`: Go is not stored, old saved games open, old links open Go |
| AC-FB-5 | P2.5 | `playing.spec.ts`: earlier choices carried over, app settings not repeated in games |
| AC-FB-6 | P2.6 | Board size on eight screen sizes in each game's test |
| AC-FB-7 | P2.7 | `playing.spec.ts`: off and on at once, after a reload, moves still possible, check still announced |
| AC-FB-8 | P2.8 | `poker.spec.ts`, `poker-online.spec.ts`, `dummy-online.spec.ts`: nothing starts by itself, only the host has the button |
| AC-FB-9 | P2.9 | `playing.spec.ts`: eight screens; not from the edge, not leftwards, not downwards, not in a match |
| AC-FB-10 | P2.10 | Page scroll of zero in every game's size test and after every turn |
| AC-FB-11 | P2.11 | `hub.spec.ts`: seven icons in order, settings button, mark on unfinished games |

## Nickname only (P3)
| Group | Trace | Checks |
|---|---|---|
| AC-NK-1 | P3.1 | `packages/board/test/nickname.test.ts`: 1 and 8 characters, Thai spelling, digits; nothing, 9 characters, spaces, symbols, emoji, hidden characters refused. `nickname-online.spec.ts`: the server refuses the same |
| AC-NK-2 | P3.2 | `nickname.spec.ts`: asked once, kept, changed, asked again when spoilt. `nickname-online.spec.ts`: two people with one name keep their own seats after coming back; an invitation without a name |
| AC-NK-3 | P3.3 | `nickname.spec.ts` and `nickname-online.spec.ts`: no way into accounts, rankings or statistics in the app, 404 on the server; `E2E_MEMBERS=1`: the kept code still works |
| AC-NK-4 | P3.6 | `guests-online.spec.ts`: matching with anyone, open rooms, card tables; every game's own tests |

## Thai Pok Deng (PD)
The fixtures T01 to T35 are in [GAME_RULES.md](GAME_RULES.md), section 8.5.

| Fixtures | Checked by |
|---|---|
| T01–T20 | `packages/pokdeng/test/pokdeng.test.ts`: hands, comparisons, order of dealing, amounts and what the dealer has to cover, refills. `pokdeng.spec.ts` and `pokdeng-online.spec.ts`: app and server refuse a table whose dealer could not pay |
| T21 | The same unit tests; `pokdeng.spec.ts`: the dealer turns up hands before choosing, nothing is settled by it |
| T22 | Unit tests of what a seat sees; `pokdeng-online.spec.ts` reads every message from the server |
| T23 | Unit tests of the time rule, the substitute and the next dealer. Leaving and coming back: the shared table tests of poker and Dummy, and a reload in `pokdeng-online.spec.ts` |
| T24 | `pokdeng.spec.ts`: a match of two rounds, nothing starts by itself |
| T25 | `pokdeng.spec.ts`: eight seats on eight screen sizes during and after a round, turning the phone |
| T26 | The game reports nothing to count, and the members' part of the server is off (P3) |
| T27 | Unit test: a finished round accepts nothing more; reloads in both browser tests |
| T28 | Unit tests: whole rounds at every level; a computer player is given only its own view. `pokdeng.spec.ts`: rounds on the device |
| T29–T31 (P5.1, P5.3–P5.5) | Unit tests of the phase and of what each seat sees. `pokdeng.spec.ts`: ten closed cards, second card first, the table waits, turning the phone and starting the app again; the third card |
| T32 (P5.6, P5.7) | Unit test with an older state and a stored table. `pokdeng-online.spec.ts`: two quick taps, the waiting sign, a reload half-way, and every message from the server read for closed cards |
| T33, T34 (P5.2, P5.7) | Unit tests with the clock, without a clock after leaving, and with seven computer players |
| T35 (PRE-BG.1) | Unit tests: during a round, coming back, fixed and changing dealers, others than the host, leaving, too few chips. `pokdeng.spec.ts`: from the menu, with a reload |
| PRE-BG.2 | Browser tests of all eight games look for the nickname; `nickname-online.spec.ts`: two people with one name; `board-layout.spec.ts`, `pokdeng.spec.ts`: the widest name on every phone size |

## Bingo (BG)
The fixtures T01 to T30 are in [GAME_RULES.md](GAME_RULES.md), section 9.6.

| Fixtures | Checked by |
|---|---|
| T01–T05 | `packages/bingo/test/bingo.test.ts`; `bingo-online.spec.ts`: the server refuses a room for one or nine, five cards and unknown patterns |
| T06, T07 | Unit tests of the times, repeated requests and the caller; `bingo-online.spec.ts`: the drawing is handed over during a round |
| T08–T11, T13, T14 | Unit tests of every pattern, wrong marks, missing squares and shared ones |
| T12 | Unit test; `bingo.spec.ts`: a warning and two seconds without the button |
| T15–T20 | Unit tests of stages, ball 75, joint winners and the end of the time; `bingo.spec.ts`: two stages with eight seats; `bingo-online.spec.ts`: two winners |
| T21, T28 | Unit tests; `bingo.spec.ts`: nothing starts by itself, winning card, last ball and rounds won |
| T22 | `bingo.spec.ts`: pause alone, each number played once and in the right language, none repeated after turning or reloading, voice off, without internet, the button to try it, all 75 recordings, animation off; `bingo-online.spec.ts`: a refused and an agreed pause, everyone hears each number once, none at an open table |
| T23 | Unit tests: computer players have as many cards and act on balls that are out |
| T24, T25 | Unit tests of joining, coming back, staying away and a leaving host or caller; `bingo-online.spec.ts`: a reload keeps marks, a latecomer waits |
| T26, T27 | `bingo.spec.ts`: one to four cards on eight phone sizes and a desktop, before and during a round; patterns pictured before the round only |
| T29 | All browser tests of the other eight games; `hub.spec.ts` |
| T30 | The tests of Bingo again on the live site |
| Secrecy | `bingo-online.spec.ts` reads every message from the server: no coming balls, no cards of others |

## Board games in landscape (P4)
| Group | Trace | Checks |
|---|---|---|
| AC-LS-1 | P4.1–P4.4 | `board-layout.spec.ts`: each of the five games on seven wide sizes (568×320 to 1440×900): the board within one pixel of the middle in both directions, square and whole, panels of equal width beside it, every control in sight, nothing covered or scrolled; the same games upright on phones and a tablet |
| AC-LS-2 | P4.1 | The person at the device is on the left whichever side they play; scoring in Go on the same sizes |
| AC-LS-3 | P4.5 | `board-layout.spec.ts`: turning three times while the AI thinks and the clock runs; `playing.spec.ts`: first touch after a turn, chosen pieces kept, the board is not made anew |
