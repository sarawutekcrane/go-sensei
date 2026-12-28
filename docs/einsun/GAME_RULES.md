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

## 8 EinsUn Thai Pok Deng Rules v1.2 — Owner confirmed
**Play chips only, without any value.** The project's own profile, not a claim of a universal standard. Decisions PD.1–PD.64 are in [OWNER_DECISIONS.md](OWNER_DECISIONS.md), with the house choices.

### 8.1 Round flow

1. Create table; choose modes, seats, dealer, direction, chip settings, timer, refill policy and round limit. Only one dealer. AI or people may occupy that seat.
2. Between rounds, accept requested seat changes, refill if allowed, choose eligible dealer and validate seating and exposure. Confirm chip amounts and reserve maximum possible losses before revealing any cards.
3. Shuffle a full 52-card deck independently of other tables. Deal clockwise or counterclockwise as selected, two passes, one card per occupied seat, concluding each pass with dealer.
4. All cards lie face down. Everyone, dealer included, turns up their own two cards at the same time and in any order; only the owner sees them (P5). Nothing else happens until the last one is turned up. Then expose natural-Pok hands under PD.15. If dealer has Pok, expose all hands, settle using the two-card hands and conclude the round without drawing.
5. Otherwise skip natural-Pok players; process remaining non-dealer players in the selected order. Each may draw one card or stay. A drawn card lies face down until its owner turns it up; then the next player decides. No later decisions or more cards.
6. Dealer acts last, after every non-dealer draw/stay decision. The dealer may reveal selected other hands publicly before choosing to draw or stay; no comparisons or chip transfers are settled at this point.
7. Once all relevant decisions are complete, expose final hands, compare each player to the dealer according to the hand ranking and settle exactly once. Use the dealer’s single final hand for all comparisons; do not settle against a preliminary dealer hand.
8. Show full round summary, table session net chip gains and manual next-round button (unless round count reached or table closed). Apply host-selected dealer rotation and between-round changes.

### 8.2 Hand evaluator

Points: A=1, 2–9 face value, 10/J/Q/K=0. Add card values and take remainder modulo 10. Natural Pok is strictly an INITIAL two-card hand totaling 8 or 9 modulo 10; a three-card total of 8/9 is ordinary unless it qualifies for a special category.

| Strength high to low | Conditions | Multiplier |
|---|---|---|
| Pok 9 | Initial two-card 9 points | ×2 if pair or same suit; else ×1 |
| Pok 8 | Initial two-card 8 points | ×2 if pair or same suit; else ×1 |
| Three of a kind | Three identical ranks | ×5 |
| Straight flush | Three consecutively ranked cards, same suit | ×5 |
| Straight | Three consecutively ranked cards, mixed suits | ×3 |
| Sian | All three are J/Q/K, not in a higher category | ×3 |
| Ordinary | All other hands; compare modulo-10 points | ×2 if two-card pair/same suit; ×3 if three same suit; otherwise ×1 |

Straight: A-2-3 and Q-K-A are valid; K-A-2 is invalid. Same-category straight tie-break uses the highest rank in that sequence (3 for A-2-3, A for Q-K-A). Trips use A high. Natural Pok ties by exact category; Sian ties; ordinary ties by points. No comparison based on suit, multiplier or card count in tied ordinary hands. One multiplier only.

### 8.3 Simulated chip accounting

For player i whose locked simulated amount is B_i:
- player wins: player delta = +B_i * player's final applicable multiplier;
- dealer wins: player delta = -B_i * dealer's applicable multiplier;
- tie: 0;
- dealer delta = negative sum of every player's deltas.
Integer chips only; never negative balances. Maximum multiplier is 5. Require each player to cover 5 * B_i and the dealer to cover 5 * sum(B_i) before dealing. This is a conservative implementation of PD.45, not a change to the scoring rule. Reject or reduce proposed amounts BEFORE confirmation, never silently modify confirmed amounts. Capacity checks for individual amounts must prevent concurrent confirmations oversubscribing dealer resources. With eight seats there are seven non-dealers; at 10 chips each the dealer must cover 350 chips. No actual currency, deposits, purchases, cash-out, prizes or transferable value. No charges or paid features.

Refills never count as net gain. Keep only transient game/table state needed to play, reconnect and display the current settlement. Do not add Pok Deng to persistent member statistics, game history, ranked matchmaking, ratings, or leaderboards. A table's current net gain is necessary for PD.48 and is not player history; discard once no longer needed for authorized table operation. Technical operational logs must not become a personal game-history feature. Other games' stats remain unchanged.

### 8.4 Exceptions and interpretation questions

PD.15 (immediate natural Pok disclosure) and PD.19 (dealer selective reveal) are specific exceptions to PD.55's general privacy rule. Dealer natural Pok ends the round immediately. Server must reveal only authorized cards and never send hidden deck contents or other private hands to clients or bots.

**I1 — CONFIRMED: Option A, selective reveal only.** After all non-dealer decisions have completed, the dealer may request public disclosure of selected other hands before deciding whether to draw. Already revealed natural Pok hands remain public. The dealer does not settle, compare for payment, lock a result, or transfer chips at this stage. After the dealer makes its final decision, compare every opponent to the same final dealer hand, then settle exactly once. No early settlement against the dealer’s original two cards.

### 8.5 Test fixtures
| ID | Test | Expected |
|---|---|---|
| T01 | 2–8 seats inclusive, 1/9 seats attempted | Valid 2–8; reject out-of-range; exactly one dealer. |
| T02 | 8 seats all draw if allowed | At most 24 unique cards, no duplicates, correct chosen order. |
| T03 | 7+8, 10+J, A+7 | 5, 0, 8 points; A+7 initial hand is Pok 8. |
| T04 | Dealer initial 4+5; others have two-card hands | Dealer Pok 9; once everyone has turned up both cards: no drawing; reveal and settle. |
| T05 | Player initial 3 hearts + 6 hearts | Pok 9 ×2, revealed when all have turned up their cards, cannot draw. |
| T06 | Three mixed-suit cards 2,3,4 | Straight ×3 (not Pok). |
| T07 | Initial 4+4 vs any three-card trips | Natural Pok 8 wins; ×2. |
| T08 | 5,6,7 all hearts | Straight flush ×5, no stacked multiplier. |
| T09 | J,Q,K all mixed suits vs J,Q,Q mixed suits | Straight ×3 beats Sian ×3. |
| T10 | J,J,J vs J,Q,Q | Trips ×5 beats Sian. |
| T11 | A-2-3; Q-K-A; K-A-2 | First two valid straight; last not straight. |
| T12 | Q-K-A vs J-Q-K same category | Q-K-A wins. |
| T13 | A,A,A vs K,K,K | A trips wins. |
| T14 | Natural Pok same points, one single and one double | Tie; no transfers. |
| T15 | Ordinary equal points, different cards or multipliers | Tie; no transfers. |
| T16 | Two Sian hands | Tie. |
| T17 | Winner ×5 and confirmed amount 10 | 50-chip transfer, dealer/player opposite signs. |
| T18 | 7 opponents each amount 10; dealer has 349 | Reject/prevent start; 350 covers worst-case. |
| T19 | Multiple concurrent chip confirmations | Aggregate dealer reservation never exceeded. |
| T20 | Refills and departure/rejoin | No negative chips or refill inflation; no old stack carried to new table. |
| T21 | Dealer selects another hand before draw | Reveal only selected hands before dealer decision; no interim payment; compare all opponents against one final dealer hand and settle exactly once. |
| T22 | Natural Pok vs hidden non-Pok, client/bot payloads | Pok visible once all have turned up their cards; unauthorized cards absent. |
| T23 | Timeout / disconnect / dealer leaves | Legal stay when applicable; AI replacement until round end; correct subsequent dealer. |
| T24 | Finite rounds and continuous mode; round result | Manual start; no automatic dealing. |
| T25 | 8 seats at typical portrait/landscape sizes | Readable cards, fixed essential controls; rotation stable; no hidden action. |
| T26 | Member/guest finishes table | No Pok Deng history, stats, ranking or Elo records. |
| T27 | Repeated settlement request / reconnect | Exactly-once settlement and state preservation. |
| T28 | Each AI difficulty | Legal decisions only, no hidden-card access; mixed tables and offline local AI work. |
| T29 | Cards after the deal; a tap on one card | All face down for everyone; own cards open one by one in any order; no draw, Pok or result before all are open; others see only who is done. |
| T30 | Dealer has a Pok, one player has not turned up both cards | The table waits; after the last card showdown without draws. |
| T31 | A third card is drawn | Face down until its owner turns it up; then the next player decides. |
| T32 | Two people turn up cards at the same moment; reconnect or reload | Both count; what is open stays open. |
| T33 | Time runs out, or someone is gone, while cards are turned up | Cards are turned up for them and the round goes on. |
| T34 | Computer players while cards are turned up | One card after another at the AI speed. |
| T35 | The host names a dealer during a round, between rounds, or for someone who then leaves or cannot pay | The running round keeps its dealer; the next deal uses the named one; otherwise the host must choose again (PRE-BG.1). |

## 9 EinsUn Bingo Rules v1.0 — Owner confirmed
Decisions BG.1 to BG.50 are listed in [OWNER_DECISIONS.md](OWNER_DECISIONS.md). House choices are listed there too.

### 9.1 Card generation and round configuration

Configure before round start: room seats and card count (all equal), FREE flag, draw mode and speed, active authorized caller, marking mode, claim mode, confirmation duration, round count, one or more pattern types, combination mode, and ordered stage list if STAGES is chosen. Random target selection must be known and finalized before first draw. Host can select a nonempty subset of the six supported pattern types and select how these are combined. In random mode propose randomizing the requested number of distinct types from the six, and order if staged; allow host to choose that number. Do not add unapproved pattern types.

Each column selects distinct numbers from its fixed 15-number pool. FREE on: N has four numbers and a permanently valid center (row 3/column 3 in 1-based coordinates); 24 numbered cells. FREE off: N has five distinct numbers, including an ordinary N-column center; 25 numbered cells. There are no empty spaces otherwise. Column positions are randomly assigned; uniqueness is by the entire ordered 25-cell layout including FREE flag. Prevent identical cards across all participating humans and AI within one round. Rerolls allowed only before first draw, with uniqueness maintained. Retain or replace cards between rounds; if FREE configuration changes, incompatible retained cards must be regenerated before start. Reset drawn and marked state every round; carry only FREE when enabled. No purchase or cost per card.

Generate one common randomized permutation of 1–75 per round securely/unpredictably on authoritative server for online play; use appropriate local randomness offline. Do not distribute undrawn sequence or private opponent cards to clients. A host or delegated caller can request the next ball, not select it. Use unique round/ball sequence IDs and idempotent actions so concurrent draws, retries and reconnect do not draw twice. Each number maps to its letter by BG.11. A maximum of 75 valid draws. Display history for current round only; define recent five as up to five most recent calls, including latest if displayed separately.

### 9.2 Pattern evaluation (zero-based row/column)

Define a square as validly covered exactly when it is either the active FREE center or a numbered cell that is marked AND whose number has appeared in the authoritative drawn set. In automatic marking mode, drawn numbers are marked by the system. In manual mode, erroneous marks are visible to the player but cannot contribute to winning. A wrong mark elsewhere on a card does not invalidate a fully valid target; this is a proposed implementation interpretation of BG.29 (do not count false marks toward the pattern). If a different material behavior is required, record and clarify rather than silently changing it.

| Type | Exact required geometry |
|---|---|
| One line | Any one complete mask from 5 rows, 5 columns, main diagonal (r=c), opposite diagonal (r+c=4). |
| Two lines | Any 2 different complete masks from the same 12 masks; intersections allowed; one card only. |
| Four corners | (0,0), (0,4), (4,0), (4,4). |
| X | Union of both main diagonals (9 unique cells). |
| Plus (+) | Union of center row and center column (9 unique cells). |
| Full card | All 25 positions, including FREE if active. |

No cross-card aggregation, duplicate-line counting, diagonal fragments or wraparound. A player qualifies by at least one eligible card. In ALL mode each selected type must be satisfied on the SAME single card (a qualifying X may also meet two-line and one-line requirements). Overlapping cells may legitimately satisfy multiple pattern types, with no requirement to use different cells. No separate winner credits for multiple cards or several masks in the same stage.

Optional missing-square count: ANY = minimum additional validly covered cells to complete any selected target on that card; ALL = minimum additional cells to complete the union of one valid mask for every selected type on that card, counting shared cells once; STAGES = minimum for active type. Two lines uses union of 2 distinct candidate line masks. Do not treat a false mark as valid. Counter is an optional numeric status only, not the hidden pattern diagram.

### 9.3 Combination modes and round/stage transitions

#### ANY (OR)
Choose one or more pattern types. The first valid claim or automatic validation satisfying at least one selected type opens the common confirmation process; close round when winners are finalized. If a player qualifies under multiple types/cards, list qualifying details in result but count as one winner. More inclusive patterns may be redundant (e.g. full card necessarily contains one line); show a pre-round explanatory note, not a forced restriction.

#### ALL (AND)
Select 1–6 distinct types. A player qualifies only when the selected types are all satisfied on one individual card. Do not combine successes across a player's cards. Conclude round after common confirmation. If full card is selected, it necessarily meets all other patterns; explain, but do not prevent configuration.

#### STAGES
Host selects an ordered, nonempty list of distinct target types before round. Each stage has exactly one active type. Announce the entire ordered list before first draw; at a stage transition, a short pre-stage announcement may identify the next target (interpretation of BG.27; do not show continuous pattern diagram during play). Keep the original cards, marks, drawn numbers, remaining-ball sequence and eligibility of past winners. Finalize winners of the current stage, record stage results in transient round state, then advance to next stage. No new cards, no clearing marks, no reshuffle and no new ball number until the previous stage is finalized.

If the next stage is already achievable using existing valid marks and drawn set (e.g. full card before another target, arbitrary order or same ball completes multiple objectives), allow a claim with the existing cutoff immediately, or auto-evaluate; do not force an extra draw. Early winners remain eligible under BG.50. Do not carry a claim itself into the next stage; check eligibility anew. Do not eliminate previous winners. Stage wins are separate within round; room's round-wins statistic counts a participant at most once per round if they won at least one stage, while result shows each stage's winners. This last counting rule is a suggested session-summary implementation detail to avoid misleading round counts, not a separately approved business rule.

At ball 75, no additional ball exists. Allow final claims for the active stage. If staged, evaluate any remaining targets using the same final drawn set and existing cards, with a final equal window per unresolved stage if needed; mark a stage with no validated winner as no winner rather than drawing more or inventing a winner. Then end round. This explicitly reconciles BG.35 with BG.49. Single-round room closes gameplay after result; fixed-count room advances counter by a completed ROUND, not by stages.

### 9.4 Claim, joint winners and timing

Room uses a single claim mode (manual or automatic), separate from marking mode. Automatic claims trigger only when a validly covered pattern is achieved. Manual claims may be made at any time before the active stage/round closes, including if the card was completed on an earlier ball (BG.47). Validate server-side using owned card, authoritative draw set, current target and valid marks. Reject premature or invalid claims, warn and lock manual claim button for two seconds; rate-limit authoritative endpoint and ensure no effect on other players.

When the first correct claim is received (or first correct automatic claim is generated), atomically freeze ball sequence/call timer for current stage or round, capture cutoff draw set/sequence and open equal confirmation window (host-configurable, default 5 s). Don't accept manual or automatic next draws during the window, including from delegated callers. Accept valid claims using the frozen draw set until deadline; allow players to finish manual marking of numbers in that set during the window. In automatic-claim mode detect eligible participants as their marks become valid in that same window; evaluate all simultaneous qualifying players, including AI. Use server deadlines and publish remaining time consistently; do not let network request order determine sole winner. A participant qualifies at most once per stage, including across several cards; preserve winning card details. Claims under BG.47 may have become objectively eligible earlier, but are co-winners if successfully confirmed within the same closing window, not necessarily first completed on the exact latest ball. Late claims after closure are rejected. This reconciles BG.34 and BG.47.

If all 75 balls have been called and no valid claim yet, open the final confirmation window. If no correct claim by its deadline, finalize as no winner (and handle subsequent stages as §4). At deadline finalize exactly once, preserve winner(s), and stop or advance as configured. No forced automatic win in manual mode merely because all numbers were called. Manual pause must not arbitrarily extend another player's claim deadline; suggested policy: allow private-room pause only during ordinary draw phase (not final confirmation), with timer resumption preserving remaining time. Validate settings and choose safe finite custom limits; default confirmation 5 s, no zero or unbounded interval. Document limits and use sufficient time for typical mobile interactions; no paid services.

### 9.5 Permissions, online room and lifecycle

- Public/private rooms reuse existing invitation codes/links, nickname-only sessions (1–8 visible letters/digits under existing policy), random Guest matching if the platform supports it. No member account, skill matching, Ranking, Firebase, Elo, persistent stats or chat/spectators/tournaments.
- In a multiplayer round, host can delegate draw-control permission to one active eligible human player at any valid moment and revoke or transfer it again, including between calls. Ownership and permission to configure the room are separate. Delegation allows only requesting next legal random draw in manual mode; in automatic mode system keeps cadence (delegate may become active caller if mode changed before next round). Avoid any change to fixed round mode/target mid-round. Secure permissions by opaque session/seat token, never display nickname. Apply authority immediately to subsequent requests and publish current caller. Unauthorized or stale concurrent requests must fail without extra ball.
- Host and caller disconnection: maintain selected reconnect deadline; on expiration remove participant from active round. If caller unavailable, host/eligible replacement must take control; allow safe immediate reclaim/transfer by host. Transfer departed host role according to stable eligible-seat order using existing convention; if none remains, close cleanly under existing room timeout policy. Preserve state and avoid orphaned timers. Do not expose future ball order on reconnect.
- New joins and changes to cards/AI/round config occur between rounds only. In multiplayer require 2–8 seats before start. Solo exception: one human can play without AI; the local player controls draw/next round, pause and card choice. Add AI only within max eight seats. AI one standard level, no privileged information, equal draw sequence and equal chance given equal card count. If marking manual, AI performs legal marks at a reasonable consistent pace without fabricated knowledge; use the common claim mode. Neither AI speed nor a power-up can manipulate randomness.
- Private-room pause consensus per BG.23 (AI automatically accepts by default; no human approval invented); solo immediate. Public rooms do not offer such pause. Screen rotation and reconnect preserve state, ball count, stage, markers and pending deadline. No duplicate cards, calls or payouts. Existing room rate limits/free-tier safeguards continue.

### 9.6 Acceptance fixtures
| Test | Expected evidence |
|---|---|
| T01 75 only and solo/multiplayer bounds | One-player solo; competitive 2–8; reject out-of-range seats; no other ball variant. |
| T02 FREE on/off | 24/25 numbered cells, center free only if enabled, valid ranges and distinct numbers per column. |
| T03 8 participants × 4 cards | 32 valid distinct whole layouts; equal card counts; overlapping numbers okay. |
| T04 Reroll/retain/reset | Only pre-round changes, no stale marks/calls; change FREE requires compatible new cards. |
| T05 75 draws | Every number 1–75 exactly once; correct B/I/N/G/O letter; 76th draw rejected. |
| T06 Presets and manual/auto caller | 8/5/3, valid custom intervals; authority cannot choose number; no repeated calls on request retry. |
| T07 Delegate/revoke during round | Only authorized human caller can request next ball, host rights independent, race safely serialized. |
| T08 Pattern fixtures | All 12 line masks, two distinct lines on one card, corners, X, plus, full; reject fragments. |
| T09 FREE and two-line overlap | FREE counts in central lines/diagonals, no duplicate counting of a line; FREE off needs center called and marked. |
| T10 False manual marks | Uncalled marks cannot qualify; manually unmark works, immutable FREE. |
| T11 Manual/auto marking × claim modes | Host-wide settings, correct claims only, optional count accurate. |
| T12 Wrong claim | Warning and 2-second lock, no elimination or pause of others. |
| T13 ANY | Selected target OR; one qualifying card/player enough; multi-card/type details don't double count. |
| T14 ALL | All selected types on ONE card; deny cross-card combination; shared cells count only once. |
| T15 STAGES | Ordered targets, same deck/cards/marks, earlier winners remain eligible, stage results separated, round count unaffected until final stage. |
| T16 Stage already satisfied | Evaluate existing draws before advancing; permit valid claim without forcing next ball. |
| T17 Final draw during stage | No more draws; finalize current and remaining stages under final-window rule, deterministic no-winner handling. |
| T18 Joint winners and late claim | Freeze on first valid claim; default 5s/configured equal window; earlier eligible person can share under BG.47; reject after deadline. |
| T19 Race/reconnect on deadline | No extra calls at freeze, server deadline, one finalization per stage; duplicate claims idempotent. |
| T20 All 75 and no claim | Final window, then no winner if no valid claims, no infinite wait. |
| T21 Round modes | Single/fixed/continuous; manual start only, stage count not round count. |
| T22 Pause and audio | Unanimous private pause/solo immediate, no public pause; TH/EN calls toggle, animation off/short/full without altering timing. |
| T23 AI fairness | Same cards count, no future data, correct mark/claim behavior; no persistent stats. |
| T24 Joined mid-round | Wait next round, no retroactive card; reconnect restores known markers and calls, expiry removes from round. |
| T25 Host/caller disconnect | Timed host transfer, caller reclaimed/reassigned, no privilege escalation or state loss. |
| T26 Responsive UI | 1–4 cards on portrait/landscape/desktop, enlarge and return, controls visible, orientation doesn't restart round. |
| T27 Target visibility | Announce before round/stage, no ongoing pattern diagram; optional counter and result compliant. |
| T28 Room results | Stage outcomes, winner cards, closing ball, room-only round wins; no Ranking, chips, accounts or persistent results/statistics. |
| T29 Regression | Existing 8 games' navigation, relevant shared functionality, game data preserved; targeted tests for actual touched components. |
| T30 Release | Existing unified website shows original Bingo icon in ninth slot; verified playable and free-tier guardrails; rollback available. |
