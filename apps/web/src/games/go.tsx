import { useEffect } from 'react';
import { katago } from '../ai/providers.ts';
import { GameLoader } from '../screens/Game.tsx';
import { GoHome } from '../screens/GoHome.tsx';
import { History } from '../screens/History.tsx';
import { Online } from '../screens/Online.tsx';
import { Setup } from '../screens/Setup.tsx';

/** Every Go screen. Go was here first, so its addresses have no prefix; links that players already have must keep working. */
export default function GoGame({ route: [name, arg, view] }: { route: string[] }) {
  useEffect(() => () => katago.stop(), []); // Its memory is free again for the other games.
  switch (name) {
    case 'local': return <Setup key="local" mode="local" />;
    case 'ai': return <Setup key="ai" mode="ai" />;
    case 'online-new': return <Setup key="online" mode="online" />;
    case 'online': return <Online code={arg} />;
    case 'history': return <History />;
    case 'game': return arg ? <GameLoader key={arg} id={arg} view={view} /> : <GoHome />;
    default: return <GoHome />;
  }
}
