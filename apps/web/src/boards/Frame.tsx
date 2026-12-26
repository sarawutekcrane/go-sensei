import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { other, type Result, type Side } from '@go-sensei/board';
import { go } from '../router.ts';
import { useSettings } from '../settings.tsx';
import { clockText } from '../time-text.ts';
import { Choice, Confirm, Sheet, ThemeChoice } from '../ui.tsx';
import type { MessageKey } from '../messages.ts';
import type { BoardDef } from './def.ts';
import { canVibrate } from './effects.ts';
import { saving, type Options } from './options.ts';

type Change = (c: Partial<Options>) => void;

/** Choices that change how the game looks and sounds, never how it goes. */
export function DisplayOptions({ options, change, toggles = [] }: { options: Options; change: Change; toggles?: BoardDef<never, never>['toggles'] }) {
  const { t } = useSettings();
  const toggle = (label: MessageKey, key: 'legal' | 'coords' | 'material' | 'animate' | 'sound' | 'vibrate') => (
    <label className="toggle"><span>{t(label)}</span><input type="checkbox" role="switch" checked={options[key]} onChange={(e) => change({ [key]: e.target.checked })} /></label>
  );
  return (
    <>
      <Choice<Options['look']> label={t('boardLook')} value={options.look} onChange={(look) => change({ look })}
        options={[{ value: 'classic', text: t('lookClassic') }, { value: 'wood', text: t('lookWood') }, { value: 'modern', text: t('lookModern') }]} />
      <div className="toggles">
        {toggle('showLegal', 'legal')}
        {toggles.map(({ key, label }) => <Fragment key={key}>{toggle(label, key)}</Fragment>)}
        {toggle('animation', 'animate')}
        {toggle('sound', 'sound')}
        {canVibrate && toggle('vibration', 'vibrate')}
      </div>
      <Choice<Options['saver']> label={t('saver')} value={options.saver} onChange={(saver) => change({ saver })}
        options={[{ value: 'auto', text: t('saverAuto') }, { value: 'on', text: t('on') }, { value: 'off', text: t('off') }]} />
      <p className="help">{t('saverHelp')}</p>
    </>
  );
}

export function Fullscreen() {
  const { t } = useSettings();
  const [on, setOn] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const l = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', l);
    return () => document.removeEventListener('fullscreenchange', l);
  }, []);
  if (!document.fullscreenEnabled) return null; // iPhones have no full screen for pages; the installed app has no browser bars.
  return <button className="btn" onClick={() => void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}>{t(on ? 'exitFullscreen' : 'fullscreen')}</button>;
}

/** Time left for each side. `since` is when the running turn began by this device's clock, or null while no clock runs. */
function Clocks({ left, turn, since, names }: { left: readonly [number, number]; turn: Side; since: number | null; names: readonly [string, string] }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (since === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [since]);
  return (
    <div className="clocks">
      {([0, 1] as const).map((s) => {
        const running = since !== null && turn === s;
        const ms = Math.max(0, left[s] - (running ? Math.max(0, now - since) : 0));
        return <div key={s} className={`clock ${running ? 'running' : ''} ${ms < 30_000 ? 'urgent' : ''}`} role="timer" aria-label={names[s]}><strong>{clockText(ms)}</strong></div>;
      })}
    </div>
  );
}

/** The screen of a running or finished game: a slim bar, the board as large as possible, and the controls. */
export function Frame<S, M>({ def, state, names, clock, board, options, change, menu, about, onTurn, leave, children }: {
  def: BoardDef<S, M>;
  state: S;
  names: readonly [string, string];
  clock: { left: readonly [number, number]; since: number | null } | null;
  board: ReactNode;
  options: Options;
  change: Change;
  /** Extra entries at the top of the menu, and a line about this match. */
  menu?: (close: () => void) => ReactNode;
  about: string;
  /** Turns the board around, for games where that matters. */
  onTurn?: (() => void) | undefined;
  /** What to ask before leaving, or null when nothing is lost by leaving. */
  leave: MessageKey | null;
  children: ReactNode;
}) {
  const { t } = useSettings();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const turn = def.game.turn(state);
  const over = leave === null;
  const tally = def.tally?.(state);
  const close = () => setOpen(false);
  return (
    <main className={`match fixed board-game ${clock ? 'timed' : ''} ${saving(options) ? 'plain' : ''}`}>
      <header className="match-bar">
        <button className="btn quiet icon" aria-label={t('back')} onClick={() => (leave ? setLeaving(true) : go(def.id))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
        {([0, 1] as const).map((s) => (
          <div key={s} className={`player ${turn === s && !over ? 'active' : ''}`} data-testid={`side-${s}`}>
            <def.Piece side={s} /><strong>{names[s]}</strong>{tally && <span className="tally" aria-label={`${t(def.sides[s])} ${tally[s]}`}>{tally[s]}</span>}
          </div>
        ))}
        <button className="btn quiet icon" aria-label={t('menu')} aria-haspopup="dialog" onClick={() => setOpen(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="4" /></svg></button>
      </header>
      <div className="board-area"><div className="board-scroll" data-look={options.look}>{board}</div></div>
      <section className="controls">
        {clock && <Clocks left={clock.left} since={clock.since} turn={turn} names={names} />}
        {children}
        {def.Extra && <def.Extra state={state} options={options} />}
      </section>
      {leaving && <Confirm text={t(leave ?? 'leaveGame')} action={t('leave')} onClose={() => setLeaving(false)} onConfirm={() => go(def.id)} />}
      {open && (
        <Sheet title={t('menu')} onClose={close}>
          <p className="help">{about}</p>
          {menu?.(close)}
          {onTurn && <button className="btn" onClick={() => { close(); onTurn(); }}>{t('turnBoard')}</button>}
          <DisplayOptions options={options} change={change} toggles={def.toggles} />
          <ThemeChoice />
          <Fullscreen />
          <details className="rules"><summary>{t('howToPlay')}</summary>{def.rules.map((k) => <p key={k}>{t(k)}</p>)}</details>
        </Sheet>
      )}
    </main>
  );
}

/** The outcome, shown under the final board. `you` is null when both players share the device. */
export function ResultPanel<S, M>({ def, state, result, you, duration, children }: {
  def: BoardDef<S, M>; state: S; result: Result; you: Side | null; duration: number | null; children: ReactNode;
}) {
  const { t } = useSettings();
  const { winner, reason } = result;
  const tally = def.tally?.(state);
  const title = winner === null ? t('draw') : you === null ? t('winsSide', { c: t(def.sides[winner]) }) : t(winner === you ? 'youWin' : 'youLose');
  const why = winner !== null && you !== null && winner !== you && reason in LOST ? t(LOST[reason as keyof typeof LOST]) : t(`reason-${reason}` as MessageKey);
  return (
    <div className="board-result" role="status">
      <h2 data-testid="result">{winner !== null && <def.Piece side={winner} />}{title}{tally && <span className="final-score">{tally[winner ?? 0]}–{tally[other(winner ?? 0)]}</span>}</h2>
      <p className="help">{why}{duration !== null && ` · ${t('duration', { t: clockText(duration) })}`}</p>
      {children}
      <button className="btn" onClick={() => go('')}>{t('allGames')}</button>
    </div>
  );
}
/** The same reasons, told to the player who lost. */
const LOST = { resign: 'lost-resign', time: 'lost-time', left: 'lost-left', 'no-pieces': 'lost-no-pieces', 'no-move': 'lost-no-move' } as const satisfies Record<string, MessageKey>;
