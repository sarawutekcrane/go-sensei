import type { Command, Refusal, RoomView, Side } from '@go-sensei/board';
import { count, legalMoves, othello, squareName, type Position } from '@go-sensei/othello';
import { BoardGameScreens } from '../boards/BoardGame.tsx';
import { SquareBoard } from '../boards/SquareBoard.tsx';
import type { BoardDef, BoardProps } from '../boards/def.ts';
import { roomsOf } from '../rooms.ts';
import { useSettings } from '../settings.tsx';

const SIDES = ['side-black', 'side-white'] as const;
const DOTS = new Set([18, 21, 42, 45]); // Squares whose top left corner carries one of the four usual marks.

const Piece = ({ side }: { side: Side }) => <span className={`disc-icon ${side === 0 ? 'B' : 'W'}`} aria-hidden="true" />;

function Board({ state, moves, active, legal, animate, onMove, onRefuse }: BoardProps<Position, number>) {
  const { t } = useSettings();
  const open = new Set(active ? legalMoves(state.cells, state.turn) : []);
  const flipped = new Set(animate ? state.flipped : []);
  return (
    <SquareBoard className="othello" label={`${t('othelloGame')} ${t('boardKeys')}`} onSquare={(at) => {
      if (open.has(at)) onMove(at);
      else if (active && state.cells[at] === 0) onRefuse('othelloIllegal');
    }} square={(at) => {
      const cell = state.cells[at]!;
      const p = squareName(at);
      const turned = flipped.has(at);
      return {
        label: cell === 0 ? `${t('emptySquare', { p })}${open.has(at) ? ` ${t('canPlayHere')}` : ''}` : `${p} ${t(SIDES[cell - 1]!)}`,
        className: `${DOTS.has(at) ? 'dot' : ''} ${state.last === at ? 'last' : ''}`,
        content: cell === 0 ? legal && open.has(at) && <i className="open" />
          : <i key={turned ? moves : 'still'} className={`disc ${cell === 1 ? 'B' : 'W'} ${turned ? 'turned' : animate && state.last === at ? 'placed' : ''}`} />,
      };
    }} />
  );
}

const def: BoardDef<Position, number> = {
  id: 'othello',
  name: 'othelloGame',
  sides: SIDES,
  rules: ['othelloRule1', 'othelloRule2', 'othelloRule3', 'othelloRule4'],
  game: othello,
  rooms: roomsOf<RoomView<number>, Command<number>, Refusal>({ key: 'einsun-othello-rooms', path: '/othello/rooms', route: 'othello/online' }),
  worker: () => new Worker(new URL('../boards/othello.worker.ts', import.meta.url), { type: 'module' }),
  Board,
  Piece,
  tally: (s) => count(s.cells),
  facts: (s, t) => [!s.over && t('movesOpen', { n: legalMoves(s.cells, s.turn).length }), s.last !== null && t('lastWas', { p: squareName(s.last) })].filter(Boolean).join(' · '),
  notice: (s, t) => (s.skipped ? t('othelloSkipped', { c: t(SIDES[s.turn === 0 ? 1 : 0]) }) : null),
};

export default function OthelloGame({ route }: { route: string[] }) {
  return <BoardGameScreens def={def} route={route} />;
}
