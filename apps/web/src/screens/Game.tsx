import { useEffect, useRef, useState, type ReactNode } from 'react';
import { opponent, pass, play, pointLabel, replay, undo, whyIllegal, type GameState, type Point } from '@go-sensei/rules';
import { katago, providerFor } from '../ai/providers.ts';
import { Board } from '../Board.tsx';
import { Clocks, useLocalClock } from '../Clock.tsx';
import { HintPanel, useHint } from '../Coach.tsx';
import { MatchLayout, ZoomButtons } from '../MatchLayout.tsx';
import type { MessageKey } from '../messages.ts';
import { useSettings } from '../settings.tsx';
import { loadGame, saveGame, type GameRecord, type GameResult, type Opponent } from '../storage.ts';
import { CoachChoice, Confirm, Page, StoneIcon, useColorName } from '../ui.tsx';
import { Replay } from './Replay.tsx';
import { Result } from './Result.tsx';
import { Scoring } from './Scoring.tsx';

export type Commit = (next: GameState, result?: GameResult | null) => void;

export function GameLoader({ id, view }: { id: string; view?: string }) {
  const { t } = useSettings();
  const [record, setRecord] = useState<GameRecord | null | undefined>(undefined);
  useEffect(() => { loadGame(id).then((g) => setRecord(g ?? null), () => setRecord(null)); }, [id]);
  if (record === undefined) return null;
  if (record === null) return <Page back="go" title={t('goGame')}><p className="help">{t('gameMissing')}</p></Page>;
  return <Match initial={record} view={view} />;
}

function Match({ initial, view }: { initial: GameRecord; view?: string }) {
  const { t } = useSettings();
  const [result, setResult] = useState(initial.result);
  const [ai, setAi] = useState(initial.ai);
  const [state, setState] = useState(() => replay(initial.config, initial.actions));
  const [saveFailed, setSaveFailed] = useState(false);

  const save = (next: GameRecord) => {
    saveGame({ ...next, updatedAt: Date.now() }).then(() => setSaveFailed(false), () => setSaveFailed(true));
  };
  const timer = useLocalClock({
    state, ai, saved: initial.clock, active: !result && view !== 'replay',
    onPause: (clock) => save({ ...record, clock }),
    onTimeout: () => loseOnTime(),
  });
  const loseOnTime = () => {
    setResult(timer.lost);
    save({ ...record, result: timer.lost, review: undefined });
  };
  const commit: Commit = (next, nextResult = null) => {
    const clock = timer.endTurn();
    if (clock === null) return loseOnTime(); // The time ran out just before this move.
    setState(next);
    setResult(nextResult);
    save({ ...record, ...(clock && { clock }), actions: [...next.actions], imported: undefined, result: nextResult, review: undefined }); // A review describes other moves.
  };
  /** Lets a game finish on a device where KataGo cannot run, for example because it is out of memory. */
  const useLight = () => {
    if (!ai) return;
    const next: Opponent = { ...ai, engine: 'light', first: ai.engine };
    katago.stop();
    setAi(next);
    save({ ...record, ai: next });
  };

  const record: GameRecord = { ...initial, ...(ai && { ai }), ...(timer.clock && { clock: timer.clock }), actions: [...state.actions], result };
  return (
    <>
      {saveFailed && <p className="banner warn" role="alert">{t('saveFailed')}</p>}
      {view === 'replay' ? <Replay record={record} /> : result ? <Result record={record} state={state} />
        : state.phase === 'scoring' ? <Scoring key={state.actions.length} ai={ai} state={state} commit={commit} />
          : <Playing ai={ai} state={state} commit={commit} onUseLight={useLight}
            clocks={state.config.time && timer.clock && <Clocks control={state.config.time} clock={timer.clock} turn={state.toPlay} since={timer.since} only={ai?.human} />} />}
    </>
  );
}

/** Asks the opponent for a move whenever it is its turn. Leaving, undoing or resigning cancels the search. */
function useOpponent(ai: Opponent | undefined, state: GameState, onMove: (next: GameState) => void) {
  const { settings: { profile } } = useSettings();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const thinking = !!ai && state.toPlay !== ai.human && !failed;
  const latest = useRef(onMove);
  latest.current = onMove;
  useEffect(() => {
    if (!thinking) return;
    const control = new AbortController();
    providerFor(ai.engine).chooseMove({ config: state.config, actions: state.actions, level: ai.level, profile }, control.signal).then(({ move }) => {
      if (!control.signal.aborted) latest.current(move === 'pass' ? pass(state) : play(state, move.x, move.y));
    }).catch(() => {
      if (!control.signal.aborted) setFailed(true);
    });
    return () => control.abort();
  }, [ai, state, thinking, profile, attempt]);
  return { thinking, failed, retry: () => { setFailed(false); setAttempt((n) => n + 1); }, reset: () => setFailed(false) };
}

function Playing({ ai, state, commit, onUseLight, clocks }: { ai?: Opponent; state: GameState; commit: Commit; onUseLight: () => void; clocks?: ReactNode }) {
  const { t, settings } = useSettings();
  const name = useColorName();
  const [ghost, setGhost] = useState<Point | null>(null);
  const [message, setMessage] = useState<MessageKey | null>(null);
  const [resigning, setResigning] = useState(false);
  const { size } = state.config;
  const preview = settings.confirm === 'on' || (settings.confirm === 'auto' && size === 19);

  const act = (next: GameState) => {
    setGhost(null);
    setMessage(null);
    commit(next);
  };
  const { thinking, failed, retry, reset } = useOpponent(ai, state, act);
  const blocked = thinking || failed;
  const hint = useHint(state);
  /** Advice takes the place of the controls, so the board keeps its size. Aiming a stone brings them back. */
  const advising = !!hint.current && !ghost && !message;
  /** Against AI, step back to the player's own previous turn. */
  const undoTurn = () => {
    let s = undo(state);
    while (ai && s.toPlay !== ai.human && s.actions.length > 0) s = undo(s);
    reset();
    act(s);
  };
  const aiOpened = ai && ai.human !== (state.config.handicap > 0 ? 'W' : 'B');
  const canUndo = state.actions.length > (aiOpened ? 1 : 0);
  const resigner = ai?.human ?? state.toPlay;

  const onPoint = (p: Point) => {
    if (blocked) return;
    const reason = whyIllegal(state, p.x, p.y);
    if (reason) {
      setGhost(null);
      setMessage(`illegal-${reason}`);
    } else if (preview && !(ghost?.x === p.x && ghost.y === p.y)) {
      setMessage(null);
      setGhost(p);
    } else act(play(state, p.x, p.y));
  };

  const moves = state.actions.filter((a) => a.type !== 'resume').length;
  const last = state.lastMove ? t('lastWas', { p: pointLabel(state.lastMove, size) }) : state.passes > 0 ? t(ai && state.toPlay === ai.human ? 'aiPassed' : 'lastPass') : '';

  return (
    <MatchLayout state={state} ai={ai} turn={state.toPlay} clocks={clocks} board={
      <Board size={size} board={state.board} label={t('boardLabel', { n: size })} coordinates={settings.coordinates} lastMove={state.lastMove}
        ghost={ghost && { ...ghost, color: state.toPlay }} labels={hint.labels} onPoint={onPoint} />
    } tools={advising ? undefined : (zoom) => (
      <>
        <button className="btn" disabled={blocked} onClick={() => act(pass(state))}>{t('pass')}</button>
        <button className="btn" disabled={!canUndo} onClick={undoTurn}>{t('undo')}</button>
        {hint.on && <button className="btn" disabled={blocked || !!hint.current} onClick={hint.ask}>{t('hint')}</button>}
        {size > 9 && <ZoomButtons zoom={zoom} />}
        {preview && <button className="btn primary place" disabled={!ghost} onClick={() => ghost && act(play(state, ghost.x, ghost.y))}>{t('place', { p: ghost ? pointLabel(ghost, size) : '–' })}</button>}
      </>
    )} menu={(close) => (
      <>
        <button className="btn danger" onClick={() => { close(); setResigning(true); }}>{t('resign')}</button>
        <CoachChoice />
      </>
    )}>
      {!advising && <div className="status" role="status">
        {message ? <p className="alert">{t(message)}</p> : (
          <>
            <strong><StoneIcon color={state.toPlay} />{thinking ? t('thinking') : t('turnOf', { c: name(state.toPlay) })}</strong>
            <span>{preview && !ghost && moves < 2 ? t('previewHint') : `${t('moveNo', { n: moves + 1 })}${last && ` · ${last}`}`}</span>
          </>
        )}
      </div>}
      {advising && <HintPanel hint={hint} size={size} />}
      {failed && <div className="notice" role="alert"><p>{t('aiError')}</p><button className="btn" onClick={retry}>{t('retry')}</button>
        {ai?.engine === 'katago' && <><button className="btn" onClick={() => { reset(); onUseLight(); }}>{t('useLight')}</button><p className="help">{t('lightHelp')}</p></>}</div>}
      {state.repetition && !blocked && (
        <div className="notice"><p>{t('repetition')}</p><button className="btn" onClick={() => commit(state, { kind: 'no-result', winner: null })}>{t('noResult')}</button></div>
      )}
      {resigning && <Confirm text={ai ? t('confirmResignYou') : t('confirmResign', { c: name(resigner) })} action={t('resign')} onClose={() => setResigning(false)}
        onConfirm={() => commit(state, { kind: 'resign', winner: opponent(resigner) })} />}
    </MatchLayout>
  );
}
