import type { GameId } from '../games.ts';
import { Account } from './Account.tsx';
import { Admin } from './Admin.tsx';
import { Friends } from './Friends.tsx';
import { Leaderboard } from './Leaderboard.tsx';
import { PlayerPage } from './PlayerPage.tsx';

/** Screens about people rather than games. Loaded when first opened. */
export default function Members({ route: [name, arg] }: { route: string[] }) {
  switch (name) {
    case 'friends': return <Friends />;
    case 'player': return <PlayerPage key={arg} id={arg ?? ''} />;
    case 'ranking': return <Leaderboard key={arg} {...(arg && { game: arg as GameId })} />;
    case 'admin': return <Admin />;
    default: return <Account />;
  }
}
