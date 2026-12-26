import { useState } from 'react';
import { useApi, type Player } from '../account/api.ts';
import { useMember } from '../account/auth.ts';
import { RATED, type GameId } from '../games.ts';
import { go } from '../router.ts';
import { useSettings } from '../settings.tsx';
import { Choice, Page } from '../ui.tsx';
import { GAMES } from '../games.ts';
import { Avatar } from './Avatar.tsx';

export function Leaderboard({ game = RATED[0]! }: { game?: GameId }) {
  const { t } = useSettings();
  const member = useMember();
  const [monthly, setMonthly] = useState<'all' | 'month'>('all');
  const { data, failed, again } = useApi<{ players: (Player & { rating: number; played: number })[] }>(`leaderboard/${game}${monthly === 'month' ? '?month' : ''}`);
  return (
    <Page title={t('leaderboard')}>
      <div className="form">
        {RATED.length > 1 && <Choice label={t('statGame')} value={game} onChange={(g) => go(`ranking/${g}`)} options={RATED.map((g) => ({ value: g, text: t(GAMES.find((x) => x.id === g)!.name) }))} />}
        <Choice label={t('leaderboard')} value={monthly} onChange={setMonthly} options={[{ value: 'all', text: t('allTime') }, { value: 'month', text: t('thisMonth') }]} />
        {monthly === 'month' && <p className="help">{t('monthHelp')}</p>}
        {failed && !data && <><p className="alert" role="alert">{t('membersDown')}</p><button className="btn" onClick={again}>{t('retry')}</button></>}
        {data?.players.length === 0 && <p className="help">{t('noRanked')}</p>}
        <ol className="people ranking">
          {data?.players.map((p, i) => (
            <li key={p.id}><button className="person" disabled={!member} onClick={() => go(`player/${p.id}`)}><b>{i + 1}</b><Avatar player={p} /><span><strong>{p.name}</strong><small className="help">{t('gamesPlayed', { n: p.played })}</small></span></button><strong>{p.rating}</strong></li>
          ))}
        </ol>
      </div>
    </Page>
  );
}
