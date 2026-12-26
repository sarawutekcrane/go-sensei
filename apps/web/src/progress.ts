import { stored } from './env.ts';

/** Finished lessons and puzzles, kept on this device. */
const KEY = stored('go-sensei-progress');

export function loadProgress(): ReadonlySet<string> {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function markDone(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...loadProgress(), id])]));
  } catch { /* Progress is a convenience; lessons work without it. */ }
}
