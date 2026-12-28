import { useEffect, useState, type ReactNode } from 'react';
import { other, type Result, type Side } from '@go-sensei/board';
import { go } from '../router.ts';
import { useSettings } from '../settings.tsx';
import { clockText } from '../time-text.ts';
import { Fullscreen } from '../Fullscreen.tsx';
import { BoardScreen } from '../BoardScreen.tsx';
import { Confirm, Sheet } from '../ui.tsx';
import type { MessageKey } from '../messages.ts';
import type { BoardDef } from './def.ts';
import type { Options } from './options.ts';

type Change = (c: Partial<Options>) => void;

/** What a player may switch while playing, because it never changes how the game goes. The same in the setup and in the menu. */
export function PlayToggles({ options, change, toggles = [] }: { options: Options; change: Change; toggles?: BoardDef<never, never>['toggles'] }) {
  const { t } = useSettings();
  return (
    <div className="toggles">
      {[{ key: 'legal', label: 'showLegal' } as const, ...toggles].map(({ key, label }) => (
        <label key={key} className="toggle"><span>{t(label)}</span><input type="checkbox" role="switch" checked={options[key]} onChange={(e) => change({ [key]: e.target.checked })} /></label>
      ))}
    </div>
  );
}

/** Time left for one side. `since` is when its running turn began by this device's clock, or null while its clock stands. */
function Clock({ left, since, name }: { left: number; since: number | null; name: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (since === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [since]);
  const ms = Math.max(0, left - (since === null ? 0 : Math.max(0, now - since)));
  return <div className={`clock ${since === null ? '' : 'running'} ${ms < 30_000 ? 'urgent' : ''}`} role="timer" aria-label={name}><strong>{clockText(ms)}</strong></div>;
}

/** A running or finished game on the screen that all board games share. */
export function Frame<S, M>({ def, state, names, me, clock, board, options, change, menu, about, onTurn, leave, actions, children }: {
  def: BoardDef<S, M>;
  state: S;
  names: readonly [string, string];
  /** The side of the person at this device, or null when both share it. */
  me: Side | null;
  /** `since` is when the running turn began, or null while no clock runs. */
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
  /** What the player can do now. */
  actions: ReactNode;
  /** What is happening. */
  children: ReactNode;
}) {
  const { t, plain } = useSettings();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const turn = def.game.turn(state);
  const over = leave === null;
  const tally = def.tally?.(state);
  const close = () => setOpen(false);
  const player = (s: Side) => ({
    active: turn === s && !over,
    content: <><def.Piece side={s} /><strong>{names[s]}</strong>{tally && <span className="tally" aria-label={`${t(def.sides[s])} ${tally[s]}`}>{tally[s]}</span>}</>,
  });
  const time = (s: Side) => <Clock left={clock!.left[s]} since={turn === s ? clock!.since : null} name={names[s]} />;
  return (
    <BoardScreen className={`board-game ${plain ? 'plain' : ''}`} me={me ?? 0} stage={<div className="board-scroll">{board}</div>}
      onBack={() => (leave ? setLeaving(true) : go(def.id))} backLabel={t('back')} onMenu={() => setOpen(true)}
      players={[player(0), player(1)]} clocks={clock && [time(0), time(1)]} info={children} actions={actions} extra={def.Extra && <def.Extra state={state} options={options} />}
      dialogs={(
        <>
          {leaving && <Confirm text={t(leave ?? 'leaveGame')} action={t('leave')} onClose={() => setLeaving(false)} onConfirm={() => go(def.id)} />}
          {open && (
            <Sheet title={t('menu')} onClose={close}>
              <p className="help">{about}</p>
              {menu?.(close)}
              {onTurn && <button className="btn" onClick={() => { close(); onTurn(); }}>{t('turnBoard')}</button>}
              <PlayToggles options={options} change={change} toggles={def.toggles} />
              <Fullscreen />
              <details className="rules"><summary>{t('howToPlay')}</summary>{def.rules.map((k) => <p key={k}>{t(k)}</p>)}</details>
            </Sheet>
          )}
        </>
      )} />
  );
}

/** The outcome, shown beside or under the final board. `you` is null when both players share the device. */
export function ResultPanel<S, M>({ def, state, result, you, names, duration }: {
  def: BoardDef<S, M>; state: S; result: Result; you: Side | null; names: readonly [string, string]; duration: number | null;
}) {
  const { t } = useSettings();
  const { winner, reason } = result;
  const tally = def.tally?.(state);
  const title = winner === null ? t('draw') : you === null ? t('winsSide', { c: t(def.sides[winner]) }) : t(winner === you ? 'nameWins' : 'nameLoses', { c: names[you] });
  const why = winner !== null && you !== null && winner !== you && reason in LOST ? t(LOST[reason as keyof typeof LOST], { c: names[you] }) : t(`reason-${reason}` as MessageKey);
  return (
    <div className="board-result" role="status">
      <h2 data-testid="result">{winner !== null && <def.Piece side={winner} />}{title}{tally && <span className="final-score">{tally[winner ?? 0]}–{tally[other(winner ?? 0)]}</span>}</h2>
      <p className="help">{why}{duration !== null && ` · ${t('duration', { t: clockText(duration) })}`}</p>
    </div>
  );
}
/** The same reasons, told to the player who lost. */
const LOST = { resign: 'lost-resign', time: 'lost-time', left: 'lost-left', 'no-pieces': 'lost-no-pieces', 'no-move': 'lost-no-move' } as const satisfies Record<string, MessageKey>;
