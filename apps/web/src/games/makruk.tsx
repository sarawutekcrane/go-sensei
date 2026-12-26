import { useMemo, type ReactNode } from 'react';
import type { Command, Refusal, RoomView, Side } from '@go-sensei/board';
import { BIA, COUNT, KHON, KHUN, MA, MET, NGAI, RUEA, STOP, kindOf, legalMoves, makruk, mayCount, mayStop, sideOf, type Move, type Position } from '@go-sensei/makruk';
import { BoardGameScreens } from '../boards/BoardGame.tsx';
import { MoveBoard } from '../boards/MoveBoard.tsx';
import type { BoardDef, BoardProps } from '../boards/def.ts';
import type { MessageKey } from '../messages.ts';
import { roomsOf } from '../rooms.ts';
import { useSettings } from '../settings.tsx';

const SIDES = ['side-white', 'side-black'] as const;
const NAMES: Record<number, MessageKey> = { [KHUN]: 'khun', [MET]: 'met', [KHON]: 'khon', [MA]: 'ma', [RUEA]: 'ruea', [BIA]: 'bia', [NGAI]: 'biaNgai' };

/** Drawn for this project after the turned shapes of Thai sets: ringed spires, a horse's head, a flat Ruea and shells. */
const SHAPES: Record<number, ReactNode> = {
  [KHUN]: <><path d="M24 3l3 8c5 3 7 6 6 10l-3 3 4 11h4v6H10v-6h4l4-11-3-3c-1-4 1-7 6-10z" /><path className="cut" d="M17 24h14M14 35h20M20 16h8" /></>,
  [MET]: <><path d="M24 11l3 5c5 2 6 5 5 8l-3 2 3 9h4v6H12v-6h4l3-9-3-2c-1-3 0-6 5-8z" /><path className="cut" d="M18 26.5h12M16 35h16" /></>,
  [KHON]: <><path d="M24 9c6 5 9 9 9 14 0 3-2 5-4 6l4 6h4v6H11v-6h4l4-6c-2-1-4-3-4-6 0-5 3-9 9-14z" /><path className="cut" d="M24 15v10M17 29h14M15 35h18" /></>,
  [MA]: <><path d="M16 35c0-7 5-10 6-15l-7 5-5-1 1-6 9-9 1-5 5 4c7 3 11 10 10 27h1v6H11v-6z" /><path className="cut" d="M14 35h22M27 13c4 4 5 9 5 16" /><circle className="eye" cx="21" cy="14" r="1.6" /></>,
  [RUEA]: <><path d="M8 23c0-4 7-7 16-7s16 3 16 7l-3 4 3 8v6H8v-6l3-8z" /><path className="cut" d="M8 23c0 3 7 5 16 5s16-2 16-5M8 35h32" /></>,
  [BIA]: <><circle cx="24" cy="25" r="13" /><path className="cut" d="M15 25c3-5 15-5 18 0" /></>,
  [NGAI]: <><circle cx="24" cy="25" r="13" /><path className="cut" d="M24 14v22M20 18h8M20 22h8M20 26h8M20 30h8" /><circle className="ring" cx="24" cy="25" r="17" /></>,
};
const Shape = ({ piece }: { piece: number }) => <svg className={`thai ${sideOf(piece) === 0 ? 'W' : 'B'}`} viewBox="5 3 38 40" aria-hidden="true">{SHAPES[kindOf(piece)]}</svg>;
const Piece = ({ side }: { side: Side }) => <span className={`disc-icon ${side === 0 ? 'W' : 'B'}`} aria-hidden="true" />;

function Board({ state, moves, bottom, active, legal, animate, onMove, onRefuse }: BoardProps<Position, Move>) {
  const { t } = useSettings();
  const routes = useMemo(() => legalMoves(state).map((path) => ({ path, move: path })), [state.cells, state.turn]);
  return (
    <MoveBoard className="makruk" label={`${t('makrukGame')} ${t('boardKeys')}`} bottom={bottom} routes={routes} active={active} legal={legal} animate={animate} moves={moves} last={state.last}
      piece={(at) => {
        const p = state.cells[at]!;
        return p === 0 ? null : { label: `${t(NAMES[kindOf(p)]!)} ${t(SIDES[sideOf(p)!])}`, content: <Shape piece={p} /> };
      }}
      square={(at) => ({
        label: t('rowColumn', { r: (at >> 3) + 1, c: (at % 8) + 1 }),
        className: `${state.check && sideOf(state.cells[at]!) === state.turn && kindOf(state.cells[at]!) === KHUN ? 'in-check' : ''} ${state.cells[at] ? 'full' : ''}`,
      })}
      onMove={onMove} onStuck={(at) => { if (sideOf(state.cells[at]!) === state.turn && state.check) onRefuse('answerCheck'); }} />
  );
}

/** The pieces each side has taken. */
function Taken({ state }: { state: Position }) {
  const { t } = useSettings();
  return (
    <div className="taken">
      {([0, 1] as const).map((side) => {
        const pieces = state.taken.filter((p) => sideOf(p) !== side);
        return <div key={side} role="img" aria-label={`${t('takenBy', { c: t(SIDES[side]) })} ${pieces.map((p) => t(NAMES[kindOf(p)]!)).join(' ')}`}>{pieces.map((p, i) => <Shape key={i} piece={p} />)}</div>;
      })}
    </div>
  );
}

const def: BoardDef<Position, Move> = {
  id: 'makruk',
  name: 'makrukGame',
  sides: SIDES,
  rules: ['makrukRule1', 'makrukRule2', 'makrukRule3', 'makrukRule4', 'makrukRule5', 'makrukRule6'],
  game: makruk,
  rooms: roomsOf<RoomView<Move>, Command<Move>, Refusal>({ key: 'einsun-makruk-rooms', path: '/makruk/rooms', route: 'makruk/online' }),
  worker: () => new Worker(new URL('../boards/makruk.worker.ts', import.meta.url), { type: 'module' }),
  Board,
  Piece,
  turns: true,
  Extra: Taken,
  calls: (s) => [...(mayCount(s) ? [{ label: 'startCount', move: COUNT } as const] : []), ...(mayStop(s) ? [{ label: 'stopCount', move: STOP } as const] : [])],
  facts: (s, t) => (s.count ? t(s.count.kind === 'board' ? 'countBoard' : 'countPiece', { n: s.count.n, m: s.count.limit }) : ''),
  notice: (s, t) => (!s.over && s.check ? t('inCheck', { c: t(SIDES[s.turn]) }) : null),
};

export default function MakrukGame({ route }: { route: string[] }) {
  return <BoardGameScreens def={def} route={route} />;
}
