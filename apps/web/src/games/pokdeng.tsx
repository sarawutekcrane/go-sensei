import { useEffect, useState } from 'react';
import type { TableCommand, TableRefusal, TableView } from '@go-sensei/cards';
import { KINDS, MOST, pokdeng, type Action, type Hand, type Options, type Value, type View } from '@go-sensei/pokdeng';
import type { MessageKey } from '../messages.ts';
import { useMyName } from '../nickname.tsx';
import { roomsOf } from '../rooms.ts';
import { useSettings } from '../settings.tsx';
import { PlayingCard } from '../tables/Card.tsx';
import type { TableDef, TableProps } from '../tables/def.ts';
import { TableGameScreens } from '../tables/TableGame.tsx';
import { Countdown } from '../tables/TableScreen.tsx';
import { Choice, Sheet } from '../ui.tsx';

type Props = TableProps<Options, Action, View>;
const chips = (n: number) => n.toLocaleString('en-US');
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${chips(Math.abs(n))}`;

/** Where the other chairs are, clockwise from the player's left, by how many there are. */
const PLACES: readonly (readonly string[])[] = [
  [], ['t'], ['tl', 'tr'], ['tl', 't', 'tr'], ['l', 'tl', 'tr', 'r'], ['l', 'tl', 't', 'tr', 'r'], ['ll', 'l', 'tl', 'tr', 'r', 'rr'], ['ll', 'l', 'tl', 't', 'tr', 'r', 'rr'],
];

/** The hand in words: its kind or points, and its deng. */
function useValueText() {
  const { t } = useSettings();
  return ({ kind, points, times }: Value, short = false) => `${kind === 'points' ? t('pdPoints', { n: points }) : t(`pd-${kind}`)}${times > 1 ? ` ${short ? `×${times}` : t('pdTimes', { n: times })}` : ''}`;
}

function Felt({ view, name, at, act }: Props) {
  const { t } = useSettings();
  const valueText = useValueText();
  const { seats, you, hand, playing, hands, settings, spent } = view;
  // A second card can be tapped while the first is still on its way to the server.
  const [tapped, setTapped] = useState<readonly string[]>([]);
  const closed = hand?.legal?.open ?? [];
  const next = closed.find((n) => tapped.includes(`${hands}-${n}`));
  useEffect(() => {
    if (act && next !== undefined) act({ type: 'open', cards: [next] });
  }, [!!act, next]);
  const time = settings.time === null ? null : settings.time * 1000 - spent;
  const seat = (i: number, area: string) => {
    const s = seats[i];
    const p = s || playing ? hand?.players.find((x) => x.seat === i) : undefined; // A chair given up after the round is free at once.
    const opening = playing && hand?.phase === 'open';
    const active = playing && (opening ? !!p?.down : hand?.turn === i);
    const own = i === you;
    const result = hand?.result?.find((r) => r.seat === i);
    const state = result ? signed(result.change) : opening && p ? t(p.down ? 'pdOpening' : 'pdOpened') : p?.did === 'draw' ? t('pdDrew') : p?.did === 'stay' ? t('pdStayed') : '';
    return (
      <div key={i} className={`poker-seat ${own ? 'own' : ''} ${active ? 'active' : ''} ${!playing && (result?.change ?? 0) > 0 ? 'won' : ''} ${s ? '' : 'free'}`} style={{ gridArea: area }} data-testid={`seat-${i}`}>
        <div className="seat-text">
          <strong>{s || p ? name(i) : t('freeSeat')}</strong>
          {(s || p) && <span className="stack">{chips(playing && p ? p.before : s?.score ?? 0)}</span>}
          <small>{active && time !== null ? <Countdown at={at} ms={time} /> : s && !s.present ? t('awayNow') : state}</small>
        </div>
        {!!p?.count && (
          <div className="pd-hand">
            <div className="hole">{Array.from({ length: p.count }, (_, n) => {
              const card = p.cards?.[n] ?? null;
              const face = <PlayingCard key={`${hands}-${n}-${card === null}`} card={card} small={!own} />;
              if (!own || card !== null || !closed.includes(n) || seats[you]?.auto) return face;
              const id = `${hands}-${n}`;
              return <button key={`${id}-open`} className="turn-card" aria-label={t('pdOpenCard', { n: n + 1 })} aria-busy={tapped.includes(id)} onClick={() => setTapped([...tapped.slice(-2), id])}>{face}</button>;
            })}</div>
            <b className="pd-value" data-testid={`value-${i}`}>{p.value ? valueText(p.value, !own) : ''}</b>
          </div>
        )}
        {hand?.dealer === i && <i className="dealer" role="img" aria-label={t('pdDealer')}>D</i>}
        {!!p?.amount && <span className="bet" role="img" aria-label={t('pdAmountOf', { n: chips(p.amount) })}>{chips(p.amount)}</span>}
      </div>
    );
  };
  const others = Array.from({ length: seats.length - 1 }, (_, i) => (you + 1 + i) % seats.length);
  return (
    <div className={`felt pokdeng-felt ${others.length < 6 ? 'few' : others.length === 7 ? 'odd' : ''}`}>
      {others.map((i, n) => seat(i, PLACES[others.length]![n]!))}
      <p className="pd-middle">{hand && (hand.options.rounds === null ? '' : t('pdRoundOf', { n: hand.round, m: hand.options.rounds }))}</p>
      {seat(you, 'own')}
    </div>
  );
}

function Controls(props: Props) {
  const { t } = useSettings();
  const { view: { hand, version, you }, name, act } = props;
  const { phase, turn, legal, dealer, players } = hand!;
  const [looking, setLooking] = useState(false);
  useEffect(() => setLooking(false), [turn]);
  const my = turn === you;
  const me = players.find((p) => p.seat === you);
  if (phase === 'amounts' && my && legal?.amount) return <Amount key={version} {...props} />;
  const left = players.filter((p) => p.down > 0 && p.seat !== you);
  const line = legal?.open.length ? <><strong>{t('pdTapCards')}</strong>{phase === 'open' && <> <span>{t('pdOpenedOf', { n: players.filter((p) => p.down === 0).length, m: players.length })}</span></>}</>
    : phase === 'open' ? <>{left.length === 1 ? t('pdWaitOne', { c: name(left[0]!.seat) }) : t('pdWaitMany', { n: left.length })}</>
    : my ? <><strong>{t('turnIs', { c: name(you) })}</strong> <span>{t(dealer === you ? 'pdDealerTurn' : 'pdYourTurn')}</span></>
    : <>{turn !== null && t(phase === 'amounts' ? 'pdPutting' : 'turnIs', { c: name(turn) })}{me?.did === 'pok' && ` · ${t('pdNoDraw', { c: name(you) })}`}</>;
  const closed = legal?.reveal ?? [];
  // The buttons keep their places for the whole round; only what is allowed now can be pressed.
  return (
    <>
      <p className="turn-line" role="status">{line}</p>
      <div className="tools pd-tools">
        <button className="btn primary" disabled={!act || !legal?.draw} onClick={() => act!({ type: 'draw' })}>{t('pdDraw')}</button>
        <button className="btn" disabled={!act || !legal?.draw} onClick={() => act!({ type: 'stay' })}>{t('pdStay')}</button>
        {dealer === you && <button className="btn" disabled={!act || closed.length === 0} onClick={() => setLooking(true)}>{t('pdReveal')}</button>}
      </div>
      {looking && closed.length > 0 && <Reveal seats={closed} name={name} onClose={() => setLooking(false)} onReveal={(seats) => { setLooking(false); act?.({ type: 'reveal', seats }); }} />}
    </>
  );
}

/** The dealer chooses whose hands everyone may see. */
function Reveal({ seats, name, onReveal, onClose }: { seats: readonly number[]; name: Props['name']; onReveal: (seats: number[]) => void; onClose: () => void }) {
  const { t } = useSettings();
  const [chosen, setChosen] = useState<readonly number[]>([]);
  return (
    <Sheet title={t('pdRevealTitle')} onClose={onClose}>
      <p className="help">{t('pdRevealHelp')}</p>
      <div className="toggles">
        {seats.map((s) => <label key={s} className="toggle"><span>{name(s)}</span><input type="checkbox" checked={chosen.includes(s)} onChange={(e) => setChosen(e.target.checked ? [...chosen, s] : chosen.filter((x) => x !== s))} /></label>)}
      </div>
      <div className="row">
        <button className="btn" onClick={() => onReveal([...seats])}>{t('pdRevealAll')}</button>
        <button className="btn primary" disabled={chosen.length === 0} onClick={() => onReveal([...chosen])}>{t('pdRevealChosen')}</button>
      </div>
    </Sheet>
  );
}

/** Chips for this round, before any card is dealt. */
function Amount({ view: { hand, options, you }, name, act }: Props) {
  const { t } = useSettings();
  const { min, max } = hand!.legal!.amount!;
  const [amount, setAmount] = useState(min);
  const step = Math.max(1, options.min);
  const set = (n: number) => setAmount(Math.min(max, Math.max(min, Math.round(n))));
  return (
    <div className="poker-actions">
      <p className="turn-line" role="status"><strong>{t('turnIs', { c: name(you) })}</strong> <span>{t('pdAmountHelp', { n: chips(amount * MOST) })}</span></p>
      <div className="raise-row">
        <button className="btn" aria-label={`−${step}`} disabled={amount <= min} onClick={() => set(amount - step)}>−</button>
        <input type="range" aria-label={t('pdAmount')} min={min} max={max} value={amount} disabled={min === max} onChange={(e) => set(Number(e.target.value))} />
        <button className="btn" aria-label={`+${step}`} disabled={amount >= max} onClick={() => set(amount + step)}>+</button>
      </div>
      <div className="tools"><button className="btn primary" disabled={!act} onClick={() => act!({ type: 'amount', amount })}>{t('pdConfirm', { n: chips(amount) })}</button></div>
    </div>
  );
}

/** Everyone's hand, what it paid, and what the table has brought them so far. */
function Result({ view: { hand, seats, finished }, name }: Props) {
  const { t } = useSettings();
  const valueText = useValueText();
  const { result, players, dealer } = hand!;
  // Whoever left after the round has no total any more; it is not passed on to the next person in the chair.
  const rows = result!.map((r) => ({ ...r, value: players.find((p) => p.seat === r.seat)!.value!, net: seats[r.seat]?.net ?? null, now: seats[r.seat]?.score ?? null }));
  const best = (net: number) => 1 + rows.filter((r) => r.net !== null && r.net > net).length;
  const order = finished ? [...rows].sort((a, b) => (b.net ?? -Infinity) - (a.net ?? -Infinity)) : [...rows].sort((a, b) => b.change - a.change);
  return (
    <>
      {finished && <p><strong>{t('pdFinal')}</strong></p>}
      <ul className="accounts" role="status" data-testid="hand-result">
        {order.map(({ seat, times, change, value, net, now }) => (
          <li key={seat} className={finished ? (net !== null && best(net) === 1 ? 'winner' : '') : change > 0 ? 'winner' : ''}>
            <strong>{finished && net !== null && `${t('pdPlace', { n: best(net) })} · `}{name(seat)}</strong>
            <em>{seat === dealer ? t('pdDealer') : t(times > 0 ? 'pdWon' : times < 0 ? 'pdLost' : 'pdTie')}</em>
            <b>{signed(change)}</b>
            <small>{valueText(value)}</small><small>{now !== null && t('chipsNow', { n: chips(now) })}{net !== null && ` · ${t('pdNet', { n: signed(net) })}`}</small>
          </li>
        ))}
      </ul>
    </>
  );
}

const STACKS = [500, 1000, 2000];
const AMOUNTS = [5, 10, 20];
const ROUNDS = [1, 5, 10];

function OptionsForm({ value, onChange, places }: { value: Options; onChange: (o: Options) => void; places: number }) {
  const { t } = useSettings();
  const me = useMyName();
  const [ownStack, setOwnStack] = useState(!STACKS.includes(value.stack));
  const [ownAmount, setOwnAmount] = useState(!AMOUNTS.includes(value.min));
  const [ownRounds, setOwnRounds] = useState(value.rounds !== null && !ROUNDS.includes(value.rounds));
  const same = value.min === value.max;
  const [free, setFree] = useState(!same);
  const change = (c: Partial<Options>) => onChange({ ...value, ...c });
  const number = (label: MessageKey, now: number, set: (n: number) => void, most = 100_000) => (
    <label className="field"><span>{t(label)}</span><input className="number" type="number" inputMode="numeric" min={1} max={most} value={now || ''} onChange={(e) => set(Math.floor(Number(e.target.value)))} /></label>
  );
  const need = value.min * MOST * (places - 1);
  return (
    <>
      <Choice<number> label={t('startChips')} value={ownStack ? 0 : value.stack} onChange={(n) => { setOwnStack(n === 0); if (n) change({ stack: n }); }}
        options={[...STACKS.map((n) => ({ value: n, text: chips(n) })), { value: 0, text: t('customBlinds') }]} />
      {ownStack && number('startChips', value.stack, (stack) => change({ stack }), 1_000_000)}
      <Choice<'same' | 'own'> label={t('pdAmounts')} value={free ? 'own' : 'same'} onChange={(v) => { setFree(v === 'own'); change({ max: v === 'own' ? value.min * 5 : value.min }); }}
        options={[{ value: 'same', text: t('pdSame') }, { value: 'own', text: t('pdOwn') }]} />
      <Choice<number> label={t(free ? 'pdLeast' : 'pdAmount')} value={ownAmount ? 0 : value.min} onChange={(n) => { setOwnAmount(n === 0); if (n) change({ min: n, max: free ? Math.max(n, value.max) : n }); }}
        options={[...AMOUNTS.map((n) => ({ value: n, text: String(n) })), { value: 0, text: t('customBlinds') }]} />
      {ownAmount && number(free ? 'pdLeast' : 'pdAmount', value.min, (min) => change({ min, max: free ? value.max : min }))}
      {free && number('pdMost', value.max, (max) => change({ max }))}
      <p className="help">{t('pdCover', { n: chips(need) })}</p>
      <Choice<number> label={t('pdRounds')} value={ownRounds ? -1 : value.rounds ?? 0} onChange={(n) => { setOwnRounds(n < 0); if (n >= 0) change({ rounds: n || null }); }}
        options={[...ROUNDS.map((n) => ({ value: n, text: String(n) })), { value: 0, text: t('pdOpenEnd') }, { value: -1, text: t('customBlinds') }]} />
      {ownRounds && number('pdRounds', value.rounds ?? 0, (rounds) => change({ rounds }), 100)}
      <label className="field"><span>{t('pdFirstDealer')}</span>
        <select value={value.dealer !== null && value.dealer < places ? value.dealer : -1} onChange={(e) => change({ dealer: Number(e.target.value) < 0 ? null : Number(e.target.value) })}>
          <option value={-1}>{t('randomColor')}</option>
          {Array.from({ length: places }, (_, i) => <option key={i} value={i}>{i === 0 ? me : t('chair', { n: i + 1 })}</option>)}
        </select>
      </label>
      <Choice<'stay' | 'move'> label={t('pdDealerWay')} value={value.rotate ? 'move' : 'stay'} onChange={(v) => change({ rotate: v === 'move' })} options={[{ value: 'move', text: t('pdMoves') }, { value: 'stay', text: t('pdStays') }]} />
      <Choice<'cw' | 'ccw'> label={t('pdDirection')} value={value.clockwise ? 'cw' : 'ccw'} onChange={(v) => change({ clockwise: v === 'cw' })} options={[{ value: 'cw', text: t('pdClockwise') }, { value: 'ccw', text: t('pdCounter') }]} />
      <label className="toggle"><span>{t('allowRefill')}</span><input type="checkbox" role="switch" checked={value.refill} onChange={(e) => change({ refill: e.target.checked })} /></label>
      <p className="help">{t('chipsNote')}</p>
    </>
  );
}

function Help() {
  const { t } = useSettings();
  return <><p><strong>{t('handRanks')}</strong></p><ol className="hand-ranks">{[...KINDS].reverse().map((k) => <li key={k}>{t(k === 'points' ? 'pdOrdinary' : `pdHelp-${k}`)}</li>)}</ol></>;
}

const def: TableDef<Hand, Options, Action, View> = {
  id: 'pokdeng',
  name: 'pokdengGame',
  rules: ['pdRule1', 'pdRule2', 'pdRule3', 'pdRule4', 'pdRule5', 'chipsNote'],
  Help,
  game: pokdeng,
  first: pokdeng.usual,
  places: 4,
  rooms: roomsOf<TableView<View, Options>, TableCommand<Action>, TableRefusal>({ key: 'einsun-pokdeng-rooms', path: '/pokdeng/rooms', route: 'pokdeng/online' }),
  OptionsForm,
  summary: (o, t) => t('pdSummary', { b: o.min === o.max ? chips(o.min) : `${chips(o.min)}–${chips(o.max)}`, n: chips(o.stack) }),
  needs: 'pdNeeds',
  Felt,
  Controls,
  Result,
  turnOf: (hand) => hand.turn,
  dealerOf: (hand) => hand.dealer,
  mayAct: (hand) => hand.legal !== null,
  won: (hand, seat) => (hand.result?.find((r) => r.seat === seat)?.change ?? 0) > 0,
};

export default function PokDengGame({ route }: { route: string[] }) {
  return <TableGameScreens def={def} route={route} />;
}
