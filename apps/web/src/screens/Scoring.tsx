import { useMemo, useState } from 'react';
import { NO_MARKS, expandChains, resume, score, type Color, type GameState, type Marks, type Point } from '@go-sensei/rules';
import { Board } from '../Board.tsx';
import { MatchLayout } from '../MatchLayout.tsx';
import { useSettings } from '../settings.tsx';
import { ScoreTable, useColorName } from '../ui.tsx';
import type { Commit } from './Game.tsx';

export function Scoring({ state, commit }: { state: GameState; commit: Commit }) {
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
    <MatchLayout variant="flow" state={state} title={t('scoringTitle')} board={
      <Board size={size} board={state.board} label={t('scoringTitle')} coordinates={settings.coordinates} owner={result.owner}
        dead={new Set(marks.dead)} seki={new Set(marks.seki)} onPoint={onPoint} />
    }>
      <p className="help">{t('scoringHelp')}</p>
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
        {(['B', 'W'] as const).map((c) => <button key={c} className="btn primary" disabled={accepted[c]} onClick={() => accept(c)}>{t(accepted[c] ? 'accepted' : 'accept', { c: name(c) })}</button>)}
      </div>
      <p className="help">{t('scoringDispute')}</p>
      <button className="btn" onClick={() => commit(resume(state))}>{t('resume')}</button>
    </MatchLayout>
  );
}
