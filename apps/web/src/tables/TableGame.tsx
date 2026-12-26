import { TableHome } from './Home.tsx';
import { LocalTable } from './Local.tsx';
import { OnlineTables } from './Online.tsx';
import { TableSetup } from './Setup.tsx';
import type { TableDef } from './def.ts';
import '../boards/boards.css';
import './tables.css';

/** Every screen of one card game. Addresses start with the game's name. */
export function TableGameScreens<H, O, A, V>({ def, route: [, view, arg] }: { def: TableDef<H, O, A, V>; route: string[] }) {
  switch (view) {
    case 'ai': return <TableSetup key="ai" def={def} online={false} />;
    case 'new-room': return <TableSetup key="online" def={def} online />;
    case 'online': return <OnlineTables def={def} code={arg} />;
    case 'game': return arg ? <LocalTable key={arg} def={def} id={arg} /> : <TableHome def={def} />;
    default: return <TableHome def={def} />;
  }
}
