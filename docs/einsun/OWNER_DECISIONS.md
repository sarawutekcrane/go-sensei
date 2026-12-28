# EinsUn Game Center — Owner Decision Register
**Revision:** 1.0 | **Decision baseline:** 2026-12-26 (Asia/Bangkok)  
**Status:** Owner-confirmed requirements transcribed from the conversation; not a deployment authorization.

This register is the authoritative traceability baseline for 269 decisions (229 numbered requirements + 10 final decisions + 30 Dummy rules). English translations preserve the selected options and associated Owner notes; IDs are stable. Consolidation and proposed interpretations are documented in the SRS and Game Rules; they are not additional Owner decisions. Preserve existing Go behavior unless an explicit Owner decision requires a compatible change.

## 1 — Website (8)
- **1.1** One website with a game selection page for seven games.
- **1.2** New website brand; final name confirmed in section 3: EinsUn Game Center.
- **1.3** Mobile and desktop support.
- **1.4** Thai and English, switchable.
- **1.5** Light and dark themes.
- **1.6** Web and installable PWA on supported devices.
- **1.7** Offline play in applicable modes.
- **1.8** Free services only.

## 2 — Players and online (12)
- **2.1** All applicable modes: AI, online friends, local same-device as appropriate; never expose opponents' hidden cards.
- **2.2** Guest play; optional membership for saving data.
- **2.3** Google and email sign-in.
- **2.4** Private and public rooms.
- **2.5** Room codes and invitation links.
- **2.6** Random or skill-based matching.
- **2.7** No spectators.
- **2.8** No in-game communication (no chat, voice, emoji messaging).
- **2.9** Room owner specifies reconnection grace in Casual; Ranked fixed per F.4.
- **2.10** Rematch.
- **2.11** Friend list, presence and invitations.
- **2.12** No tournaments.

Owner note: external video calls may run alongside the game; test switching apps and reconnection on supported devices, not an in-game call integration or background execution guarantee.

## 3 — AI and learning (12)
- **3.1** Five difficulty levels.
- **3.2** Free game engines and algorithms.
- **3.3** Hints in training only; Go is the only mandatory game with hints.
- **3.4** Post-game key mistakes and moments, primarily Go; for other games only if already supported and specifically not excluded by game decisions.
- **3.5** Undo in practice and Casual online only with every affected player's consent where supported; never after new hidden info is revealed.
- **3.6** Toggle legal-move/action displays.
- **3.7** Interactive tutorials and exercises primarily Go; basic rules available for other games, advanced learning not required.
- **3.8** Self-selected or adaptive AI difficulty.
- **3.9** Selectable AI response speed.
- **3.10** Separate AI difficulty per seat in card games.
- **3.11** No AI-vs-AI spectator mode.
- **3.12** Track training statistics and suggest exercises for applicable games, primarily Go.

Owner confirms exact brand **EinsUn Game Center**. Owner note: no new training or hints for games other than Go unless existing engine already supports it without meaningful additional work; specific later game exclusions supersede.

## 4.1 — Othello (12)
- **4.1.1** Standard 8×8 only.
- **4.1.2** Classic green, wood, modern board/piece themes.
- **4.1.3** Legal placement display toggle.
- **4.1.4** Automatic pass with notification when no legal move.
- **4.1.5** Toggle disc flip animation.
- **4.1.6** Choose side or random.
- **4.1.7** Single game only.
- **4.1.8** Standard or custom clock; common default untimed.
- **4.1.9** Show disc counts, last move, count of available moves.
- **4.1.10** No move history screen.
- **4.1.11** Prefer suitable open-source engine; implement only if unsuitable.
- **4.1.12** No advanced tutorials or analysis; focus on play.

## 4.2 — Thai checkers (15)
- **4.2.1** Thai checkers only.
- **4.2.2** Standard board and piece count for Thai rules.
- **4.2.3** Standard capture and mandatory-capture rules.
- **4.2.4** Player selects among legally permitted capture sequences.
- **4.2.5** Automatic king promotion under rules; strong visual distinction.
- **4.2.6** Wood, classic, modern themes.
- **4.2.7** Legal moves and capture paths toggle.
- **4.2.8** No square numbering.
- **4.2.9** Movement and capture animations toggle.
- **4.2.10** Choose side or random; initial turn according to rules.
- **4.2.11** Single game.
- **4.2.12** Standard/custom/untimed clocks.
- **4.2.13** No move history screen.
- **4.2.14** Prefer open-source engine proven to match Thai rules; otherwise implement.
- **4.2.15** No advanced training or analysis.

## 4.3 — Makruk (18)
- **4.3.1** Standard Thai chess rules.
- **4.3.2** Standard 8×8 setup.
- **4.3.3** 2D symbols only (Owner chose low resource use).
- **4.3.4** Wood, classic, modern board themes.
- **4.3.5** Legal moves toggle.
- **4.3.6** No board coordinates or square numbering.
- **4.3.7** Check notification and king highlight.
- **4.3.8** Automatic pawn promotion under Makruk rules; visually distinct.
- **4.3.9** Validate right to start counting and count according to Thai rules.
- **4.3.10** Display counting type, current count and limit.
- **4.3.11** Captured pieces by side.
- **4.3.12** Move/capture animation toggle.
- **4.3.13** Choose side or random; start according to rules.
- **4.3.14** Single game.
- **4.3.15** Standard/custom/untimed clock.
- **4.3.16** No move history screen.
- **4.3.17** Prefer verified Makruk-compatible open-source engine; otherwise implement.
- **4.3.18** No advanced training or analysis.

## 4.4 — International chess (19)
- **4.4.1** Standard chess only.
- **4.4.2** Standard 8×8 setup.
- **4.4.3** 2D Staunton-style pieces.
- **4.4.4** Wood, classic, modern themes.
- **4.4.5** Legal moves toggle.
- **4.4.6** A–H/1–8 coordinate display toggle.
- **4.4.7** Check notification and king highlight.
- **4.4.8** Choose queen, rook, bishop or knight on promotion.
- **4.4.9** Enforce standard draw rules including claim-based conditions.
- **4.4.10** Captured pieces by side.
- **4.4.11** Toggle material-advantage display (not AI evaluation).
- **4.4.12** Move/capture animation toggle.
- **4.4.13** Choose side or random.
- **4.4.14** Single game.
- **4.4.15** Standard/custom/untimed clock; no new increment per 5.2.
- **4.4.16** No move history screen.
- **4.4.17** No PGN/FEN import/export UI.
- **4.4.18** Stockfish or suitable open-source engine.
- **4.4.19** No advanced training/analysis.

## 4.5 — Poker (22)
- **4.5.1** Texas Hold'em only.
- **4.5.2** 2–6 seats.
- **4.5.3** AI, online humans, or mixed AI/humans.
- **4.5.4** Host adds/removes AI between hands before start.
- **4.5.5** No-Limit, virtual chips only.
- **4.5.6** Host chooses equal starting virtual stack.
- **4.5.7** Standard/custom small and big blinds.
- **4.5.8** No automatic blind increases.
- **4.5.9** Free virtual refill after hand, subject to room settings.
- **4.5.10** Continuous hands until host closes table.
- **4.5.11** Join/leave between hands without disrupting active hand.
- **4.5.12** Host selects action time or no clock.
- **4.5.13** Timeout: check if legal, else fold.
- **4.5.14** Toggle current hand rank display using authorized information only.
- **4.5.15** Standard Poker terms with Thai explanations in Thai mode.
- **4.5.16** Standard 2D card artwork.
- **4.5.17** Green, blue, red table themes.
- **4.5.18** Deal/reveal animation toggle.
- **4.5.19** End of hand: winner, rank and chips awarded.
- **4.5.20** No detailed hand-history screen.
- **4.5.21** Prefer suitable free open-source engine/algorithm.
- **4.5.22** No hints/advanced analysis.

## 4.6 — Thai Dummy (28)
- **4.6.1** Thai Dummy only.
- **4.6.2** 2–4 seats.
- **4.6.3** 52 cards, no jokers; 11/9/7 cards for 2/3/4 players respectively.
- **4.6.4** AI, online or mixed AI/humans.
- **4.6.5** Host adds/removes AI before next round.
- **4.6.6** Single round, target score or continuous play.
- **4.6.7** Join/leave between rounds without disrupting active round.
- **4.6.8** Host-set turn time or untimed.
- **4.6.9** Sort hand by rank/suit and drag reorder.
- **4.6.10** Enable only actions legal for current state.
- **4.6.11** Discards visible in order to authorized players.
- **4.6.12** Standard 2D cards; green/blue/red tables.
- **4.6.13** Deal/draw/take/discard animation toggle.
- **4.6.14** Round result and cumulative points; no detailed history UI.
- **4.6.15** Prefer suitable free open-source engine/algorithm.
- **4.6.16** No advanced training/analysis.
- **4.6.17** One Owner-confirmed Thai Dummy rule profile; finalized in D.1–D.30.
- **4.6.18** Speto 2♣ and Q♠, each 50.
- **4.6.19** Sets of 3–4 same rank, runs of 3+ same suit.
- **4.6.20** Ace high only, above K.
- **4.6.21** First meld from discard before ordinary laying off; see D.8.
- **4.6.22** Take from discard under Thai rules; see D.6–D.7.
- **4.6.23** Normal, dark and special knock; see D.10–D.12, D.17.
- **4.6.24** Head and speto-head scoring as approved in D.15.
- **4.6.25** Penalties for dark sleep, dummy discard, foolish discard etc.; D.19–D.25 define them.
- **4.6.26** Card values plus approved bonuses/penalties.
- **4.6.27** Stock exhaustion ends round following opportunity defined in D.13.
- **4.6.28** Show per-player positive points, losses, bonuses, penalties, net.

## 5 — In-game common features (19)
- **5.1** New board games untimed by default, optional clock.
- **5.2** No increment for new games; preserve any existing Go time controls.
- **5.3** Confirm resignation.
- **5.4** Draw offer only in supported games with consent; standard mandatory/claim adjudication still applies.
- **5.5** Casual online undo requires unanimous affected-player consent and legal applicability.
- **5.6** Pause also available in private rooms by unanimous consent; not Ranked.
- **5.7** Save offline unfinished game and retain online room state for defined grace/window.
- **5.8** Toggle move/card/alert sound.
- **5.9** Optional vibration on supported mobiles.
- **5.10** Click, tap and drag/drop as appropriate.
- **5.11** Appropriate board auto-orientation and manual rotate.
- **5.12** Fullscreen when supported.
- **5.13** Mobile portrait and landscape.
- **5.14** Current-turn highlight and optional audio/haptics.
- **5.15** Connection/connecting/disconnected/reconnected indication.
- **5.16** Confirm exit via game controls when unfinished.
- **5.17** Result, score, duration, rematch or game selection.
- **5.18** Persist per-game sound/theme/animation/display preferences.
- **5.19** Resource-saving mode disables nonessential effects.

## 6 — Rating, profiles and results (21)
- **6.1** Separate Rating per board game.
- **6.2** Elo.
- **6.3** New game initial Rating 1200; preserve existing Go rating system where present.
- **6.4** Casual and Ranked separate.
- **6.5** Members-only Ranked vs real humans under Ranked rules.
- **6.6** Poker and Dummy game-specific stats/points; no Elo initially.
- **6.7** Use game-specific card-game stats to inform matchmaking.
- **6.8** Summary-only match results; no new game replay/history of individual moves for display.
- **6.9** Separate board-game leaderboards.
- **6.10** Monthly and all-time.
- **6.11** Profile name, avatar, online status and per-game stats.
- **6.12** Preset avatar or Google profile image.
- **6.13** Wins, losses, draws, win rate, counts per game.
- **6.14** Separate AI and human statistics.
- **6.15** No achievements.
- **6.16** Local Guest stats; appropriate transfer upon registration; never promote unverified results to Ranked.
- **6.17** Poker chips end on table exit; next table starts with configured stack.
- **6.18** Dummy cumulative points within table only; retain summary stats.
- **6.19** Necessary name/Rating visible online; detailed info subject to privacy choices.
- **6.20** Account and personal-data deletion request.
- **6.21** Individual match summaries retained 90 days, then aggregate stats only.

## 7 — Technical and security (21)
- **7.1** Extend existing go-sensei repo.
- **7.2** Existing Cloudflare Worker shared across games.
- **7.3** Preserve existing Go link; add game selection.
- **7.4** Cloudflare D1 Free for membership and stats.
- **7.5** SQLite-backed Durable Objects + WebSockets.
- **7.6** Separate per-game engines, shared system.
- **7.7** Device-side AI when appropriate; trusted server-side online AI when privacy/security requires.
- **7.8** Reputable free-tier Google/email authentication, verified before use.
- **7.9** Lazy-load selected game only.
- **7.10** Per-game offline downloads after first opening, separately manageable.
- **7.11** Warn before free quota and restrict nonessential usage first.
- **7.12** Pause affected online services when exhausted; offline remains usable if cached.
- **7.13** Server validation plus abnormal behavior detection and player reports.
- **7.14** Basic Owner Admin page.
- **7.15** Owner-only administrator initially.
- **7.16** Back up before updates and at suitable times; test restore.
- **7.17** Minimal essential errors/events, limited retention.
- **7.18** Separate free test/development and Production.
- **7.19** Enable games individually after checks; disable unready features.
- **7.20** Roll back to last working version.
- **7.21** Licensed, no-cost libraries and assets.

## 8 — Development and acceptance (22)
- **8.1** Claude primary developer; ChatGPT advisor and independent reviewer.
- **8.2** Preserve all existing Go functions; change only what is needed for expansion.
- **8.3** Minimal shared platform, then one game at a time.
- **8.4** Othello → Thai checkers → Makruk → chess → Poker → Dummy.
- **8.5** Deliver each playable game individually.
- **8.6** Disable unready functions; allow preview/release only at applicable gate.
- **8.7** Claude makes implementation decisions within approved requirements.
- **8.8** Diagnose and resolve blockers before asking Owner; escalate only beyond authority.
- **8.9** Automated engine/rules tests for normal, edge and terminal states.
- **8.10** Online end-to-end room/create/join/play/end/disconnect/reconnect tests.
- **8.11** Browser automation before Owner review.
- **8.12** Chrome, Edge, mobile browsers and Safari as tools/device availability permits; distinguish real vs emulated.
- **8.13** Impacted regression plus critical existing paths.
- **8.14** Performance and free-quota testing within free limits.
- **8.15** Preview link for each actually playable game.
- **8.16** Owner approval for first Production release of each new game; routine approved updates autonomous after gates.
- **8.17** Report milestones, important decisions/blockers and end of phase.
- **8.18** Central requirements and status in GitHub.
- **8.19** Owner approval for scope change; technical implementation delegated.
- **8.20** Completion means genuine end-to-end game, correct rules, AI, online and UI to approved scope.
- **8.21** Continue next approved task autonomously after gate; do not imply release approval.
- **8.22** Free services only; no unilateral paid signup/upgrade.

## F — Final cross-cutting decisions (10)
- **F.1** Game selection homepage; preserve existing Go direct link.
- **F.2** Rating only for Ranked via central matchmaking; friend invitation rooms Casual.
- **F.3** Monthly leaderboard ranked by current Rating of members who played Ranked in that month.
- **F.4** Casual host-defined reconnect grace; Ranked 60 seconds.
- **F.5** Wait grace when host leaves/disconnects; transfer host to suitable remaining player if continuation possible.
- **F.6** Card-game shortage: complete/adjudicate current round, wait or add AI before next round.
- **F.7** Optimize online AI first; if still inadequate on free plan, temporarily disable online AI only and report incomplete delivery.
- **F.8** On account deletion erase personal data/profile and retain only genuinely nonidentifying summary if needed.
- **F.9** Automatic resource-saving according to detected device performance, with manual override.
- **F.10** Main docs in GitHub Markdown and short English prompt referencing them; Owner summary file.

## D — EinsUn Thai Dummy Rules v1.0 (30)
- **D.1** Adopt project-specific EinsUn Thai Dummy Rules v1.0, approved tables and these answers.
- **D.2** Random first dealer.
- **D.3** Counterclockwise play.
- **D.4** Knocker next dealer; if no knock, next seat after last stock drawer.
- **D.5** Dealer acts first and must draw from stock on opening turn.
- **D.6** Take selected discard and every newer discard.
- **D.7** Selected card must immediately form a legal meld, using at least one card originally in hand; other picked cards may participate.
- **D.8** Ordinary hand meld/layoff after first successful discard meld, including same turn; dark-knock exception.
- **D.9** Lay off to own or other player's sets; credit the depositor.
- **D.10** Knock must reserve exactly one face-down final card; no empty-hand knock without it.
- **D.11** Dark knock: never melded before knocking turn; at least one own legal meld.
- **D.12** Color knock: all knocker's melded and laid-off cards of one suit; face-down card excluded.
- **D.13** After last stock draw, next player may take discard ONLY to knock; otherwise end round.
- **D.14** No rearrangement of previously exposed groups; legal extension only.
- **D.15** Melded head replaces ordinary value with 50; speto head 100.
- **D.16** Face-down ordinary knock card 0; face-down speto +50.
- **D.17** Knock +50; normal ×1, dark ×2, color ×2, dark-color ×4.
- **D.18** Multiply positive points including bonus first, then separately subtract penalties.
- **D.19** Dark sleep: double hand loss only if never born and another player knocks.
- **D.20** Dummy discard: −50 automatically when discarded card could immediately extend an exposed group.
- **D.21** Head-support discard: −50 only if next player actually uses just-discarded card with head in a meld that turn.
- **D.22** Full-set discard: −50 automatically if new discard completes a legal set/run with visible prior discards.
- **D.23** Foolish discard: −50 if next player takes latest discard and uses it in a successful knock.
- **D.24** Others' speto layoff: group owner −50; depositor receives speto value 50.
- **D.25** At most one discard penalty per card/throw, priority foolish > head-support > full-set > dummy discard.
- **D.26** Knocker is round winner, score rankings separate; if no knock use highest net round score.
- **D.27** Target mode defaults 500, host configurable.
- **D.28** No-knock round ties are draws for highest score; tied leaders at target continue until unique leader.
- **D.29** Timed-out turn: basic legal action (e.g., draw and discard safely).
- **D.30** After disconnect grace, basic AI/legal automation until round finishes, then release seat to new human or AI.

## P0 — Decisions and start authorization, 26 December 2026
The owner accepted the P0 inspection and authorized development. These refine the decisions above; where they differ, these win.

- **P0.1** The game picker is the home page. Go comes first, unfinished Go games can be resumed from there, and Go's own home is `#/go`. Existing deep links and invitation links keep working.
- **P0.2** The app is named EinsUn Game Center. The site address, PWA identity, saved games, settings and installed AI files are kept, without a reinstall.
- **P0.3** Updates to Go and to games already released follow the existing autonomous release process. The first production release of each new game needs the owner's explicit approval. Unapproved games stay disabled in production.
- **P0.4** Accounts, friends, public matchmaking, statistics, leaderboards and Ranked are approved, to be built after the first Othello milestone. Guest play comes first and never requires registration.
- **P0.5** Stockfish and Fairy-Stockfish are approved, with full licence compliance (notices and corresponding source). Prefer suitable free, open-source engines to custom ones, and check that they follow the approved rules. The licence of the project itself does not change without the owner.
- **P0.6** This documentation is kept in the public repository. No credentials, tokens or personal data.
- **P0.7** Go baseline: commit `0d8dc57`, 135 unit tests and 84 browser tests. It is not re-verified as a whole; only what a change affects is tested again.
- **P0.8** Order of work: (1) shared foundation, (2) Othello, (3) accounts and online services, (4) Thai checkers, (5) Makruk, (6) chess, (7) poker, (8) Thai Dummy, (9) final integration. This moves the shared account services ahead of Thai checkers compared with 8.4 and DEVELOPMENT_PLAN.
- **P0.9** Free services only. The Go online service has priority: new games get their own Durable Object classes, conservative budgets and rate limits, and are reduced or paused first when shared limits come near.
- **P0.10** A merge into `main` counts as a production change. Test environments must not be able to touch production rooms or databases.

## P1 — One website and autonomous release, 26 December 2026
Two later instructions from the owner. They win over 8.15, 8.16, 8.21, P0.3 and every other line that asks for approval, a separate preview or acceptance per game.

- **P1.1** All games live on the existing site, https://sarawutekcrane.github.io/go-sensei/, with Go first. The owner is never asked to use a separate testing site. Existing links and invitation links keep working.
- **P1.2** Each new game is released to production as soon as it is finished and has passed its tests and the regression tests of what it touches. No approval per game is needed. The owner is told, and work moves on at once to the next game.
- **P1.3** The owner's testing, feedback and acceptance never block development.
- **P1.4** The owner tests at any time and sends one consolidated list after all games are delivered. Feedback is kept by game in `FEEDBACK.md`. No redesign rounds before that list arrives.
- **P1.5** These states are kept apart: development completed, ready for owner testing, awaiting consolidated feedback, feedback corrections completed, owner acceptance completed, approved for production release. With P1.2 the last one is standing approval once the tests pass.
- **P1.6** Unchanged: Go and released games keep working, saved games and the installed app are preserved, unfinished features stay disabled, rollback stays possible, a failure in one game should not reach another, free services only.
- **P1.7** Order: foundation, Othello, accounts and online services, Thai checkers, Makruk, chess, poker, Thai Dummy, remaining shared functions and integration.

## P2 — Owner feedback after the first test, 28 December 2026
The owner tested the released games and sent eleven improvements. They win over every earlier line that differs, among them 1.7 (for Go), 3.3, 3.4, 3.7, 3.12, 4.4 where it asks for coordinates, 7.4, 8.2 and P0.2 where they protect Go's teaching and its offline mode.

- **P2.1** Poker and Thai Dummy: the table uses the whole width, also in landscape. Cards are about 20% larger than before and stay inside the screen. Ranks and suits stay readable with the largest hand and a full table, with controlled overlap.
- **P2.2** Turning the phone during a match must not flicker, remount, lose anything or need an extra tap.
- **P2.3** All coaching is removed: hints, explanations and reviews. AI opponents, legal-move marks, compulsory captures and check notices stay.
- **P2.4** Go is simplified: no lessons, puzzles, coaching, offline mode or install screen. KataGo loads by itself when the player chooses AI, in the browser, with a visible progress. It never runs on the server. Saved games are kept. The six other games still work offline.
- **P2.5** Settings of the whole app (language, theme, looks, sound, vibration, animation, resource saver) are only on the settings page. A game has only choices about how it is played, with the same words, controls and order in every game. Earlier choices are carried over.
- **P2.6** No coordinates on the boards of Go, Othello, Thai checkers, Makruk and chess, and no setting for them. The board uses the space.
- **P2.7** Showing legal moves can be switched on and off in every game that has them. It acts at once and is remembered. Check and compulsory captures are announced in any case.
- **P2.8** Poker shows the result of a hand and waits. The next hand starts with a button, as in Thai Dummy; at an online table the host has it. Seats, computer players and chips are changed between hands.
- **P2.9** On a game's first screens a swipe from left to right leads to the page of all games. Never in a match, and not from the very edge, which belongs to the phone.
- **P2.10** A match fits the visible screen in both directions and the page does not scroll. Menus may scroll.
- **P2.11** The home page is a grid of seven icons with names, in the order Go, Othello, Thai checkers, Makruk, chess, poker, Thai Dummy, and a button for the settings. No descriptions.
- **P2.12** These are released without approval one by one. The real sign-in with Firebase starts only after they are live.

## P3 — Nickname only, membership on hold, 28 December 2026
Two instructions of the same day: the master prompt "Nickname Only 1.1", and the update after it that makes the change temporary. They win over 2.1 to 2.3, 2.6, 2.11, 6.1 to 6.21, F.2, F.3, F.8 where it speaks of members, P0.4 and P2.12.

- **P3.1** Everyone plays with a nickname of 1 to 8 visible characters: Thai or English letters and digits. Thai marks belong to the letter that carries them. Empty names, spaces, punctuation, symbols and emoji are refused, and a name is never cut. The app and the server check the same rule.
- **P3.2** The nickname stays on the device, is asked for once and can be changed before a new game. It is only shown: two people may have the same one, and a seat belongs to a secret that the device keeps.
- **P3.3** Accounts, sign-in, friends, profiles, player statistics, ratings, leaderboards, Ranked and matching by skill are **on hold, not removed**. Working code and database tables are kept for a possible return. While on hold they use no resources that matter and offer no way in.
- **P3.4** They come back only with the owner's explicit approval, which the owner will consider once all eight games work satisfactorily.
- **P3.5** No Firebase set-up, and no request for its values or for any credentials.
- **P3.6** Results, scores, chips on the table, saved games, Go's history and SGF files stay. Matching with anyone, open and private rooms, codes and links stay.
- **P3.7** Quality, stability and ease of use of the eight games come first. The eighth is Thai Pok Deng, by the owner's rules 1.1.
- **P3.8** Released without approval one by one, as in P1.2.

## PD — EinsUn Thai Pok Deng Rules v1.1, 28 December 2026 (64)
The eighth game (P3.7). These 64 decisions are added to the 269 of the baseline, which stay as they are. For Pok Deng they win over older general requirements. The letter is the option the owner chose. How the rules work together: [GAME_RULES.md](GAME_RULES.md), section 8.

- **PD.1** (A) One Thai Pok Deng rules profile.
- **PD.2** (C) 2–8 participants total, including exactly one dealer.
- **PD.3** (C) AI, online human, mixed human/AI play.
- **PD.4** (B) Host adds/removes AI seats before a round.
- **PD.5** (C) Choose or randomize the initial dealer.
- **PD.6** (C) Host selects fixed dealer or rotation before the table begins.
- **PD.7** (C) Host selects clockwise or counterclockwise dealing and play.
- **PD.8** (A) One 52-card deck, no jokers.
- **PD.9** (A) Shuffle a fresh full deck each round.
- **PD.10** (D) Single round, fixed round count, or continuous play until host closes.
- **PD.11** (A) Deal two cards individually to each seat, dealer last in each pass.
- **PD.12** (B) Exactly two initial cards, at most one additional card.
- **PD.13** (A) Dealer natural Pok: reveal and compare all initial hands immediately; no draws. *(Timing changed by P5.)*
- **PD.14** (A) A player with natural Pok cannot draw. *(Timing changed by P5.)*
- **PD.15** (A) Reveal a player's natural Pok immediately on completion of the initial deal. *(Timing changed by P5.)*
- **PD.16** (B) Non-Pok players freely choose draw or stay.
- **PD.17** (B) Sequential decisions in dealing order; dealer last. *(Timing changed by P5.)*
- **PD.18** (A) Non-Pok dealer freely chooses draw or stay.
- **PD.19** (A) After all non-dealer draw/stay decisions, dealer may selectively reveal other hands before deciding whether to draw. All comparisons use the dealer’s final hand; no early settlement (I1-A confirmed).
- **PD.20** (A) A=1; 2–9 face value; 10/J/Q/K=0; sum modulo 10.
- **PD.21** (A) Pok 8/9 only from the initial two cards.
- **PD.22** (C) In a three-card straight A may be low (A-2-3) or high (Q-K-A); K-A-2 is invalid.
- **PD.23** (B) Three J/Q/K cards (including repeated ranks) are เซียน/Sian unless a higher category applies.
- **PD.24** (A) Two cards of identical rank OR identical suit: ×2.
- **PD.25** (A) Natural Pok can be ×2 under PD.24.
- **PD.26** (A) Three same-suit cards: ×3 unless higher category applies.
- **PD.27** (A) Sian ×3.
- **PD.28** (A) Straight of mixed suits ×3.
- **PD.29** (B) Straight flush ×5.
- **PD.30** (B) Three of a kind ×5.
- **PD.31** (A) Use highest applicable hand category and its multiplier once; no stacking.
- **PD.32** (A) Each non-dealer compares only against the dealer.
- **PD.33** (A) Pok 9 > Pok 8 > three of a kind > straight flush > straight > Sian > ordinary 9–0.
- **PD.34** (A) Ordinary hands compare by points; deng is a settlement multiplier, not a strength tiebreaker.
- **PD.35** (A) Identical natural Pok category ties regardless of deng.
- **PD.36** (A) Ordinary equal-point hands tie regardless of deng.
- **PD.37** (A) Trips compare by rank, A high, then K down to 2.
- **PD.38** (A) Same straight category compares highest card; same high rank ties.
- **PD.39** (A) Sian versus Sian ties.
- **PD.40** (A) No suit ranking.
- **PD.41** (B) Default 1,000 simulated chips per seat; host can set equal starting stacks.
- **PD.42** (C) Host chooses uniform per-round amount or individual amounts within table limits.
- **PD.43** (A) Confirm amounts before cards are dealt; no changes after seeing cards.
- **PD.44** (A) Transfer the confirmed amount multiplied by the winner's deng; ties transfer zero.
- **PD.45** (A) Pre-deal solvency limits cover maximum liability for each seat, including dealer's aggregate exposure; no negative balances.
- **PD.46** (C) Host chooses whether free simulated refills are allowed between rounds.
- **PD.47** (A) Chips expire on departure; new table starts at its own settings.
- **PD.48** (A) Table overall result is net chip gain, excluding free refills.
- **PD.49** (B) Host manually starts next round after result review.
- **PD.50** (B) Join/leave only between rounds without disrupting an active round.
- **PD.51** (B) Preset/custom/no decision timer.
- **PD.52** (A) On timeout, automatically stay when legal.
- **PD.53** (A) Host-defined reconnect window, then AI or basic legal actions until round ends.
- **PD.54** (A) Disconnected/departing dealer is replaced by AI until round ends; select dealer for next round under table rules.
- **PD.55** (A) Own private cards only during play; reveal all hands at round end, subject to PD.15/19 exceptions and dealer natural Pok. *(Timing changed by P5.)*
- **PD.56** (B) Five AI levels, configurable per seat.
- **PD.57** (A) Suitable free/open-source algorithm or custom engine; lawful license. Bots see only data their seat may access.
- **PD.58** (B) Fixed action button positions, enable only legal actions.
- **PD.59** (A) Display own points, hand category and multiplier automatically.
- **PD.60** (A) Shared 2D cards and green/blue/red table themes.
- **PD.61** (A) Round result shows all hands, points, hand types, multipliers, outcomes and chip changes.
- **PD.62** (C) No persistent game history or player statistics.
- **PD.63** (C) No Elo, ranking or statistics system for Pok Deng.
- **PD.64** (A) No coaching, interactive training or exercises; focus on gameplay.

Approved with them:
- Play chips are strictly simulated. They cannot be bought, redeemed or carried away from the table.
- Release without approval one by one, as in P1.2.

House choices where the rules leave room (not owner decisions; they can be changed):
- The dealer is one of the seats, and may be a person or a computer player.
- Amounts are confirmed one after the other in the order of play, so the dealer's chips can never be promised twice. While someone chooses, the minimum is kept back for everyone still to come.
- A dealer who cannot cover five times the minimum for every other player is passed over, and the next one who can takes the place.
- A match has at most 100 rounds, or goes on until the host closes the table.
- When amounts are individual, the most is five times the least unless the host sets another.
- A person who stays away longer than the host allows is played by a computer player of level 3 until the round ends (PD.53 allows either).
- Equal net gain means a shared place (I2 of the rules).

## P4 — Board games in landscape, 28 December 2026
The owner's feedback on Go, Othello, Thai checkers, Makruk and chess. It wins over earlier lines that put the board at the side; P2.6 and P2.10 stay.

- **P4.1** On its side, a match has three columns: the player's own panel on the left (player, state of the game, time, way back), the board in the middle, and on the right the opponent and the controls of the game.
- **P4.2** The board is in the middle of the usable screen in both directions, with equal space above and below, as large as possible, square, with all four edges in sight, clear of notches and browser bars.
- **P4.3** Information and controls are spread over both sides. What is needed to play is reachable without scrolling the page. Only what matters for this game and mode is shown; menus and compact panels help where space is short.
- **P4.4** All five games look the same in this and share one layout component. Upright, the layout stays as it was.
- **P4.5** Turning the phone does not flicker, does not cost a touch and disturbs no game, clock, AI or online connection.
- **P4.6** Tested on phones in both directions, on tablets and on desktop sizes, and released at once as in P1.2.

How it is done (house choice): with two people on one device, Black in Go and Othello and White in the other games, the side that starts, is on the left.

## P5 — Thai Pok Deng: cards are turned up by hand, 28 December 2026
A rule update by the owner (rules v1.2). It changes when cards are shown under PD.13, PD.14, PD.15, PD.17 and PD.55. Hand ranks, points, deng, settlement, the choice of dealer and PD.19 stay.

- **P5.1** All dealt cards lie face down at first. People turn up their own cards one by one by tapping, in the order they like. A drawn third card starts face down as well and is turned up by its owner.
- **P5.2** Computer players turn up theirs by themselves, at the chosen AI speed.
- **P5.3** Turning up an own card shows it to its owner only, unless the rules let others see it.
- **P5.4** After the deal the table waits until everyone in the round, the dealer included, has turned up both cards. Before that there is no draw, no Pok shown, no settlement and no result, also when the dealer has a Pok.
- **P5.5** Then the rules go on as before: a dealer's Pok leads straight to the showdown without draws, otherwise draw or stay in turn.
- **P5.6** The server keeps who has turned up what. Everyone sees who is still turning up cards, never which cards. A sign says whom the table waits for.
- **P5.7** The time limit and the rules for coming back apply, so nobody can hold up the table for good. Turning the phone or coming back keeps what is open.

House choices (not owner decisions):
- An own card is not sent to its owner's device before it is turned up.
- Everyone's time for the first two cards runs together from the deal. When it is over, the cards are turned up for the player. This is not counted among the three missed turns after which a player leaves the table.
- At a table without a time limit someone who is present but does nothing is waited for, as for any other action.

## PRE-BG — Two corrections before Bingo, 28 December 2026
- **PRE-BG.1** The host of a Thai Pok Deng table (offline: the player) can name another seated player or computer player as the dealer at any time, without a new table. During a round the choice waits for the next one; the running round is settled with its own dealer. The choice comes before the fixed or changing dealer that the table is set to, which then goes on from the named dealer. The dealer must be able to pay (PD rules unchanged). When the named dealer has left or cannot pay, the host is told and must choose again before the next deal; nobody is put in their place in silence.
- **PRE-BG.2** All games show the nickname of the person at the device instead of "คุณ" / "You": at the seats, in turns, notices and results. Instructions in general words stay. AI players keep their own names, two people at one device the names of their sides. A name never decides who someone is.

House choices (not owner decisions):
- Two people with the same nickname at one table or board get a number after it, the same on every device.
- A room keeps the name its player had on joining; a changed nickname is for later rooms.

## BG — EinsUn Bingo Rules v1.0, 28 December 2026 (50)
The ninth game, approved by the owner. The full rules are in [GAME_RULES.md](GAME_RULES.md), section 9.

| ID | Final selection | Approved requirement |
|---|---|---|
| BG.1 | A | 75-ball Bingo only, 5×5 card; no 90/80/30-ball variant in this release. |
| BG.2 | B | 2–8 competitors in competitive rooms; solo mode under BG.3 is the explicit exception. |
| BG.3 | C | Solo, against AI, online human multiplayer, and mixed human/AI play. |
| BG.4 | B | Private and public rooms with invitation codes and links. |
| BG.5 | B | Host can add/remove AI before the round begins. |
| BG.6 | D | Single round, fixed round count, or continuous play until host closes room. |
| BG.7 | B | Host manually starts the next round. |
| BG.8 | B | 1–4 cards per participant. |
| BG.9 | A | Every participant has the same number of cards set by the room. |
| BG.10 | C | Host can enable or disable the center FREE square before round start. |
| BG.11 | A | B: 1–15; I: 16–30; N: 31–45; G: 46–60; O: 61–75. |
| BG.12 | A | System randomly generates cards. |
| BG.13 | B | Cards can be changed only before a round begins. |
| BG.14 | A | No identical complete card layouts in the current round; individual numbers may appear on multiple cards as usual. |
| BG.15 | C | Before the next round, retain existing cards or generate new ones. |
| BG.16 | C + amendment | Automatic or manual draws. During play the host may delegate the right to control draws to any eligible player, at any turn, without transferring room ownership. |
| BG.17 | B | Automatic presets: slow 8s, normal 5s, fast 3s; custom interval supported. |
| BG.18 | A | Draw without replacement: no repeated ball within a round. |
| BG.19 | B | Show lettered ball B/I/N/G/O plus its number. |
| BG.20 | B | Thai/English spoken number calls matching game language; toggle on/off. |
| BG.21 | C | Show latest draw, recent five draws and access to full draw list for the current round. |
| BG.22 | B + amendment | Three draw-animation levels: off, short, full; shared display preferences where appropriate. |
| BG.23 | B | Private-room pause requires unanimous assent of participating human players; solo pause immediately; no private-room pause entitlement in public multiplayer. |
| BG.24 | B | Six winning pattern types: one line, two lines, four corners, X, plus (+), full card. |
| BG.25 | A | One line uses any of five rows, five columns or two main diagonals. Two lines must be two distinct lines on the same card. |
| BG.26 | C | Host selects or randomly chooses the winning pattern(s) before the round begins. Announce the target(s) before draw one; no mid-round changes. |
| BG.27 | C | Show target pattern explanation/diagram before the round, not continuously during active gameplay. |
| BG.28 | C + amendment | Manual or automatic marking; host sets one common mode for the entire room before round start. |
| BG.29 | B | Manual marks may be placed on numbers not yet drawn; authoritative validation when BINGO is claimed excludes uncalled numbers. |
| BG.30 | A | Players may undo their own manual marks except the active FREE square. |
| BG.31 | A | Optional count of missing valid squares to satisfy the configured objective. Toggle on/off. |
| BG.32 | C | Host selects one common manual-claim or automatic-claim mode before round start. |
| BG.33 | B | Incorrect BINGO claim: warning and 2-second claim-button lock. No elimination. |
| BG.34 | A | Joint winners allowed, with equal opportunity to confirm in manual mode within the same closing draw window. See BG.46–47. |
| BG.35 | A | End when valid winner(s) are finalized, or after all balls and final claim window. In staged mode applies to each stage; whole round ends after last selected stage or exhaustion handling. |
| BG.36 | A | One standard AI level; no artificial luck or difficulty manipulation. |
| BG.37 | A | AI has the same card count and rules as human players; access only its own cards and already-drawn numbers. |
| BG.38 | A | New participant waits until next round. |
| BG.39 | A | Host-defined reconnect wait; preserve cards/marks and resync draws; after expiry participant is out of current round. |
| BG.40 | A | If host reconnect window expires, transfer ownership to a suitable eligible remaining player while preserving round state. |
| BG.41 | A | Responsive card grid and tap-to-expand as necessary. |
| BG.42 | B | Classic, modern, colorful card themes; common light/dark settings. |
| BG.43 | A | Round summary: winners, winning card(s), completed target, final ball; show room-session-only number of rounds won. |
| BG.44 | C | 90-ball rules not defined and not implemented at this time. |
| BG.45 | A | Play only to find winner(s): no chips, real money, redeemable prizes or persistent statistics. |
| BG.46 | D | Host-configurable equal confirmation window; default 5 seconds. |
| BG.47 | A | A player who previously completed a valid pattern but did not claim may claim until the round closes and can share victory by confirming within the window. In staged play this applies to the active stage until closure. |
| BG.48 | B | Host may select multiple winning pattern types for a round. |
| BG.49 | D | Host can choose any of three modes: ANY selected pattern, ALL selected pattern types on one card, or sequential STAGES. |
| BG.50 | A | A winner in an earlier stage remains eligible to win later stages of the same round. |

House choices (not owner decisions):
- A round has two steps for the host: showing the cards with the patterns of the round, and starting the balls. Between the two, everyone may change single cards or all of them. Cards stay for the next round unless their owner changes them or the number of cards or the free square changes.
- The time between balls can be 2 to 60 seconds, the time to confirm 3 to 30 seconds. The first ball comes 2 seconds after the start. The time to confirm ends early only when nobody is left who could confirm.
- Computer players mark and call 1.5 seconds after a ball, all alike.
- Patterns drawn by lot are drawn anew each round; the host sets how many.
- Marks on numbers that are not out are shown as marks but never count, and do not spoil a complete pattern.
- After a pause any player may go on. Only the draw phase can be paused, so a pause never lengthens the time to confirm.
- Winning several stages of a round counts as one round won. The count belongs to the table and ends with it.
- When someone calls bingo in the last chance after ball 75, the others get the full time to confirm again.

## P6 — Name and link previews, 28 December 2026
- **P6.1** The whole website is called EinsUn Game Center. In Thai it is described as "รวมเกมกระดาน เกมไพ่ และบิงโก เล่นฟรีกับ AI หรือเพื่อนออนไลน์ รองรับมือถือและคอมพิวเตอร์", in English as "Play board games, card games, and Bingo for free against AI or friends online, on mobile and desktop."
- **P6.2** Page, Open Graph, Twitter/X and app descriptions say so, with an original picture of the games. An invitation to a room names its game and has the room's link.
- **P6.3** The address, invitation links, the installed app's identity and saved data stay. The game of Go keeps its own identity.

House choices (not owner decisions):
- Link previews are in Thai, because one address can carry only one; the English text is used in the app and in invitations in English.
- The preview picture is the same for every room. The part of a link after "#" never reaches the service that makes the preview, so the game is named in the text of the invitation.

## P7 — Bingo's announcements, 28 December 2026
- **P7.1** BG.20 must work without a voice on the device: recordings of all 75 numbers in Thai and English belong to the site. They follow the language of the app, and work with manual and automatic drawing, alone, online and without internet.
- **P7.2** No number is left out, doubled, overlapping or late, and none is repeated after turning the device or connecting again.
- **P7.3** Bingo's sound settings have a button to try an announcement.
- **P7.4** Only free, suitably licensed recordings; no paid speech service.

House choices (not owner decisions):
- A number that comes while the one before is still being said replaces it. After a gap in the connection only the newest number is said. One that cannot start within two seconds is left out.
- While announcements are on, an iPhone is asked to play them although its ringer is off, which stops music of other apps. With announcements off, that music goes on.

## P8 — Winning, 28 December 2026
- **P8.1** Every game shows an effect and plays a sound when it is won.

House choices (not owner decisions):
- Against the computer and online only the player who won sees it. Where two people share a device, it names the side that won. A draw or a loss keeps its plain sound.
- At card tables it comes after every hand or round that was won: in poker and Pok Deng when it brought chips. In Bingo it waits until the last number has been spoken.
- It follows the settings "sound" and "animation", takes no touches, lasts under three seconds and is not repeated after a reload.
