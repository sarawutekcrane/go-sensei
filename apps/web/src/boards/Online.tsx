import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_MATCHES, other, positions, undoLength, type Command, type OfferKind, type RoomView, type Side } from '@go-sensei/board';
import type { MessageKey } from '../messages.ts';
import { sideNames, useMyName } from '../nickname.tsx';
import { go } from '../router.ts';
import { RoomGone, RoomScreens, WaitingRoom } from '../screens/Rooms.tsx';
import { useSettings } from '../settings.tsx';
import { clockText } from '../time-text.ts';
import { Confirm, Page } from '../ui.tsx';
import type { BoardDef } from './def.ts';
import { playSound, vibrate } from '../effects.ts';
import { useWin } from '../win.ts';
import { FindGame } from '../screens/FindGame.tsx';
import { Frame, ResultPanel } from './Frame.tsx';
import { useOptions } from './options.ts';

export function BoardOnline<S, M>({ def, code }: { def: BoardDef<S, M>; code?: string }) {
  const Match = useMemo(() => ({ code: c, token }: { code: string; token: string }) => <OnlineBoard def={def} code={c} token={token} />, [def]);
  return <RoomScreens code={code} place={{ rooms: def.rooms, home: def.id, route: `${def.id}/online`, newRoute: `${def.id}/new-room`, Match, more: <FindGame game={def.id} take={def.rooms.take} /> }} />;
}

const OFFER: Record<OfferKind, MessageKey> = { undo: 'offerUndo', pause: 'offerPause', rematch: 'offerRematch', draw: 'offerDraw' };

function OnlineBoard<S, M>({ def, code, token }: { def: BoardDef<S, M>; code: string; token: string }) {
  const { t } = useSettings();
  const { send, ...connection } = def.rooms.useRoom(code, token);
  const { room, status } = connection;
  const me = useMyName();
  const route = `${def.id}/online`;
  if (status === 'gone' || status === 'denied') return <RoomGone route={route} onRemove={() => def.rooms.forget(code)} />;
  if (!room) return <Page back={route} title={t('playFriend')}><p className="help" role="status">{t('connecting')}</p></Page>;
  const { time } = room.settings;
  if (!room.seated) {
    return <WaitingRoom game={def.id} code={code} online={status === 'open'} link={def.rooms.link(code)} route={route}
      details={`${t(def.name)} · ${time ? t('minutes', { n: time / 60 }) : t('noTimeLimit')} · ${t('youPlay', { n: room.me ?? me, c: t(def.sides[room.you]) })}`} />;
  }
  return <Live def={def} room={room} send={send} connection={connection} />;
}

/** The time since `at`, refreshed every second while `on`. */
function useSeconds(on: boolean, at: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [on, at]);
  return Math.max(0, now - at);
}

function Live<S, M>({ def, room, send, connection: { status, pending, refused, at } }: {
  def: BoardDef<S, M>; room: RoomView<M>; send: (c: Command<M>) => void; connection: Omit<ReturnType<BoardDef<S, M>['rooms']['useRoom']>, 'send'>;
}) {
  const { t, settings: app, still } = useSettings();
  const { options, change } = useOptions(def.id);
  const me = useMyName();
  const win = useWin();
  const [message, setMessage] = useState<MessageKey | null>(null);
  const [resigning, setResigning] = useState(false);
  const [turned, setTurned] = useState(false);
  const { you, result, offer, paused, clock, settings, moves: confirmed } = room;
  // A move appears at once and is confirmed by the server later.
  const states = useMemo(() => positions(def.game, confirmed), [room.version]);
  const guess = pending?.type === 'move' ? def.game.play(states.at(-1)!, pending.move) : null;
  const state = guess ?? states.at(-1)!;
  const count = confirmed.length + (guess ? 1 : 0);
  const turn = def.game.turn(state);
  const ready = status === 'open' && !pending;
  const calls = turn === you && !paused ? def.calls?.(state) ?? [] : [];
  const away = !room.present && room.awayFor !== null;
  const waited = (room.awayFor ?? 0) + useSeconds(away, at);
  const graceLeft = settings.grace === null ? null : settings.grace * 1000 - waited;

  const seen = useRef({ count, over: !!result });
  useEffect(() => {
    setMessage(null);
    const before = seen.current;
    seen.current = { count, over: !!result };
    if (result && !before.over) {
      if (result.winner === you) win();
      else if (app.sound) playSound('end');
    } else if (count > before.count) {
      if (app.sound) playSound(def.notice(state, t) ? 'notice' : 'move');
      if (app.vibrate) vibrate();
    }
  }, [count, !!result, room.match]);

  const names = sideNames(you, room.me ?? me, room.rival ? `${room.rival.name}${room.rival.rating ? ` ${room.rival.rating}` : ''}` : t('otherPlayer'));
  const running = !!clock?.running && !guess;
  const about = `${settings.ranked ? 'Ranked · ' : ''}${t('roomCode')} ${room.code} · ${settings.time ? t('minutes', { n: settings.time / 60 }) : t('noTimeLimit')}`;
  const trouble = status !== 'open' ? <p className="notice" role="alert">{t(clock?.running ? 'reconnectingTimed' : 'reconnecting')}</p>
    : away && (
      <div className="notice" role="status">
        <p>{t(clock?.running ? 'friendAwayTimed' : 'friendAway')}{!result && !paused && graceLeft !== null && graceLeft > 0 && ` ${t('graceLeft', { t: clockText(graceLeft) })}`}</p>
        {!result && !paused && graceLeft !== null && graceLeft <= 0 && <button className="btn" disabled={!ready} onClick={() => send({ type: 'claim' })}>{t('claimWin')}</button>}
      </div>
    );
  const request = offer && (offer.mine ? <p className="notice" role="status">{t('offerSent')}</p> : (
    <div className="notice" role="alert">
      <p>{t(OFFER[offer.what])}</p>
      <div className="row">
        <button className="btn" disabled={!ready} onClick={() => send({ type: 'answer', yes: false })}>{t('decline')}</button>
        <button className="btn primary" disabled={!ready} onClick={() => send({ type: 'answer', yes: true })}>{t('allow')}</button>
      </div>
    </div>
  ));

  return (
    <Frame def={def} state={state} names={names} options={options} change={change} me={you} about={about}
      leave={result ? null : clock?.running ? 'leaveOnlineTimed' : 'leaveOnline'}
      clock={clock && { left: clock.left, since: running ? at - clock.spent : null }}
      board={<def.Board state={state} moves={count} bottom={turned ? other(you) : you} active={ready && !result && !paused && turn === you} legal={options.legal} animate={!still} options={options}
        onMove={(m) => send({ type: 'move', move: m })} onRefuse={setMessage} />}
      onTurn={def.turns && (() => setTurned(!turned))}
      menu={(close) => (
        <>{room.rival?.id && <button className="btn quiet" onClick={() => go(`player/${room.rival!.id}`)}>{room.rival.name}</button>}{!result && <>
          {!paused && !settings.ranked && <button className="btn" disabled={!ready || !!offer} onClick={() => { close(); send({ type: 'offer', what: 'pause' }); }}>{t('askPause')}</button>}
          {def.game.drawOffers && !paused && <button className="btn" disabled={!ready || !!offer || count < 2} onClick={() => { close(); send({ type: 'offer', what: 'draw' }); }}>{t('askDraw')}</button>}
          <button className="btn danger" onClick={() => { close(); setResigning(true); }}>{t('resign')}</button></>}
        </>
      )}
      actions={result ? (
        <>
          {!offer && !settings.ranked && room.match < MAX_MATCHES && <button className="btn primary" disabled={!ready} onClick={() => send({ type: 'offer', what: 'rematch' })}>{t('askRematch')}</button>}
          <button className="btn" onClick={() => go('')}>{t('allGames')}</button>
        </>
      ) : (!settings.ranked || calls.length > 0) && <div className="tools">
          {calls.map((c) => <button key={c.label} className="btn" disabled={!ready} onClick={() => send({ type: 'move', move: c.move })}>{t(c.label)}</button>)}
          {!settings.ranked && <button className="btn" disabled={!ready || !!offer || paused || undoLength(def.game, states, you as Side) === null} onClick={() => send({ type: 'offer', what: 'undo' })}>{t('askUndo')}</button>}
        </div>}>
      {result ? (
        <>
          {request}
          <ResultPanel def={def} state={state} result={result} you={you} names={names} duration={room.duration} />
          {typeof room.change === 'number' && <p className="good">{t('rating')} {room.change > 0 ? '+' : ''}{room.change}</p>}
          {trouble}
        </>
      ) : (
        <>
          <div className="status" role="status">
            {message || (refused && !pending) ? <p className="alert">{t(message ?? 'moveRefused')}</p> : <><strong><def.Piece side={turn} />{pending ? t('sending') : t('turnIs', { c: names[turn] })}</strong><span>{def.facts(state, t)}</span></>}
          </div>
          <p className="board-notice" role="status">{def.notice(state, t)}</p>
          {trouble}
          {request}
          {paused && <div className="notice" role="status"><p>{t('gamePaused')}</p><button className="btn primary" disabled={!ready} onClick={() => send({ type: 'resume' })}>{t('resume')}</button></div>}
        </>
      )}
      {resigning && <Confirm text={t('confirmResignYou')} action={t('resign')} onClose={() => setResigning(false)} onConfirm={() => { setResigning(false); send({ type: 'resign' }); }} />}
    </Frame>
  );
}
