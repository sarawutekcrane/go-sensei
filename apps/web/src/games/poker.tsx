import { useState } from 'react';
import { CATEGORIES, poker, type Action, type Hand, type Options, type View } from '@go-sensei/poker';
import type { TableCommand, TableRefusal, TableView } from '@go-sensei/cards';
import type { MessageKey } from '../messages.ts';
import { roomsOf } from '../rooms.ts';
import { useSettings } from '../settings.tsx';
import { PlayingCard } from '../tables/Card.tsx';
import type { TableDef, TableProps } from '../tables/def.ts';
import { TableGameScreens } from '../tables/TableGame.tsx';
import { Countdown } from '../tables/TableScreen.tsx';
import { Choice } from '../ui.tsx';

type Props = TableProps<Options, Action, View>;
const chips = (n: number) => n.toLocaleString('en-US');

/** Where the other chairs are, clockwise from the player's left, by how many there are. */
const PLACES: readonly (readonly string[])[] = [[], ['top'], ['topleft', 'topright'], ['topleft', 'top', 'topright'], ['left', 'topleft', 'topright', 'right'], ['left', 'topleft', 'top', 'topright', 'right']];

function Felt({ view, name, options, at }: Props) {
  const { t } = useSettings();
  const { seats, you, hand, playing, hands, settings, spent } = view;
  const time = settings.time === null ? null : settings.time * 1000 - spent;
  const rank = options.rank && playing && hand?.category ? t(`cat-${hand.category}`) : null;
  const seat = (i: number, area: string) => {
    const s = seats[i];
    const p = s || playing ? hand?.players.find((x) => x.seat === i) : undefined; // A chair given up after the hand is free at once.
    const active = playing && hand?.turn === i;
    const won = !playing && !!hand?.result?.won.some((w) => w.seat === i);
    const own = i === you;
    const all = p && !p.folded && p.stack === 0 && playing;
    return (
      <div key={i} className={`poker-seat ${own ? 'own' : ''} ${active ? 'active' : ''} ${won ? 'won' : ''} ${p?.folded ? 'folded' : ''} ${s ? '' : 'free'}`} style={{ gridArea: area }} data-testid={`seat-${i}`}>
        <div className="seat-text">
          <strong>{s || p ? name(i) : t('freeSeat')}</strong>
          {(s || p) && <span className="stack">{chips(playing && p ? p.stack : s?.score ?? p!.stack)}</span>}
          <small className={own && rank && !p?.folded ? 'rank' : ''}>
            {active && time !== null && <Countdown at={at} ms={time} />} {own && rank && !p?.folded ? rank : active && time !== null ? '' : s && !s.present ? t('awayNow') : p && (all ? t('allIn') : p.did && t(own && p.did === 'small' ? 'smallBlind' : own && p.did === 'big' ? 'bigBlind' : `did-${p.did}`))}
          </small>
        </div>
        {p && <div className="hole">{(p.cards ?? [null, null]).map((c, n) => (p.folded && !p.cards ? null : <PlayingCard key={`${hands}-${n}-${c === null}`} card={c} small={!own} dim={p.folded} />))}</div>}
        {hand?.button === i && <i className="dealer" role="img" aria-label={t('dealerButton')}>D</i>}
        {playing && !!p?.bet && <span className="bet">{chips(p.bet)}</span>}
      </div>
    );
  };
  const others = Array.from({ length: seats.length - 1 }, (_, i) => (you + 1 + i) % seats.length);
  return (
    <div className="felt poker-felt">
      {others.map((i, n) => seat(i, PLACES[others.length]![n]!))}
      <p className="pot" data-testid="pot">{hand && t('pot', { n: chips(hand.result ? hand.result.pots.reduce((a, p) => a + p.amount, 0) : hand.pot) })}</p>
      <div className="open-cards" data-testid="board-cards">{Array.from({ length: 5 }, (_, i) => (hand?.board[i] === undefined ? <span key={i} className="slot" /> : <PlayingCard key={`${hands}-${i}`} card={hand.board[i]!} />))}</div>
      {seat(you, 'own')}
    </div>
  );
}

function Controls(props: Props) {
  const { t } = useSettings();
  const { view: { hand, version, you }, name, act } = props;
  const p = hand!.players.find((x) => x.seat === you);
  if (hand!.turn === you && hand!.legal) return <Decide key={version} {...props} />;
  return <p className="turn-line" role="status">{act === null && hand!.turn !== null && hand!.turn !== you ? t('turnIs', { c: name(hand!.turn) }) : ''}{p?.folded && ` · ${t('did-fold')}`}</p>;
}

/** What the player can do on their turn. Only what the rules allow is offered. */
function Decide({ view: { hand, options, you: seat }, name, act }: Props) {
  const { t } = useSettings();
  const { legal, bet, pot, players, you } = hand!;
  const { call, raise } = legal!;
  const me = players.find((p) => p.seat === you)!;
  const [to, setTo] = useState<number | null>(null);
  const button = (label: string, sub: MessageKey, action: Action, kind = '') => <button className={`btn ${kind}`} disabled={!act} onClick={() => act!(action)}>{label}{t(sub) && <small>{t(sub)}</small>}</button>;
  if (raise && to !== null) {
    const set = (n: number) => setTo(Math.min(raise.max, Math.max(raise.min, Math.round(n))));
    const part = (share: number) => bet + share * (pot + call);
    const preset = (label: MessageKey, n: number) => <button className="btn" disabled={n < raise.min || n > raise.max} aria-pressed={to === Math.round(n)} onClick={() => set(n)}>{t(label)}</button>;
    const all = to === raise.max;
    return (
      <div className="poker-actions">
        <div className="tools presets">{preset('smallest', raise.min)}{preset('halfPot', part(0.5))}{preset('fullPot', part(1))}{preset('allIn', raise.max)}</div>
        <div className="raise-row">
          <button className="btn" aria-label={`−${options.big}`} onClick={() => set(to - options.big)}>−</button>
          <input type="range" aria-label={t('raise')} min={raise.min} max={raise.max} value={to} onChange={(e) => set(Number(e.target.value))} />
          <button className="btn" aria-label={`+${options.big}`} onClick={() => set(to + options.big)}>+</button>
        </div>
        <div className="tools">
          <button className="btn" onClick={() => setTo(null)}>{t('cancel')}</button>
          {button(`${t(bet === 0 ? 'betTo' : 'raiseTo', { n: chips(to) })}`, all ? 'allInTh' : bet === 0 ? 'betTh' : 'raiseTh', { type: 'raise', to }, 'primary')}
        </div>
      </div>
    );
  }
  return (
    <div className="poker-actions">
      <p className="turn-line" role="status"><strong>{t('turnIs', { c: name(seat) })}</strong></p>
      <div className="tools">
        {call > 0 && button(t('fold'), 'foldTh', { type: 'fold' })}
        {call > 0 ? button(t('call', { n: chips(call) }), call === me.stack ? 'allInTh' : 'callTh', { type: 'call' }, 'primary') : button(t('check'), 'checkTh', { type: 'check' }, 'primary')}
        {raise && <button className="btn" disabled={!act} onClick={() => (raise.min === raise.max ? act!({ type: 'raise', to: raise.max }) : setTo(raise.min))}>{t(raise.min === raise.max ? 'allIn' : bet === 0 ? 'bet' : 'raise')}{t('raiseTh') && <small>{t(raise.min === raise.max ? 'allInTh' : bet === 0 ? 'betTh' : 'raiseTh')}</small>}</button>}
      </div>
    </div>
  );
}

/** What every player got in the finished hand and what that leaves after the chips they put in. */
function accounts(hand: View) {
  const called = hand.players.map((p) => p.total).sort((a, b) => b - a)[1]!; // Chips that nobody called went straight back.
  return hand.players.map((p) => {
    const got = hand.result?.won.find((w) => w.seat === p.seat)?.amount ?? 0;
    return { ...p, got, net: got - Math.min(p.total, called) };
  });
}

/** What the finished hand brought every player: who won, the hands that were shown, and the change in chips. */
function Result({ view: { hand }, name }: Props) {
  const { t } = useSettings();
  const { showdown } = hand!.result!;
  const rows = accounts(hand!).sort((a, b) => b.got - a.got || b.net - a.net);
  return (
    <ul className="accounts" role="status" data-testid="hand-result">
      {rows.map(({ seat, got, net, stack, folded, category }) => (
        <li key={seat} className={got > 0 ? 'winner' : ''}>
          <strong>{name(seat)}</strong>
          <em>{got > 0 ? t('winsPot', { n: chips(got) }) : ''}</em>
          <b>{net > 0 ? '+' : net < 0 ? '−' : ''}{chips(Math.abs(net))}</b>
          <small>{folded ? t('foldedHand') : category ? t(`cat-${category}`) : t(showdown ? 'keptClosed' : 'notShown')}</small><small>{t('chipsNow', { n: chips(stack) })}</small>
        </li>
      ))}
    </ul>
  );
}

const STACKS = [500, 1000, 2000];
const BLINDS = [[5, 10], [10, 20], [25, 50]] as const;

function OptionsForm({ value, onChange }: { value: Options; onChange: (o: Options) => void }) {
  const { t } = useSettings();
  const usual = BLINDS.findIndex(([s, b]) => s === value.small && b === value.big);
  const [custom, setCustom] = useState(usual < 0);
  const [own, setOwn] = useState(!STACKS.includes(value.stack));
  const number = (label: MessageKey, key: 'stack' | 'small' | 'big') => (
    <label className="field"><span>{t(label)}</span><input className="number" type="number" inputMode="numeric" min={1} max={1_000_000} value={value[key] || ''} onChange={(e) => onChange({ ...value, [key]: Math.floor(Number(e.target.value)) })} /></label>
  );
  return (
    <>
      <Choice<number> label={t('startChips')} value={own ? 0 : value.stack} onChange={(n) => { setOwn(n === 0); if (n) onChange({ ...value, stack: n }); }}
        options={[...STACKS.map((n) => ({ value: n, text: chips(n) })), { value: 0, text: t('customBlinds') }]} />
      {own && number('startChips', 'stack')}
      <Choice<number> label={t('blinds')} value={custom ? -1 : usual} onChange={(i) => { setCustom(i < 0); if (i >= 0) onChange({ ...value, small: BLINDS[i]![0], big: BLINDS[i]![1] }); }}
        options={[...BLINDS.map(([s, b], i) => ({ value: i, text: `${s}/${b}` })), { value: -1, text: t('customBlinds') }]} />
      {custom && <>{number('smallBlind', 'small')}{number('bigBlind', 'big')}</>}
      <label className="toggle"><span>{t('allowRefill')}</span><input type="checkbox" role="switch" checked={value.refill} onChange={(e) => onChange({ ...value, refill: e.target.checked })} /></label>
      <p className="help">{t('chipsNote')}</p>
    </>
  );
}

function Help() {
  const { t } = useSettings();
  return <><p><strong>{t('handRanks')}</strong></p><ol className="hand-ranks">{[...CATEGORIES].reverse().map((c) => <li key={c}>{t(`cat-${c}`)}</li>)}</ol></>;
}

const def: TableDef<Hand, Options, Action, View> = {
  id: 'poker',
  name: 'pokerGame',
  rules: ['pokerRule1', 'pokerRule2', 'pokerRule3', 'pokerRule4', 'pokerRule5', 'pokerRule6', 'chipsNote'],
  Help,
  game: poker,
  first: poker.usual,
  places: 4,
  rooms: roomsOf<TableView<View, Options>, TableCommand<Action>, TableRefusal>({ key: 'einsun-poker-rooms', path: '/poker/rooms', route: 'poker/online' }),
  OptionsForm,
  summary: (o, t) => t('pokerSummary', { s: o.small, b: o.big, n: chips(o.stack) }),
  Felt,
  Controls,
  Result,
  toggles: [{ key: 'rank', label: 'showRank' }],
  turnOf: (hand) => hand.turn,
  won: (hand, seat) => accounts(hand).some((p) => p.seat === seat && p.net > 0),
};

export default function PokerGame({ route }: { route: string[] }) {
  return <TableGameScreens def={def} route={route} />;
}
