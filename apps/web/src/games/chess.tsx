import { useMemo, useState, type ReactNode } from 'react';
import type { Command, Refusal, RoomView, Side } from '@go-sensei/board';
import { BISHOP, CLAIM, KING, KNIGHT, PAWN, QUEEN, ROOK, chess, claim, kindOf, legalMoves, sideOf, squareName, type Move, type Position } from '@go-sensei/chess';
import { BoardGameScreens } from '../boards/BoardGame.tsx';
import { MoveBoard, type Route } from '../boards/MoveBoard.tsx';
import type { BoardDef, BoardProps } from '../boards/def.ts';
import type { Options } from '../boards/options.ts';
import { Stockfish } from '../boards/stockfish.ts';
import type { MessageKey } from '../messages.ts';
import { roomsOf } from '../rooms.ts';
import { useSettings } from '../settings.tsx';
import { Sheet } from '../ui.tsx';

const SIDES = ['side-white', 'side-black'] as const;
const NAMES: Record<number, MessageKey> = { [KING]: 'king', [QUEEN]: 'queen', [BISHOP]: 'bishop', [KNIGHT]: 'knight', [ROOK]: 'rook', [PAWN]: 'pawn' };
const VALUE: Record<number, number> = { [QUEEN]: 9, [ROOK]: 5, [BISHOP]: 3, [KNIGHT]: 3, [PAWN]: 1 };

/** Drawn for this project in the manner of Staunton sets. */
const BASE = 'M10 41v-4c0-2 2-3 4-3h20c2 0 4 1 4 3v4z';
const SHAPES: Record<number, ReactNode> = {
  [KING]: <><path d="M22 3h4v4h4v4h-4v4h-4v-4h-4V7h4z" /><path d="M24 15c3-3 14-3 14 5 0 6-5 8-6 14H16c-1-6-6-8-6-14 0-8 11-8 14-5z" /><path d={BASE} /><path className="cut" d="M24 17v12M17 30h14" /></>,
  [QUEEN]: <><path d="M8 13l7 9 2-12 7 11 7-11 2 12 7-9-6 21H14z" /><path d={BASE} /><circle cx="8" cy="11" r="2.6" /><circle cx="17" cy="8" r="2.6" /><circle cx="31" cy="8" r="2.6" /><circle cx="40" cy="11" r="2.6" /><path className="cut" d="M15 30h18" /></>,
  [BISHOP]: <><circle cx="24" cy="6" r="3" /><path d="M24 9c7 5 10 10 9 15-1 3-3 4-3 10H18c0-6-2-7-3-10-1-5 2-10 9-15z" /><path d={BASE} /><path className="cut" d="M24 15v9M20 19.5h8M18 30h12" /></>,
  [KNIGHT]: <><path d="M15 34c0-7 6-9 7-14l-7 5-5-1 1-7 9-8 1-5 5 4c8 3 11 12 9 26z" /><path d={BASE} /><path className="cut" d="M28 12c4 4 5 10 4 18" /><circle className="eye" cx="21" cy="14" r="1.6" /></>,
  [ROOK]: <><path d="M12 7h5v4h4V7h6v4h4V7h5v9l-4 4 1 14H15l1-14-4-4z" /><path d={BASE} /><path className="cut" d="M16 19h16M16 30h16" /></>,
  [PAWN]: <><path d="M24 9a7 7 0 0 1 5 12c3 1 3 3 2 4h-3c0 4 2 7 5 9H15c3-2 5-5 5-9h-3c-1-1-1-3 2-4a7 7 0 0 1 5-12z" /><path d={BASE} /></>,
};
const Shape = ({ piece }: { piece: number }) => <svg className={`staunton ${sideOf(piece) === 0 ? 'W' : 'B'}`} viewBox="3 1 42 42" aria-hidden="true">{SHAPES[kindOf(piece)]}</svg>;
const Piece = ({ side }: { side: Side }) => <span className={`disc-icon ${side === 0 ? 'W' : 'B'}`} aria-hidden="true" />;

function Board({ state, moves, bottom, active, legal, animate, options, onMove, onRefuse }: BoardProps<Position, Move>) {
  const { t } = useSettings();
  const [asking, setAsking] = useState<readonly Route<Move>[] | null>(null);
  const routes = useMemo(() => legalMoves(state).map((m) => ({ path: m.slice(0, 2), move: m })), [state]);
  return (
    <>
      <MoveBoard className="chess" label={`${t('chessGame')} ${t('boardKeys')}`} bottom={bottom} routes={routes} active={active} legal={legal} animate={animate} moves={moves} last={state.last}
        piece={(at) => {
          const p = state.cells[at]!;
          return p === 0 ? null : { label: `${t(NAMES[kindOf(p)]!)} ${t(SIDES[sideOf(p)!])}`, content: <Shape piece={p} /> };
        }}
        square={(at) => {
          const name = squareName(at);
          return {
            label: name,
            className: `${state.check && sideOf(state.cells[at]!) === state.turn && kindOf(state.cells[at]!) === KING ? 'in-check' : ''} ${state.cells[at] ? 'full' : ''}`,
            corner: options.coords && <>{at % 8 === (bottom === 0 ? 0 : 7) && <i className="rank">{name[1]}</i>}{at >> 3 === (bottom === 0 ? 7 : 0) && <i className="file">{name[0]}</i>}</>,
          };
        }}
        onMove={onMove} onStuck={(at) => { if (sideOf(state.cells[at]!) === state.turn && state.check) onRefuse('answerCheck'); }} choose={(all) => setAsking(all)} />
      {asking && active && (
        <Sheet title={t('promoteTo')} onClose={() => setAsking(null)}>
          <div className="promotions">
            {asking.map(({ move }) => <button key={move[2]} className="btn" onClick={() => { setAsking(null); onMove(move); }}><Shape piece={move[2]! + state.turn * 8} />{t(NAMES[move[2]!]!)}</button>)}
          </div>
        </Sheet>
      )}
    </>
  );
}

/** The pieces each side has taken, and who is ahead by their usual values. */
function Taken({ state, options }: { state: Position; options: Options }) {
  const { t } = useSettings();
  const worth = (side: Side) => state.cells.reduce((n, p) => n + (sideOf(p) === side ? VALUE[kindOf(p)] ?? 0 : 0), 0);
  return (
    <div className="taken">
      {([0, 1] as const).map((side) => {
        const pieces = state.taken.filter((p) => sideOf(p) !== side).sort((a, b) => kindOf(a) - kindOf(b));
        const lead = worth(side) - worth(side === 0 ? 1 : 0);
        return (
          <div key={side} role="img" aria-label={`${t('takenBy', { c: t(SIDES[side]) })} ${pieces.map((p) => t(NAMES[kindOf(p)]!)).join(' ')}${options.material && lead > 0 ? ` +${lead}` : ''}`}>
            {pieces.map((p, i) => <Shape key={i} piece={p} />)}{options.material && lead > 0 && <b>+{lead}</b>}
          </div>
        );
      })}
    </div>
  );
}

const def: BoardDef<Position, Move> = {
  id: 'chess',
  name: 'chessGame',
  sides: SIDES,
  rules: ['chessRule1', 'chessRule2', 'chessRule3', 'chessRule4', 'chessRule5'],
  game: chess,
  rooms: roomsOf<RoomView<Move>, Command<Move>, Refusal>({ key: 'einsun-chess-rooms', path: '/chess/rooms', route: 'chess/online' }),
  worker: () => new Stockfish(),
  engine: 'Stockfish 19 Lite',
  Board,
  Piece,
  turns: true,
  toggles: [{ key: 'coords', label: 'showCoords' }, { key: 'material', label: 'showMaterial' }],
  Extra: Taken,
  calls: (s) => (claim(s) ? [{ label: 'claimDraw', move: CLAIM }] : []),
  facts: (s, t) => (s.quiet >= 60 && !s.over ? t('quietMoves', { n: Math.floor(s.quiet / 2) }) : ''),
  notice: (s, t) => (!s.over && s.check ? t('inCheck', { c: t(SIDES[s.turn]) }) : null),
};

export default function ChessGame({ route }: { route: string[] }) {
  return <BoardGameScreens def={def} route={route} />;
}
