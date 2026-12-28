import { useEffect, useMemo, useState } from 'react';
import { go } from '../router.ts';
import { FindGame } from '../screens/FindGame.tsx';
import { RoomGone, RoomScreens } from '../screens/Rooms.tsx';
import { useSettings } from '../settings.tsx';
import { Page } from '../ui.tsx';
import type { TableDef } from './def.ts';
import { TableScreen } from './TableScreen.tsx';

export function OnlineTables<H, O, A, V>({ def, code }: { def: TableDef<H, O, A, V>; code?: string }) {
  const Match = useMemo(() => ({ code: c, token }: { code: string; token: string }) => <OnlineTable def={def} code={c} token={token} />, [def]);
  return <RoomScreens code={code} place={{ rooms: def.rooms, home: def.id, route: `${def.id}/online`, newRoute: `${def.id}/new-room`, title: 'playOthers', about: def.words?.tablesAbout ?? 'tablesAbout', create: 'createTable', Match, more: <FindGame game={def.id} take={def.rooms.take} table /> }} />;
}

function OnlineTable<H, O, A, V>({ def, code, token }: { def: TableDef<H, O, A, V>; code: string; token: string }) {
  const { t } = useSettings();
  const { room, status, pending, refused, at, send } = def.rooms.useRoom(code, token);
  const route = `${def.id}/online`;
  const out = status === 'gone' || status === 'denied';
  const [leaving, setLeaving] = useState(false);
  // The server closes the connection of someone who has left, or keeps the chair until the hand is over.
  const left = leaving && (out || !pending);
  useEffect(() => {
    if (!left) return;
    def.rooms.forget(code);
    go(def.id);
  }, [left]);
  if (left) return null;
  if (out) return <RoomGone route={route} text="tableGone" onRemove={() => def.rooms.forget(code)} />;
  if (!room) return <Page back={route} title={t('playOthers')}><p className="help" role="status">{t('connecting')}</p></Page>;
  return (
    <TableScreen def={def} view={room} at={at} send={status === 'open' && !pending ? send : null} code={code}
      trouble={status !== 'open' ? <p className="notice" role="alert">{t(room.settings.time ? 'reconnectingTimed' : 'reconnecting')}</p> : refused && !pending && <p className="alert" role="alert">{t(def.words?.moveRefused ?? 'moveRefused')}</p>}
      onLeave={() => { send({ type: 'leave' }); setLeaving(true); }} />
  );
}
