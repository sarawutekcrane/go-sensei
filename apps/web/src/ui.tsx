import { useEffect, useRef, type ReactNode } from 'react';
import type { Color } from '@go-sensei/rules';
import { go } from './App.tsx';
import { useSettings } from './settings.tsx';
import type { GameResult } from './storage.ts';

export function Page({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useSettings();
  return (
    <main className="page">
      <header className="topbar"><button className="btn quiet" onClick={() => go('')}>‹ {t('back')}</button><h1>{title}</h1></header>
      {children}
    </main>
  );
}

export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; text: string; sub?: string }[]; onChange: (v: T) => void;
}) {
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      <div className="choice-row">
        {options.map((o) => (
          <label key={o.value} className={o.value === value ? 'selected' : ''}>
            <input type="radio" checked={o.value === value} onChange={() => onChange(o.value)} name={label} />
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

export function useResultText() {
  const { t } = useSettings();
  const name = (c: Color) => t(c === 'B' ? 'black' : 'white');
  return (r: GameResult | null) => {
    if (!r) return t('unfinished');
    if (r.kind === 'no-result') return t('endedNoResult');
    if (r.kind === 'resign') return t('wonResign', { c: name(r.winner) });
    return r.winner ? t('wonBy', { c: name(r.winner), n: r.margin }) : t('draw');
  };
}
