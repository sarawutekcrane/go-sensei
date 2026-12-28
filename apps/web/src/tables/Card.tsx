import type { ReactNode } from 'react';
import { rankOf, suitOf, type Card } from '@go-sensei/cards';
import type { MessageKey } from '../messages.ts';
import { useSettings } from '../settings.tsx';

/** Drawn for this project: suits on a unit square around 0, and cards on 60 by 84 units. */
const SUITS: ReactNode[] = [
  <path d="M0-.5a.24.24 0 0 1 .2.38.25.25 0 1 1-.14.42L.14.5h-.28l.08-.2A.25.25 0 1 1-.2-.12.24.24 0 0 1 0-.5z" />,
  <path d="M0-.54C.12-.32.24-.14.4 0 .24.14.12.32 0 .54-.12.32-.24.14-.4 0-.24-.14-.12-.32 0-.54z" />,
  <path d="M0 .5C-.16.26-.48.1-.48-.18c0-.32.38-.36.48-.1.1-.26.48-.22.48.1C.48.1.16.26 0 .5z" />,
  <path d="M0-.52c.14.26.46.4.46.66 0 .28-.3.32-.41.16l.1.2h-.3l.1-.2C-.16.46-.46.42-.46.14-.46-.12-.14-.26 0-.52z" />,
];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUIT_NAMES: readonly MessageKey[] = ['clubs', 'diamonds', 'hearts', 'spades'];

const Suit = ({ suit, x, y, size, turned = false }: { suit: number; x: number; y: number; size: number; turned?: boolean }) => <g transform={`translate(${x} ${y}) scale(${size})${turned ? ' rotate(180)' : ''}`}>{SUITS[suit]}</g>;

/** Where the pips of each number card go, in columns -1, 0, 1 and heights from -1 (top) to 1. */
const PIPS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, -1], [0, 1]],
  [[0, -1], [0, 0], [0, 1]],
  [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [0, 0.5], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [-1, -0.33], [1, -0.33], [0, 0], [-1, 0.33], [1, 0.33], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [0, -0.67], [-1, -0.33], [1, -0.33], [-1, 0.33], [1, 0.33], [0, 0.67], [-1, 1], [1, 1]],
];

/** Jack, queen and king: half a figure, drawn twice. */
const HATS: ReactNode[] = [
  <path className="gold" d="M22 24c0-7 14-9 17-3l-3 4z" />,
  <path className="gold" d="M21 24l1-8 4 4 4-6 4 6 4-4 1 8z" />,
  <path className="gold" d="M21 24v-8h3v3h3v-5h6v5h3v-3h3v8z" />,
];
const Figure = ({ rank }: { rank: number }) => (
  <g className="figure">
    <path d="M18 42c0-7 5-9 12-9s12 2 12 9z" />
    <path className="gold" d="M27 34h6l1 8h-8z" />
    <path className="hair" d={rank === 9 ? 'M22 24h16v8H22z' : 'M21 24h18v11H21z'} />
    <circle className="skin" cx="30" cy="27.5" r="6" />
    {rank === 11 && <path className="hair" d="M24.5 30c2 6 9 6 11 0-2 1-4-.5-5.5-.5s-3.5 1.5-5.5.5z" />}
    {HATS[rank - 9]}
  </g>
);

export function PlayingCard({ card, small = false, dim = false }: { card: Card | null; small?: boolean; dim?: boolean }) {
  const { t } = useSettings();
  if (card === null) {
    return (
      <svg className="card back" viewBox="0 0 60 84" role="img" aria-label={t('closedCard')}>
        <rect className="paper" x="0.5" y="0.5" width="59" height="83" rx="6" /><rect className="pattern" x="4" y="4" width="52" height="76" rx="4" />
        <path className="lattice" d="M4 18L18 4M4 34L34 4M4 50L50 4M4 66L56 14M6 80L56 30M22 80L56 46M38 80L56 62M42 4l14 14M26 4l30 30M10 4l46 46M4 14l52 52M4 30l50 50M4 46l34 34M4 62l18 18" />
      </svg>
    );
  }
  const [rank, suit] = [rankOf(card), suitOf(card)];
  const corner = <><text x="9.5" y="17">{RANKS[rank]}</text><Suit suit={suit} x={9} y={26.5} size={11.5} /></>;
  return (
    <svg className={`card ${suit === 1 || suit === 2 ? 'red' : 'black'} ${dim ? 'dim' : ''} ${small ? 'small' : ''}`} viewBox="0 0 60 84" role="img" aria-label={`${RANKS[rank]} ${t(SUIT_NAMES[suit]!)}`} data-card={card}>
      <rect className="paper" x="0.5" y="0.5" width="59" height="83" rx="6" />
      {small ? <><text x="24" y="34">{RANKS[rank]}</text><Suit suit={suit} x={33} y={59} size={36} /></> : (
        <>
          {corner}<g transform="rotate(180 30 42)">{corner}</g>
          {rank === 12 ? <Suit suit={suit} x={30} y={42} size={28} />
            : rank > 8 ? <><rect className="frame" x="18" y="9" width="24" height="66" rx="2" /><Figure rank={rank} /><g transform="rotate(180 30 42)"><Figure rank={rank} /></g></>
              : PIPS[rank]!.map(([x, y], i) => <Suit key={i} suit={suit} x={30 + x * 7.5} y={42 + y * 26} size={10.5} turned={y > 0} />)}
        </>
      )}
    </svg>
  );
}
