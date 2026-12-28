import { useEffect, useMemo, useRef, useState } from 'react';
import { other, outOfTime, positions, undoLength, type Result, type Side } from '@go-sensei/board';
import { countAiGame } from '../account/ai-stats.ts';
import type { MessageKey } from '../messages.ts';
import { useMyName } from '../nickname.tsx';
import { go } from '../router.ts';
import { useSettings } from '../settings.tsx';
import { Confirm, Page } from '../ui.tsx';
import type { BoardDef, Opponent, Think, Thought } from './def.ts';
import { playSound, vibrate } from '../effects.ts';
import { useWin } from '../win.ts';
import { Frame, ResultPanel } from './Frame.tsx';
import { adapt, readOptions, useOptions, writeOptions, type Options } from './options.ts';
import { boardGames, createBoardRecord, spend, timed, type BoardRecord } from './records.ts';

/** The shortest time before the AI's move appears, so its moves can be followed. */
const PAUSE: Record<Options['speed'], number> = { fast: 350, normal: 900, slow: 2000 };

export function BoardGameLoader<S, M>({ def, id }: { def: BoardDef<S, M>; id: string }) {
  const { t } = useSettings();
  const [record, setRecord] = useState<BoardRecord | null | undefined>(undefined);
  useEffect(() => {
    boardGames.load(id).then((g) => setRecord(g?.game === def.id ? g : null), () => setRecord(null));
  }, [id]);
  if (record === undefined) return null;
  if (record === null) return <Page back={def.id} title={t(def.name)}><p className="alert" role="alert">{t('gameMissing')}</p></Page>;
  return <Play def={def} initial={record} />;
}

/** Keeps the record of the running game: its moves, its clock and the time it was on the screen. */
function useRecord<S, M>(def: BoardDef<S, M>, initial: BoardRecord) {
  const [record, setRecord] = useState(initial);
  const [failed, setFailed] = useState(false);
  /** When the time since the last charge began, or null while the game is not on the screen. */
  const [since, setSince] = useState<number | null>(null);
  const live = useRef({ record: initial, since: null as number | null });
  const states = useMemo(() => positions(def.game, record.moves as readonly M[]), [record.moves]);
  const turnOf = useRef<Side>(0);
  turnOf.current = def.game.turn(states.at(-1)!);

  /** Charges the time so far, applies the change and saves. */
  const commit = (change: (r: BoardRecord) => Partial<BoardRecord>) => {
    const now = Date.now();
    const { record: old, since: from } = live.current;
    const charged = from === null ? old : spend(old, turnOf.current, now - from);
    const next = { ...charged, ...change(charged), updatedAt: now };
    live.current = { record: next, since: from === null ? null : now };
    setRecord(next);
    setSince(live.current.since);
    boardGames.save(next).then(() => setFailed(false), () => setFailed(true));
    return next;
  };

  useEffect(() => {
    const watch = (on: boolean) => {
      if (on === (live.current.since !== null) || live.current.record.result) return;
      if (on) {
        live.current.since = Date.now();
        setSince(live.current.since);
      } else {
        commit(() => ({}));
        live.current.since = null;
        setSince(null);
      }
    };
    const change = () => watch(document.visibilityState === 'visible');
    const hide = () => watch(false);
    change();
    document.addEventListener('visibilitychange', change);
    addEventListener('pagehide', hide);
    addEventListener('pageshow', change);
    return () => {
      document.removeEventListener('visibilitychange', change);
      removeEventListener('pagehide', hide);
      removeEventListener('pageshow', change);
      hide();
    };
  }, []);

  return { record, states, since, failed, commit, current: () => live.current.record };
}

/** Asks the AI for a move in its own thread. Leaving the game or taking back a move stops it. */
function useThinker<S, M>(def: BoardDef<S, M>, onStuck: () => void) {
  const worker = useRef<Opponent | null>(null);
  const stop = () => {
    worker.current?.terminate();
    worker.current = null;
  };
  useEffect(() => stop, []);
  return {
    stop,
    think: (moves: readonly M[], level: Think<M>['level'], pause: number, done: (move: M) => void): (() => void) => {
      worker.current ??= def.worker();
      const w = worker.current;
      const id = Date.now();
      const begin = performance.now();
      let timer = 0;
      let waiting = true;
      w.onmessage = ({ data }: MessageEvent<Thought<M>>) => {
        if (data.id !== id) return;
        waiting = false;
        timer = window.setTimeout(() => done(data.move), Math.max(0, pause - (performance.now() - begin)));
      };
      w.onerror = () => {
        stop();
        onStuck();
      };
      w.postMessage({ id, moves, level } satisfies Think<M>);
      return () => {
        clearTimeout(timer);
        if (waiting) stop();
      };
    },
  };
}

function Play<S, M>({ def, initial }: { def: BoardDef<S, M>; initial: BoardRecord }) {
  const { t, settings, still } = useSettings();
  const { options, change } = useOptions(def.id);
  const win = useWin();
  const me = useMyName();
  const { record, states, since, failed, commit, current } = useRecord(def, initial);
  const [message, setMessage] = useState<MessageKey | null>(null);
  const [resigning, setResigning] = useState(false);
  const [agreeing, setAgreeing] = useState(false);
  const [turned, setTurned] = useState(false);
  const [stuck, setStuck] = useState(0);
  const { think, stop } = useThinker(def, () => setStuck((n) => n || Date.now()));
  const state = states.at(-1)!;
  const turn = def.game.turn(state);
  const { ai, result, moves, left } = record;
  const mine = !ai || ai.human === turn;
  const running = since !== null && timed(record, turn);

  const finish = (end: Result): Partial<BoardRecord> => {
    if (end.winner !== null && (!ai || end.winner === ai.human)) win(ai ? undefined : names[end.winner]);
    else if (settings.sound) playSound('end');
    // The level follows results once per game; a reload cannot count a game twice, because it is saved as finished.
    if (ai?.adaptive) writeOptions(def.id, { auto: adapt(readOptions(def.id).auto, end.winner === null ? null : end.winner === ai.human) });
    if (ai) countAiGame(def.id, end.winner === null ? null : end.winner === ai.human);
    return { result: end };
  };
  const move = (m: M) => {
    const r = current();
    const next = r.result ? null : def.game.play(states.at(-1)!, m);
    if (!next) return;
    setMessage(null);
    const end = def.game.outcome(next);
    if (!end && settings.sound) playSound(def.notice(next, t) ? 'notice' : 'move');
    if (settings.vibrate) vibrate();
    commit(() => ({ moves: [...r.moves, m], ...(end && finish(end)) }));
  };

  useEffect(() => {
    if (!ai || result || mine || stuck) return;
    return think(moves as readonly M[], ai.level, PAUSE[options.speed], move);
  }, [moves, result, stuck]);

  // Running out of time.
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => commit(() => finish(outOfTime(def.game, state))), Math.max(0, left![turn] - (Date.now() - since!)));
    return () => clearTimeout(timer);
  }, [running, since, moves]);

  const back = ai ? undoLength(def.game, states, ai.human) : moves.length > 0 ? moves.length - 1 : null;
  const undo = () => {
    if (back === null) return;
    stop();
    setStuck(0);
    setMessage(null);
    commit((r) => ({ moves: r.moves.slice(0, back) }));
  };
  const again = async () => {
    const level = ai?.adaptive ? readOptions(def.id).auto.level : ai?.level;
    const next = createBoardRecord(def.id, record.time, ai && { ...ai, level: level!, human: options.side === 'random' ? (Math.random() < 0.5 ? 0 : 1) : ai.human });
    await boardGames.save(next).then(() => go(`${def.id}/game/${next.id}`), () => undefined);
  };

  const names = ([0, 1] as const).map((s) => (ai ? (ai.human === s ? me : t('aiName')) : t(def.sides[s]))) as [string, string];
  const notice = def.notice(state, t);
  const about = [ai ? `${def.engine ?? 'AI'} · ${t('level')} ${ai.level}` : t('localTwo'), record.time ? t('minutes', { n: record.time / 60 }) : t('noTimeLimit'), t('autosaved')].join(' · ');
  return (
    <Frame def={def} state={state} names={names} options={options} change={change} me={ai?.human ?? null} about={about} leave={result ? null : 'leaveGame'}
      clock={left && { left, since: running ? since : null }}
      board={<def.Board state={state} moves={moves.length} bottom={turned ? other(ai?.human ?? 0) : ai?.human ?? 0} active={mine && !result} legal={options.legal} animate={!still} options={options} onMove={move} onRefuse={setMessage} />}
      onTurn={def.turns && (() => setTurned(!turned))}
      menu={(close) => !result && <>{def.game.drawOffers && !ai && <button className="btn" onClick={() => { close(); setAgreeing(true); }}>{t('agreeDraw')}</button>}<button className="btn danger" onClick={() => { close(); setResigning(true); }}>{t('resign')}</button></>}
      actions={result ? (
        <>
          <div className="row">
            <button className="btn primary" onClick={again}>{t('rematch')}</button>
            <button className="btn" onClick={() => go(`${def.id}/${ai ? 'ai' : 'local'}`)}>{t('changeSetup')}</button>
          </div>
          <button className="btn" onClick={() => go('')}>{t('allGames')}</button>
        </>
      ) : <div className="tools">{mine && def.calls?.(state).map((c) => <button key={c.label} className="btn" onClick={() => move(c.move)}>{t(c.label)}</button>)}<button className="btn" disabled={back === null} onClick={undo}>{t('undo')}</button></div>}>
      {failed && <p className="alert" role="alert">{t('saveFailed')}</p>}
      {result ? (
        <ResultPanel def={def} state={state} result={result} you={ai?.human ?? null} names={names} duration={record.played} />
      ) : (
        <>
          <div className="status" role="status">
            {message ? <p className="alert">{t(message)}</p> : <><strong><def.Piece side={turn} />{ai ? (mine ? t('turnIs', { c: me }) : t('aiTurn')) : t('turnOf', { c: t(def.sides[turn]) })}</strong><span>{def.facts(state, t)}</span></>}
          </div>
          <p className="board-notice" role="status">{notice}</p>
          {stuck > 0 && <div className="notice" role="alert"><p>{t('aiStuck')}</p><button className="btn" onClick={() => setStuck(0)}>{t('retry')}</button></div>}
        </>
      )}
      {agreeing && <Confirm text={t('confirmDraw')} action={t('agreeDraw')} onClose={() => setAgreeing(false)} onConfirm={() => { setAgreeing(false); commit(() => finish({ winner: null, reason: 'agreed' })); }} />}
      {resigning && <Confirm text={ai ? t('confirmResignYou') : t('confirmResign', { c: t(def.sides[turn]) })} action={t('resign')} onClose={() => setResigning(false)}
        onConfirm={() => { setResigning(false); stop(); commit(() => finish({ winner: other(ai?.human ?? turn), reason: 'resign' })); }} />}
    </Frame>
  );
}
