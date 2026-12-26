import { useEffect, useMemo, useState } from 'react';
import { opponent, pointLabel, replay, score, whyIllegal, type Color, type Point } from '@go-sensei/rules';
import { undoFor, type Command, type OfferKind, type RoomView } from '@go-sensei/online';
import { go } from '../App.tsx';
import { Board } from '../Board.tsx';
import { HintPanel, useHint } from '../Coach.tsx';
import { MatchLayout, ZoomButtons } from '../MatchLayout.tsx';
import type { MessageKey } from '../messages.ts';
import { forget, roomLink, useRoom, type Connection } from '../online.ts';
import { useSettings } from '../settings.tsx';
import { loadGame, saveGame, type GameRecord } from '../storage.ts';
import { CoachChoice, Confirm, Page, ScoreTable, StoneIcon, useColorName } from '../ui.tsx';
import { Result } from './Result.tsx';

type Send = (c: Command) => void;
type LiveProps = { room: RoomView; connection: Connection; send: Send };

export function OnlineMatch({ code, token }: { code: string; token: string }) {
  const { t } = useSettings();
  const { send, ...connection } = useRoom(code, token);
  const { room, status } = connection;
  if (status === 'gone' || status === 'denied') {
    return (
      <Page title={t('playFriend')}>
        <div className="form">
          <p className="alert" role="alert">{t('online-missing')}</p>
          <button className="btn" onClick={() => { forget(code); go('online'); }}>{t('removeRoom')}</button>
        </div>
      </Page>
    );
  }
  if (!room) return <Page title={t('playFriend')}><p className="help" role="status">{t('connecting')}</p></Page>;
  if (room.result) return <Finished room={room} />;
  if (!room.seated.B || !room.seated.W) return <Waiting room={room} online={status === 'open'} />;
  return <Live room={room} connection={connection} send={send} />;
}

function Waiting({ room, online }: { room: RoomView; online: boolean }) {
  const { t } = useSettings();
  const name = useColorName();
  const [copied, setCopied] = useState(false);
  const link = roomLink(room.code);
  const { size, rules, komi, handicap } = room.config;
  const copy = () => navigator.clipboard.writeText(link).then(() => setCopied(true), () => undefined);
  return (
    <Page title={t('waitingTitle')}>
      <div className="form">
        <p role="status">{t(online ? 'waitingFriend' : 'reconnecting')}</p>
        <p className="code big-code" data-testid="room-code">{room.code}</p>
        {'share' in navigator && <button className="btn primary big" onClick={() => navigator.share({ title: 'Go Sensei', url: link }).catch(() => undefined)}>{t('shareLink')}</button>}
        <button className={`btn ${'share' in navigator ? '' : 'primary big'}`} onClick={copy}>{t(copied ? 'copied' : 'copyLink')}</button>
        <p className="link">{link}</p>
        <p className="help">{size}×{size} · {t(rules)} · {t('rowKomi')} {komi}{handicap > 0 && ` · ${t('handicap')} ${handicap}`} · {t('youPlay', { c: name(room.you) })}</p>
        <p className="help">{t('inviteHelp')}</p>
      </div>
    </Page>
  );
}

function usePosition(room: RoomView) {
  return useMemo(() => replay(room.config, room.actions), [room.version]);
}

const OFFER: Record<OfferKind, MessageKey> = { undo: 'offerUndo', 'no-result': 'offerNoResult', coach: 'offerCoach' };

/** Connection trouble and requests that need the other player's consent; shown during play and counting. */
function Notices({ room, connection: { status, pending }, send }: LiveProps) {
  const { t } = useSettings();
  const { offer, you, present } = room;
  return (
    <>
      {status !== 'open' ? <p className="notice" role="alert">{t('reconnecting')}</p> : !present[opponent(you)] && <p className="notice" role="status">{t('friendAway')}</p>}
      {/* A newer server may send a request this version does not know. */}
      {offer && OFFER[offer.what] && (offer.by === you ? <p className="notice" role="status">{t('offerSent')}</p> : (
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

const useNames = (you: Color): Record<Color, string> => {
  const { t } = useSettings();
  return { [you]: t('you'), [opponent(you)]: t('friend') } as Record<Color, string>;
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
  const { pending, status, refused } = connection;
  const names = useNames(you);
  const preview = settings.confirm === 'on' || (settings.confirm === 'auto' && size === 19);
  const myTurn = state.toPlay === you;
  const ready = status === 'open' && !pending;
  // The server's record of both players' consent decides, not this device's setting alone.
  const hint = useHint(state, room.coach === true && myTurn);
  const advising = !!hint.current && !ghost && !message && !room.offer && status === 'open';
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
  const last = state.lastMove ? t('lastWas', { p: pointLabel(state.lastMove, size) }) : state.passes > 0 ? t(myTurn ? 'friendPassed' : 'lastPass') : '';
  const moves = state.actions.filter((a) => a.type !== 'resume').length;

  return (
    <MatchLayout state={state} names={names} turn={state.toPlay} board={
      <Board size={size} board={state.board} label={t('boardLabel', { n: size })} coordinates={settings.coordinates} lastMove={state.lastMove}
        ghost={shown && { x: shown.x, y: shown.y, color: you }} labels={hint.labels} onPoint={onPoint} />
    } tools={advising ? undefined : (zoom) => (
      <>
        <button className="btn" disabled={!ready || !myTurn} onClick={() => send({ type: 'pass' })}>{t('pass')}</button>
        <button className="btn" disabled={!ready || !!room.offer || !undoFor(state, you)} onClick={() => send({ type: 'offer', what: 'undo' })}>{t('askUndo')}</button>
        {room.coach && settings.coach !== 'off' && <button className="btn" disabled={!ready || !myTurn || !!hint.current} onClick={hint.ask}>{t('hint')}</button>}
        {size > 9 && <ZoomButtons zoom={zoom} />}
        {preview && <button className="btn primary place" disabled={!ghost || !ready} onClick={() => ghost && place(ghost)}>{t('place', { p: ghost ? pointLabel(ghost, size) : '–' })}</button>}
      </>
    )} menu={(close) => (
      <>
        <p className="help">{t('roomCode')} <strong className="code">{room.code}</strong></p>
        <button className="btn danger" onClick={() => { close(); setResigning(true); }}>{t('resign')}</button>
        {room.coach === false && <button className="btn" disabled={!ready || !!room.offer} onClick={() => { close(); send({ type: 'offer', what: 'coach' }); }}>{t('askCoach')}</button>}
        {room.coach && <><button className="btn" disabled={!ready} onClick={() => { close(); send({ type: 'coach-off' }); }}>{t('coachStop')}</button><CoachChoice /></>}
      </>
    )}>
      {!advising && <div className="status" role="status">
        {message || refused ? <p className="alert">{t(message ?? 'moveRefused')}</p> : (
          <>
            <strong><StoneIcon color={state.toPlay} />{t(pending ? 'sending' : myTurn ? 'yourTurn' : 'friendTurn')}</strong>
            <span>{t('moveNo', { n: moves + 1 })}{last && ` · ${last}`}</span>
          </>
        )}
      </div>}
      {room.coach && !advising && <p className="help">{t('coachBoth')}</p>}
      {advising && <HintPanel hint={hint} size={size} />}
      <Notices room={room} connection={connection} send={send} />
      {state.repetition && !room.offer && (
        <div className="notice"><p>{t('repetition')}</p><button className="btn" disabled={!ready} onClick={() => send({ type: 'offer', what: 'no-result' })}>{t('proposeNoResult')}</button></div>
      )}
      {resigning && <Confirm text={t('confirmResignYou')} action={t('resign')} onClose={() => setResigning(false)} onConfirm={() => { setResigning(false); send({ type: 'resign' }); }} />}
    </MatchLayout>
  );
}

function Counting({ room, state, connection, send }: StateProps) {
  const { t, settings } = useSettings();
  const [tool, setTool] = useState<'dead' | 'seki'>('dead');
  const { config: { size, rules }, marks, accepted, you } = room;
  const result = useMemo(() => score(state, marks), [state, marks]);
  const ready = connection.status === 'open' && !connection.pending;
  return (
    <MatchLayout variant="flow" state={state} names={useNames(you)} title={t('scoringTitle')} board={
      <Board size={size} board={state.board} label={t('scoringTitle')} coordinates={settings.coordinates} owner={result.owner} dead={new Set(marks.dead)} seki={new Set(marks.seki)}
        onPoint={(p) => ready && state.board[p.y * size + p.x] !== 0 && send({ type: 'mark', kind: tool, point: p.y * size + p.x })} />
    }>
      <Notices room={room} connection={connection} send={send} />
      <p className="help" role="status">{t(accepted[opponent(you)] ? 'friendAccepted' : accepted[you] ? 'waitAccept' : 'onlineScoringHelp')}</p>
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
      <button className="btn primary" disabled={!ready || accepted[you]} onClick={() => send({ type: 'accept' })}>{t(accepted[you] ? 'youAccepted' : 'acceptScore')}</button>
      <p className="help">{t('scoringDispute')}</p>
      <button className="btn" disabled={!ready} onClick={() => send({ type: 'resume' })}>{t('resume')}</button>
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
      const next: GameRecord = old ?? { v: 1, id, mode: 'online', you: room.you, createdAt: now, updatedAt: now, config: room.config, actions: [...room.actions], result: room.result };
      setRecord(next);
      if (!old) await saveGame(next);
    }).catch(() => setFailed(true));
  }, [room.code]);
  return (
    <>
      {failed && <p className="banner warn" role="alert">{t('saveFailed')}</p>}
      {record && <Result record={record} state={state} />}
    </>
  );
}
