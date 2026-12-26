import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { positionQuery, type KataGoQuery, type KataGoReply } from '@go-sensei/ai';
import { fromDiagram, newGame, parsePoint, pass, play, pointLabel, type GameConfig, type GameState, type Point } from '@go-sensei/rules';
import { advise, areaOf, factsOf, findMistakes, leftInAtari, positionsOf, type PositionNote } from '../src/index.ts';

const config: GameConfig = { size: 9, rules: 'chinese', komi: 7.5, handicap: 0 };
const P = (l: string) => parsePoint(l, 9)!;
const at = (g: GameState, ...labels: string[]) => labels.reduce((s, l) => play(s, P(l).x, P(l).y), g);
const board = (rows: string[], toPlay: 'B' | 'W' = 'B') => fromDiagram(rows.map((r) => r.replaceAll('B', 'X').replaceAll('W', 'O')), config, toPlay);
const kinds = (g: GameState, l: string) => factsOf(g, P(l));

describe('facts', () => {
  // White's A9 stone has one liberty, B9. Black's E5 stone has one liberty, E6.
  const g = board(['W........', 'B........', '.........', '.........', '...WBW...', '....W....', '.........', '.........', '.........']);
  it('names captures, escapes and new atari with the right number of stones', () => {
    expect(kinds(g, 'B9')).toEqual([{ kind: 'capture', stones: 1 }]);
    expect(kinds(g, 'E6')).toEqual([{ kind: 'escape', stones: 1 }]);
    expect(kinds(at(newGame(config), 'E5', 'D5', 'D6', 'A1'), 'C5')).toContainEqual({ kind: 'atari', stones: 1 });
  });
  it('warns about self-atari and stones left to be taken', () => {
    const w = board(['.W.......', '.........', 'W........', '.........', '.........', '.........', '.........', '.........', '.........']);
    expect(kinds(w, 'A9')).toEqual([{ kind: 'self-atari', stones: 1 }]);
    expect(leftInAtari(play(g, 8, 8))).toEqual({ kind: 'left-atari', stones: 1 });
    expect(leftInAtari(at(newGame(config), 'E5'))).toBeNull();
  });
  it('names connections and cuts', () => {
    const c = board(['.........', '.........', '....W....', '...B.B...', '....W....', '.........', '.........', '.........', '.........']);
    expect(kinds(c, 'E6')).toEqual([{ kind: 'connect', groups: 2 }, { kind: 'cut', groups: 2 }]);
  });
  it('mentions where a move stands only early in the game', () => {
    expect([kinds(newGame(config), 'C3'), kinds(newGame(config), 'E3'), kinds(newGame(config), 'E5')].flat().map((f) => f.kind)).toEqual(['corner', 'side', 'centre']);
  });
  it('splits the board into nine areas', () => {
    expect(['A9', 'E9', 'J9', 'A5', 'E5', 'J5', 'A1', 'E1', 'J1'].map((l) => areaOf(P(l), 9))).toEqual(['top-left', 'top', 'top-right', 'left', 'middle', 'right', 'bottom-left', 'bottom', 'bottom-right']);
  });
});

describe('advice', () => {
  const g = at(newGame(config), 'E5'); // White to play; scores are from Black's side.
  it('keeps only legal, properly searched moves and measures loss for the side to move', () => {
    const a = advise(g, { moveInfos: [
      { move: 'E5', visits: 90, order: 0, scoreLead: -20 }, // Occupied.
      { move: 'C3', visits: 20, order: 1, scoreLead: 1 }, { move: 'G7', visits: 8, order: 2, scoreLead: 3.5 }, { move: 'A1', visits: 1, order: 3, scoreLead: -30 },
    ] });
    expect(a.lead).toBe(1);
    expect(a.candidates.map((c) => [c.move === 'pass' ? 'pass' : pointLabel(c.move, 9), c.loss])).toEqual([['C3', 0], ['G7', 2.5]]);
  });
  it('never invents a move', () => expect(() => advise(g, {})).toThrow());
});

describe('mistakes', () => {
  it('reports the loss of the side that moved, and skips small losses and the engine’s own move', () => {
    const { actions } = at(newGame(config), 'E5', 'C3', 'A1', 'G7');
    const note = (lead: number, best: string): PositionNote => ({ lead, best: P(best) });
    const m = findMistakes(config, actions, [note(0, 'E5'), note(-9, 'G3'), note(1, 'G7'), note(-8, 'G7'), note(9, 'C7')]);
    expect(m.map((x) => [x.index, x.color, x.loss])).toEqual([[1, 'W', 10], [2, 'B', 9]]);
  });
  it('has no position to judge once both players have passed', () => {
    expect(positionsOf(config, pass(pass(newGame(config))).actions).map((s) => !!s)).toEqual([true, true, false]);
  });
});

describe('with the real engine', () => {
  let ask: (q: KataGoQuery) => KataGoReply;
  beforeAll(async () => {
    const require = createRequire(new URL('../../../apps/web/package.json', import.meta.url));
    const dir = dirname(require.resolve('xiaokuihua-engine-go/katago.js'));
    const engine = await require(`${dir}/katago.js`)({ locateFile: (f: string) => `${dir}/${f}`, print: () => undefined, printErr: () => undefined });
    engine.FS.writeFile('/net.bin.gz', readFileSync(`${dir}/go-net.data`));
    engine.ccall('kg_init', 'number', ['string'], ['/net.bin.gz']);
    ask = (q) => JSON.parse(engine.ccall('kg_query', 'string', ['string'], [JSON.stringify(q)])) as KataGoReply;
  }, 30_000);
  const think = (g: GameState) => advise(g, ask({ ...positionQuery(g.config, g.actions), visits: 32 }));

  // Black E5-E4-E3 are in atari at E2 after White's last move; White's D-file and F-file stones are not.
  const game = at(newGame(config), 'E5', 'D5', 'E4', 'D4', 'E3', 'D3', 'C7', 'F5', 'G7', 'F4', 'C3', 'F3', 'G3', 'E6');
  it('saves a group that is about to be captured and says why', () => {
    const best = think(game).candidates[0]!;
    expect(best.move).toEqual(P('E2'));
    expect(best.facts).toContainEqual({ kind: 'escape', stones: 3 });
  });
  it('calls missing the rescue a large mistake and says what was left behind', () => {
    const missed = play(game, 0, 0);
    const notes = positionsOf(config, missed.actions).map((s, i): PositionNote | null => {
      if (!s || i < game.actions.length) return null; // Only the move in question needs judging.
      const { lead, candidates: [c] } = think(s);
      return { lead, best: c!.move };
    });
    const [missedRescue] = findMistakes(config, missed.actions, notes);
    expect(missedRescue).toMatchObject({ color: 'B', index: game.actions.length, trouble: [{ kind: 'left-atari', stones: 3 }] } satisfies { color: string; index: number; trouble: object[] });
    expect(missedRescue!.best as Point).toEqual(P('E2'));
    expect(missedRescue!.why).toContainEqual({ kind: 'escape', stones: 3 });
    expect(missedRescue!.loss).toBeGreaterThan(10);
  }, 30_000);
});
