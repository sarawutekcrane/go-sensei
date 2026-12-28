import { useRef, type ReactNode } from 'react';
import { useSize, useStillPage } from './MatchScreen.tsx';
import { useSettings } from './settings.tsx';

type Pair<T> = readonly [T, T];

/**
 * The screen of a running game on a board, the same for Go and the other board games. Upright, a slim bar with both
 * players lies above the board and everything else below it. On its side, the board is in the middle of the screen
 * between two panels of the same width: the player's own on the left, the opponent's on the right.
 *
 * Both layouts are the same elements, moved by the style sheet only, so turning the phone never builds anything anew.
 */
export function BoardScreen({ className = '', flow = false, toolsFirst = false, title, players, clocks, me = 0, stage, onBack, backLabel, onMenu, info, actions, extra, dialogs }: {
  className?: string;
  /** Upright, long content scrolls together below a board that stays. */
  flow?: boolean;
  /** Upright, the actions come before the information. */
  toolsFirst?: boolean;
  /** Upright, shown instead of the players. */
  title?: string;
  players: Pair<{ content: ReactNode; active: boolean }>;
  clocks?: Pair<ReactNode> | null;
  /** The side whose panel is on the left. */
  me?: 0 | 1;
  stage: ReactNode;
  onBack: () => void;
  backLabel: string;
  onMenu: () => void;
  /** What is happening: turn, notices, results. */
  info?: ReactNode;
  /** What the player can do now. */
  actions?: ReactNode;
  extra?: ReactNode;
  dialogs?: ReactNode;
}) {
  const { t } = useSettings();
  useStillPage();
  const screen = useRef<HTMLElement>(null);
  const area = useRef<HTMLDivElement>(null);
  useSize(screen, '--mw', '--mh');
  useSize(area, '--aw', '--ah');
  const side = (s: 0 | 1) => (
    <>
      <div className={`player side-${s} ${players[s].active ? 'active' : ''}`} data-testid={`side-${s}`}>{players[s].content}</div>
      {clocks?.[s] && <div className={`clock-slot side-${s} ${clocks[s === 0 ? 1 : 0] ? '' : 'alone'}`}>{clocks[s]}</div>}
    </>
  );
  return (
    <main ref={screen} className={`match board-match ${className} ${flow ? 'flow' : ''} ${toolsFirst ? 'tools-first' : ''} ${title ? 'titled' : ''}`}>
      <section className="panel mine">
        <button className="btn quiet icon to-back" aria-label={backLabel} onClick={onBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
        {title && <h1>{title}</h1>}
        {side(me)}
        {info && <div className="info">{info}</div>}
      </section>
      <div className="board-area" ref={area}>{stage}</div>
      <section className="panel theirs">
        <button className="btn quiet icon to-menu" aria-label={t('menu')} aria-haspopup="dialog" onClick={onMenu}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="4" /></svg></button>
        {side(me === 0 ? 1 : 0)}
        {actions && <div className="actions">{actions}</div>}
        {extra && <div className="extra">{extra}</div>}
      </section>
      {dialogs}
    </main>
  );
}
