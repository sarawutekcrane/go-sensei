import { useEffect, useMemo, useRef, useState } from 'react';
import { secure, tableRules, type Table, type TableCommand } from '@go-sensei/cards';
import { countAiGame } from '../account/ai-stats.ts';
import { go } from '../router.ts';
import { useSettings } from '../settings.tsx';
import { Page } from '../ui.tsx';
import type { TableDef } from './def.ts';
import { tableGames, type TableRecord } from './records.ts';
import { TableScreen } from './TableScreen.tsx';

export function LocalTable<H, O, A, V>({ def, id }: { def: TableDef<H, O, A, V>; id: string }) {
  const { t } = useSettings();
  const [record, setRecord] = useState<TableRecord | null | undefined>(undefined);
  useEffect(() => {
    tableGames.load(id).then((g) => setRecord(g?.game === def.id ? g : null), () => setRecord(null));
  }, [id]);
  if (record === undefined) return null;
  if (record === null) return <Page back={def.id} title={t(def.name)}><p className="alert" role="alert">{t('gameMissing')}</p></Page>;
  return <Running def={def} initial={record} />;
}

const later = <H, O>(t: Table<H, O>, ms: number): Table<H, O> => ({ ...t, since: t.since + ms, nextAt: t.nextAt === null ? null : t.nextAt + ms });

/** Runs the same table as the server does, on this device. Its clocks stand still while the app is not on the screen. */
function Running<H, O, A, V>({ def, initial }: { def: TableDef<H, O, A, V>; initial: TableRecord }) {
  const { t } = useSettings();
  const rules = useMemo(() => tableRules(def.game), [def]);
  const [table, setTable] = useState(() => later(initial.table as Table<H, O>, Math.max(0, Date.now() - initial.updatedAt)));
  const [shown, setShown] = useState(document.visibilityState === 'visible');
  const [failed, setFailed] = useState(false);
  const live = useRef(table);
  const put = (next: Table<H, O>) => {
    if (next === live.current) return;
    if (live.current.playing && !next.playing && next.hand) countAiGame(def.id, def.game.outcomes(next.hand).find((o) => o.seat === 0)?.won ?? null);
    live.current = next;
    setTable(next);
    tableGames.save({ ...initial, table: next, updatedAt: Date.now() }).then(() => setFailed(false), () => setFailed(true));
  };

  useEffect(() => {
    let hidden = shown ? null : Date.now();
    const watch = () => {
      const now = document.visibilityState === 'visible';
      if (now && hidden !== null) {
        put(later(live.current, Date.now() - hidden));
        hidden = null;
      } else if (!now) hidden ??= Date.now();
      setShown(now);
    };
    document.addEventListener('visibilitychange', watch);
    return () => document.removeEventListener('visibilitychange', watch);
  }, []);
  useEffect(() => {
    const due = rules.due(table);
    if (!shown || due === null) return;
    const timer = setTimeout(() => put(rules.tick(live.current, Math.max(due, Date.now()), secure)), Math.max(0, due - Date.now()));
    return () => clearTimeout(timer);
  }, [table, shown]);

  const [view, at] = useMemo(() => [rules.view(table, 0, '', () => true, Date.now()), Date.now()] as const, [table]);
  const send = (command: TableCommand<A>) => put(rules.handle(live.current, 0, crypto.randomUUID(), live.current.step, command, Date.now(), secure).table);
  return (
    <TableScreen def={def} view={view} at={at} send={send} code={null}
      trouble={failed && <p className="alert" role="alert">{t('saveFailed')}</p>}
      onLeave={() => { send({ type: 'close' }); go(def.id); }} />
  );
}
