import { useState } from 'react';
import { newTable, secure, tableRules, type Level } from '@go-sensei/cards';
import type { MessageKey } from '../messages.ts';
import { useOnline } from '../pwa.ts';
import { go } from '../router.ts';
import { problemText } from '../screens/Rooms.tsx';
import { useSettings } from '../settings.tsx';
import { Choice, Page } from '../ui.tsx';
import { LEVELS, type TableDef } from './def.ts';
import { useTableOptions, type TableOptions } from './options.ts';
import { tableGames, type TableRecord } from './records.ts';
import { DisplayChoices } from './TableScreen.tsx';

export function TableSetup<H, O, A, V>({ def, online }: { def: TableDef<H, O, A, V>; online: boolean }) {
  const { t } = useSettings();
  const { options, change } = useTableOptions(def);
  const connected = useOnline();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const { places, time, grace, speed } = options;
  const { game } = def;
  const levels: readonly (Level | null)[] = online ? options.online : options.local;
  const others = levels.slice(0, places - 1);
  const rules = game.readOptions(options.rules);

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
      let { table } = sit(newTable<H, O>(rules, settings, places), 'me', null, now)!;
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
          options={Array.from({ length: game.maxSeats - game.minSeats + 1 }, (_, i) => ({ value: game.minSeats + i, text: String(game.minSeats + i) }))} />
        <div className="chairs">
          {others.map((level, i) => (
            <label key={i} className="field"><span>{t('chair', { n: i + 2 })}</span>
              <select value={level ?? 0} onChange={(e) => setLevel(i, (Number(e.target.value) || null) as Level | null)}>
                {online && <option value={0}>{t('forPerson')}</option>}
                {LEVELS.map((l) => <option key={l} value={l}>AI · {l} {t(`level${l}`)}</option>)}
              </select>
            </label>
          ))}
          <p className="help">{t('levelPlain')}</p>
        </div>
        <def.OptionsForm value={options.rules} onChange={(v) => change({ rules: v })} />
        <Choice<number> label={t('actionTime')} value={time ?? 0} onChange={(v) => change({ time: v || null })}
          options={[{ value: 0, text: t('noTimeLimit') }, ...[15, 30, 60].map((n) => ({ value: n, text: t('seconds', { n }) }))]} />
        {time !== null && <p className="help">{t('actionTimeHelp')}</p>}
        <Choice<TableOptions<O>['speed']> label={t('aiSpeed')} value={speed} onChange={(v) => change({ speed: v })}
          options={[{ value: 'fast', text: t('speedFast') }, { value: 'normal', text: t('speedNormal') }, { value: 'slow', text: t('speedSlow') }]} />
        {online && (
          <>
            <label className="field"><span>{t('chairGrace')}</span>
              <select value={grace} onChange={(e) => change({ grace: Number(e.target.value) })}>{[60, 180, 300, 600].map((n) => <option key={n} value={n}>{t('minutes', { n: n / 60 })}</option>)}</select>
            </label>
            <p className="help">{t('chairGraceHelp')}</p>
            <label className="toggle"><span>{t('makeOpen')}</span><input type="checkbox" role="switch" checked={open} onChange={(e) => setOpen(e.target.checked)} /></label>
            <p className="help">{t('openTableHelp')}</p>
          </>
        )}
        <details className="rules"><summary>{t('tableLook')}</summary><div className="form"><DisplayChoices def={def} options={options} change={change} /></div></details>
        {!rules && <p className="alert" role="alert">{t('badOptions')}</p>}
        {problem && <p className="alert" role="alert">{t(problem)}</p>}
        <div className="form-action"><button className="btn primary big" disabled={busy || !rules} onClick={start}>{t(!online ? 'start' : busy ? 'connecting' : 'createTable')}</button></div>
      </div>
    </Page>
  );
}
