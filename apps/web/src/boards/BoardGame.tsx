import { BoardHome } from './Home.tsx';
import { BoardOnline } from './Online.tsx';
import { BoardGameLoader } from './Play.tsx';
import { BoardSetup } from './Setup.tsx';
import type { BoardDef } from './def.ts';
import './boards.css';

/** Every screen of one two-player board game. Addresses start with the game's name. */
export function BoardGameScreens<S, M>({ def, route: [, view, arg] }: { def: BoardDef<S, M>; route: string[] }) {
  switch (view) {
    case 'ai': return <BoardSetup key="ai" def={def} mode="ai" />;
    case 'local': return <BoardSetup key="local" def={def} mode="local" />;
    case 'new-room': return <BoardSetup key="online" def={def} mode="online" />;
    case 'online': return <BoardOnline def={def} code={arg} />;
    case 'game': return arg ? <BoardGameLoader key={arg} def={def} id={arg} /> : <BoardHome def={def} />;
    default: return <BoardHome def={def} />;
  }
}
