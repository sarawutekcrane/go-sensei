import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  NO_MARKS, applyAction, expandChains, opponent, pass, play, pointLabel, replay, resume, score, toSgf, undo, whyIllegal,
  type Color, type GameState, type Marks, type Point, type ScoreResult,
} from '@go-sensei/rules';
import { go } from '../App.tsx';
import { Board } from '../Board.tsx';
import type { MessageKey } from '../messages.ts';
import { useSettings } from '../settings.tsx';
import { loadGame, saveGame, type GameRecord, type GameResult } from '../storage.ts';
import { Confirm, Page, StoneIcon, useResultText } from '../ui.tsx';

export function GameLoader({ id }: { id: string }) {
  const { t } = useSettings();
  const [record, setRecord] = useState<GameRecord | null | undefined>(undefined);
  useEffect(() => { loadGame(id).then((g) => setRecord(g ?? null), () => setRecord(null)); }, [id]);
  if (record === undefined) return null;
  if (record === null) return <Page title="Go Sensei"><p className="help">{t('gameMissing')}</p></Page>;
  return <Match initial={record} />;
}

function Match({ initial }: { initial: GameRecord }) {
  const [result, setResult] = useState(initial.result);
  const [state, setState] = useState(() => replay(initial.config, initial.actions));
  const [saveFailed, setSaveFailed] = useState(false);

  const commit = (next: GameState, nextResult: GameResult | null = null) => {
    setState(next);
    setResult(nextResult);
    saveGame({ ...initial, actions: [...next.actions], result: nextResult, updatedAt: Date.now() })
      .then(() => setSaveFailed(false), () => setSaveFailed(true));
  };

  if (result) return <Review record={{ ...initial, actions: [...state.actions], result }} final={state} />;
  if (state.phase === 'scoring') return <Scoring key={state.actions.length} state={state} saveFailed={saveFailed} commit={commit} />;
  return <Playing state={state} saveFailed={saveFailed} commit={commit} />;
}

type Commit = (next: GameState, result?: GameResult | null) => void;

function useColorName() {
  const { t } = useSettings();
  return (c: Color) => t(c === 'B' ? 'black' : 'white');
}

function MatchLayout({ state, turn, saveFailed, board, children, zoomable = true }: {
  state: GameState; turn?: Color; saveFailed?: boolean; board: ReactNode; children: ReactNode; zoomable?: boolean;
}) {
  const { t } = useSettings();
  const name = useColorName();
  const [zoom, setZoom] = useState(1);
  const scroller = useRef<HTMLDivElement>(null);
  const { config, captures } = state;

  const changeZoom = (z: number) => {
    const el = scroller.current!;
    const cx = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth;
    const cy = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight;
    setZoom(z);
    requestAnimationFrame(() => el.scrollTo(cx * el.scrollWidth - el.clientWidth / 2, cy * el.scrollHeight - el.clientHeight / 2));
  };

  return (
    <main className="match">
      <header className="topbar">
        <button className="btn quiet" onClick={() => go('')}>‹ {t('home')}</button>
        <span className="match-info">{t(config.rules)} · {t('rowKomi')} {config.komi}{config.handicap > 0 && ` · ${t('handicap')} ${config.handicap}`}</span>
      </header>
      <div className="players">
        {(['B', 'W'] as const).map((c) => (
          <div key={c} className={`player ${turn === c ? 'active' : ''}`}><StoneIcon color={c} /><strong>{name(c)}</strong><span>{t('captured', { n: captures[c] })}</span></div>
        ))}
      </div>
      <div className="board-area">
        <div className="board-scroll" ref={scroller}><div style={{ width: `${zoom * 100}%` }}>{board}</div></div>
        {zoomable && config.size > 9 && (
          <div className="zoom">
            <button className="btn" aria-label={t('zoomOut')} disabled={zoom === 1} onClick={() => changeZoom(zoom - 0.5)}>−</button>
            <button className="btn" aria-label={t('zoomIn')} disabled={zoom === 2.5} onClick={() => changeZoom(zoom + 0.5)}>+</button>
          </div>
        )}
      </div>
      <section className="panel">
        {saveFailed && <p className="alert" role="alert">{t('saveFailed')}</p>}
        {children}
      </section>
    </main>
  );
}

function Playing({ state, saveFailed, commit }: { state: GameState; saveFailed: boolean; commit: Commit }) {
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
    <MatchLayout state={state} turn={state.toPlay} saveFailed={saveFailed} board={
      <Board size={size} board={state.board} label={t('boardLabel', { n: size })} coordinates={settings.coordinates} lastMove={state.lastMove}
        ghost={ghost && { ...ghost, color: state.toPlay }} onPoint={onPoint} />
    }>
      <div className="status" role="status">
        <strong><StoneIcon color={state.toPlay} />{t('turnOf', { c: name(state.toPlay) })}</strong>
        <span>{t('moveNo', { n: moves + 1 })}{last && ` · ${last}`}</span>
        {message ? <p className="alert">{t(message)}</p> : preview && !ghost && moves < 2 ? <p className="help">{t('previewHint')}</p> : null}
      </div>
      {state.repetition && (
        <div className="notice"><p>{t('repetition')}</p><button className="btn" onClick={() => commit(state, { kind: 'no-result', winner: null })}>{t('noResult')}</button></div>
      )}
      {preview && <button className="btn primary" disabled={!ghost} onClick={() => ghost && act(play(state, ghost.x, ghost.y))}>{t('place', { p: ghost ? pointLabel(ghost, size) : '–' })}</button>}
      <div className="row">
        <button className="btn" onClick={() => act(pass(state))}>{t('pass')}</button>
        <button className="btn" disabled={state.actions.length === 0} onClick={() => act(undo(state))}>{t('undo')}</button>
        <button className="btn" onClick={() => setResigning(true)}>{t('resign')}</button>
      </div>
      {resigning && <Confirm text={t('confirmResign', { c: name(state.toPlay) })} action={t('resign')} onClose={() => setResigning(false)}
        onConfirm={() => commit(state, { kind: 'resign', winner: opponent(state.toPlay) })} />}
    </MatchLayout>
  );
}

function Scoring({ state, saveFailed, commit }: { state: GameState; saveFailed: boolean; commit: Commit }) {
  const { t, settings } = useSettings();
  const name = useColorName();
  const [marks, setMarks] = useState<Marks>(NO_MARKS);
  const [tool, setTool] = useState<'dead' | 'seki'>('dead');
  const [accepted, setAccepted] = useState({ B: false, W: false });
  const { size, rules } = state.config;
  const result = useMemo(() => score(state, marks), [state, marks]);

  const onPoint = (p: Point) => {
    const i = p.y * size + p.x;
    if (state.board[i] === 0) return;
    const chain = expandChains(state, [i]);
    const without = (list: readonly number[]) => list.filter((m) => !chain.has(m));
    const other = tool === 'dead' ? 'seki' : 'dead';
    const had = without(marks[tool]).length < marks[tool].length;
    setMarks({ ...marks, [other]: without(marks[other]), [tool]: had ? without(marks[tool]) : [...marks[tool], ...chain] });
    setAccepted({ B: false, W: false }); // Any change needs fresh agreement from both sides.
  };
  const accept = (c: Color) => {
    const next = { ...accepted, [c]: true };
    setAccepted(next);
    if (next.B && next.W) commit(state, { kind: 'score', winner: result.winner, margin: result.margin, marks });
  };

  return (
    <MatchLayout state={state} saveFailed={saveFailed} board={
      <Board size={size} board={state.board} label={t('scoringTitle')} coordinates={settings.coordinates} owner={result.owner}
        dead={new Set(marks.dead)} seki={new Set(marks.seki)} onPoint={onPoint} />
    }>
      <h2>{t('scoringTitle')}</h2>
      <p className="help">{t('scoringHelp')}</p>
      {rules === 'japanese' && (
        <>
          <div className="row segmented">
            {(['dead', 'seki'] as const).map((k) => <button key={k} className="btn" aria-pressed={tool === k} onClick={() => setTool(k)}>{t(k === 'dead' ? 'markDead' : 'markSeki')}</button>)}
          </div>
          <p className="help">{t('sekiHelp')}</p>
        </>
      )}
      <ScoreTable result={result} />
      {result.neutral.length > 0 && <p className="help">{t('neutralNote', { n: result.neutral.length })}</p>}
      <div className="row">
        {(['B', 'W'] as const).map((c) => <button key={c} className="btn primary" disabled={accepted[c]} onClick={() => accept(c)}>{t(accepted[c] ? 'accepted' : 'accept', { c: name(c) })}</button>)}
      </div>
      <button className="btn" onClick={() => commit(resume(state))}>{t('resume')}</button>
      <p className="help">{t('scoringDispute')}</p>
    </MatchLayout>
  );
}

function ScoreTable({ result }: { result: ScoreResult }) {
  const { t } = useSettings();
  const name = useColorName();
  const { black, white, method } = result;
  const rows: [MessageKey, number, number][] = method === 'area'
    ? [['rowStones', black.stones, white.stones], ['rowTerritory', black.territory, white.territory]]
    : [['rowTerritory', black.territory, white.territory], ['rowPrisoners', black.prisoners, white.prisoners]];
  rows.push(['rowKomi', black.komi, white.komi]);
  if (white.handicapBonus > 0) rows.push(['rowHandicap', 0, white.handicapBonus]);
  return (
    <table className="score" data-testid="score">
      <thead><tr><th>{result.winner ? t('leads', { c: name(result.winner), n: result.margin }) : t('draw')}</th><th>{t('black')}</th><th>{t('white')}</th></tr></thead>
      <tbody>{rows.map(([k, b, w]) => <tr key={k}><th>{t(k)}</th><td>{b}</td><td>{w}</td></tr>)}</tbody>
      <tfoot><tr><th>{t('rowTotal')}</th><td>{black.total}</td><td>{white.total}</td></tr></tfoot>
    </table>
  );
}

function Review({ record, final }: { record: GameRecord; final: GameState }) {
  const { t, settings } = useSettings();
  const resultText = useResultText();
  const states = useMemo(() => {
    const out = [replay(record.config, [])];
    for (const a of record.actions) out.push(applyAction(out[out.length - 1]!, a));
    return out;
  }, [record.config, record.actions.length]);
  const end = states.length - 1;
  const [at, setAt] = useState(end);
  const state = states[at]!;
  const counted = record.result?.kind === 'score' ? score(final, record.result.marks) : null;
  const marks = record.result?.kind === 'score' ? record.result.marks : NO_MARKS;
  const showCount = counted && at === end;
  const { size } = record.config;

  const download = () => {
    const r = record.result;
    const re = !r ? undefined : r.kind === 'no-result' ? 'Void' : r.kind === 'resign' ? `${r.winner}+R` : r.winner ? `${r.winner}+${r.margin}` : '0';
    const date = new Date(record.createdAt).toISOString().slice(0, 10);
    const url = URL.createObjectURL(new Blob([toSgf(record.config, record.actions, { result: re, date })], { type: 'application/x-go-sgf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `go-sensei-${date}.sgf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <MatchLayout state={state} board={
      <Board size={size} board={state.board} label={t('replayAt', { n: at, m: end })} coordinates={settings.coordinates} lastMove={showCount ? null : state.lastMove}
        owner={showCount ? counted.owner : undefined} dead={showCount ? new Set(marks.dead) : undefined} seki={showCount ? new Set(marks.seki) : undefined} />
    }>
      <h2 data-testid="result">{resultText(record.result)}</h2>
      <label className="replay"><span>{t('replayAt', { n: at, m: end })}</span>
        <input type="range" min={0} max={end} value={at} onChange={(e) => setAt(Number(e.target.value))} /></label>
      <div className="row">
        <button className="btn" disabled={at === 0} onClick={() => setAt(at - 1)}>{t('prev')}</button>
        <button className="btn" disabled={at === end} onClick={() => setAt(at + 1)}>{t('next')}</button>
      </div>
      {showCount && <ScoreTable result={counted} />}
      <div className="row">
        <button className="btn" onClick={download}>{t('exportSgf')}</button>
        <button className="btn primary" onClick={() => go('local')}>{t('newGame')}</button>
      </div>
    </MatchLayout>
  );
}
