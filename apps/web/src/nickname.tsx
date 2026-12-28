import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { nicknameProblem, readNickname, type NicknameProblem } from '@go-sensei/board';
import type { MessageKey } from './messages.ts';
import { useSettings } from './settings.tsx';
import { Page, Sheet } from './ui.tsx';

/** The only thing this app keeps about the player. It is shown to the others at a table and says nothing about who someone is. */
const KEY = 'einsun-nickname';

function load(): string | null {
  try {
    return readNickname(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
let nickname = load();
const listeners = new Set<() => void>();

export const readName = () => nickname;
function keep(name: string) {
  nickname = name;
  try {
    localStorage.setItem(KEY, name);
  } catch { /* Private mode: the name lasts for this visit only. */ }
  listeners.forEach((l) => l());
}
export const useNickname = () => useSyncExternalStore((l) => {
  listeners.add(l);
  return () => void listeners.delete(l);
}, readName);

/** What to call the person at this device, wherever the game names its players. The nickname is asked for before any game. */
export function useMyName(): string {
  const { t } = useSettings();
  return useNickname() ?? t('you');
}

/** The names of two players by their sides. Two people may choose the same nickname; a number then tells them apart, the same on both devices. */
export function sideNames(you: 0 | 1, mine: string, theirs: string): [string, string] {
  const names: [string, string] = you === 0 ? [mine, theirs] : [theirs, mine];
  return mine === theirs ? [`${names[0]} 1`, `${names[1]} 2`] : names;
}

const PROBLEM: Record<NicknameProblem, MessageKey> = { empty: 'nickEmpty', long: 'nickLong', characters: 'nickCharacters' };

function NicknameForm({ onSaved }: { onSaved?: () => void }) {
  const { t } = useSettings();
  const [text, setText] = useState(nickname ?? '');
  const [problem, setProblem] = useState<NicknameProblem | null>(null);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const wrong = nicknameProblem(text);
    setProblem(wrong);
    if (wrong) return;
    keep(text);
    onSaved?.();
  };
  return (
    <form className="form nickname" onSubmit={save}>
      <label htmlFor="nickname">{t('nickname')}</label>
      <input id="nickname" value={text} aria-invalid={problem !== null} aria-describedby="nickname-help" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} enterKeyHint="done"
        onChange={(e) => { setText(e.target.value); setProblem(null); }} />
      <p className="help" id="nickname-help">{t('nickHelp')}</p>
      {problem && <p className="alert" role="alert">{t(PROBLEM[problem])}</p>}
      <button className="btn primary big" type="submit">{t('nickSave')}</button>
    </form>
  );
}

/** Asks for a nickname once, before the first game. An invitation link goes on to its room afterwards. */
export function NicknameGate({ children }: { children: ReactNode }) {
  const { t } = useSettings();
  return useNickname() === null ? <Page title={t('nickTitle')}><NicknameForm /></Page> : children;
}

/** The player's nickname, with a way to change it before the next game. */
export function NicknameButton() {
  const { t } = useSettings();
  const name = useNickname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn nick" onClick={() => setOpen(true)}><span>{t('nickname')}</span><strong>{name ?? t('nickNone')}</strong></button>
      {open && <Sheet title={t(name ? 'nickChange' : 'nickTitle')} onClose={() => setOpen(false)}>
        <NicknameForm onSaved={() => setOpen(false)} />
        <p className="help">{t('nickLater')}</p>
      </Sheet>}
    </>
  );
}
