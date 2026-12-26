import { useEffect, useRef, type ReactNode } from 'react';
import type { Color, ScoreResult } from '@go-sensei/rules';
import { go } from './router.ts';
import type { MessageKey } from './messages.ts';
import { useSettings, type Settings } from './settings.tsx';
import type { GameResult } from './storage.ts';

export function Page({ title, back = '', children }: { title: string; back?: string; children: ReactNode }) {
  const { t } = useSettings();
  return (
    <main className="page">
      <header className="topbar"><button className="btn quiet" onClick={() => go(back)}>‹ {t('back')}</button><h1>{title}</h1></header>
      {children}
    </main>
  );
}

export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; text: string; sub?: string; disabled?: boolean }[]; onChange: (v: T) => void;
}) {
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      <div className="choice-row">
        {options.map((o) => (
          <label key={o.value} className={`${o.value === value ? 'selected' : ''} ${o.disabled ? 'disabled' : ''}`}>
            <input type="radio" checked={o.value === value} disabled={o.disabled} onChange={() => onChange(o.value)} name={label} />
            <span>{o.text}</span>{o.sub && <small>{o.sub}</small>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Confirm({ text, action, onConfirm, onClose }: { text: string; action: string; onConfirm: () => void; onClose: () => void }) {
  const { t } = useSettings();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={onClose} aria-label={text}>
      <p>{text}</p>
      <div className="row">
        <button className="btn" onClick={onClose}>{t('cancel')}</button>
        <button className="btn danger" onClick={onConfirm}>{action}</button>
      </div>
    </dialog>
  );
}

export const StoneIcon = ({ color }: { color: Color }) => <span className={`stone-icon ${color}`} aria-hidden="true" />;

export function useColorName() {
  const { t } = useSettings();
  return (c: Color) => t(c === 'B' ? 'black' : 'white');
}

/** A bottom sheet on phones and a small dialog on wide screens. Closes by button, Escape or tapping outside. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useSettings();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sheet-body">
        <header><h2>{title}</h2><button className="btn quiet" onClick={onClose}>{t('close')}</button></header>
        {children}
      </div>
    </dialog>
  );
}

export function CoachChoice() {
  const { settings, update, t } = useSettings();
  return (
    <Choice<Settings['coach']> label={t('coach')} value={settings.coach} onChange={(coach) => update({ coach })}
      options={[{ value: 'off', text: t('off') }, { value: 'hint', text: t('coachHint') }, { value: 'full', text: t('coachFull') }]} />
  );
}

/** Go's display options that are safe to change during a match; shared by Settings and the in-game menu. */
export function BoardOptions() {
  const { settings, update, t } = useSettings();
  return (
    <>
      <Choice<Settings['confirm']> label={t('confirmMove')} value={settings.confirm} onChange={(confirm) => update({ confirm })} options={[{ value: 'auto', text: t('confirmAuto') }, { value: 'on', text: t('on') }, { value: 'off', text: t('off') }]} />
      <Choice label={t('coordinates')} value={settings.coordinates ? 'on' : 'off'} onChange={(v) => update({ coordinates: v === 'on' })} options={[{ value: 'on', text: t('on') }, { value: 'off', text: t('off') }]} />
    </>
  );
}

export function ThemeChoice() {
  const { settings, update, t } = useSettings();
  return <Choice<Settings['theme']> label={t('theme')} value={settings.theme} onChange={(theme) => update({ theme })} options={[{ value: 'classic', text: t('themeLight') }, { value: 'dark', text: t('themeDark') }]} />;
}

export function ScoreTable({ result }: { result: ScoreResult }) {
  const { t } = useSettings();
  const name = useColorName();
  const { black, white, method } = result;
  const rows: [MessageKey, number, number][] = method === 'area'
    ? [['rowStones', black.stones, white.stones], ['rowTerritory', black.territory, white.territory]]
    : [['rowTerritory', black.territory, white.territory], ['rowPrisoners', black.prisoners, white.prisoners]];
  rows.push(['rowKomi', black.komi, white.komi]);
  if (white.handicapBonus > 0) rows.push(['rowHandicap', 0, white.handicapBonus]);
  return (
    <table className="score" data-testid="score">
      <thead><tr><th>{result.winner ? t('leads', { c: name(result.winner), n: result.margin }) : t('draw')}</th><th>{t('black')}</th><th>{t('white')}</th></tr></thead>
      <tbody>{rows.map(([k, b, w]) => <tr key={k}><th>{t(k)}</th><td>{b}</td><td>{w}</td></tr>)}</tbody>
      <tfoot><tr><th>{t('rowTotal')}</th><td>{black.total}</td><td>{white.total}</td></tr></tfoot>
    </table>
  );
}

export function useResultText() {
  const { t } = useSettings();
  const name = useColorName();
  return (r: GameResult | null) => {
    if (!r) return t('unfinished');
    if (r.kind === 'no-result') return t('endedNoResult');
    if (r.kind === 'resign') return t('wonResign', { c: name(r.winner) });
    if (r.kind === 'time') return t('wonTime', { c: name(r.winner) });
    if (r.kind === 'left') return t('wonLeft', { c: name(r.winner) });
    return r.winner ? t('wonBy', { c: name(r.winner), n: r.margin }) : t('draw');
  };
}
