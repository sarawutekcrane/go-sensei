import { useEffect, useState } from 'react';

/** Hash routes keep direct links and refresh working on static hosting. */
const readRoute = () => location.hash.replace(/^#\/?/, '').split('/');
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
