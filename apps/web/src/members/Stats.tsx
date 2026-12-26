import type { CardTally, Tally } from '../account/api.ts';
import { GAMES } from '../games.ts';
import { useSettings } from '../settings.tsx';

type Row = Omit<Tally, 'kind'> & { kind: Tally['kind'] | CardTally['kind']; gain?: number };

/** Totals by game and kind of opponent. Games against the AI stay apart from games against people. */
export function Stats({ stats, cards = [] }: { stats: readonly Tally[]; cards?: readonly CardTally[] }) {
  const { t } = useSettings();
  if (stats.length + cards.length === 0) return <p className="help">{t('noStats')}</p>;
  const order = (s: Row) => GAMES.findIndex((g) => g.id === s.game) * 10 + ['ranked', 'casual', 'mixed', 'ai'].indexOf(s.kind);
  const hands: Row[] = cards.map((c) => ({ ...c, losses: c.hands - c.wins - c.draws }));
  const gainText = ({ game, gain = 0 }: Row, all: number) => t(game === 'poker' ? 'gainPoker' : 'gainDummy', { n: `${gain > 0 ? '+' : ''}${((gain / Math.max(1, all)) * (game === 'poker' ? 100 : 1)).toFixed(1)}` });
  return (
    <>
    <table className="stats">
      <thead><tr><th>{t('statGame')}</th><th>{t('statWins')}</th><th>{t('statLosses')}</th><th>{t('statDraws')}</th><th>{t('statRate')}</th></tr></thead>
      <tbody>
        {[...stats, ...hands].sort((a, b) => order(a) - order(b)).map((s) => {
          const all = s.wins + s.losses + s.draws;
          return <tr key={`${s.game}/${s.kind}`}><th>{t(GAMES.find((g) => g.id === s.game)!.name)}<small>{t(`kind-${s.kind}`)}{(s as Row).gain !== undefined && ` · ${gainText(s as Row, all)}`}</small></th><td>{s.wins}</td><td>{s.losses}</td><td>{s.draws}</td><td>{all ? Math.round((s.wins / all) * 100) : 0}%</td></tr>;
        })}
      </tbody>
    </table>
    {cards.length > 0 && <p className="help">{t('cardStatsHelp')}</p>}
    </>
  );
}
