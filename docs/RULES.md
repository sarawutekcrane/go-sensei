# Rule profiles

A profile is chosen before the game and cannot change during it.

| | Chinese | Japanese |
|---|---|---|
| Score | Living stones + surrounded points | Surrounded points + prisoners (captured + agreed dead) |
| Default komi | 7.5 | 6.5 |
| Repetition | Positional superko: no move may recreate any earlier whole-board position | Simple ko only. A longer cycle is allowed and flagged, and players may agree to "no result" |
| Suicide | Not allowed | Not allowed |
| Handicap | White gets 1 point per handicap stone | No compensation |
| Seki | Surrounded eyes count | Eyes of groups marked as seki do not count |

Both: komi can be edited in 0.5 steps before play. With handicap, komi defaults to 0.5, stones go on fixed star points (2–5 on 9×9 and 13×13, 2–9 on 19×19) and White moves first.

## End of game
Two passes in a row open scoring. Players mark dead groups and both must accept; any change to the marks clears earlier acceptance. If they disagree they resume play, and the turn continues in normal order. Resignation ends the game at once.

## Known simplifications
- Chinese superko is applied strictly. Some Chinese events let a referee declare a triple ko a draw.
- Seki is never detected automatically. Under Japanese rules players mark it, and the scoring screen says so.
- Under Japanese rules, points shared by both sides should be filled before accepting. The screen shows how many remain.
- Japanese rules let the opponent of the player asking to resume move first. This app keeps normal turn order.
- Rare Japanese rulings (bent four in the corner, moonshine life, "both players lose") are not adjudicated. Players settle the status by marking.

# Othello
Source: World Othello Federation, [official rules](https://www.worldothello.org/about/about-othello/othello-rules/official-rules/english), read on 26 December 2026.

- 8×8, Black on D5 and E4, White on D4 and E5, Black moves first. A1 is the top left corner.
- A move must trap at least one opposing disc in a straight line, and turns over all trapped discs in all directions. Discs are never turned over in chains.
- Without a legal move the turn is skipped automatically. Passing by choice is not possible.
- The game ends when neither side can move. More discs wins, an equal count is a draw. Empty squares are not added to the winner's count, although tournaments do that.
- Running out of time, resigning, or staying away longer than the room allows loses the game, whatever the discs show. There is no draw by agreement.
- Taking back a move returns to the player's own last turn.

# Thai checkers
There is no published standard from a federation. The rules below are those on which these descriptions agree, read on 26 December 2026: [PlayMakruk](https://www.playmakruk.com/rules.html), [MindSports](https://mindsports.nl/), [Wikipedia, Draughts](https://en.wikipedia.org/wiki/Draughts), Jocly and two Thai board game sites.

- 8×8. Each side has 8 men on the dark squares of its first two rows. The left corner square nearest to each player is dark.
- White moves first. The sources differ here (Wikipedia lets Black start); most let the light side start.
- Men step one square diagonally forwards and capture forwards only.
- Capturing is compulsory and goes on with the same piece until it can capture no more. The player chooses freely between ways; there is no duty to take the most.
- Captured pieces leave the board at once, so a king may pass the same square again within one move.
- A man that reaches the last row becomes a king and the move ends, even if the new king could capture.
- Kings move any distance diagonally. A king may capture from afar, but must stop on the square right behind the captured piece.
- A side without pieces or without a legal move loses.
- Draws: agreement by both players, the third repetition of a position with the same side to move, or 40 moves by each side in a row without a capture or a move of a man. The last limit is this app's choice, because the sources give none; the owner has been asked about it.

# Makruk
Sources, read on 26 December 2026: [PlayMakruk](https://www.playmakruk.com/rules.html), [PyChess](https://www.pychess.org/variants/makruk), [Wikipedia](https://en.wikipedia.org/wiki/Makruk), [GotoKnow (Thai)](https://www.gotoknow.org/posts/300814) and the [Ramkhamhaeng University games regulations](https://chaoramgames.ru.ac.th/doc/document/regulations/15_board.pdf) (Thai). They agree on everything below unless noted. The moves were compared with Fairy-Stockfish (through ffish 0.7.10, used only for this check) in 297,880 positions of 1,327 random games without a difference.

- 8×8, not chequered. Each Met stands on the right of its Khun. The Bia start on the third row. White moves first. A Bia has no double step; there is no castling.
- A Bia is promoted at once on the sixth row and then moves like the Met.
- Checkmate wins. Stalemate is a draw, and so is a position with only the two Khun.
- **Board count.** When no unpromoted Bia is left, the weaker side may start to count on its own turn: 1 for its next move, up to 64. Weaker means that its pieces are worth no more than the other side's (Ruea 5, Ma 3, Khon 2.5, Met and promoted Bia 1.5); the sources say only "disadvantaged". It may stop on its turn, and then starts again from 1. If the counting side gives mate without having stopped, the game is drawn (PyChess).
- **Piece count.** When one side has only its Khun and no unpromoted Bia is left, counting starts by itself and replaces the board count. The first number is the number of pieces on the board, both Khun included, plus one. The limit is set once, by the strongest kind the other side has: two Ruea 8, one Ruea 16, two Khon 22, one Khon 44, two Ma 32, otherwise 64.
- Only moves of the counting side are counted. After its move with the last number, the other side has one more move to give mate; then the game is drawn.
- The third repetition of a position with the same side to move is a draw. The university regulations leave repetition to a referee.
- Draw by agreement. PyChess also lets the stronger side declare a draw during the board count; here it can agree to one.

# Chess
Source: FIDE Laws of Chess in force from 1 January 2023, [articles 1 to 9](https://rcc.fide.com/fide-laws-of-chess_fulltexthtml/), read on 26 December 2026. Move generation gives the published counts for five test positions ([Perft Results](https://www.chessprogramming.org/Perft_Results)).

- Castling, en passant and the choice of piece on promotion as in article 3. Checkmate and stalemate as in article 5.
- The side to move may claim a draw at the third repetition or after 50 moves by each player without a capture or a pawn move (9.2, 9.3). Claims are made for the position on the board; claiming with an announced next move is not offered.
- The fifth repetition and 75 such moves end the game by themselves (9.6). Checkmate on the last move comes first.
- Positions are the same if the same side is to move, all pieces stand the same, and the rights to castle and to capture en passant are the same. En passant counts only when the capture is really possible.
- Dead positions (5.2.2) are recognised by material: king against king, with one minor piece, or with bishops that all stand on squares of one colour. Positions that are dead because pawns block everything are not recognised; the players can agree to a draw.
- Running out of time is a draw if the other side could not mate by any legal moves (6.9), judged by material in the same way.

# Poker
No-limit Texas Hold'em for 2 to 6 players with play chips. Source: [Robert's Rules of Poker, version 11](https://briggsoft.com/docs/pmavens/Rules_Roberts.htm), read on 26 December 2026. Where it leaves a choice to the house, the choice made here is marked.

- The button moves one seat clockwise to the next player dealt in. The first button is drawn by lot. With two players the button posts the small blind and acts first before the flop. Newcomers and returning players are dealt in with the next hand without posting anything (house choice).
- A bet is at least the big blind. A raise is at least as large as the last full bet or raise, unless it is all-in. All-in raises below that do not let someone who has acted raise again, until together they amount to a full raise.
- Folding is not offered when checking is free (house choice).
- Chips nobody called go back before the pots are counted. Side pots are made for each all-in amount; folded chips stay in. Chips that cannot be split go one each to the first winners after the button.
- At the end the last to bet or raise in the final round shows first, otherwise the first player after the button. Hands that are already beaten stay closed. When nobody can bet any more, the hands are turned up at once and the remaining cards are dealt (house choice).
- Suits never decide. An ace counts below a two in a straight.
- Out of time, or away for longer than the host allows: check if possible, otherwise fold (4.5.13). After three turns missed in a row the player leaves the table when the hand is over (house choice, it also protects the free server capacity).

# Thai Dummy
The rules are the owner's: EinsUn Thai Dummy Rules 1.0, decisions 4.6 and D.1 to D.30, written out in [einsun/GAME_RULES.md](einsun/GAME_RULES.md), section 7. Its proposals DR-I1 to DR-I7 are in use until the owner decides otherwise. In particular:

- A full-set discard looks at all discards, wherever they lie in the pile (DR-I3).
- The last discard counts as used for a foolish discard when it is laid, not when it is kept face down (DR-I2).
- A knock in the turn in which the player was born is a dark knock (D.11).
- Points belong to the person in the chair. Someone who sits down later starts from 0 (DR-I6).
- Out of time, or away too long: draw, then discard the dearest card without a public penalty and never a speto if there is another. The last chance is let go. With a single card left, the knock is the only allowed move and is made (DR-I7).
- When the stock is empty and the next player has no way to knock, the round ends at once.

# Thai Pok Deng
The rules are the owner's: EinsUn Thai Pok Deng Rules 1.2, decisions PD.1 to PD.64 and P5, written out in [einsun/GAME_RULES.md](einsun/GAME_RULES.md), section 8. What the project chose where they leave room is listed under PD in [einsun/OWNER_DECISIONS.md](einsun/OWNER_DECISIONS.md).

# Bingo
The rules are the owner's: EinsUn Bingo Rules 1.0, decisions BG.1 to BG.50, written out in [einsun/GAME_RULES.md](einsun/GAME_RULES.md), section 9. What the project chose where they leave room is listed under BG in [einsun/OWNER_DECISIONS.md](einsun/OWNER_DECISIONS.md).
