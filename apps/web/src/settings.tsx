import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Profile } from '@go-sensei/ai';
import { stored } from './env.ts';
import { MESSAGES, type MessageKey } from './messages.ts';

export interface Settings {
  lang: 'th' | 'en';
  theme: 'classic' | 'dark';
  /** Tap once to preview and again to place. "auto" enables it on 19x19 only. */
  confirm: 'auto' | 'on' | 'off';
  coordinates: boolean;
  /** Off, a hint that does not name the move, or full suggestions with reasons. */
  coach: 'off' | 'hint' | 'full';
  /** Search effort per move for offline AI. */
  profile: Profile;
}

/** Chrome and Samsung Internet report memory in GB, rounded; Safari does not. */
const memory = (navigator as { deviceMemory?: number }).deviceMemory;
const lowSpec = memory !== undefined && memory <= 4;

const DEFAULTS: Settings = { lang: 'th', theme: 'classic', confirm: 'auto', coordinates: true, coach: 'hint', profile: lowSpec ? 'lite' : 'balanced' };
const KEY = stored('go-sensei-settings');

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;
interface Ctx { settings: Settings; update: (s: Partial<Settings>) => void; t: Translate }
const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, set] = useState(load);
  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.documentElement.dataset.theme = settings.theme;
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch { /* Private mode: settings last for this visit only. */ }
  }, [settings]);
  const t: Translate = (key, vars = {}) =>
    MESSAGES[key][settings.lang === 'th' ? 0 : 1].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
  return <SettingsContext value={{ settings, t, update: (s) => set((old) => ({ ...old, ...s })) }}>{children}</SettingsContext>;
}

export function useSettings(): Ctx {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('SettingsProvider is missing');
  return ctx;
}
