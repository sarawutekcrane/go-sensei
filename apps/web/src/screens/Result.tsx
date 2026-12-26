import type { ReactNode } from 'react';
import { score, toSgf, type GameState } from '@go-sensei/rules';
import { providerFor } from '../ai/providers.ts';
import { go } from '../router.ts';
import { Board } from '../Board.tsx';
import { useTimeText } from '../Clock.tsx';
import { useSettings } from '../settings.tsx';
import type { GameRecord } from '../storage.ts';
import { Page, ScoreTable, StoneIcon, useResultText } from '../ui.tsx';

function downloadSgf(record: GameRecord) {
  const r = record.result;
  const re = !r ? undefined : r.kind === 'no-result' ? 'Void' : r.kind === 'resign' ? `${r.winner}+R` : r.kind === 'time' ? `${r.winner}+T` : r.kind === 'left' ? `${r.winner}+F` : r.winner ? `${r.winner}+${r.margin}` : '0';
  const date = new Date(record.createdAt).toISOString().slice(0, 10);
  const bot = record.ai && { [record.ai.human === 'B' ? 'white' : 'black']: `${record.ai.first ? `${providerFor(record.ai.first).name}, then ` : ''}${providerFor(record.ai.engine).name} (level ${record.ai.level})` };
  const url = URL.createObjectURL(new Blob([toSgf(record.config, record.actions, { result: re, date, ...bot })], { type: 'application/x-go-sgf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `go-sensei-${date}.sgf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function Result({ record, state, children }: { record: GameRecord; state: GameState; children?: ReactNode }) {
  const { t } = useSettings();
  const resultText = useResultText();
  const timeText = useTimeText();
  const { config, result } = record;
  const marks = result?.kind === 'score' ? result.marks : null;
  const count = marks && score(state, marks);

  return (
    <Page back="go" title={t('resultTitle')}>
      <div className="result">
        <h2>{result?.winner && <StoneIcon color={result.winner} />}<span data-testid="result">{resultText(result)}</span></h2>
        <p className="help">{config.size}×{config.size} · {t(config.rules)} · {t('rowKomi')} {config.komi}{config.time && ` · ${timeText(config.time)}`}{record.ai && ` · ${record.ai.engine === 'katago' ? 'KataGo' : t('lightName')} ${t('level')} ${record.ai.level}${record.ai.first ? ` (${t('startedWithKataGo')})` : ''}`}</p>
        {children}
        <div className="result-board">
          <Board size={config.size} board={state.board} coordinates={false} label={t('finalBoard')} owner={count?.owner}
            dead={marks ? new Set(marks.dead) : undefined} seki={marks ? new Set(marks.seki) : undefined} />
        </div>
        {count && <ScoreTable result={count} />}
        <button className="btn primary" onClick={() => go(record.mode)}>{t('newGame')}</button>
        <div className="row">
          <button className="btn" onClick={() => go(`game/${record.id}/replay`)}>{t('watchReplay')}</button>
          <button className="btn" onClick={() => downloadSgf(record)}>{t('exportSgf')}</button>
        </div>
      </div>
    </Page>
  );
}
