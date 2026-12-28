import { useState } from 'react';
import { newTable, secure, tableRules, type Level } from '@go-sensei/cards';
import type { MessageKey } from '../messages.ts';
import { useOnline } from '../pwa.ts';
import { go } from '../router.ts';
import { problemText } from '../screens/Rooms.tsx';
import { GameRules, LEVELS, LevelChoice, OpenToAll, SpeedChoice } from '../play-options.tsx';
import { useSettings } from '../settings.tsx';
import { Choice, Page } from '../ui.tsx';
import type { TableDef } from './def.ts';
import { useTableOptions } from './options.ts';
import { tableGames, type TableRecord } from './records.ts';
import { PlayToggles } from './TableScreen.tsx';

export function TableSetup<H, O, A, V>({ def, online }: { def: TableDef<H, O, A, V>; online: boolean }) {
  const { t } = useSettings();
  const { options, change } = useTableOptions(def);
  const connected = useOnline();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const { grace, speed } = options;
  const { game, plain } = def;
  const time = plain ? null : options.time;
  /** One person can play alone only on this device. */
  const least = online ? Math.max(2, game.minSeats) : game.minSeats;
  const places = Math.max(least, options.places);
  const levels: readonly (Level | null)[] = online ? options.online : plain ? options.local.map(() => 1 as const) : options.local;
  const others = levels.slice(0, places - 1);
  const [mixing, setMixing] = useState(() => new Set(options.local.slice(0, places - 1)).size > 1);
  const mixed = mixing || new Set(others).size > 1;
  const read = game.readOptions(options.rules);
  const rules = read && (game.fits?.(read, places) ?? true) ? read : null;
  const TIMES = [0, 15, 30, 60];
  const [ownTime, setOwnTime] = useState(!TIMES.includes(time ?? 0));

  const setLevel = (i: number, level: Level | null) => {
    const next = levels.map((l, j) => (j === i ? level : l));
    change(online ? { online: next } : { local: next as Level[] });
  };
  const start = async () => {
    if (!rules) return;
    setProblem(null);
    setBusy(true);
    const settings = { time, grace, speed };
    try {
      if (online) return go(`${def.id}/online/${await def.rooms.create({ settings, options: rules, others, open })}`);
      const now = Date.now();
      const { sit, handle } = tableRules(game);
      let { table } = sit(newTable<H, O>(rules, settings, places), 'me', null)!;
      for (const [i, level] of others.entries()) ({ table } = handle(table, 0, `chair-${i}`, 0, { type: 'bot', seat: i + 1, level: level ?? 1 }, now, secure));
      ({ table } = handle(table, 0, 'first', 0, { type: 'start' }, now, secure));
      const record: TableRecord = { v: 1, id: crypto.randomUUID(), game: def.id, createdAt: now, updatedAt: now, table };
      await tableGames.save(record);
      go(`${def.id}/game/${record.id}`);
    } catch (e) {
      setProblem(online ? problemText(e) : 'saveFailed');
      setBusy(false);
    }
  };

  return (
    <Page back={online ? `${def.id}/online` : def.id} title={t(online ? 'createTable' : 'playAi')}>
      <div className="form">
        {online && !connected && <p className="alert" role="alert">{t('onlineNeedsNet')}</p>}
        <Choice<number> label={t('places')} value={places} onChange={(n) => change({ places: n })}
          options={Array.from({ length: game.maxSeats - least + 1 }, (_, i) => ({ value: least + i, text: least + i === 1 ? t('bgAlone') : String(least + i) }))} />
        {!online && !plain && <LevelChoice<'mixed'> value={mixed ? 'mixed' : others[0]!} other={{ value: 'mixed', text: t('levelMixed') }}
          onChange={(v) => { setMixing(v === 'mixed'); if (v !== 'mixed') change({ local: options.local.map(() => v) }); }} />}
        {(online || (mixed && !plain)) && (
          <div className="chairs">
            {others.map((level, i) => (
              <label key={i} className="field"><span>{t('chair', { n: i + 2 })}</span>
                <select value={level ?? 0} onChange={(e) => setLevel(i, (Number(e.target.value) || null) as Level | null)}>
                  {online && <option value={0}>{t('forPerson')}</option>}
                  {plain ? <option value={1}>AI</option> : LEVELS.map((l) => <option key={l} value={l}>AI · {l} {t(`level${l}`)}</option>)}
                </select>
              </label>
            ))}
            {online && !plain && <p className="help">{t('levelPlain')}</p>}
          </div>
        )}
        {!plain && <><SpeedChoice value={speed} onChange={(v) => change({ speed: v })} />
        <Choice<number> label={t('actionTime')} value={ownTime ? -1 : time ?? 0} onChange={(v) => { setOwnTime(v < 0); change({ time: v < 0 ? time ?? 45 : v || null }); }}
          options={[...TIMES.map((n) => ({ value: n, text: n === 0 ? t('noTimeLimit') : t('seconds', { n }) })), { value: -1, text: t('customTime') }]} />
        {ownTime && <label className="field"><span>{t('ownSeconds')}</span><input className="number" type="number" inputMode="numeric" min={5} max={600} value={time || ''} onChange={(e) => change({ time: Math.min(600, Math.floor(Number(e.target.value))) })} /></label>}
        {time !== null && <p className="help">{t('actionTimeHelp')}</p>}</>}
        {online && (
          <>
            <label className="field"><span>{t('chairGrace')}</span>
              <select value={grace} onChange={(e) => change({ grace: Number(e.target.value) })}>{[60, 180, 300, 600].map((n) => <option key={n} value={n}>{t('minutes', { n: n / 60 })}</option>)}</select>
            </label>
            <p className="help">{t('chairGraceHelp')}</p>
            <OpenToAll value={open} onChange={setOpen} help="openTableHelp" />
          </>
        )}
        <PlayToggles def={def} options={options} change={change} />
        <GameRules><def.OptionsForm value={options.rules} onChange={(v) => change({ rules: v })} places={places} /></GameRules>
        {!rules && <p className="alert" role="alert">{t('badOptions')}</p>}
        {problem && <p className="alert" role="alert">{t(problem)}</p>}
        <div className="form-action"><button className="btn primary big" disabled={busy || !rules || (time !== null && time < 5)} onClick={start}>{t(!online ? 'start' : busy ? 'connecting' : 'createTable')}</button></div>
      </div>
    </Page>
  );
}
