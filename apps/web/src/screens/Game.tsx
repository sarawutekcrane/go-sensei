import { useEffect, useState } from 'react';
import { opponent, pass, play, pointLabel, replay, undo, whyIllegal, type GameState, type Point } from '@go-sensei/rules';
import { Board } from '../Board.tsx';
import { MatchLayout, ZoomButtons } from '../MatchLayout.tsx';
import type { MessageKey } from '../messages.ts';
import { useSettings } from '../settings.tsx';
import { loadGame, saveGame, type GameRecord, type GameResult } from '../storage.ts';
import { Confirm, Page, StoneIcon, useColorName } from '../ui.tsx';
import { Replay } from './Replay.tsx';
import { Result } from './Result.tsx';
import { Scoring } from './Scoring.tsx';

export type Commit = (next: GameState, result?: GameResult | null) => void;

export function GameLoader({ id, view }: { id: string; view?: string }) {
  const { t } = useSettings();
  const [record, setRecord] = useState<GameRecord | null | undefined>(undefined);
  useEffect(() => { loadGame(id).then((g) => setRecord(g ?? null), () => setRecord(null)); }, [id]);
  if (record === undefined) return null;
  if (record === null) return <Page title="Go Sensei"><p className="help">{t('gameMissing')}</p></Page>;
  return <Match initial={record} view={view} />;
}

function Match({ initial, view }: { initial: GameRecord; view?: string }) {
  const { t } = useSettings();
  const [result, setResult] = useState(initial.result);
  const [state, setState] = useState(() => replay(initial.config, initial.actions));
  const [saveFailed, setSaveFailed] = useState(false);

  const commit: Commit = (next, nextResult = null) => {
    setState(next);
    setResult(nextResult);
    saveGame({ ...initial, actions: [...next.actions], result: nextResult, updatedAt: Date.now() })
      .then(() => setSaveFailed(false), () => setSaveFailed(true));
  };

  const record = { ...initial, actions: [...state.actions], result };
  return (
    <>
      {saveFailed && <p className="banner warn" role="alert">{t('saveFailed')}</p>}
      {result ? (view === 'replay' ? <Replay record={record} /> : <Result record={record} state={state} />)
        : state.phase === 'scoring' ? <Scoring key={state.actions.length} state={state} commit={commit} />
          : <Playing state={state} commit={commit} />}
    </>
  );
}

function Playing({ state, commit }: { state: GameState; commit: Commit }) {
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
  const onPoint = (p: Point) => {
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
  const last = state.lastMove ? t('lastWas', { p: pointLabel(state.lastMove, size) }) : state.passes > 0 ? t('lastPass') : '';

  return (
    <MatchLayout state={state} turn={state.toPlay} board={
      <Board size={size} board={state.board} label={t('boardLabel', { n: size })} coordinates={settings.coordinates} lastMove={state.lastMove}
        ghost={ghost && { ...ghost, color: state.toPlay }} onPoint={onPoint} />
    } tools={(zoom) => (
      <>
        <button className="btn" onClick={() => act(pass(state))}>{t('pass')}</button>
        <button className="btn" disabled={state.actions.length === 0} onClick={() => act(undo(state))}>{t('undo')}</button>
        {size > 9 && <ZoomButtons zoom={zoom} />}
        {preview && <button className="btn primary place" disabled={!ghost} onClick={() => ghost && act(play(state, ghost.x, ghost.y))}>{t('place', { p: ghost ? pointLabel(ghost, size) : '–' })}</button>}
      </>
    )} menu={(close) => <button className="btn danger" onClick={() => { close(); setResigning(true); }}>{t('resign')}</button>}>
      <div className="status" role="status">
        {message ? <p className="alert">{t(message)}</p> : (
          <>
            <strong><StoneIcon color={state.toPlay} />{t('turnOf', { c: name(state.toPlay) })}</strong>
            <span>{preview && !ghost && moves < 2 ? t('previewHint') : `${t('moveNo', { n: moves + 1 })}${last && ` · ${last}`}`}</span>
          </>
        )}
      </div>
      {state.repetition && (
        <div className="notice"><p>{t('repetition')}</p><button className="btn" onClick={() => commit(state, { kind: 'no-result', winner: null })}>{t('noResult')}</button></div>
      )}
      {resigning && <Confirm text={t('confirmResign', { c: name(state.toPlay) })} action={t('resign')} onClose={() => setResigning(false)}
        onConfirm={() => commit(state, { kind: 'resign', winner: opponent(state.toPlay) })} />}
    </MatchLayout>
  );
}
