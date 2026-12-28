import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { rankOf, type Card, type TableCommand, type TableRefusal, type TableView } from '@go-sensei/cards';
import { dummy, fits, kindOf, knockPoints, knocks, laidBy, lastKnocks, takes, type Account, type Action, type Hand, type Knock, type Options, type View } from '@go-sensei/dummy';
import type { MessageKey } from '../messages.ts';
import { useDropOnTurn, useWide } from '../MatchScreen.tsx';
import { roomsOf } from '../rooms.ts';
import { useSettings } from '../settings.tsx';
import { PlayingCard } from '../tables/Card.tsx';
import type { TableDef, TableProps } from '../tables/def.ts';
import { TableGameScreens } from '../tables/TableGame.tsx';
import { Countdown } from '../tables/TableScreen.tsx';
import { Choice, Sheet } from '../ui.tsx';

type Props = TableProps<Options, Action, View>;
const byRank = (a: Card, b: Card) => rankOf(a) - rankOf(b) || a - b;
const number = (n: number) => (n < 0 ? `−${-n}` : String(n));

/** The player's cards. They can be marked by tapping and moved by dragging; their order is this device's own. */
function OwnHand({ owner, cards, picked, pick }: { owner: string; cards: readonly Card[]; picked: readonly Card[]; pick: Props['pick'] }) {
  const { t } = useSettings();
  const [order, setOrder] = useState<readonly Card[]>(() => [...cards].sort(byRank));
  // Cards that left the hand go away, new ones come to the end.
  const shown = useMemo(() => [...order.filter((c) => cards.includes(c)), ...cards.filter((c) => !order.includes(c))], [order, cards]);
  useEffect(() => {
    if (picked.some((c) => !cards.includes(c))) pick(picked.filter((c) => cards.includes(c)));
  }, [cards]);
  const place = useRef<HTMLDivElement>(null);
  const drag = useRef<{ card: Card; x: number; y: number; moving: boolean } | null>(null);
  const [held, setHeld] = useState<Card | null>(null);
  const wide = useWide();
  useDropOnTurn(() => {
    drag.current = null;
    setHeld(null);
  });
  const rows = Math.max(1, Math.ceil(shown.length / (wide ? 16 : 10)));
  const each = Math.ceil(shown.length / rows);

  const down = (e: PointerEvent, card: Card) => {
    drag.current = { card, x: e.clientX, y: e.clientY, moving: false };
  };
  const move = (e: globalThis.PointerEvent) => {
    const d = drag.current;
    if (!d || (!d.moving && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10)) return;
    d.moving = true;
    setHeld(d.card);
    // The place under the finger, by the same arithmetic that places the cards in the style sheet.
    const area = place.current!.getBoundingClientRect();
    const width = place.current!.querySelector('button')!.offsetWidth;
    const row = Math.min(rows - 1, Math.max(0, Math.floor(((e.clientY - area.top) / area.height) * rows)));
    const count = Math.min(each, shown.length - row * each);
    const gap = Math.min(width + 4, (area.width - width) / Math.max(1, count - 1));
    const left = area.left + (area.width - width - gap * (count - 1)) / 2;
    const to = row * each + Math.min(count - 1, Math.max(0, Math.floor((e.clientX - left) / gap)));
    const rest = shown.filter((c) => c !== d.card);
    setOrder([...rest.slice(0, to), d.card, ...rest.slice(to)]);
  };
  const up = () => {
    if (drag.current?.moving) setTimeout(() => setHeld(null)); // After the click that ends the drag, which must not mark the card.
    drag.current = null;
  };
  // On the window, because a card that changes its place in the page loses the pointer.
  useEffect(() => {
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
    };
  });
  return (
    <div className="own-hand">
      <div className="hand-tools">
        <span>{t('yourHand', { c: owner })}</span>
        <button className="btn quiet" onClick={() => setOrder([...cards].sort(byRank))}>{t('sortRank')}</button>
        <button className="btn quiet" onClick={() => setOrder([...cards].sort((a, b) => a - b))}>{t('sortSuit')}</button>
      </div>
      <div className="hand-cards" ref={place} style={{ '--rows': rows } as React.CSSProperties} data-testid="hand">
        {shown.map((card, i) => {
          const row = Math.floor(i / each);
          const count = Math.min(each, shown.length - row * each);
          const on = picked.includes(card);
          return (
            <button key={card} data-hand={card} aria-pressed={on} className={`${on ? 'on' : ''} ${held === card ? 'held' : ''}`}
              style={{ '--row': row, '--shift': i - row * each - (count - 1) / 2, '--gaps': Math.max(1, count - 1), zIndex: i } as React.CSSProperties}
              onPointerDown={(e) => down(e, card)}
              onClick={() => { if (held === null) pick(on ? picked.filter((c) => c !== card) : [...picked, card]); }}>
              <PlayingCard card={card} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Felt({ view, name, at, act, picked, pick }: Props) {
  const { t } = useSettings();
  const { seats, you, hand, playing, settings, spent } = view;
  const [taking, setTaking] = useState<Card | null>(null);
  const time = settings.time === null ? null : settings.time * 1000 - spent;
  const mine = hand?.players.find((p) => p.seat === you)?.cards ?? [];
  const canTake = act && hand?.phase === 'draw' && !hand.opening;
  const ways = useMemo(() => new Map(canTake ? hand.pile.map((c) => [c, takes(mine, hand.pile, c)] as const) : []), [view.version, !!canTake]);
  const one = act && hand?.phase === 'play' && picked.length === 1 && mine.length > 1 && hand.players.find((p) => p.seat === you)!.born ? picked[0]! : null;
  const pile = useRef<HTMLDivElement>(null);
  useEffect(() => {
    pile.current?.scrollTo({ left: pile.current.scrollWidth });
  }, [hand?.pile.length]);

  const seat = (i: number) => {
    const s = seats[i];
    const p = s || playing ? hand?.players.find((x) => x.seat === i) : undefined;
    const active = playing && hand?.turn === i;
    return (
      <div key={i} className={`poker-seat ${active ? 'active' : ''} ${!playing && hand?.result?.winners.includes(i) ? 'won' : ''} ${s ? '' : 'free'}`} data-testid={`seat-${i}`}>
        <div className="seat-text">
          <strong>{s || p ? name(i) : t('freeSeat')}</strong>
          {s && <span>{t('points', { n: number(s.score) })}</span>}
          <small>{active && time !== null && <Countdown at={at} ms={time} />} {s && !s.present ? t('awayNow') : p?.born && t('bornMark')}</small>
        </div>
        {p && playing && <span className="count" role="img" aria-label={t('cardsLeft', { n: p.count })}><PlayingCard card={null} /><b>{p.count}</b></span>}
        {hand?.dealer === i && <i className="dealer" role="img" aria-label={t('dealerButton')}>D</i>}
      </div>
    );
  };
  // Play goes counterclockwise, so the next player sits on the right.
  const others = Array.from({ length: seats.length - 1 }, (_, i) => (you + 1 + i) % seats.length).reverse();
  const fault = hand?.thrown?.kind ? hand.thrown : null;
  return (
    <div className="felt dummy-felt">
      <div className="others">{others.map(seat)}</div>
      <div className="groups-on-table" role="group" aria-label={t('onTable')} data-testid="groups">
        {hand?.groups.map((g, i) => {
          const open = one !== null && fits(g, one);
          return (
            <button key={i} className={`card-group ${open ? 'open' : ''} ${g.owner === you ? 'mine' : ''}`} disabled={!open} aria-label={`${t('groupOf', { c: name(g.owner) })}`} onClick={() => { act!({ type: 'lay', card: one!, onto: i }); pick([]); }}>
              <span>{g.cards.map(({ card }) => <i key={card} className={card === hand.head ? 'head' : ''}><PlayingCard card={card} small /></i>)}</span>
              <small>{name(g.owner)}</small>
            </button>
          );
        })}
      </div>
      <p className="felt-line" role="status">{fault && t('faultNow', { c: name(fault.seat), f: t(`fault-${fault.kind!}`) })}</p>
      <div className="discard-row">
        <span className="stock-pile" role="img" aria-label={t('stockLeft', { n: hand?.stock ?? 0 })}>{!!hand?.stock && <PlayingCard card={null} />}<b data-testid="stock">{hand?.stock ?? ''}</b></span>
        <div className="pile" ref={pile} role="group" aria-label={t('discards')} data-testid="pile">
          {hand?.pile.map((card) => (
            <button key={card} className={`${ways.get(card)?.length ? 'open' : ''} ${card === hand.head ? 'head' : ''}`} disabled={!ways.get(card)?.length} aria-label={card === hand.head ? t('headCard') : undefined} onClick={() => setTaking(card)}><PlayingCard card={card} /></button>
          ))}
        </div>
      </div>
      <OwnHand key={view.hands} owner={name(you)} cards={mine} picked={picked} pick={pick} />
      {taking !== null && canTake && ways.get(taking) && (
        <Sheet title={t('takeTitle', { n: hand.pile.length - hand.pile.indexOf(taking) })} onClose={() => setTaking(null)}>
          <p className="help">{t('takeHelp')}</p>
          {ways.get(taking)!.map((group) => <button key={group.join()} className="btn card-choice" onClick={() => { setTaking(null); act({ type: 'take', card: taking, group }); }}>{group.map((c) => <PlayingCard key={c} card={c} small />)}</button>)}
        </Sheet>
      )}
    </div>
  );
}

function Controls({ view: { hand, version, you }, name, act, picked, pick }: Props) {
  const { t } = useSettings();
  const [asking, setAsking] = useState<'knock' | 'where' | null>(null);
  const { turn, phase, players, groups, pile, head, opening } = hand!;
  const me = players.find((p) => p.seat === you);
  const mine = me?.cards ?? [];
  const my = !!me && turn === you;
  /** One way to knock for each card that may stay behind. */
  const ways = useMemo(() => {
    const best = new Map<Card, Knock & { take?: { card: Card; group: readonly Card[] } }>();
    if (!my || phase === 'draw') return best;
    const laid = laidBy(groups, you);
    for (const k of phase === 'last' ? lastKnocks(mine, pile, groups) : knocks(mine, groups, !groups.some((g) => g.owner === you))) {
      const old = best.get(k.down);
      if (!old || knockPoints(k, laid, head) > knockPoints(old, laid, head)) best.set(k.down, k);
    }
    return best;
  }, [version, my]);
  useEffect(() => setAsking(null), [version]);
  if (!my) return <p className="turn-line" role="status">{turn !== null && t('turnIs', { c: name(turn) })}</p>;

  const send = (a: Action) => {
    act!(a);
    pick([]);
  };
  const knock = <button className={`btn ${ways.size > 0 ? 'primary' : ''}`} disabled={!act || ways.size === 0} onClick={() => setAsking('knock')}>{t('knock')}</button>;
  const spots = picked.length === 1 && me.born && mine.length > 1 ? groups.flatMap((g, i) => (fits(g, picked[0]!) ? [i] : [])) : [];
  const text: MessageKey = phase === 'draw' ? (opening ? 'drawFirst' : 'drawOrTake') : phase === 'last' ? 'lastChance' : asking === 'where' ? 'layWhere' : mine.length === 1 ? 'mustKnock' : me.born ? 'layOrThrow' : 'notBorn';
  return (
    <>
      <p className="turn-line" role="status"><strong>{t('turnIs', { c: name(you) })}</strong> <span>{t(text)}</span></p>
      <div className="tools">
        {phase === 'draw' && <button className="btn primary" disabled={!act} onClick={() => send({ type: 'draw' })}>{t('drawCard')}</button>}
        {phase === 'last' && <>{knock}<button className="btn" disabled={!act} onClick={() => send({ type: 'pass' })}>{t('noKnock')}</button></>}
        {phase === 'play' && (
          <>
            <button className="btn" disabled={!act || !me.born || picked.length >= mine.length || kindOf(picked) === null} onClick={() => send({ type: 'meld', cards: picked })}>{t('meld')}</button>
            <button className="btn" disabled={!act || spots.length === 0} onClick={() => (spots.length === 1 ? send({ type: 'lay', card: picked[0]!, onto: spots[0]! }) : setAsking('where'))}>{t('layOff')}</button>
            <button className="btn" disabled={!act || picked.length !== 1 || mine.length < 2} onClick={() => send({ type: 'discard', card: picked[0]! })}>{t('throwCard')}</button>
            {knock}
          </>
        )}
      </div>
      {asking === 'knock' && (
        <Sheet title={t('knockTitle')} onClose={() => setAsking(null)}>
          <div className="knock-choices">
            {[...ways.values()].sort((a, b) => byRank(a.down, b.down)).map(({ down, use, take }) => <button key={down} className="btn card-choice" onClick={() => send({ type: 'knock', down, use, ...(take && { take }) })}><PlayingCard card={down} /></button>)}
          </div>
        </Sheet>
      )}
    </>
  );
}

/** The round's account of every player, best score first. */
function Result({ view: { hand, options, finished }, name }: Props) {
  const { t } = useSettings();
  const { knocker, kind, accounts, winners } = hand!.result!;
  const parts = (a: Account) => [
    t('sumTable', { n: a.laid }), a.head > 0 && t('sumHead', { n: a.head }), a.down > 0 && t('sumDown', { n: a.down }), a.bonus > 0 && t('sumBonus', { n: a.bonus }),
    a.seat === knocker && a.times > 1 && `×${a.times}`, a.loss > 0 && t(a.lossTimes === 2 ? 'sumTwice' : 'sumHand', { n: a.loss }),
    ...[...new Set(a.penalties.map((p) => p.kind))].map((kind) => `${t(`fault-${kind}`)} −${50 * a.penalties.filter((p) => p.kind === kind).length}`),
  ].filter(Boolean).join(' · ');
  const top = Math.max(...accounts.map((a) => a.total));
  return (
    <div role="status" data-testid="hand-result">
      {finished && options.mode === 'target' && <h2>{t('matchWon', { c: name(accounts.find((a) => a.total === top)!.seat) })}</h2>}
      {knocker === null && <p className="help">{t('noKnockEnd')}</p>}
      <ul className="accounts">
        {[...accounts].sort((a, b) => b.net - a.net).map((a) => (
          <li key={a.seat}>
            <strong>{name(a.seat)}</strong>
            <em>{a.seat === knocker ? t(`knock-${kind!}`) : winners.includes(a.seat) ? t(winners.length > 1 ? 'roundDrawn' : 'bestPoints') : ''}</em>
            <b>{a.net > 0 ? '+' : ''}{number(a.net)}</b>
            <small>{parts(a)}</small><small>{t('sumTotal', { n: number(a.total) })}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OptionsForm({ value, onChange }: { value: Options; onChange: (o: Options) => void }) {
  const { t } = useSettings();
  return (
    <>
      <Choice<Options['mode']> label={t('dummyMode')} value={value.mode} onChange={(mode) => onChange({ ...value, mode })}
        options={[{ value: 'single', text: t('modeSingle') }, { value: 'target', text: t('modeTarget') }, { value: 'open', text: t('modeOpen') }]} />
      {value.mode === 'target' && <label className="field"><span>{t('targetPoints')}</span><input className="number" type="number" inputMode="numeric" min={50} max={10_000} value={value.target || ''} onChange={(e) => onChange({ ...value, target: Math.floor(Number(e.target.value)) })} /></label>}
      <p className="help">{t('pointsNote')}</p>
    </>
  );
}

const def: TableDef<Hand, Options, Action, View> = {
  id: 'dummy',
  name: 'dummyGame',
  rules: ['dummyRule1', 'dummyRule2', 'dummyRule3', 'dummyRule4', 'dummyRule5', 'dummyRule6', 'dummyRule7', 'dummyRule8', 'pointsNote'],
  game: dummy,
  first: dummy.usual,
  places: 4,
  rooms: roomsOf<TableView<View, Options>, TableCommand<Action>, TableRefusal>({ key: 'einsun-dummy-rooms', path: '/dummy/rooms', route: 'dummy/online' }),
  OptionsForm,
  summary: (o, t) => (o.mode === 'target' ? t('dummySummaryTarget', { n: o.target }) : t(o.mode === 'single' ? 'modeSingle' : 'modeOpen')),
  Felt,
  Controls,
  Result,
  turnOf: (hand) => hand.turn,
  won: (hand, seat) => !!hand.result?.winners.includes(seat),
};

export default function DummyGame({ route }: { route: string[] }) {
  return <TableGameScreens def={def} route={route} />;
}
