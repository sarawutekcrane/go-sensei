import { useEffect, useMemo, useState } from 'react';
import { NO_MARKS, expandChains, resume, score, type Color, type GameState, type Marks, type Point } from '@go-sensei/rules';
import { providerFor } from '../ai/providers.ts';
import { Board } from '../Board.tsx';
import { MatchLayout } from '../MatchLayout.tsx';
import { useSettings } from '../settings.tsx';
import type { Opponent } from '../storage.ts';
import { ScoreTable, useColorName } from '../ui.tsx';
import type { Commit } from './Game.tsx';

export function Scoring({ ai, state, commit }: { ai?: Opponent; state: GameState; commit: Commit }) {
  const { t, settings } = useSettings();
  const name = useColorName();
  const [marks, setMarks] = useState<Marks>(NO_MARKS);
  const [tool, setTool] = useState<'dead' | 'seki'>('dead');
  const [accepted, setAccepted] = useState({ B: false, W: false });
  const { size, rules } = state.config;
  const result = useMemo(() => score(state, marks), [state, marks]);
  const [proposal, setProposal] = useState<number[] | 'pending' | 'failed'>('pending');
  useEffect(() => {
    if (!ai) return;
    const control = new AbortController();
    providerFor(ai.engine).proposeDead({ config: state.config, actions: state.actions }, control.signal).then((dead) => {
      if (control.signal.aborted) return;
      setProposal(dead);
      setMarks({ dead, seki: [] });
    }).catch(() => {
      if (!control.signal.aborted) setProposal('failed');
    });
    return () => control.abort();
  }, [ai, state]);
  const judging = !!ai && proposal === 'pending';
  const agrees = Array.isArray(proposal) && proposal.length === marks.dead.length && proposal.every((p) => marks.dead.includes(p));
  const finish = () => commit(state, { kind: 'score', winner: result.winner, margin: result.margin, marks });

  const onPoint = (p: Point) => {
    const i = p.y * size + p.x;
    if (state.board[i] === 0 || judging) return;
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
    if (next.B && next.W) finish();
  };

  return (
    <MatchLayout variant="flow" state={state} ai={ai} title={t('scoringTitle')} board={
      <Board size={size} board={state.board} label={t('scoringTitle')} coordinates={settings.coordinates} owner={result.owner}
        dead={new Set(marks.dead)} seki={new Set(marks.seki)} onPoint={onPoint} />
    }>
      <p className="help" role="status">{!ai ? t('scoringHelp') : t(judging ? 'aiJudging' : proposal === 'failed' ? 'aiNoProposal' : agrees ? 'aiProposal' : 'aiDisagrees')}</p>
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
      <div className="row">
        {ai ? <button className="btn primary" disabled={judging} onClick={finish}>{t('acceptScore')}</button> : (['B', 'W'] as const).map((c) => <button key={c} className="btn primary" disabled={accepted[c]} onClick={() => accept(c)}>{t(accepted[c] ? 'accepted' : 'accept', { c: name(c) })}</button>)}
      </div>
      <p className="help">{t('scoringDispute')}</p>
      <button className="btn" onClick={() => commit(resume(state))}>{t('resume')}</button>
    </MatchLayout>
  );
}
