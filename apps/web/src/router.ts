import { useEffect, useState } from 'react';

/** Hash routes keep direct links and refresh working on static hosting. */
const readRoute = () => location.hash.replace(/^#\/?/, '').split('/');

/** Where a room of a game is in the app. Go keeps its older addresses. */
export const roomAddress = (game: string, code: string) => `${game === 'go' ? '' : `${game}/`}online/${code}`;

export const go = (path: string) => { location.hash = `#/${path}`; };

export function useRoute(): string[] {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const l = () => {
      setRoute(readRoute());
      scrollTo(0, 0);
    };
    addEventListener('hashchange', l);
    return () => removeEventListener('hashchange', l);
  }, []);
  return route;
}
