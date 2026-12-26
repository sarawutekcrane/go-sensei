import { useEffect, useRef, useState } from 'react';
import { isTimed, newClock, opponent, readClock, spendTime, turnLimit, withTime, type Clock, type Color, type GameState, type TimeControl, type TimeLeft } from '@go-sensei/rules';
import { useSettings } from './settings.tsx';
import type { GameResult, Opponent } from './storage.ts';
import { Choice, StoneIcon } from './ui.tsx';

const URGENT = 10_000;

/** 0:05, 12:30 or 1:05:00. Rounded up, so 0:00 only shows when the time is gone. */
function clockText(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const [h, m, s] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, String(total % 60).padStart(2, '0')];
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function useTimeText() {
  const { t } = useSettings();
  return ({ main, periods, period }: TimeControl) => `${t('minutes', { n: main / 60 })}${periods > 0 ? ` + ${t('byoyomi', { n: periods, s: period })}` : ''}`;
}

/** One player's time. It redraws itself, so the board is not drawn again every second. */
function Face({ color, control, left, spent, since }: { color: Color; control: TimeControl; left: TimeLeft; spent: number; since: number | null }) {
  const { t } = useSettings();
  const [, tick] = useState(0);
  useEffect(() => {
    if (since === null) return;
    const timer = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(timer);
  }, [since]);
  const now = readClock(control, left, spent + (since === null ? 0 : Math.max(0, Date.now() - since)));
  const last = !now || (now.ms <= URGENT && now.periods <= (now.main ? 0 : 1));
  return (
    <div className={`clock ${since === null ? '' : 'running'} ${last ? 'urgent' : ''}`} role="timer" data-testid={`clock-${color}`}>
      <StoneIcon color={color} /><strong>{clockText(now?.ms ?? 0)}</strong>
      {now && now.periods > 0 && <span>{now.main && '+'}{t('periodsLeft', { n: now.periods })}</span>}
    </div>
  );
}

export function Clocks({ control, clock, turn, since, only }: {
  control: TimeControl; clock: Clock; turn: Color;
  /** When the shown state was true by this device's clock; null while time stands still. */
  since: number | null;
  /** Shows one player's time, because the other is an engine. */
  only?: Color;
}) {
  return (
    <div className="clocks">
      {(only ? [only] : ['B', 'W'] as const).map((c) => (
        <Face key={c} color={c} control={control} left={clock[c]} spent={turn === c ? clock.spent : 0} since={turn === c ? since : null} />
      ))}
    </div>
  );
}

/**
 * The clock of a game on this device. It stands still while the app is hidden or closed, and while an engine thinks,
 * because the engine's speed depends on the phone.
 */
export function useLocalClock({ state, ai, saved, active, onPause, onTimeout }: {
  state: GameState; ai?: Opponent; saved?: Clock; active: boolean;
  onPause: (clock: Clock) => void;
  onTimeout: () => void;
}) {
  const control = state.config.time;
  const { toPlay } = state;
  const [clock, setClock] = useState(() => control && (saved ?? newClock(control)));
  const [since, setSince] = useState<number | null>(null);
  const running = !!clock && active && isTimed(state) && (!ai || ai.human === toPlay);
  const spent = () => (clock?.spent ?? 0) + (since === null ? 0 : Math.max(0, Date.now() - since));
  const latest = useRef({ spent, onPause, onTimeout, clock, since });
  latest.current = { spent, onPause, onTimeout, clock, since };

  useEffect(() => {
    if (!running) return;
    const start = () => {
      const now = Date.now(); // Read here, because React may run the updater later.
      setSince((s) => s ?? now);
    };
    /** Keeps the time used so far on this turn, so leaving the game does not give it back. */
    const pause = () => {
      const { clock: c, spent: used, onPause: keep } = latest.current;
      const next = { ...c!, spent: used() };
      setClock(next);
      setSince(null);
      keep(next);
    };
    const change = () => (document.visibilityState === 'visible' ? start() : pause());
    change();
    document.addEventListener('visibilitychange', change);
    addEventListener('pagehide', pause);
    return () => {
      document.removeEventListener('visibilitychange', change);
      removeEventListener('pagehide', pause);
    };
  }, [running, state]);

  // Leaving the screen inside the app.
  useEffect(() => () => {
    const { clock: c, spent: used, onPause: keep, since: from } = latest.current;
    if (c && from !== null) keep({ ...c, spent: used() });
  }, []);

  useEffect(() => {
    if (since === null || !clock || !control) return;
    const timer = setTimeout(() => {
      setSince(null);
      latest.current.onTimeout();
    }, Math.max(0, turnLimit(control, clock[toPlay]) - clock.spent - (Date.now() - since)));
    return () => clearTimeout(timer);
  }, [since, clock, control, toPlay]);

  return {
    clock,
    since,
    /** Ends the turn. Returns the new clock, or null if the time had already run out. */
    endTurn: (): Clock | undefined | null => {
      if (!clock || !control) return undefined;
      const left = spendTime(control, clock[toPlay], spent());
      setSince(null);
      if (!left) return null;
      const next = withTime(clock, toPlay, left);
      setClock(next);
      return next;
    },
    lost: { kind: 'time', winner: opponent(toPlay) } as GameResult,
  };
}

const MINUTES = [1, 5, 10, 15, 20, 30, 45, 60, 90];
const PERIODS = [0, 1, 3, 5, 10];
const SECONDS = [10, 20, 30, 60];

export function TimeChoice({ value, onChange, mode }: { value: TimeControl | null; onChange: (v: TimeControl | null) => void; mode: 'local' | 'ai' | 'online' }) {
  const { t } = useSettings();
  const field = (label: string, selected: number, options: number[], text: (n: number) => string, change: (n: number) => void) => (
    <label className="field"><span>{label}</span>
      <select value={selected} onChange={(e) => change(Number(e.target.value))}>{options.map((n) => <option key={n} value={n}>{text(n)}</option>)}</select>
    </label>
  );
  return (
    <>
      <Choice label={t('timeLimit')} value={value ? 'on' : 'off'} onChange={(v) => onChange(v === 'on' ? { main: 600, periods: 3, period: 30 } : null)}
        options={[{ value: 'off', text: t('noTimeLimit') }, { value: 'on', text: t('timed') }]} />
      {value && (
        <>
          {field(t('mainTime'), value.main / 60, MINUTES, (n) => t('minutes', { n }), (n) => onChange({ ...value, main: n * 60 }))}
          {field(t('periodCount'), value.periods, PERIODS, (n) => (n === 0 ? t('noPeriods') : t('times', { n })), (n) => onChange({ ...value, periods: n, period: n === 0 ? 0 : value.period || 30 }))}
          {value.periods > 0 && field(t('periodLength'), value.period, SECONDS, (n) => t('seconds', { n }), (n) => onChange({ ...value, period: n }))}
          <p className="help">{t(value.periods > 0 ? 'timeHelp' : 'timeHelpMain')} {t('timeFree')} {mode === 'ai' && `${t('timeAi')} `}{t(mode === 'online' ? 'timeOnline' : 'timePauses')}</p>
        </>
      )}
    </>
  );
}
