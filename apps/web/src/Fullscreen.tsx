import { useEffect, useState } from 'react';
import { useSettings } from './settings.tsx';

export function Fullscreen() {
  const { t } = useSettings();
  const [on, setOn] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const l = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', l);
    return () => document.removeEventListener('fullscreenchange', l);
  }, []);
  if (!document.fullscreenEnabled) return null; // iPhones have no full screen for pages; the installed app has no browser bars.
  return <button className="btn" onClick={() => void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}>{t(on ? 'exitFullscreen' : 'fullscreen')}</button>;
}
