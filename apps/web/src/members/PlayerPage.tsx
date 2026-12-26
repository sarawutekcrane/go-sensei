import { useState } from 'react';
import { api, useApi, type Profile } from '../account/api.ts';
import { useMember } from '../account/auth.ts';
import { GAMES } from '../games.ts';
import type { MessageKey } from '../messages.ts';
import { useSettings } from '../settings.tsx';
import { Page, Sheet } from '../ui.tsx';
import { Avatar } from './Avatar.tsx';
import { useFriends } from './Friends.tsx';
import { Stats } from './Stats.tsx';

const REASONS = ['cheating', 'stalling', 'name', 'other'] as const;

/** Another member: name, ratings, statistics they share, and what can be done about them. */
export function PlayerPage({ id }: { id: string }) {
  const { t } = useSettings();
  const member = useMember();
  const { data: p, failed } = useApi<Profile>(member ? `players/${id}` : null);
  const { friends, again } = useFriends(member);
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState<MessageKey | null>(null);
  const state = friends?.find((f) => f.id === id)?.state;
  const change = (method: 'PUT' | 'DELETE', body?: object) => api(method, `friends/${id}`, body).then(again, () => setNote('membersDown'));
  const report = (reason: string) => api('POST', 'reports', { player: id, reason }).then(() => setNote('reported'), () => setNote('membersDown')).then(() => setReporting(false));
  return (
    <Page back="friends" title={p?.name ?? t('friends')}>
      {(failed || !member) && <p className="alert" role="alert">{t(member ? 'membersDown' : 'lounge-sign-in')}</p>}
      {p && friends && (
        <div className="form">
          <div className="who"><Avatar player={p} /><div><strong>{p.name}</strong><small className="help code">{p.id}</small></div></div>
          {p.ratings.map((r) => <p key={r.game}>{t(GAMES.find((g) => g.id === r.game)!.name)}: {t('rating')} <strong>{r.rating}</strong> · {t('gamesPlayed', { n: r.played })}</p>)}
          {p.stats ? <Stats stats={p.stats} cards={p.cards ?? []} /> : <p className="help">{t('statsHidden')}</p>}
          {note && <p role="status" className="good">{t(note)}</p>}
          {state === undefined && <button className="btn primary" onClick={() => change('PUT')}>{t('add')}</button>}
          {state === 'asked' && <p className="help">{t('friend-asked')}</p>}
          {state === 'asking' && <button className="btn primary" onClick={() => change('PUT')}>{t('accept1')}</button>}
          {state === 'friend' && <button className="btn" onClick={() => change('DELETE')}>{t('unfriend')}</button>}
          <button className="btn" onClick={() => (state === 'blocked' ? change('DELETE') : change('PUT', { block: true }))}>{t(state === 'blocked' ? 'unblock' : 'block')}</button>
          <button className="btn quiet" onClick={() => setReporting(true)}>{t('report')}</button>
        </div>
      )}
      {reporting && <Sheet title={t('report')} onClose={() => setReporting(false)}><p className="help">{t('reportHelp')}</p>{REASONS.map((r) => <button key={r} className="btn" onClick={() => report(r)}>{t(`report-${r}`)}</button>)}</Sheet>}
    </Page>
  );
}
