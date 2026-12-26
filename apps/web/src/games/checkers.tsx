import { useMemo } from 'react';
import type { Command, Refusal, RoomView, Side } from '@go-sensei/board';
import { checkers, isKing, legalMoves, ownerOf, type Path, type Position } from '@go-sensei/checkers';
import { BoardGameScreens } from '../boards/BoardGame.tsx';
import { MoveBoard } from '../boards/MoveBoard.tsx';
import type { BoardDef, BoardProps } from '../boards/def.ts';
import { roomsOf } from '../rooms.ts';
import { useSettings } from '../settings.tsx';

const SIDES = ['side-white', 'side-black'] as const;
const Man = ({ piece }: { piece: number }) => (
  <span className={`man ${ownerOf(piece) === 0 ? 'W' : 'B'} ${isKing(piece) ? 'king' : ''}`}>
    {isKing(piece) && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18h16l1.5-10-5 3.5L12 5l-4.5 6.5L2.5 8z" /></svg>}
  </span>
);
const Piece = ({ side }: { side: Side }) => <span className={`disc-icon ${side === 0 ? 'W' : 'B'}`} aria-hidden="true" />;

function Board({ state, moves, bottom, active, legal, animate, onMove, onRefuse }: BoardProps<Position, Path>) {
  const { t } = useSettings();
  const [routes, taking] = useMemo(() => {
    const all = legalMoves(state);
    return [all.map(({ path }) => ({ path, move: path })), all.some((m) => m.taken.length > 0)];
  }, [state]);
  return (
    <MoveBoard className="checkers" label={`${t('checkersGame')} ${t('boardKeys')}`} bottom={bottom} routes={routes} active={active} legal={legal} animate={animate} moves={moves} last={state.last}
      piece={(at) => {
        const p = state.cells[at]!;
        return p === 0 ? null : { label: `${t(SIDES[ownerOf(p)!])}${isKing(p) ? ` ${t('checkersKing')}` : ''}`, content: <Man piece={p} /> };
      }}
      square={(at) => ({ label: t('rowColumn', { r: (at >> 3) + 1, c: (at % 8) + 1 }) })}
      onMove={onMove} onStuck={(at) => { if (ownerOf(state.cells[at]!) === state.turn && taking) onRefuse('checkersMustTake'); }} />
  );
}

const pieces = (s: Position, side: Side) => s.cells.filter((c) => ownerOf(c) === side).length;
const def: BoardDef<Position, Path> = {
  id: 'checkers',
  name: 'checkersGame',
  sides: SIDES,
  rules: ['checkersRule1', 'checkersRule2', 'checkersRule3', 'checkersRule4', 'checkersRule5'],
  game: checkers,
  rooms: roomsOf<RoomView<Path>, Command<Path>, Refusal>({ key: 'einsun-checkers-rooms', path: '/checkers/rooms', route: 'checkers/online' }),
  worker: () => new Worker(new URL('../boards/checkers.worker.ts', import.meta.url), { type: 'module' }),
  Board,
  Piece,
  turns: true,
  tally: (s) => [pieces(s, 0), pieces(s, 1)],
  facts: (s, t) => (s.quiet >= 40 && !s.over ? t('checkersQuiet', { n: Math.ceil((80 - s.quiet) / 2) }) : ''),
  notice: (s, t) => (!s.over && legalMoves(s)[0]!.taken.length > 0 ? t('mustTake', { c: t(SIDES[s.turn]) }) : null),
};

export default function CheckersGame({ route }: { route: string[] }) {
  return <BoardGameScreens def={def} route={route} />;
}
