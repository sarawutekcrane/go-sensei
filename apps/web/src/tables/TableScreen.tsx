import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Card, Level, TableCommand, TableView } from '@go-sensei/cards';
import { MEMBERS } from '../env.ts';
import { playSound, vibrate } from '../effects.ts';
import { useWin } from '../win.ts';
import { Fullscreen } from '../Fullscreen.tsx';
import { invite } from '../account/lounge.ts';
import { InviteFriends } from '../members/Friends.tsx';
import type { MessageKey } from '../messages.ts';
import { useMyName } from '../nickname.tsx';
import { go } from '../router.ts';
import { InviteLink } from '../screens/Rooms.tsx';
import { useSettings } from '../settings.tsx';
import { MatchScreen } from '../MatchScreen.tsx';
import { Confirm, Sheet } from '../ui.tsx';
import { LEVELS } from '../play-options.tsx';
import type { TableDef, Word } from './def.ts';
import { useTableOptions, type TableOptions } from './options.ts';

export function Rules<H, O, A, V>({ def }: { def: TableDef<H, O, A, V> }) {
  const { t } = useSettings();
  return <details className="rules"><summary>{t('howToPlay')}</summary>{def.rules.map((k) => <p key={k}>{t(k)}</p>)}{def.Help && <def.Help />}</details>;
}

/** What a player may switch while playing. The same in the setup and in the menu. */
export function PlayToggles<H, O, A, V>({ def, options, change }: { def: TableDef<H, O, A, V>; options: TableOptions<O>; change: (c: Partial<TableOptions<O>>) => void }) {
  const { t } = useSettings();
  if (!def.toggles) return null;
  return (
    <div className="toggles">
      {def.toggles.map(({ key, label }) => (
        <label key={key} className="toggle"><span>{t(label)}</span><input type="checkbox" role="switch" checked={options[key]} onChange={(e) => change({ [key]: e.target.checked })} /></label>
      ))}
      {def.AfterToggles && <def.AfterToggles />}
    </div>
  );
}

/** Other options for the next hands of a running table. */
function NewOptions<H, O, A, V>({ def, view, onSave }: { def: TableDef<H, O, A, V>; view: TableView<V, O>; onSave: ((o: O) => void) | null }) {
  const { t } = useSettings();
  const [options, setOptions] = useState(view.options);
  const good = def.game.readOptions(options);
  return (
    <div className="form">
      <def.OptionsForm value={options} onChange={setOptions} places={view.seats.length} />
      {!good && <p className="alert" role="alert">{t('badOptions')}</p>}
      <button className="btn primary big" disabled={!good || !onSave} onClick={() => good && onSave?.(good)}>{t('bgSave')}</button>
    </div>
  );
}

/** Seconds from now until `ms` after `at`, counted down on the screen. */
export function Countdown({ at, ms }: { at: number; ms: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [at, ms]);
  const left = Math.max(0, Math.ceil((at + ms - now) / 1000));
  return <b className={`countdown ${left <= 5 ? 'urgent' : ''}`} role="timer">{left}</b>;
}

/** The screen of a table, on this device or online: a slim bar, the table, and what can be done now. */
export function TableScreen<H, O, A, V>({ def, view, at, send, code, trouble, onLeave }: {
  def: TableDef<H, O, A, V>;
  view: TableView<V, O>;
  at: number;
  /** Null while nothing can be sent. */
  send: ((c: TableCommand<A>) => void) | null;
  /** The code of an online table. */
  code: string | null;
  trouble: ReactNode;
  /** Gives up the chair for good. */
  onLeave: () => void;
}) {
  const { t, settings, plain, still } = useSettings();
  const { options, change } = useTableOptions(def);
  const [sheet, setSheet] = useState<'menu' | 'players' | 'invite' | 'dealer' | 'caller' | 'options' | null>(null);
  const [asking, setAsking] = useState<'back' | 'leave' | 'close' | null>(null);
  const { you, host, hand, playing, hands, seats, closed, finished, ready, version } = view;
  const mine = seats[you]!;
  const w = (word: Word, vars?: Record<string, string | number>) => t(def.words?.[word] ?? word as MessageKey, vars);
  const live = !!def.game.live;
  const hosting = host === you;
  const turn = playing && hand ? def.turnOf(hand) : null;
  const me = useMyName();
  const name = (seat: number) => {
    const s = seats[seat];
    if (seat === you && !s?.name) return me;
    if (s?.bot) return `AI ${seat + 1}`;
    // People may choose the same nickname; the chair's number then tells them apart.
    return s?.name ? (seats.some((o, i) => i !== seat && o?.name === s.name) ? `${s.name} ${seat + 1}` : s.name) : t('playerNo', { n: seat + 1 });
  };
  const close = () => setSheet(null);
  const { dealer: next } = view;
  const dealerButton = def.game.namesDealer && hosting && !closed && <button className="btn" onClick={() => setSheet('dealer')}>{t('pdChangeDealer')}</button>;
  const optionsButton = live && hosting && !closed && <button className="btn" onClick={() => setSheet('options')}>{t('bgOptions')}</button>;
  /** Who can be the next dealer. While a hand is played nobody knows yet what they will have left, so everyone can be named. */
  const canDeal = (seat: number) => {
    const able = seats.flatMap((s, i) => (s && !s.leaving ? [{ seat: i, score: finished ? def.game.start(view.options) : s.score }] : [])).filter((s) => def.game.canPlay(s.score, view.options));
    return playing || (able.some((s) => s.seat === seat) && (def.game.canStart?.(able, view.options, null, seat) ?? true));
  };
  const nextDealer = next && (next.ok ? <p className="next-dealer" role="status">{t('pdDealerNext', { c: name(next.seat!) })}</p> : <p className="alert" role="alert">{t('pdDealerLost')}</p>);
  const [picked, pick] = useState<readonly Card[]>([]);

  const win = useWin();
  const seen = useRef({ version, playing });
  useEffect(() => {
    const before = seen.current;
    seen.current = { version, playing };
    if (version === before.version || !hand) return;
    if (!playing && before.playing && def.won(hand, you)) win(undefined, def.winAfter);
    else if (settings.sound) playSound(!playing ? 'move' : turn === you ? 'notice' : 'move');
    if (settings.vibrate && turn === you) vibrate();
  }, [version]);

  const props = { view, name, options, at, picked, pick, act: send && playing && (def.mayAct?.(hand!) ?? turn === you) && (live || !mine.auto) ? (action: A) => send({ type: 'act', action }) : null };
  const ask = (c: TableCommand<A>) => send?.(c);
  const refill = def.game.refill?.(mine.score, view.options) != null;
  const refillButton = <button className="btn" disabled={!send} onClick={() => { close(); ask({ type: 'refill' }); }}>{t('refill')}</button>;
  const broke = !def.game.canPlay(mine.score, view.options);

  const between = () => {
    if (closed) return <><p><strong>{t('tableClosed')}</strong></p><button className="btn" onClick={() => go(def.id)}>{t('backToGame')}</button></>;
    return (
      <>
        {view.full && <p className="alert" role="alert">{t('tableFull')}</p>}
        {broke && !finished && <p role="status">{t(refill ? 'brokeRefill' : 'broke')}</p>}
        {!hosting && <p role="status">{w(hands === 0 || finished ? 'waitingHost' : 'waitingNext')}</p>}
        {hosting && hands === 0 && code && <p className="help">{t('seatsHelp')}</p>}
        {hands > 0 && !finished && !view.full && !broke && !ready && !(next && !next.ok) && <p role="status">{t(def.needs ?? 'needPlayers')}</p>}
        {nextDealer}
        <div className="tools">
          {broke && refill && refillButton}
          {hosting && <button className="btn primary next-hand" disabled={!send || (!ready && !finished)} onClick={() => ask({ type: 'start' })}>{finished ? t('newMatch') : w(hands === 0 ? 'start' : 'dealNext')}</button>}
          {hosting && <button className="btn" onClick={() => setSheet('players')}>{t('manageSeats')}</button>}
          {dealerButton}
          {optionsButton}
          {code && seats.includes(null) && <button className="btn" onClick={() => setSheet('invite')}>{t('inviteFriends')}</button>}
        </div>
      </>
    );
  };

  return (
    <MatchScreen className={`fixed table-game ${def.id} ${playing ? '' : 'between'} ${plain ? 'plain' : ''} ${still ? 'still' : ''}`} stage={<def.Felt {...props} />} bar={<>
        <button className="btn quiet icon" aria-label={t('back')} onClick={() => (closed ? go(def.id) : setAsking('back'))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
        <h1>{hands > 0 ? w('handNo', { n: hands }) : t(def.name)}</h1>
        <button className="btn quiet icon" aria-label={t('menu')} aria-haspopup="dialog" onClick={() => setSheet('menu')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="4" /></svg></button>
      </>}
      dialogs={<>
      {asking === 'back' && <Confirm text={t(code ? 'backOnline' : 'backLocal', { t: t('minutes', { n: view.settings.grace / 60 }) })} action={t('leave')} onClose={() => setAsking(null)} onConfirm={() => go(def.id)} />}
      {asking === 'leave' && <Confirm text={w('confirmStandUp')} action={t('standUp')} onClose={() => setAsking(null)} onConfirm={() => { setAsking(null); onLeave(); }} />}
      {asking === 'close' && <Confirm text={t('confirmCloseTable')} action={t('closeTable')} onClose={() => setAsking(null)} onConfirm={() => { setAsking(null); if (code) ask({ type: 'close' }); else onLeave(); }} />}
      {sheet === 'menu' && (
        <Sheet title={t('menu')} onClose={close}>
          <p className="help">{[code && `${t('roomCode')} ${code}`, def.summary(view.options, t), def.plain ? '' : view.settings.time ? t('seconds', { n: view.settings.time }) : t('noTimeLimit')].filter(Boolean).join(' · ')}</p>
          {!closed && (
            <>
              <button className="btn" onClick={() => setSheet('players')}>{t('manageSeats')}</button>
              {dealerButton}
              {!playing && optionsButton}
              {live && hosting && seats.length > 1 && <button className="btn" onClick={() => setSheet('caller')}>{t('bgCallerTitle')}</button>}
              {code && seats.includes(null) && <button className="btn" onClick={() => setSheet('invite')}>{t('inviteFriends')}</button>}
              {!playing && !broke && refill && refillButton}
              {code && <button className="btn danger" disabled={!send} onClick={() => { close(); setAsking('leave'); }}>{t('standUp')}</button>}
              {hosting && <button className="btn danger" disabled={!send} onClick={() => { close(); setAsking('close'); }}>{t('closeTable')}</button>}
            </>
          )}
          <PlayToggles def={def} options={options} change={change} />
          <Fullscreen />
          <Rules def={def} />
        </Sheet>
      )}
      {sheet === 'dealer' && hosting && (
        <Sheet title={t('pdChangeDealer')} onClose={close}>
          {hand && <p>{t('pdDealerNow', { c: name(def.dealerOf!(hand)) })}</p>}
          {nextDealer}
          <div className="dealer-list">
            {seats.map((s, i) => s && !s.leaving && (
              <button key={i} className="btn" aria-pressed={next?.seat === i} disabled={!send || !canDeal(i)} onClick={() => { close(); ask({ type: 'dealer', seat: i }); }}>{name(i)}{!canDeal(i) && <small>{t('pdDealerPoor')}</small>}</button>
            ))}
            <button className="btn" aria-pressed={!next} disabled={!send} onClick={() => { close(); if (next) ask({ type: 'dealer', seat: null }); }}>{t('pdDealerAuto')}</button>
          </div>
          <p className="help">{t('pdDealerHelp')}</p>
        </Sheet>
      )}
      {sheet === 'caller' && hosting && (
        <Sheet title={t('bgCallerTitle')} onClose={close}>
          <div className="dealer-list">
            {seats.map((s, i) => s && s.bot === null && !s.leaving && (
              <button key={i} className="btn" aria-pressed={view.caller === i} disabled={!send} onClick={() => { close(); ask({ type: 'caller', seat: i }); }}>{name(i)}</button>
            ))}
          </div>
          <p className="help">{t('bgCallerHelp')}</p>
        </Sheet>
      )}
      {sheet === 'options' && hosting && !playing && (
        <Sheet title={t('bgOptions')} onClose={close}><NewOptions def={def} view={view} onSave={send ? (options: O) => { close(); ask({ type: 'options', options }); } : null} /></Sheet>
      )}
      {sheet === 'players' && (
        <Sheet title={t('manageSeats')} onClose={close}>
          <ul className="seat-list">
            {seats.map((s, i) => (
              <li key={i}>
                <span><strong>{s ? name(i) : t('freeSeat')}</strong>{s && <small>{[def.score ? t(def.score, { n: s.score }) : s.score.toLocaleString('en-US'), i === host && t('hostOf'), !s.present && t('awayNow'), s.leaving && w('leavingNow')].filter(Boolean).join(' · ')}</small>}</span>
                {hosting && (!s || s.bot !== null) ? (
                  <select aria-label={t('chair', { n: i + 1 })} disabled={playing || !send} value={s?.bot ?? 0} onChange={(e) => ask({ type: 'bot', seat: i, level: (Number(e.target.value) || null) as Level | null })}>
                    <option value={0}>{t(code ? 'forPerson' : 'emptySeat')}</option>
                    {def.plain ? <option value={1}>AI</option> : LEVELS.map((l) => <option key={l} value={l}>AI · {l} {t(`level${l}`)}</option>)}
                  </select>
                ) : s?.bot != null && !def.plain && <span>{t('level')} {s.bot}</span>}
              </li>
            ))}
          </ul>
          {hosting && playing && <p className="help">{w('seatsBetween')}</p>}
        </Sheet>
      )}
      {sheet === 'invite' && code && (
        <Sheet title={t('inviteFriends')} onClose={close}>
          <InviteLink game={def.id} code={code} link={def.rooms.link(code)} />
          {MEMBERS && <InviteFriends onInvite={(friend) => invite(friend, def.id, code)} />}
          <p className="help">{w('inviteTableHelp')}</p>
        </Sheet>
      )}
      </>}>
        {trouble}
        {mine.leaving ? <div className="notice" role="alert"><p>{w('leavingSoon', { c: name(you) })}</p><button className="btn" disabled={!send} onClick={() => ask({ type: 'stay' })}>{t('stay')}</button></div>
          : mine.auto && <p className="notice" role="status">{w('playedForYou', { c: name(you) })}</p>}
        {playing ? <><def.Controls {...props} />{nextDealer}{broke && refill && refillButton}</> : <>{hand && <div className="result-scroll"><def.Result {...props} /></div>}<div className="between-tools">{between()}</div></>}
    </MatchScreen>
  );
}
