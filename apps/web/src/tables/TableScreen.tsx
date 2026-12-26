import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Card, Level, TableCommand, TableView } from '@go-sensei/cards';
import { canVibrate, playSound, vibrate } from '../boards/effects.ts';
import { Fullscreen } from '../boards/Frame.tsx';
import { saving } from '../boards/options.ts';
import { invite } from '../account/lounge.ts';
import { InviteFriends } from '../members/Friends.tsx';
import type { MessageKey } from '../messages.ts';
import { go } from '../router.ts';
import { InviteLink } from '../screens/Rooms.tsx';
import { useSettings } from '../settings.tsx';
import { Choice, Confirm, Sheet, ThemeChoice } from '../ui.tsx';
import { LEVELS, type TableDef } from './def.ts';
import { useTableOptions, type TableOptions } from './options.ts';

export function Rules<H, O, A, V>({ def }: { def: TableDef<H, O, A, V> }) {
  const { t } = useSettings();
  return <details className="rules"><summary>{t('howToPlay')}</summary>{def.rules.map((k) => <p key={k}>{t(k)}</p>)}{def.Help && <def.Help />}</details>;
}

/** Choices that change how the table looks and sounds, never how the game goes. */
export function DisplayChoices<H, O, A, V>({ def, options, change }: { def: TableDef<H, O, A, V>; options: TableOptions<O>; change: (c: Partial<TableOptions<O>>) => void }) {
  const { t } = useSettings();
  const toggle = (label: MessageKey, key: 'rank' | 'animate' | 'sound' | 'vibrate') => (
    <label key={key} className="toggle"><span>{t(label)}</span><input type="checkbox" role="switch" checked={options[key]} onChange={(e) => change({ [key]: e.target.checked })} /></label>
  );
  return (
    <>
      <Choice<TableOptions<O>['look']> label={t('tableLook')} value={options.look} onChange={(look) => change({ look })}
        options={[{ value: 'green', text: t('lookGreen') }, { value: 'blue', text: t('lookBlue') }, { value: 'red', text: t('lookRed') }]} />
      <div className="toggles">
        {def.toggles?.map(({ key, label }) => toggle(label, key))}
        {toggle('cardAnimation', 'animate')}
        {toggle('sound', 'sound')}
        {canVibrate && toggle('vibration', 'vibrate')}
      </div>
      <Choice<TableOptions<O>['saver']> label={t('saver')} value={options.saver} onChange={(saver) => change({ saver })}
        options={[{ value: 'auto', text: t('saverAuto') }, { value: 'on', text: t('on') }, { value: 'off', text: t('off') }]} />
      <p className="help">{t('saverHelp')}</p>
    </>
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
  const { t } = useSettings();
  const { options, change } = useTableOptions(def);
  const [sheet, setSheet] = useState<'menu' | 'players' | 'invite' | null>(null);
  const [asking, setAsking] = useState<'back' | 'leave' | 'close' | null>(null);
  const { you, host, hand, playing, hands, seats, closed, finished, nextIn, version } = view;
  const mine = seats[you]!;
  const hosting = host === you;
  const others = seats.some((s, i) => s && i !== you && s.bot === null);
  const turn = playing && hand ? def.turnOf(hand) : null;
  const name = (seat: number) => {
    const s = seats[seat];
    return seat === you ? t('you') : s?.bot ? `AI ${seat + 1}` : s?.name ?? t('playerNo', { n: seat + 1 });
  };
  const close = () => setSheet(null);
  const [picked, pick] = useState<readonly Card[]>([]);

  const seen = useRef({ version, playing });
  useEffect(() => {
    const before = seen.current;
    seen.current = { version, playing };
    if (version === before.version || !hand) return;
    if (options.sound) playSound(!playing ? (def.won(hand, you) ? 'end' : 'move') : turn === you ? 'notice' : 'move');
    if (options.vibrate && turn === you) vibrate();
  }, [version]);

  const props = { view, name, options, at, picked, pick, act: send && turn === you && !mine.auto ? (action: A) => send({ type: 'act', action }) : null };
  const ask = (c: TableCommand<A>) => send?.(c);
  const refill = def.game.refill?.(mine.score, view.options) != null;
  const refillButton = <button className="btn" disabled={!send} onClick={() => { close(); ask({ type: 'refill' }); }}>{t('refill')}</button>;
  const broke = !def.game.canPlay(mine.score, view.options);

  const between = () => {
    if (closed) return <><p><strong>{t('tableClosed')}</strong></p><button className="btn" onClick={() => go(def.id)}>{t('backToGame')}</button></>;
    const start = hands === 0 || finished;
    return (
      <>
        {view.full && <p className="alert" role="alert">{t('tableFull')}</p>}
        {broke && !finished && <p role="status">{t(refill ? 'brokeRefill' : 'broke')}</p>}
        {start && !hosting && <p role="status">{t('waitingHost')}</p>}
        {start && hosting && hands === 0 && code && <p className="help">{t('seatsHelp')}</p>}
        {!start && !view.full && !broke && nextIn === null && <p role="status">{t(view.hold ? 'onHold' : 'needPlayers')}</p>}
        <div className="tools">
          {broke && refill && refillButton}
          {start && hosting && <button className="btn primary" disabled={!send} onClick={() => ask({ type: 'start' })}>{t(finished ? 'newMatch' : 'start')}</button>}
          {!start && hosting && !others && nextIn !== null && <button className="btn primary" disabled={!send} onClick={() => ask({ type: 'start' })}>{t('dealNext')}</button>}
          {!start && hosting && view.hold && <button className="btn primary" disabled={!send} onClick={() => ask({ type: 'hold', on: false })}>{t('resumeTable')}</button>}
          {hosting && <button className="btn" onClick={() => setSheet('players')}>{t('manageSeats')}</button>}
          {code && seats.includes(null) && <button className="btn" onClick={() => setSheet('invite')}>{t('inviteFriends')}</button>}
        </div>
      </>
    );
  };

  return (
    <main className={`match fixed table-game ${def.id} ${options.animate && !saving(options) ? '' : 'plain'}`} data-look={options.look}>
      <header className="match-bar">
        <button className="btn quiet icon" aria-label={t('back')} onClick={() => (closed ? go(def.id) : setAsking('back'))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
        <h1>{hands > 0 ? t('handNo', { n: hands }) : t(def.name)}</h1>
        {!playing && nextIn !== null && <span className="next-in">{t('nextHand')} <Countdown at={at} ms={nextIn} /></span>}
        <button className="btn quiet icon" aria-label={t('menu')} aria-haspopup="dialog" onClick={() => setSheet('menu')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="4" /></svg></button>
      </header>
      <div className="board-area"><def.Felt {...props} /></div>
      <section className="controls">
        {trouble}
        {mine.leaving ? <div className="notice" role="alert"><p>{t('leavingSoon')}</p><button className="btn" disabled={!send} onClick={() => ask({ type: 'stay' })}>{t('stay')}</button></div>
          : mine.auto && <p className="notice" role="status">{t('playedForYou')}</p>}
        {playing ? <><def.Controls {...props} />{broke && refill && refillButton}</> : <>{hand && <def.Result {...props} />}{between()}</>}
      </section>
      {asking === 'back' && <Confirm text={t(code ? 'backOnline' : 'backLocal', { t: t('minutes', { n: view.settings.grace / 60 }) })} action={t('leave')} onClose={() => setAsking(null)} onConfirm={() => go(def.id)} />}
      {asking === 'leave' && <Confirm text={t('confirmStandUp')} action={t('standUp')} onClose={() => setAsking(null)} onConfirm={() => { setAsking(null); onLeave(); }} />}
      {asking === 'close' && <Confirm text={t('confirmCloseTable')} action={t('closeTable')} onClose={() => setAsking(null)} onConfirm={() => { setAsking(null); if (code) ask({ type: 'close' }); else onLeave(); }} />}
      {sheet === 'menu' && (
        <Sheet title={t('menu')} onClose={close}>
          <p className="help">{[code && `${t('roomCode')} ${code}`, def.summary(view.options, t), view.settings.time ? t('seconds', { n: view.settings.time }) : t('noTimeLimit')].filter(Boolean).join(' · ')}</p>
          {!closed && (
            <>
              <button className="btn" onClick={() => setSheet('players')}>{t('manageSeats')}</button>
              {code && seats.includes(null) && <button className="btn" onClick={() => setSheet('invite')}>{t('inviteFriends')}</button>}
              {!playing && !broke && refill && refillButton}
              {hosting && hands > 0 && <button className="btn" disabled={!send} onClick={() => { close(); ask({ type: 'hold', on: !view.hold }); }}>{t(view.hold ? 'resumeTable' : 'holdTable')}</button>}
              {code && <button className="btn danger" disabled={!send} onClick={() => { close(); setAsking('leave'); }}>{t('standUp')}</button>}
              {hosting && <button className="btn danger" disabled={!send} onClick={() => { close(); setAsking('close'); }}>{t('closeTable')}</button>}
            </>
          )}
          <DisplayChoices def={def} options={options} change={change} />
          <ThemeChoice />
          <Fullscreen />
          <Rules def={def} />
        </Sheet>
      )}
      {sheet === 'players' && (
        <Sheet title={t('manageSeats')} onClose={close}>
          <ul className="seat-list">
            {seats.map((s, i) => (
              <li key={i}>
                <span><strong>{s ? name(i) : t('freeSeat')}</strong>{s && <small>{[s.score.toLocaleString('en-US'), i === host && t('hostOf'), !s.present && t('awayNow'), s.leaving && t('leavingNow')].filter(Boolean).join(' · ')}</small>}</span>
                {hosting && (!s || s.bot !== null) ? (
                  <select aria-label={t('chair', { n: i + 1 })} disabled={playing || !send} value={s?.bot ?? 0} onChange={(e) => ask({ type: 'bot', seat: i, level: (Number(e.target.value) || null) as Level | null })}>
                    <option value={0}>{t(code ? 'forPerson' : 'emptySeat')}</option>
                    {LEVELS.map((l) => <option key={l} value={l}>AI · {l} {t(`level${l}`)}</option>)}
                  </select>
                ) : s?.bot != null && <span>{t('level')} {s.bot}</span>}
              </li>
            ))}
          </ul>
          {hosting && playing && <p className="help">{t('seatsBetween')}</p>}
          {hosting && hands > 0 && <label className="toggle"><span>{t('holdAfter')}</span><input type="checkbox" role="switch" disabled={!send} checked={view.hold} onChange={(e) => ask({ type: 'hold', on: e.target.checked })} /></label>}
        </Sheet>
      )}
      {sheet === 'invite' && code && (
        <Sheet title={t('inviteFriends')} onClose={close}>
          <InviteLink code={code} link={def.rooms.link(code)} />
          <InviteFriends onInvite={(friend) => invite(friend, def.id, code)} />
          <p className="help">{t('inviteTableHelp')}</p>
        </Sheet>
      )}
    </main>
  );
}
