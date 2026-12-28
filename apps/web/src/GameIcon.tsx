import type { ReactNode } from 'react';
import type { GameId } from './games.ts';

/** Original drawings on a 48-unit tile. Colours come from the theme, so they read in light and dark. */
const ART: Record<GameId, ReactNode> = {
  go: <><path d="M14 0v48M34 0v48M0 14h48M0 34h48" className="line" /><circle cx="19" cy="21" r="9" className="dark" /><circle cx="30" cy="28" r="9" className="light" /></>,
  othello: <><path d="M24 0v48M0 24h48" className="line" /><circle cx="13" cy="13" r="8" className="light" /><circle cx="35" cy="35" r="8" className="light" /><circle cx="35" cy="13" r="8" className="dark" /><circle cx="13" cy="35" r="8" className="dark" /></>,
  checkers: <><path d="M0 0h16v16H0zM32 0h16v16H32zM16 16h16v16H16zM0 32h16v16H0zM32 32h16v16H32z" className="fill" /><ellipse cx="24" cy="29" rx="11" ry="6" className="dark" /><ellipse cx="24" cy="22" rx="11" ry="6" className="light" /></>,
  makruk: <><path d="M12 40h24l-3-6H15zM17 32h14c0-6-3-7-3-11h-8c0 4-3 5-3 11zM19 19h10l-5-11z" className="light" /></>,
  chess: <><path d="M12 40h24v-5H12zM16 33h16l-2-13h-12zM13 9v9h22V9h-5v4h-3V9h-6v4h-3V9z" className="light" /></>,
  poker: <><rect x="9" y="9" width="19" height="28" rx="3" className="light" transform="rotate(-10 18 23)" /><rect x="20" y="11" width="19" height="28" rx="3" className="light" transform="rotate(8 29 25)" /><path d="M30 18c5 6 8 8 5 12-2 2-4 1-5-1-1 2-3 3-5 1-3-4 0-6 5-12zM30 28l3 6h-6z" className="dark" /></>,
  dummy: <><rect x="5" y="13" width="16" height="24" rx="3" className="light" transform="rotate(-14 13 25)" /><rect x="16" y="10" width="16" height="24" rx="3" className="light" /><rect x="27" y="13" width="16" height="24" rx="3" className="light" transform="rotate(14 35 25)" /><path d="M24 16l5 6-5 6-5-6z" className="dark" /></>,
  pokdeng: <><rect x="8" y="8" width="20" height="30" rx="3" className="light" transform="rotate(-12 18 23)" /><rect x="20" y="9" width="20" height="30" rx="3" className="light" transform="rotate(12 30 24)" /><circle cx="18" cy="18" r="2.6" className="dark" /><circle cx="17" cy="28" r="2.6" className="dark" /><path d="M31 17c2-4 7-2 6 2-1 3-4 5-7 8-1-4-4-6-4-9 0-4 4-5 5-1z" className="red" /></>,
  bingo: <><rect x="6" y="8" width="28" height="33" rx="4" className="light" /><path d="M6 17h28V12a4 4 0 0 0-4-4H10a4 4 0 0 0-4 4z" className="red" /><circle cx="13" cy="23.5" r="2.8" className="dark" /><circle cx="20" cy="29" r="2.8" className="dark" /><circle cx="27" cy="34.5" r="2.8" className="dark" /><circle cx="27" cy="23.5" r="1.3" className="dark" /><circle cx="13" cy="34.5" r="1.3" className="dark" /><circle cx="34" cy="17" r="10" className="light" /><circle cx="34" cy="17" r="5" className="red" /></>,
};

export const GameIcon = ({ id }: { id: GameId }) => <svg className={`game-icon ${id}`} viewBox="0 0 48 48" aria-hidden="true">{ART[id]}</svg>;
