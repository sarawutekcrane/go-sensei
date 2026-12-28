import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { TableCommand, TableRefusal, TableView } from '@go-sensei/cards';
import { BALLS, CONFIRM, EVERY, FULL, PATTERNS, WAYS, bingo, coveredOf, goal, letterOf, missing, type Action, type BingoCard, type Combine, type Hand, type Mask, type Options, type Pattern, type View } from '@go-sensei/bingo';
import type { MessageKey } from '../messages.ts';
import { roomsOf } from '../rooms.ts';
import { useSettings } from '../settings.tsx';
import { useTableOptions } from '../tables/options.ts';
import { hush, loadVoice, readyVoice, sayBall, wantVoice } from '../speech.ts';
import type { TableDef, TableProps } from '../tables/def.ts';
import { TableGameScreens } from '../tables/TableGame.tsx';
import { Countdown } from '../tables/TableScreen.tsx';
import { Choice, Sheet } from '../ui.tsx';
import './bingo.css';

type Props = TableProps<Options, Action, View>;
const ballText = (n: number) => `${letterOf(n)} ${n}`;

/**
 * The marks as this player sees them. They show at once and reach the table a moment later. `picked` belongs to the
 * shared screen: here it holds the round's number and then one set of marks for each card.
 */
function useMarks({ view: { hand, hands }, picked }: Pick<Props, 'view' | 'picked'>): readonly Mask[] {
  const { cards, marks, options } = hand!;
  return options.marking === 'auto' ? cards.map(() => FULL) : picked[0] === hands ? picked.slice(1) : marks;
}

/** A pattern as a small picture. Only shown before a round. */
function Picture({ pattern }: { pattern: Pattern }) {
  const way = WAYS[pattern][pattern === 'two-lines' ? 5 : 0]!;
  return <svg className="bg-picture" viewBox="0 0 25 25" aria-hidden="true">{Array.from({ length: 25 }, (_, i) => <rect key={i} x={(i % 5) * 5 + 0.4} y={Math.floor(i / 5) * 5 + 0.4} width="4.2" height="4.2" rx="1" className={way & (1 << i) ? 'on' : ''} />)}</svg>;
}

function Ball({ n, size = '' }: { n: number; size?: string }) {
  return <span className={`bg-ball ${size} ${letterOf(n)}`} role="img" aria-label={ballText(n)}><i>{letterOf(n)}</i><b>{n}</b></span>;
}

function Card({ card, covered, marked, way = 0, onMark, caption }: {
  card: BingoCard;
  /** What the player has marked, and what of it counts. */
  marked: Mask; covered: Mask;
  /** The squares that won. */
  way?: Mask;
  onMark?: ((i: number) => void) | null;
  caption?: ReactNode;
}) {
  const { t } = useSettings();
  return (
    <div className="bg-card">
      {caption && <div className="bg-caption">{caption}</div>}
      <div className="bg-grid">
        {[...'BINGO'].map((l) => <b key={l} className={`letter ${l}`} aria-hidden="true">{l}</b>)}
        {card.map((n, i) => {
          const on = !!((n === 0 ? FULL : marked) & (1 << i));
          const name = n === 0 ? t('bgFreeSquare') : ballText(n);
          const className = `cell ${on ? 'on' : ''} ${way & (1 << i) ? 'win' : ''} ${n === 0 ? 'free' : ''}`;
          const face = <span>{n === 0 ? '★' : n}</span>;
          return onMark && n !== 0 ? <button key={i} type="button" className={className} aria-label={name} aria-pressed={on} onClick={() => onMark(i)}>{face}</button>
            : <span key={i} className={className} role="img" aria-label={covered & (1 << i) ? `${name} ✓` : name}>{face}</span>;
        })}
      </div>
    </div>
  );
}

const GAP = 6;
/** Puts the cards in as many columns as make them largest. */
function useFit(count: number) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = el;
      const caption = parseFloat(getComputedStyle(el).getPropertyValue('--caption'));
      let best = { cell: 0, columns: 1 };
      for (let columns = 1; columns <= count; columns++) {
        const rows = Math.ceil(count / columns);
        const cell = Math.floor(Math.min(((w - GAP * (columns - 1)) / columns - 6) / 5, ((h - GAP * (rows - 1)) / rows - caption - 6) / 5.7));
        if (cell > best.cell) best = { cell, columns };
      }
      el.style.setProperty('--cell', `${Math.min(best.cell, 84)}px`);
      el.style.gridTemplateColumns = `repeat(${best.columns}, auto)`;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [count]);
  return ref;
}

/** The numbers so far: the latest, the four before it, and all of them on request. */
function Calls({ drawn }: { drawn: readonly number[] }) {
  const { t, settings, still } = useSettings();
  const [all, setAll] = useState(false);
  const last = drawn.at(-1);
  return (
    <div className="bg-calls" data-ball={still ? 'off' : settings.ball}>
      <div className="bg-latest" role="status" aria-label={last === undefined ? undefined : t('bgLast', { b: ballText(last) })}>{last !== undefined && <Ball key={last} n={last} size="big" />}</div>
      <div className="bg-recent">{drawn.slice(-5, -1).reverse().map((n) => <Ball key={n} n={n} />)}</div>
      <button className="btn small" onClick={() => setAll(true)}>{drawn.length}/{BALLS}</button>
      {all && <Sheet title={t('bgAllDrawn', { n: drawn.length })} onClose={() => setAll(false)}><div className="bg-history">{drawn.map((n) => <Ball key={n} n={n} />)}</div></Sheet>}
    </div>
  );
}

/** What this round is played for. */
function Targets({ hand }: { hand: View }) {
  const { t } = useSettings();
  const { targets, options: { combine, free } } = hand;
  return (
    <div className="bg-targets">
      <p><strong>{t(targets.length === 1 ? 'bgHelp-one' : `bgHelp-${combine}`)}</strong> · {t(free ? 'bgFree' : 'bgFreeOff')}</p>
      <ul>{targets.map((p, i) => <li key={p}><Picture pattern={p} /><span>{combine === 'stages' && targets.length > 1 && `${i + 1}. `}{t(`bg-${p}`)}</span></li>)}</ul>
    </div>
  );
}

function Felt(props: Props) {
  const { settings, still } = useSettings();
  const { view: { hand, hands } } = props;
  return <div className={`felt bingo-felt ${still ? 'still' : ''}`} data-card={settings.bingoCard}>{hand && <Round key={hands} {...props} />}</div>;
}

function Round(props: Props) {
  const { t, settings } = useSettings();
  const { view: { hand, hands, playing }, options, act, pick } = props;
  const { cards, drawn, phase, paused, marks: known, options: { marking, claim }, players, you } = hand!;
  const marks = useMarks(props);
  const [big, setBig] = useState<number | null>(null);
  const out = useMemo(() => new Set(drawn), [drawn.length]);
  const active = playing && phase !== 'cards' && !paused && !players.find((p) => p.seat === you)?.out;

  // Marks go to the table together after a short rest; at once where a complete card calls bingo by itself.
  const late = marking === 'manual' && active && marks.join() !== known.join();
  useEffect(() => {
    if (!late || !act) return;
    const timer = setTimeout(() => act({ type: 'mark', marks }), claim === 'auto' ? 0 : 600);
    return () => clearTimeout(timer);
  }, [late, !!act, marks.join()]);

  const speak = options.voice && settings.sound;
  const heard = useRef(drawn.length);
  useEffect(() => {
    const before = heard.current;
    heard.current = drawn.length;
    if (speak && drawn.length > before) void sayBall(settings.lang, drawn.at(-1)!);
  }, [drawn.length]);
  useEffect(() => {
    wantVoice(speak);
    if (speak) loadVoice(settings.lang).catch(() => undefined);
    else hush();
  }, [speak, settings.lang]);
  useEffect(() => hush, []);

  const shown = big === null || big >= cards.length ? cards.map((_, i) => i) : [big];
  const fit = useFit(shown.length);
  const { list } = goal(hand!);
  const toggle = (card: number, i: number) => pick([hands, ...marks.map((m, c) => (c === card ? m ^ (1 << i) : m))]);
  return (
    <>
      {phase === 'cards' ? <Targets hand={hand!} /> : <Calls drawn={drawn} />}
      {cards.length === 0 && <p className="bg-wait" role="status">{t('bgWatching')}</p>}
      <div className="bg-cards" ref={fit}>
        {shown.map((c) => {
          const card = cards[c]!;
          const covered = coveredOf(card, marks[c]!, out);
          // With automatic marking a number is marked when it is out.
          const marked = marking === 'auto' || phase === 'cards' ? covered : marks[c]!;
          return (
            <Card key={c} card={card} covered={covered} marked={marked} onMark={marking === 'manual' && active ? (i) => toggle(c, i) : null} caption={
              <>
                <span>{options.count && playing && phase !== 'cards' ? `${cards.length > 1 ? `${c + 1} · ` : ''}${t('bgMissing', { n: missing(covered, list) })}` : t('bgCard', { n: c + 1 })}</span>
                {phase === 'cards' && act ? <button className="btn quiet icon" aria-label={t('bgReroll', { n: c + 1 })} onClick={() => act({ type: 'cards', card: c })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.3-5.2M19 3v4.5h-4.5" /></svg></button>
                  : cards.length > 1 && (big === null ? <button className="btn quiet icon" aria-label={t('bgEnlarge', { n: c + 1 })} onClick={() => setBig(c)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" /></svg></button>
                    : <span className="bg-tabs">{cards.map((_, i) => <button key={i} className="btn small" aria-pressed={i === big} aria-label={t('bgCard', { n: i + 1 })} onClick={() => setBig(i)}>{i + 1}</button>)}<button className="btn small" onClick={() => setBig(null)}>{t('bgShowAll')}</button></span>)}
              </>
            } />
          );
        })}
      </div>
    </>
  );
}

function Controls(props: Props) {
  const { t, settings } = useSettings();
  const { view: { hand, you, host, caller = host, open, spent, seats }, at, name, act, options } = props;
  const { phase, targets, stage, drawn, won, wrong, paused, asked, closes, results, players, options: rules } = hand!;
  const marks = useMarks(props);
  const me = players.find((p) => p.seat === you && !p.out);
  const names = (all: readonly number[]) => all.map(name).join(', ');

  // A call waits until marks that are on their way have arrived.
  const [calling, setCalling] = useState(false);
  useEffect(() => {
    if (!calling || !act) return;
    setCalling(false);
    act({ type: 'claim', marks });
  }, [calling, !!act]);
  const [resting, setResting] = useState(false);
  const wrongs = useRef(wrong);
  useEffect(() => {
    if (wrong === wrongs.current) return;
    wrongs.current = wrong;
    if (wrong === 0) return;
    setResting(true);
    const timer = setTimeout(() => setResting(false), 2000);
    return () => clearTimeout(timer);
  }, [wrong]);

  if (phase === 'cards') {
    return (
      <>
        <p className="turn-line" role="status">{you === host ? t('bgLookCards') : t('bgWaitBegin', { c: name(host) })}</p>
        <div className="tools">
          {me && <button className="btn" disabled={!act} onClick={() => act!({ type: 'cards', card: null })}>{t('bgRerollAll')}</button>}
          {you === host && <button className="btn primary" disabled={!act} onClick={() => act!({ type: 'begin' })}>{t('bgBegin')}</button>}
        </div>
        {options.voice && !settings.sound && <p className="help">{t('bgVoiceMuted')}</p>}
      </>
    );
  }
  const stages = rules.combine === 'stages' && targets.length > 1;
  const before = results.at(-1);
  const closing = closes !== null && <Countdown at={at} ms={closes - spent} />;
  const line = paused ? <strong>{t('bgPaused')}</strong>
    : resting ? <span className="alert">{t('bgWrong')}</span>
    : won.length > 0 ? <><strong>{t('bgHas', { c: names(won) })}</strong> {t('bgConfirmIn')} {closing}</>
    : closing ? <><strong>{t('bgLastChance')}</strong> {closing}</>
    : <>
      <strong>{stages ? t('bgStage', { n: stage + 1, m: targets.length, p: t(`bg-${targets[stage]!}`) }) : targets.map((p) => t(`bg-${p}`)).join(rules.combine === 'all' ? ' + ' : ' / ')}</strong>
      {before ? <span> · {t('bgStageWon', { n: stage, c: before.wins.length > 0 ? names(before.wins.map((w) => w.seat)) : t('bgNobody') })}</span>
        : rules.draw === 'manual' && seats.length > 1 && <span> · {t('bgCaller', { c: name(caller) })}</span>}
    </>;
  const called = won.includes(you);
  const calm = phase === 'draw' && !paused;
  return (
    <>
      <p className="turn-line" role="status">{line}</p>
      {asked && calm && me && (asked.yes.includes(you) ? <p className="help" role="status">{t('bgPauseWait')}</p> : (
        <div className="bg-asked" role="alert"><p>{t('bgAskPause', { c: name(asked.by) })}</p>
          <button className="btn small" disabled={!act} onClick={() => act!({ type: 'pause', yes: false })}>{t('decline')}</button>
          <button className="btn small primary" disabled={!act} onClick={() => act!({ type: 'pause', yes: true })}>{t('allow')}</button>
        </div>
      ))}
      {!me && <p className="help">{t('bgWatching')}</p>}
      <div className="tools bg-tools">
        {me && rules.claim === 'manual' && !paused && <button className="btn primary bg-bingo" disabled={called || resting || calling} onClick={() => setCalling(true)}>{t(called ? 'bgCalled' : 'bgCall')}</button>}
        {rules.draw === 'manual' && caller === you && !paused && <button className="btn" disabled={!act || !calm} onClick={() => act!({ type: 'draw', after: drawn.length })}>{t('bgDrawNext')}</button>}
        {me && paused && <button className="btn primary" disabled={!act} onClick={() => act!({ type: 'resume' })}>{t('resume')}</button>}
        {me && !open && calm && !asked && <button className="btn bg-pause" aria-label={t('bgPause')} disabled={!act} onClick={() => act!({ type: 'pause', yes: true })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12" /></svg></button>}
      </div>
    </>
  );
}

/** Who won each stage with which card, and the rounds won at this table. */
function Result({ view: { hand, seats }, name }: Props) {
  const { t } = useSettings();
  const { results, drawn, players, targets } = hand!;
  const winners = new Set(results.flatMap((r) => r.wins.map((w) => w.seat)));
  // Whoever left after the round has no total any more.
  const order = players.map((p) => ({ seat: p.seat, wins: p.before + (winners.has(p.seat) ? 1 : 0) })).sort((a, b) => b.wins - a.wins);
  return (
    <div className="bg-result" data-testid="hand-result" role="status">
      {results.map((r, i) => {
        const out = new Set(drawn.slice(0, r.balls));
        return (
          <section key={i}>
            <p><strong>{results.length > 1 && `${i + 1}. `}{r.wins.length > 0 ? t('bgHas', { c: r.wins.map((w) => name(w.seat)).join(', ') }) : t('bgNobody')}</strong></p>
            <p className="help">{(r.wins.length === 0 ? r.patterns : targets.filter((p) => r.patterns.includes(p))).map((p) => t(`bg-${p}`)).join(' / ')} · {t('bgResult', { n: r.balls, b: ballText(drawn[r.balls - 1]!) })}</p>
            <div className="bg-wins">
              {r.wins.map((w) => {
                const card = players.find((p) => p.seat === w.seat)!.cards![w.card]!;
                const covered = coveredOf(card, w.way, out);
                return <Card key={w.seat} card={card} covered={covered} marked={covered} way={w.way} caption={<span>{name(w.seat)} · {t('bgCard', { n: w.card + 1 })} · {w.patterns.map((p) => t(`bg-${p}`)).join(', ')}</span>} />;
              })}
            </div>
          </section>
        );
      })}
      <ul className="accounts">{order.map(({ seat, wins }) => <li key={seat} className={winners.has(seat) ? 'winner' : ''}><strong>{seats[seat] ? name(seat) : t('freeSeat')}</strong><b>{t('bgWins', { n: wins })}</b></li>)}</ul>
    </div>
  );
}

const SPEEDS = [8, 5, 3];
const ROUNDS = [1, 3, 5, 10];

function OptionsForm({ value, onChange }: { value: Options; onChange: (o: Options) => void }) {
  const { t } = useSettings();
  const change = (c: Partial<Options>) => onChange({ ...value, ...c });
  const [ownEvery, setOwnEvery] = useState(!SPEEDS.includes(value.every));
  const [ownRounds, setOwnRounds] = useState(value.rounds !== null && !ROUNDS.includes(value.rounds));
  const { targets, random, combine } = value;
  const several = random === null ? targets.length > 1 : random > 1;
  const toggle = (p: Pattern) => {
    const next = targets.includes(p) ? targets.filter((x) => x !== p) : [...targets, p];
    if (next.length > 0) change({ targets: next });
  };
  const number = (label: MessageKey, now: number, set: (n: number) => void, least: number, most: number) => (
    <label className="field"><span>{t(label)}</span><input className="number" type="number" inputMode="numeric" min={least} max={most} value={now || ''} onChange={(e) => set(Math.floor(Number(e.target.value)))} /></label>
  );
  const way = (label: MessageKey, key: 'draw' | 'marking' | 'claim') => (
    <Choice<'auto' | 'manual'> label={t(label)} value={value[key]} onChange={(v) => change({ [key]: v })} options={[{ value: 'auto', text: t('bgAuto') }, { value: 'manual', text: t('bgByHand') }]} />
  );
  return (
    <>
      <Choice<number> label={t('bgCards')} value={value.cards} onChange={(cards) => change({ cards })} options={[1, 2, 3, 4].map((n) => ({ value: n, text: String(n) }))} />
      <label className="toggle"><span>{t('bgFree')}</span><input type="checkbox" role="switch" checked={value.free} onChange={(e) => change({ free: e.target.checked })} /></label>
      <Choice<'pick' | 'lot'> label={t('bgTargets')} value={random === null ? 'pick' : 'lot'} onChange={(v) => change({ random: v === 'lot' ? 1 : null })} options={[{ value: 'pick', text: t('bgPick') }, { value: 'lot', text: t('bgLot') }]} />
      {random === null ? (
        <div className="bg-choices" role="group" aria-label={t('bgTargets')}>
          {PATTERNS.map((p) => <button key={p} type="button" className="btn" aria-pressed={targets.includes(p)} onClick={() => toggle(p)}><Picture pattern={p} /><span>{combine === 'stages' && several && targets.includes(p) && `${targets.indexOf(p) + 1}. `}{t(`bg-${p}`)}</span></button>)}
        </div>
      ) : <Choice<number> label={t('bgLotCount')} value={random} onChange={(n) => change({ random: n })} options={PATTERNS.map((_, i) => ({ value: i + 1, text: String(i + 1) }))} />}
      {several && <Choice<Combine> label={t('bgCombine')} value={combine} onChange={(c) => change({ combine: c })} options={(['any', 'all', 'stages'] as const).map((c) => ({ value: c, text: t(`bg-${c}`) }))} />}
      {several && <p className="help">{t(`bgHelp-${combine}`)}{combine === 'stages' && random === null && ` · ${t('bgOrder')}`}{combine !== 'stages' && random === null && targets.includes('full') && ` · ${t(combine === 'any' ? 'bgFullAny' : 'bgFullAll')}`}</p>}
      {way('bgDraw', 'draw')}
      {value.draw === 'auto' && (
        <Choice<number> label={t('bgEvery')} value={ownEvery ? 0 : value.every} onChange={(n) => { setOwnEvery(n === 0); if (n) change({ every: n }); }}
          options={[{ value: 8, text: t('bgSlow') }, { value: 5, text: t('bgNormal') }, { value: 3, text: t('bgFast') }, { value: 0, text: t('customTime') }]} />
      )}
      {value.draw === 'auto' && ownEvery && number('bgOwnEvery', value.every, (every) => change({ every }), EVERY.least, EVERY.most)}
      {way('bgMarking', 'marking')}
      {way('bgClaim', 'claim')}
      {number('bgConfirm', value.confirm, (confirm) => change({ confirm }), CONFIRM.least, CONFIRM.most)}
      <Choice<number> label={t('pdRounds')} value={ownRounds ? -1 : value.rounds ?? 0} onChange={(n) => { setOwnRounds(n < 0); if (n >= 0) change({ rounds: n || null }); }}
        options={[...ROUNDS.map((n) => ({ value: n, text: String(n) })), { value: 0, text: t('pdOpenEnd') }, { value: -1, text: t('customTime') }]} />
      {ownRounds && number('pdRounds', value.rounds ?? 0, (rounds) => change({ rounds }), 1, 100)}
    </>
  );
}

/** Says one of the numbers, so that people can hear whether announcements work here. */
function VoiceTest() {
  const { t, settings: { lang, sound } } = useSettings();
  const [said, setSaid] = useState<{ ball: number; ok: boolean } | null>(null);
  const test = async () => {
    const ball = 1 + Math.floor(Math.random() * BALLS);
    setSaid({ ball, ok: await sayBall(lang, ball) });
  };
  return (
    <div className="bg-voice">
      <button type="button" className="btn" disabled={!sound} onClick={test}>{t('bgVoiceTest')}</button>
      {(said || !sound) && <p className="help" role="status">{!sound ? t('bgVoiceMuted') : said!.ok ? t('bgVoicePlayed', { b: ballText(said!.ball) }) : t('bgVoiceFailed')}</p>}
    </div>
  );
}

const def: TableDef<Hand, Options, Action, View> = {
  id: 'bingo',
  name: 'bingoGame',
  rules: ['bgRule1', 'bgRule2', 'bgRule3', 'bgRule4', 'bgRule5', 'bgRule6'],
  game: bingo,
  first: bingo.usual,
  places: 4,
  plain: true,
  score: 'bgWins',
  words: {
    handNo: 'bgRoundNo', start: 'bgPrepare', dealNext: 'bgNext', leavingSoon: 'bgLeaving', playedForYou: 'bgOut', confirmStandUp: 'bgStandUp', seatsBetween: 'bgSeatsBetween',
    waitingNext: 'bgWaitNext', leavingNow: 'bgLeavingNow', inviteTableHelp: 'bgInviteHelp', tablesAbout: 'bgAbout', moveRefused: 'bgRefused',
  },
  rooms: roomsOf<TableView<View, Options>, TableCommand<Action>, TableRefusal>({ key: 'einsun-bingo-rooms', path: '/bingo/rooms', route: 'bingo/online' }),
  OptionsForm,
  summary: (o, t) => t('bgSummary', { n: o.cards, p: o.random === null ? o.targets.map((p) => t(`bg-${p}`)).join(o.combine === 'all' ? ' + ' : o.combine === 'any' ? ' / ' : ', ') : t('bgLot') }),
  toggles: [{ key: 'count', label: 'bgCount' }, { key: 'voice', label: 'bgVoice' }],
  AfterToggles: VoiceTest,
  Felt,
  Controls,
  Result,
  turnOf: () => null,
  mayAct: () => true,
  winAfter: 1500, // The last number is still being spoken.
  won: (hand, seat) => hand.results.some((r) => r.wins.some((w) => w.seat === seat)),
};

export default function BingoGame({ route }: { route: string[] }) {
  const { settings: { sound } } = useSettings();
  const { options: { voice } } = useTableOptions(def);
  useEffect(() => wantVoice(voice), []); // A round follows the choice from there on.
  // On every page of the game, because someone who joins a running round may not tap again before a number comes.
  useEffect(() => (sound ? readyVoice() : undefined), [sound]);
  return <TableGameScreens def={def} route={route} />;
}
