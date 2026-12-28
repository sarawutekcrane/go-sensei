import { useEffect, useMemo, useRef, useState } from 'react';
import { opponent, replay, score, whyIllegal, type Color, type Point } from '@go-sensei/rules';
import { ANSWER, AWAY, undoFor, type Command, type OfferKind, type RoomView } from '@go-sensei/online';
import { Board } from '../Board.tsx';
import { playSound, vibrate } from '../effects.ts';
import { useWin } from '../win.ts';
import { clockFaces, useTimeText } from '../Clock.tsx';
import { MatchLayout, ZoomButtons } from '../MatchLayout.tsx';
import type { MessageKey } from '../messages.ts';
import { rooms, type Connection } from '../online.ts';
import { sideNames, useMyName } from '../nickname.tsx';
import { go } from '../router.ts';
import { useSettings } from '../settings.tsx';
import { loadGame, saveGame, type GameRecord } from '../storage.ts';
import { clockText } from '../time-text.ts';
import { Confirm, Page, ScoreTable, StoneIcon, useColorName } from '../ui.tsx';
import { Result } from './Result.tsx';
import { RoomGone, WaitingRoom } from './Rooms.tsx';

type Send = (c: Command) => void;
type LiveProps = { room: RoomView; connection: Connection; send: Send };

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

export function OnlineMatch({ code, token }: { code: string; token: string }) {
  const { t } = useSettings();
  const { send, ...connection } = rooms.useRoom(code, token);
  const { room, status } = connection;
  const { settings } = useSettings();
  const win = useWin();
  const seen = useRef<{ moves: number; over: boolean } | null>(null);
  const [moves, over] = [room?.actions.length, !!room?.result];
  useEffect(() => {
    if (moves === undefined) return;
    const before = seen.current;
    seen.current = { moves, over };
    if (!before || (moves <= before.moves && over === before.over)) return;
    if (over && room!.result!.winner === room!.you) win();
    else if (settings.sound) playSound(over ? 'end' : 'move');
    if (settings.vibrate) vibrate();
  }, [moves, over]);
  if (status === 'gone' || status === 'denied') return <RoomGone route="online" onRemove={() => rooms.forget(code)} />;
  if (!room) return <Page back="online" title={t('playFriend')}><p className="help" role="status">{t('connecting')}</p></Page>;
  if (room.result) return <Finished room={room} />;
  if (!room.seated.B || !room.seated.W) return <Waiting room={room} online={status === 'open'} />;
  return <Live room={room} connection={connection} send={send} />;
}

function Waiting({ room, online }: { room: RoomView; online: boolean }) {
  const me = useMyName();
  const { t } = useSettings();
  const name = useColorName();
  const timeText = useTimeText();
  const { size, rules, komi, handicap, time } = room.config;
  return (
    <WaitingRoom game="go" code={room.code} online={online} link={rooms.link(room.code)} route="online"
      details={`${size}×${size} · ${t(rules)} · ${t('rowKomi')} ${komi}${handicap > 0 ? ` · ${t('handicap')} ${handicap}` : ''} · ${time ? timeText(time) : t('noTimeLimit')} · ${t('youPlay', { n: room.me ?? me, c: name(room.you) })}`} />
  );
}

function usePosition(room: RoomView) {
  return useMemo(() => replay(room.config, room.actions), [room.version]);
}

const OFFER: Record<OfferKind, MessageKey> = { undo: 'offerUndo', 'no-result': 'offerNoResult' };

/** Connection trouble and requests that need the other player's consent; shown during play and counting. */
function Notices({ room, connection: { status, pending, at }, send }: LiveProps) {
  const { t } = useSettings();
  const { offer, you, present, clock, matched } = room;
  const awayFor = matched?.awayFor ?? null;
  const asked = matched?.waited ?? null;
  const passed = useSeconds(awayFor !== null || asked !== null, at);
  const graceLeft = awayFor === null ? null : AWAY - awayFor - passed;
  return (
    <>
      {status !== 'open' ? <p className="notice" role="alert">{t(clock?.running ? 'reconnectingTimed' : 'reconnecting')}</p> : !present[opponent(you)] && (
        <div className="notice" role="status">
          <p>{t(clock?.running ? 'friendAwayTimed' : 'friendAway')}{graceLeft !== null && graceLeft > 0 && ` ${t('graceLeft', { t: clockText(graceLeft) })}`}</p>
          {graceLeft !== null && graceLeft <= 0 && <button className="btn" disabled={!!pending} onClick={() => send({ type: 'claim' })}>{t('claimWin')}</button>}
        </div>
      )}
      {asked !== null && <p className="notice" role="status">{t(room.accepted[you] ? 'scoreWaits' : 'scoreAsks', { t: clockText(Math.max(0, ANSWER - asked - passed)) })}</p>}
      {offer && (offer.by === you ? <p className="notice" role="status">{t('offerSent')}</p> : (
        <div className="notice" role="alert">
          <p>{t(OFFER[offer.what])}</p>
          <div className="row">
            <button className="btn" disabled={!!pending} onClick={() => send({ type: 'answer', yes: false })}>{t('decline')}</button>
            <button className="btn primary" disabled={!!pending} onClick={() => send({ type: 'answer', yes: true })}>{t('allow')}</button>
          </div>
        </div>
      ))}
    </>
  );
}

function Live(props: LiveProps) {
  const state = usePosition(props.room);
  return state.phase === 'scoring' ? <Counting {...props} state={state} /> : <Playing {...props} state={state} />;
}
type StateProps = LiveProps & { state: ReturnType<typeof usePosition> };

const useNames = ({ you, me, rival, matched }: RoomView): Record<Color, string> => {
  const { t } = useSettings();
  const nickname = useMyName();
  const other = rival ? `${rival.name}${rival.rating ? ` ${rival.rating}` : ''}` : t(matched ? 'otherPlayer' : 'friend');
  const [B, W] = sideNames(you === 'B' ? 0 : 1, me ?? nickname, other);
  return { B, W };
};

function Playing({ room, state, connection, send }: StateProps) {
  const { t, settings } = useSettings();
  const [ghost, setGhost] = useState<Point | null>(null);
  const [message, setMessage] = useState<MessageKey | null>(null);
  const [resigning, setResigning] = useState(false);
  useEffect(() => {
    setGhost(null);
    setMessage(null);
  }, [room.version]);
  const { size } = room.config;
  const { you } = room;
  const { pending, status, refused, at } = connection;
  const { clock, config: { time } } = room;
  const names = useNames(room);
  const preview = settings.confirm === 'on' || (settings.confirm === 'auto' && size === 19);
  const myTurn = state.toPlay === you;
  const ready = status === 'open' && !pending;
  const shown = pending?.type === 'play' ? pending : ghost;

  const place = (p: Point) => send({ type: 'play', x: p.x, y: p.y });
  const onPoint = (p: Point) => {
    if (!ready || !myTurn) return;
    const reason = whyIllegal(state, p.x, p.y);
    setMessage(reason ? `illegal-${reason}` : null);
    if (reason) setGhost(null);
    else if (preview && !(ghost?.x === p.x && ghost.y === p.y)) setGhost(p);
    else place(p);
  };
  const last = state.passes > 0 ? t('namePassed', { c: names[opponent(state.toPlay)] }) : '';
  const moves = state.actions.filter((a) => a.type !== 'resume').length;

  return (
    <MatchLayout state={state} names={names} turn={state.toPlay} you={you} clocks={time && clock ? clockFaces({ control: time, clock, turn: state.toPlay, since: clock.running ? at : null }) : null} board={
      <Board size={size} board={state.board} label={t('boardLabel', { n: size })} lastMove={state.lastMove}
        ghost={shown && { x: shown.x, y: shown.y, color: you }} onPoint={onPoint} />
    } tools={(zoom) => (
      <>
        <button className="btn" disabled={!ready || !myTurn} onClick={() => send({ type: 'pass' })}>{t('pass')}</button>
        {!room.matched?.ranked && <button className="btn" disabled={!ready || !!room.offer || !undoFor(state, you)} onClick={() => send({ type: 'offer', what: 'undo' })}>{t('askUndo')}</button>}
        {size > 9 && <ZoomButtons zoom={zoom} />}
        {preview && <button className="btn primary place" disabled={!ghost || !ready} onClick={() => ghost && place(ghost)}>{t('place')}</button>}
      </>
    )} menu={(close) => (
      <>
        <p className="help">{room.matched?.ranked && 'Ranked · '}{t('roomCode')} <strong className="code">{room.code}</strong></p>
        {room.rival?.id && <button className="btn quiet" onClick={() => go(`player/${room.rival!.id}`)}>{room.rival.name}</button>}
        <button className="btn danger" onClick={() => { close(); setResigning(true); }}>{t('resign')}</button>
      </>
    )}>
      <div className="status" role="status">
        {message || refused ? <p className="alert">{t(message ?? 'moveRefused')}</p> : (
          <>
            <strong><StoneIcon color={state.toPlay} />{pending ? t('sending') : t('turnIs', { c: names[state.toPlay] })}</strong>
            <span>{t('moveNo', { n: moves + 1 })}{last && ` · ${last}`}</span>
          </>
        )}
      </div>
      <Notices room={room} connection={connection} send={send} />
      {state.repetition && !room.offer && (
        <div className="notice"><p>{t('repetition')}</p><button className="btn" disabled={!ready} onClick={() => send({ type: 'offer', what: 'no-result' })}>{t('proposeNoResult')}</button></div>
      )}
      {resigning && <Confirm text={t('confirmResignYou')} action={t('resign')} onClose={() => setResigning(false)} onConfirm={() => { setResigning(false); send({ type: 'resign' }); }} />}
    </MatchLayout>
  );
}

function Counting({ room, state, connection, send }: StateProps) {
  const { t } = useSettings();
  const [tool, setTool] = useState<'dead' | 'seki'>('dead');
  const { config: { size, rules }, marks, accepted, you } = room;
  const result = useMemo(() => score(state, marks), [state, marks]);
  const names = useNames(room);
  const both = { c: names[you], o: names[opponent(you)] };
  const ready = connection.status === 'open' && !connection.pending;
  return (
    <MatchLayout variant="flow" state={state} you={you} names={names} title={t('scoringTitle')} board={
      <Board size={size} board={state.board} label={t('scoringTitle')} owner={result.owner} dead={new Set(marks.dead)} seki={new Set(marks.seki)}
        onPoint={(p) => ready && state.board[p.y * size + p.x] !== 0 && send({ type: 'mark', kind: tool, point: p.y * size + p.x })} />
    } actions={<>
      <button className="btn primary" disabled={!ready || accepted[you]} onClick={() => send({ type: 'accept' })}>{t(accepted[you] ? 'nameAccepted' : 'acceptScore', both)}</button>
      <p className="help">{t('scoringDispute')}</p>
      <button className="btn" disabled={!ready} onClick={() => send({ type: 'resume' })}>{t('resume')}</button>
    </>}>
      <Notices room={room} connection={connection} send={send} />
      <p className="help" role="status">{t(accepted[opponent(you)] ? 'friendAccepted' : accepted[you] ? 'waitAccept' : 'onlineScoringHelp', both)}</p>
      {rules === 'japanese' && (
        <>
          <div className="row">
            {(['dead', 'seki'] as const).map((k) => <button key={k} className="btn" aria-pressed={tool === k} onClick={() => setTool(k)}>{t(k === 'dead' ? 'markDead' : 'markSeki')}</button>)}
          </div>
          {tool === 'seki' && <p className="help">{t('sekiHelp')}</p>}
        </>
      )}
      <ScoreTable result={result} />
      {result.neutral.length > 0 && <p className="help">{t('neutralNote', { n: result.neutral.length })}</p>}
    </MatchLayout>
  );
}

/** A finished room is copied to this device, because the server deletes rooms after a while. */
function Finished({ room }: { room: RoomView }) {
  const { t } = useSettings();
  const state = usePosition(room);
  const [record, setRecord] = useState<GameRecord | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const id = `online-${room.code}`;
    loadGame(id).then(async (old) => {
      const now = Date.now();
      const next: GameRecord = old ?? { v: 1, id, mode: 'online', you: room.you, createdAt: now, updatedAt: now, config: room.config, actions: [...room.actions], result: room.result ?? null };
      setRecord(next);
      if (!old) await saveGame(next);
    }).catch(() => setFailed(true));
  }, [room.code]);
  return (
    <>
      {failed && <p className="banner warn" role="alert">{t('saveFailed')}</p>}
      {record && <Result record={record} state={state}>{typeof room.change === 'number' && <p className="good">{t('rating')} {room.change > 0 ? '+' : ''}{room.change}</p>}</Result>}
    </>
  );
}
