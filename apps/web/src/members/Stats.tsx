import type { Tally } from '../account/api.ts';
import { GAMES } from '../games.ts';
import { useSettings } from '../settings.tsx';

/** Totals by game and kind of opponent. Games against the AI stay apart from games against people. */
export function Stats({ stats }: { stats: readonly Tally[] }) {
  const { t } = useSettings();
  if (stats.length === 0) return <p className="help">{t('noStats')}</p>;
  const order = (s: Tally) => GAMES.findIndex((g) => g.id === s.game) * 10 + ['ranked', 'casual', 'ai'].indexOf(s.kind);
  return (
    <table className="stats">
      <thead><tr><th>{t('statGame')}</th><th>{t('statWins')}</th><th>{t('statLosses')}</th><th>{t('statDraws')}</th><th>{t('statRate')}</th></tr></thead>
      <tbody>
        {[...stats].sort((a, b) => order(a) - order(b)).map((s) => {
          const all = s.wins + s.losses + s.draws;
          return <tr key={`${s.game}/${s.kind}`}><th>{t(GAMES.find((g) => g.id === s.game)!.name)}<small>{t(`kind-${s.kind}`)}</small></th><td>{s.wins}</td><td>{s.losses}</td><td>{s.draws}</td><td>{all ? Math.round((s.wins / all) * 100) : 0}%</td></tr>;
        })}
      </tbody>
    </table>
  );
}
