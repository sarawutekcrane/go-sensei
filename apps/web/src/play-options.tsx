import type { ReactNode } from 'react';
import type { MessageKey } from './messages.ts';
import { useSettings } from './settings.tsx';
import { Choice } from './ui.tsx';

/**
 * Choices that several games have. Every setup screen shows them in the same order: size or seats, AI level, AI speed,
 * side, time, the room, help while playing, and last the rules of that game.
 */
export type Level = 1 | 2 | 3 | 4 | 5;
export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];
export type Speed = 'fast' | 'normal' | 'slow';

/** The AI's level. `other` is one more choice, such as a level that follows the player's results. */
export function LevelChoice<T extends string = never>({ value, onChange, other, help }: { value: Level | T; onChange: (v: Level | T) => void; other?: { value: T; text: string }; help?: string }) {
  const { t } = useSettings();
  return (
    <>
      <Choice<Level | T> label={t('level')} value={value} onChange={onChange}
        options={[...LEVELS.map((l) => ({ value: l, text: String(l), sub: t(`level${l}`) })), ...(other ? [other] : [])]} />
      <p className="help">{help ?? t('levelPlain')}</p>
    </>
  );
}

export function SpeedChoice({ value, onChange, help }: { value: Speed; onChange: (v: Speed) => void; help?: string }) {
  const { t } = useSettings();
  return (
    <>
      <Choice<Speed> label={t('aiSpeed')} value={value} onChange={onChange}
        options={[{ value: 'fast', text: t('speedFast') }, { value: 'normal', text: t('speedNormal') }, { value: 'slow', text: t('speedSlow') }]} />
      {help && <p className="help">{help}</p>}
    </>
  );
}

/** Lets anyone take the free seat of a new online room. */
export function OpenToAll({ value, onChange, help }: { value: boolean; onChange: (v: boolean) => void; help: MessageKey }) {
  const { t } = useSettings();
  return (
    <>
      <label className="toggle"><span>{t('makeOpen')}</span><input type="checkbox" role="switch" checked={value} onChange={(e) => onChange(e.target.checked)} /></label>
      <p className="help">{t(help)}</p>
    </>
  );
}

export function GameRules({ children }: { children: ReactNode }) {
  const { t } = useSettings();
  return <><h2 className="list-title">{t('gameRules')}</h2>{children}</>;
}
