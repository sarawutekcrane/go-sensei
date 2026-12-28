# Game Rules Specification
> **Updated 28 December 2026 (P2 in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** coaching, lessons, puzzles, Go's offline mode and board coordinates are removed; app-wide settings are only on the settings page; the next hand at a card table is started by hand. P2 wins wherever this file says otherwise.
>
> **Updated 28 December 2026 (P3 in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** people play with a nickname of 1 to 8 characters. Accounts, friends, statistics, ratings, leaderboards, Ranked and matching by skill are on hold, with their code kept, until the owner approves their return. Requirements and tests about them do not apply meanwhile.

**v1.0 | 26 December 2026 | Companion to REQUIREMENTS and OWNER_DECISIONS.**
Engine contracts are not substitutes for a verified rule source. Use rule-version identifiers; no selectable house variants except approved room settings. Online server and clients must share deterministic legal-action semantics. Test fixtures must certify the chosen engines match the chosen rules; no reconstruction of proprietary assets or exact UI.

## 1 Existing Go
Do not redefine Go's existing rule profile, board sizes, clocks, scoring, handicap, AI, history, training, room joining or any other current behavior. Inventory actual existing features and rule versions, preserve links/state and regression evidence. Add shared integrations incrementally using compatibility adapters. Existing Go quality and production state are unverified in this package. Preserve existing rating and training if present. A change that breaks a Go contract needs explicit Owner approval before implementation.

## 2 Othello / Reversi (4.1.1–4.1.12)
Original game UI; use a generic rules implementation, not proprietary visual assets. Standard 8×8 initial four central discs in alternating colors, black first under standard rules; choose player side independently of who starts. Place only on empty square enclosing at least one contiguous opposing disc bounded by own disc in any straight/diagonal direction, flip all bracketed lines simultaneously. Cannot pass if legal move; auto-pass with notice if none; terminate when both colors cannot place, including full board. Count actual discs on board; greater count wins, tie draw (verify standard terminal scoring source before code; no tournament variant scoring). Show counts, last placement and legal position count, optional overlays, flip animation. Single game, fixed/untimed clocks; adjudicate configured clock expiry consistently. Draw offer only if supported by selected rule policy. Tests: opening 4 legal moves; simultaneous multi-direction capture; illegal empty line; one no-move pass; full board and consecutive-no-move finish; unequal/equal disc counts; undo restores turn/pass state in eligible mode.

## 3 Thai checkers (4.2.1–4.2.15)
Thai only; confirm a cited Thai rule source/edition before coding, not English/International default. Verify standard board (anticipated 8×8, 8 men each; not a substitute for authority), orientation and initial rows, first mover, men movement and allowed capture directions, compulsory captures, choice constraints (e.g. if maximum path is required), king movement/capture range, landing square behind captured piece, removal timing, multiple captures and promotion during/after sequence, terminal/no-move/draw counts. Explicitly document exact transitions; do NOT mix variants. Preserve single turn through a mandatory multi-capture and allow only legal continuation; prevent intermediate move mutations from producing wrong promotion or double capture. Show optional legal paths and distinct kings. Single game, standard/custom/untimed. No numbering or replay. Fixtures cover every capture and promotion edge, terminal/no-move and draw; if standard sources conflict on rule affecting gameplay, ask Owner once with concrete alternatives.

## 4 Makruk (4.3.1–4.3.18)
Standard Thai Makruk, 8×8, original 2D pieces representing Khun, Met, Khon, Ma, Ruea, Bia and promoted Bia. Verify authoritative setup/orientation and exact movement, initial pawn advancement and promotion boundary, no borrowed chess castling/en passant unless actual source supports; enforce king safety and check/checkmate/stalemate, eligible draws. Show captured by side and king-in-check highlight. Counting rights and control are critical: identify source edition, board-counting vs piece-counting triggers, claimant, initiation/stopping and resets, max value by material, current count/starting count, move order, promoted pawns, simultaneous eligibility, draw/last-move and checkmate priority, UI type/current/limit. Implement as explicit state machine, server authoritative, restore on reconnect and eligible undo. Do not invent numerical thresholds or use Western chess draw engine as substitute. Ask Owner if published Thai interpretations conflict. Fixtures: each initial move, promoted pawn, self-check rejection, both counting modes and edge transitions/expiry/reset/mate. No coordinates, replay or advanced training.

## 5 Standard international chess (4.4.1–4.4.19)
8×8 standard starting layout, White first, no variants. Verify chosen published FIDE Laws of Chess edition and engine/library license prior to coding. Rules include check/self-check, castling eligibility (rights, occupancy, through/in/out of check), en passant only immediately eligible with king-safety check, promotion to Q/R/B/N, checkmate, stalemate, dead position, claim-based repetition and move-count draw, mandatory automatic draw conditions under chosen rules, game conclusion/time adjudication including inability to mate where applicable. Draw agreement supported when legal. Standard/custom/no clock, no increment for new games. Show captured pieces, optional coordinate, legal move, material difference display derived from piece values (not AI evaluation). Prefer Stockfish or compatible free/open-source strength engine with browser Web Worker/WASM, rules engine may be separate; verify license distribution obligations, supported build variants, deferred loading. No PGN/FEN import/export UI or visible move history; internal state (including repetition and castling rights) still required. Tests: castling both sides and attacked transit, en passant timing/pins, four promotions, check/mate/stalemate, repetition/claims and automatic draws, state restoration, time expiry. AI never overrides legality.

## 6 No-Limit Texas Hold'em (4.5.1–4.5.22)
**Virtual points only; no real money, paid chips, cash-out, transfers, tournament or external settlement.** One standard 52-card deck, 2–6 players each with two private cards, five community cards when hand runs to showdown, best five of seven using any 0–2 own cards. Server secure shuffle; no arbitrary seeded random in live play. Explicit phases: between hands → dealer/blinds → preflop → flop (3) → turn (1) → river (1) → showdown/early fold win → settle once → next hand. Show active seat, legal actions, stack, contribution, pot(s), board; hand rank toggle uses visible cards only (before flop do not mislabel an impossible 5-card rank). Display only authorized player's own hole cards before showdown, and only cards revealed by rules at settlement; never other private state/deck to client, bots, logs or invite/read APIs. AI labeled, with own hand and public state only.

### Poker rule profile to verify/lock before engine
Confirm authoritative standard no-limit rule reference; design as rule-coded test fixtures:
- Dealer button rotates occupied eligible seats; heads-up distinct button/small-blind order; valid turn order before/after flop. Require at least two seated eligible positive-stack players; host sets equal start, blinds (positive integral points, valid SB/BB relation); no automatic blind escalation.
- Actions: fold, check only with no amount owed, call amount due up to stack, bet/raise within legal no-limit bounds, all-in when applicable. Explicit current bet, total round and hand contributions, last full raise size, action-reopening behavior for partial all-in; legal min/max controls; no negative stacks or rounding drift. Test short all-ins, multiple short raises/reopening, blind all-ins, players with different chips, uncalled excess return.
- Pot computation from total committed amounts: main and side pots independently, folded players' contributed chips remain but are not eligible, distribute each only among eligible best-ranked ties; deterministic odd-chip rule per chosen source (document exact seat order), ensure conservation and no duplicate award; run out board when no further legal action; early single survivor gets eligible pot without leaking folded hands.
- Hand ranking: high card, pair, two pair, trips, straight (including wheel), flush, full house, quads, straight flush; identical comparison tie; suit does not rank cards in ordinary showdown. Validate category, kickers, board-only and splits.
- Timeout: after grace/clock as applicable check if available else fold. Seat changes/refills after settlement only, host controls settings at boundaries; players entering use configured start and cannot inject into active pot. On disconnect use established timeout, then leave seat at safe boundary. When host closes, finish/adjudicate hand first; transfer host if applicable. No global chip balance or carryover. API outputs authoritative summary winner(s), rank and chips each received.
- Validate exact show/muck behavior, walk, heads-up transitions, under-raise rule, odd chip, uncalled overbet, seat/blind placement and no-clock disconnect handling against selected source and document before enabling Poker. These are delegated technical rule selections only where standard is unambiguous; ask Owner if material alternatives conflict. No need for hand-history UI; retain enough state/result IDs for atomic settlement/reconnect.

## 7 EinsUn Thai Dummy Rules v1.0 — Owner confirmed
Decisions 4.6.1–4.6.28 and D.1–D.30 are controlling; this is a project-specific profile (not a claim of universal Thai convention). References are context only; Owner decisions override external variants. Play points have no monetary value, no buy/sell. 2–4 seats; explicit human/bot; one 52-card deck, no jokers. Card IDs unique. Deal 11 each for 2, 9 for 3, 7 for 4; remaining stock after revealing first face-up head: 29/24/23 respectively. Shuffling secure on server; select random dealer first, seat traversal counterclockwise. Next hand dealer knocker or seat after final stock drawer if no knock; only eligible occupied seats at next hand (see boundary interpretations). Dealer first must draw from stock. No changes to seats/settings while hand active.

### 7.1 Card values and valid groups
| Card | Value |
|---|---:|
| 2–9 except 2♣ | 5 |
| 10/J/Q/K except Q♠ | 10 |
| A | 15 |
| 2♣ and Q♠ | 50 |
| Head card credited through valid meld (ordinary) | 50 replacing, not added to base |
| Head card credited through valid meld (speto) | 100 replacing, not added to base |
| Face-down knock card ordinary | 0 |
| Face-down knock card speto | 50 |

Sets same rank, distinct cards, 3 or 4; runs same suit consecutive, at least 3, rank order 2…K,A, no A-low or wrapping. Immutable exposed groups except legal additions (sets max 4, runs exactly extend ends); group owner remains creator, every added card credited to its contributor. No duplicates or splitting/recombining exposed groups. Ordinary own-card meld creates a new group; ordinary layoff extends own or other group. Must preserve at least one card to discard/knock.

### 7.2 Turn state machine
Round states: SETUP → DEAL → TURN_START → ACQUIRE → MELD_OR_LAYOFF → DISCARD or KNOCK → NEXT_TURN / FINAL_KNOCK_OPPORTUNITY → SETTLE → BETWEEN_ROUNDS / TABLE_END.

1. Dealer opening action draw top stock card only. On subsequent turns choose either draw exactly one top stock card OR take any legally selectable discard.
2. Discard pile ordered oldest to newest, initial head tagged. Taking target at index i acquires target and all cards at indices i..last; preserve older prefix. Transaction must include immediate valid own meld containing target and >=1 original-hand card; can also use newer cards from same acquired suffix. Reject action atomically if invalid. No peek/preview of hidden stock before choosing. Original-hand membership captured pre-acquire and validated.
3. Mark player born only after successful discard meld. Then permit own groups and extensions including same turn. Before born no ordinary hand meld/layoff. Dark knock exception validates complete legal terminal transaction with at least one own group; do not allow partial open unrelated moves before successful dark knock.
4. Meld and layoff from hand only, validated, one player at a time, no reordering of old groups. Credit scores to contributors. Every turn must end with one ordinary face-up discard OR a legal knock. Keep a reserve card; no empty hand without knock. Illegal action rejects without changing cards, state, score, or timer authority.
5. Knock: all cards remaining except exactly one assigned to legal new groups or legal extensions; final card face-down, no mandatory relation to other groups required by D.10. Terminal transaction atomic; classify based on pre-turn born status and all cards ever personally credited (excluding face-down for color). Dark requires no birth before this turn AND at least one own valid group. Color requires all personally melded/laid-off cards in round share one suit. If both, dark-color. Close hand immediately; no subsequent command mutates result.
6. Stock exhaustion: after the last stock draw and any legal moves and ordinary discard, next seat only can take a legal discard suffix and complete a knock in one validated transaction. If impossible/declined/timeout, settle without knock. No other turn/draw, no reshuffle. If last drawer knocks, terminate normally without final opportunity. No partial invalid pickup in final opportunity.

### 7.3 Score and penalty calculation
Use integral points; separate card ownership from group ownership. Store full per-round ledger by card IDs and event IDs, not a mutable score only. For player p:
- P = sum values of their own exposed cards (including owned layoffs, head value override once) + valid face-down speto value if they knock.
- B = 50 if knocker else 0.
- M = 1 when ordinary/no knock, 2 for dark or color, 4 for both.
- H = sum base value of remaining hand (do not count exposed or face-down card). H multiplier = 2 ONLY if never born and someone else knocked, else 1.
- E = sum valid event penalties at 50 each per rule below.
- Net = (P + B) * M − H * hand multiplier − E.
Non-knocker M=1 and B=0. No multiplication of penalties; never subtract a deposited card from hand again. Do not add normal head base to its override. Speto override not counted twice. Score can be negative; no minimum clamp. Show positive card values, head/speto adjustment, bonus, multiplier, raw hand loss/multiplier, individual penalty breakdown, net and cumulative separately. Exactly-once settlement atomic with version and round ID; clients may not report scores or apply duplicated events.

| Penalty event | Trigger | Who pays points | Priority |
|---|---|---|---|
| D.20 dummy discard | Just-discarded card could immediately extend an already exposed group visible at instant of discard | Discarder −50 | 4 |
| D.22 full-set discard | New discard forms a legal group with visible prior discards (subset must include newest; valid set/run) | Discarder −50 | 3 |
| D.21 head-support | Immediate next player actually includes just-discarded card and head in successful same-turn meld | Discarder −50 | 2 |
| D.23 foolish discard | Immediate next player takes latest discard and uses it in successful knock | Discarder −50 | 1 |
| D.24 speto deposited | Another player legally lays off 2♣/Q♠ to existing group | Group owner −50; depositor receives 50 | Separate |
| D.19 dark sleep | No prior birth and other player knocks | Double hand loss only | Separate |

Priority 1 wins. One discard event may have provisional public penalty at discard time and be upgraded when next turn completes; net charge remains ONE −50, change classification not amount. Close event after immediate next turn or round ends. Distinct discarded cards/events independently penalized; no multiple per single event. D.24 self-extension no penalty. Never use secret cards for public automatic discard detection; no speculative penalty for private potential. No reward transfer beyond specified points; these are score penalties, not payments.

### 7.4 Round/match/seat behavior
Knocker displayed as winner regardless of net rank; list net scores separately. Without knock, highest net wins (ties draw for tied highest). Single-round mode ends after settlement. Target mode cumulative default 500 configurable positive points; after each settlement if highest cumulative ≥ target and unique leader, match ends; if top tied continue until unique leader reaching target. Continuous mode remains until host closes after hand. Score stays within table, no account wallet; results summaries only. Entry/exit at safe round boundary; after disconnect wait host grace; if expired substitute basic legal play/bot through current round, label distinctly and release seat afterward. Timeout basic legal action; if still in acquire phase draw if legal then discard a legal card; if already acquired do not draw twice; final opportunity knock only or decline. Do not use other players' secrets, don't use timeouts to auto-nock except an explicit legal policy below. If fewer than two eligible seats at boundary wait/host adds AI. Host grace and transfer per F.5. Restore reconnect with scoped projection, exact turn state and ledger; bot and returning human must not both act. Persist table score by participant identity, not newly assigned seat number; new participants start fresh, no other player's point inheritance. Exact outcome/stat attribution for replacement after grace and continuity in target mode requires documentation before public release.

### 7.5 Consistency audit and focused interpretation checkpoints
**No unresolved arithmetic contradiction** among D.15–D.19 and D.25 after defining base/override/multiplier/deduplication. D.7 explicitly permits original-hand + picked-suffix mixed meld, which makes D.21 possible. D.8 and D.11 combine using atomic dark-knock and prior-turn birth status. D.13 clarifies broad 4.6.27. D.26 resolves apparent conflict of highest score vs knocker by showing both outcomes. D.28 gives target tie continuation. D.19 excludes no-knock stock exhaustion from double loss. D.30 reconciles F.5/F.6 and 4.6.7.

The following are proposed narrow operational interpretations, NOT separately approved Owner rules. Confirm affected rule behavior with Owner before engine implementation if material ambiguity remains (present exact alternatives/fixtures, combine into a single confirmation; do not block other games):
| ID | Interpretation proposed | Why |
|---|---|---|
| DR-I1 D.7/D.8 | Target meld and acquisition are atomic; at least one card held pre-acquire; other acquired cards may join; must reserve final discard | Ensures the authorized pickup cannot be used to inspect/revert, and no zero-card illegal state |
| DR-I2 D.23 | Latest discard is 'used' when credited into a meld/layoff in the successful next-turn knock, not simply collected and re-discarded/face-down. If Owner intends any inclusion including face-down, select explicitly. D.23 selected target itself must be melded by D.7. | Avoid ambiguous suffix pickup penalty |
| DR-I3 D.22 | Any valid set/run of ≥3 visible prior/new discards containing newest (need at least two prior cards; nonadjacent pile indices allowed); do not require private hand or actual pickup | Defines public full-set detection; confirm contiguous-pile alternative if material |
| DR-I4 D.24/D.15 | Only another player's layoff to exposed group triggers owner penalty; normal speto receives 50; head substitution 100 only if scored as melded head, not added again | Prevents double-count and self-penalty |
| DR-I5 D.4 | If intended dealer departed at round boundary, advance counterclockwise to next eligible occupied seat | Seat changes must not block game |
| DR-I6 D.28/F.6 | Match participant scores follow identity, new joiner starts 0; leaving doesn't transfer score; prevent empty/disconnected identity from indefinitely blocking target finish; define active winner eligibility and late-join policy explicitly | Target mode entry/exit not fully specified |
| DR-I7 D.29/D.30 | Basic timeout handler uses own authorized state, no hidden insight; deterministic valid discard, no auto strategic knock unless legal policy chosen; final opportunity may decline. After grace transfer current round control to explicitly labeled bot/basic play, no immediate undo on return; next-round seat restored only if admitted. | Avoid forced illegal actions/races and clarify score attribution |

### 7.6 Minimum reproducible test fixtures (score arithmetic independent of actual deck setup; full game fixtures must use legal cards/no duplicates)
| Case | Expected |
|---|---|
| Deal 2/3/4 | Hands 11/9/7; stock 29/24/23 and head 1; exactly 52 distinct cards |
| Take suffix [3♦ head, 7♣, Q♥, 5♠, 9♦], target Q♥, own Q♦/Q♣ | Take Q♥/5♠/9♦, immediate Q triple; older prefix stays; score 30 |
| Target meld using one original hand + two acquired cards | Allowed only if legal, includes selected target, leaves reserve card; reject otherwise with no mutation |
| Invalid A♦-2♦-3♦ or mixed suit run; same-rank 5-card set | Reject |
| Never born ordinary layoff, no dark knock transaction | Reject |
| Last stock drawn then next cannot knock | Exactly one final opportunity then no-knock settlement |
| Ordinary head 3♠ with 3♥ and 3♦ | 50+5+5=60, not 65 |
| Head speto Q♠ plus Q♥/Q♦ | 100+10+10=120 |
| P=80, ordinary knock, one −50 event | (80+50)×1−50=80 |
| P=80, dark knock, one −50 event | (80+50)×2−50=210 |
| P=80, color knock, no penalty | 260 |
| P=80, dark-color knock, no penalty | 520 |
| P from table 20 + face-down speto 50, normal knock | (20+50+50)×1=120 |
| Non-knocker exposed 40, hand 15, one penalty | 40−15−50=−25 |
| Never born hand 75, other player knocks, one penalty | 0−150−50=−200 |
| Never born hand 75, stock exhausted without knock | −75 (no ×2) |
| Same discard initially dummy & full-set, next player head-support & foolish | One −50 with final label foolish; never four debits |
| Other player lays off speto onto own group | Depositor +50, group owner −50; self-layoff no −50 |
| Two players tie lead at target 500 | Continue; unique lead ≥500 completes |
| Knocker has lower net than another player | Knocker round win display; net ranking independent |
| Duplicate settlement and reconnect during pending penalty | Exact same immutable result, no duplicate bonus/debit |
| AI, timeout, reconnect, unauthorized inspection | Same legal-state validation, one actor per turn, no hidden-state leakage |

### Sources and scope
Public comparative references previously reviewed during elicitation (not copied software/design): https://howto.cards/en/dummy/ ; https://dummy.thaiportalgames.com/manual/how-to-count-dummy-card-scores ; https://dummy.thaiportalgames.com/manual/how-to-knock-out-dummy-cards ; https://www.dummyknock.com/p/rules-of-thai-knock-dummy.html ; https://www.dummytales.com/ (public rules article). Differences between these accounts motivated the project rules; none overrides the 30 Owner confirmations. Full authoritative sources for Thai checkers/Makruk/Chess/Poker must be validated and versioned before implementing those respective engines.
