import { GameIcon } from '../GameIcon.tsx';
import { GAMES, type GameId } from '../games.ts';
import type { Player } from '../account/api.ts';

export const COLOURS = ['red', 'orange', 'green', 'blue', 'purple'] as const;
const isGame = (v: string): v is GameId => GAMES.some((g) => g.id === v);

/** A preset picture, the first letter of the name on a colour, or the member's own Google picture. */
export function Avatar({ player: { name, avatar, photo } }: { player: Pick<Player, 'name' | 'avatar' | 'photo'> }) {
  if (photo) return <img className="avatar" src={photo} alt="" referrerPolicy="no-referrer" width="40" height="40" />;
  if (isGame(avatar)) return <span className="avatar"><GameIcon id={avatar} /></span>;
  return <span className={`avatar letter ${avatar}`} aria-hidden="true">{[...name][0]}</span>;
}
