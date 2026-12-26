import { useEffect, useState } from 'react';
import { applyUpdate, usePwa } from './pwa.ts';
import { GameLoader } from './screens/Game.tsx';
import { History } from './screens/History.tsx';
import { Home } from './screens/Home.tsx';
import { LearnList, LessonScreen, PuzzleList, PuzzleScreen } from './screens/Learn.tsx';
import { OfflineAi } from './screens/OfflineAi.tsx';
import { SettingsScreen } from './screens/SettingsScreen.tsx';
import { Online } from './screens/Online.tsx';
import { Setup } from './screens/Setup.tsx';
import { useSettings } from './settings.tsx';

/** Hash routes keep direct links and refresh working on static hosting. */
const readRoute = () => location.hash.replace(/^#\/?/, '').split('/');
export const go = (path: string) => { location.hash = `#/${path}`; };

export function App() {
  const [route, setRoute] = useState(readRoute);
  const { t } = useSettings();
  const { updateReady } = usePwa();
  useEffect(() => {
    const l = () => {
      setRoute(readRoute());
      scrollTo(0, 0);
    };
    addEventListener('hashchange', l);
    return () => removeEventListener('hashchange', l);
  }, []);

  const [name, arg, view] = route;
  return (
    <>
      {updateReady && <div className="banner" role="status">{t('updateReady')}<button className="btn small" onClick={applyUpdate}>{t('updateNow')}</button></div>}
      {name === 'local' ? <Setup key="local" mode="local" /> : name === 'ai' ? <Setup key="ai" mode="ai" /> : name === 'online-new' ? <Setup key="online" mode="online" /> : name === 'online' ? <Online code={arg} /> : name === 'offline-ai' ? <OfflineAi /> : name === 'game' && arg ? <GameLoader key={arg} id={arg} view={view} /> : name === 'learn' ? (arg ? <LessonScreen key={arg} id={arg} /> : <LearnList />)
          : name === 'puzzles' ? (arg ? <PuzzleScreen key={arg} id={arg} /> : <PuzzleList />) : name === 'history' ? <History />
        : name === 'settings' ? <SettingsScreen /> : <Home />}
    </>
  );
}
