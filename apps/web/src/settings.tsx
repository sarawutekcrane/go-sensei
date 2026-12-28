import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Profile } from '@go-sensei/ai';
import { MESSAGES, type MessageKey } from './messages.ts';

/** What applies to the whole app. Choices about how one game is played are kept with that game. */
export interface Settings {
  lang: 'th' | 'en';
  theme: 'classic' | 'dark';
  /** How the boards and the card tables look. */
  look: 'classic' | 'wood' | 'modern';
  table: 'green' | 'blue' | 'red';
  /** Bingo: how the cards look, and how a new ball comes in. */
  bingoCard: 'classic' | 'modern' | 'colorful';
  ball: 'off' | 'short' | 'full';
  sound: boolean;
  vibrate: boolean;
  animate: boolean;
  saver: 'auto' | 'on' | 'off';
  /** Go: tap once to preview and again to place. "auto" enables it on 19x19 only. */
  confirm: 'auto' | 'on' | 'off';
  /** Go: how long KataGo may think about a move. */
  profile: Profile;
}

/** Chrome and Samsung Internet report memory in GB, rounded; Safari does not. */
const { deviceMemory: memory = 8, hardwareConcurrency: cores = 8 } = navigator as { deviceMemory?: number; hardwareConcurrency?: number };
const weak = memory <= 3 || cores <= 2;

const DEFAULTS: Settings = {
  lang: 'th', theme: 'classic', look: 'classic', table: 'green', bingoCard: 'classic', ball: 'short', sound: true, vibrate: true, animate: true, saver: 'auto', confirm: 'auto', profile: memory <= 4 ? 'lite' : 'balanced',
};
const KEY = 'go-sensei-settings';
const BOARDS = ['othello', 'checkers', 'makruk', 'chess'];
const TABLES = ['poker', 'dummy'];

const read = (key: string): Record<string, unknown> => JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>;

/** Until December 2026 each game had its own sound, looks and so on. A choice made in any game now holds for all of them. */
function fromGames(): Partial<Settings> {
  const boards = BOARDS.map((g) => read(`einsun-${g}-options`));
  const tables = TABLES.map((g) => read(`einsun-${g}-options`));
  const all = [...boards, ...tables];
  const off = (key: 'sound' | 'vibrate' | 'animate') => (all.some((o) => o[key] === false) ? { [key]: false } : {});
  const other = (from: typeof all, key: string, usual: unknown) => from.map((o) => o[key]).find((v) => v !== undefined && v !== usual);
  const [look, table, saver] = [other(boards, 'look', 'classic'), other(tables, 'look', 'green'), other(all, 'saver', 'auto')];
  return { ...off('sound'), ...off('vibrate'), ...off('animate'), ...(look ? { look } : {}), ...(table ? { table } : {}), ...(saver ? { saver } : {}) } as Partial<Settings>;
}

function load(): Settings {
  try {
    const saved = read(KEY);
    return { ...DEFAULTS, ...('sound' in saved ? {} : fromGames()), ...saved };
  } catch {
    return DEFAULTS;
  }
}

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;
interface Ctx {
  settings: Settings;
  update: (s: Partial<Settings>) => void;
  t: Translate;
  /** No shadows, to spare the device. */
  plain: boolean;
  /** No animations. */
  still: boolean;
}
const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, set] = useState(load);
  useEffect(() => {
    const { dataset } = document.documentElement;
    document.documentElement.lang = settings.lang;
    document.querySelector('meta[name=description]')?.setAttribute('content', MESSAGES.siteAbout[settings.lang === 'th' ? 0 : 1]);
    dataset.theme = settings.theme;
    dataset.look = settings.look;
    dataset.table = settings.table;
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch { /* Private mode: settings last for this visit only. */ }
  }, [settings]);
  const t: Translate = (key, vars = {}) =>
    MESSAGES[key][settings.lang === 'th' ? 0 : 1].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
  const plain = settings.saver === 'on' || (settings.saver === 'auto' && weak);
  return <SettingsContext value={{ settings, t, update: (s) => set((old) => ({ ...old, ...s })), plain, still: plain || !settings.animate }}>{children}</SettingsContext>;
}

export function useSettings(): Ctx {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('SettingsProvider is missing');
  return ctx;
}
