import { useEffect, useState } from 'react';
import type { OpenRoom, SeekMode } from '@go-sensei/board';
import { useApi } from '../account/api.ts';
import { CAN_SIGN_IN, useMember } from '../account/auth.ts';
import { seek, stopSeeking, takeMatch, useLounge } from '../account/lounge.ts';
import { RATED } from '../games.ts';
import type { MessageKey } from '../messages.ts';
import { go } from '../router.ts';
import { useSettings } from '../settings.tsx';
import { clockText } from '../time-text.ts';
import type { BoardDef } from './def.ts';

/** Meeting players who are not friends yet: the matchmaker and the list of open rooms. */
export function FindGame<S, M>({ def }: { def: BoardDef<S, M> }) {
  const { t } = useSettings();
  const member = useMember();
  const { seeking, refused, matched } = useLounge();
  const { data, again } = useApi<{ rooms: OpenRoom[] }>(`lounge/${def.id}`);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!seeking) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [seeking]);
  useEffect(() => {
    if (matched?.game !== def.id) return;
    def.rooms.take(matched.code, matched.token);
    takeMatch();
    go(`${def.id}/online/${matched.code}`);
  }, [matched]);
  useEffect(() => stopSeeking, []); // Leaving this page ends the search.

  if (seeking) {
    const waited = Math.max(0, now - seeking.since);
    return (
      <div className="notice" role="status">
        <p><strong>{t('seekingNow', { t: clockText(waited) })}</strong></p>
        {waited > 45_000 && <p className="help">{t('seekLong')}</p>}
        <button className="btn" onClick={stopSeeking}>{t('stopSeeking')}</button>
      </div>
    );
  }
  const option = (mode: SeekMode, label: MessageKey, sub: MessageKey) => <button className="btn wide" onClick={() => seek(def.id, mode)}>{t(label)}<small>{t(sub)}</small></button>;
  const rooms = data?.rooms ?? [];
  return (
    <>
      <section className="form">
        <h2 className="list-title">{t('findGame')}</h2>
        {option('random', 'seekRandom', 'seekRandomSub')}
        {member && option('skill', 'seekSkill', 'seekSkillSub')}
        {member && RATED.includes(def.id) && option('ranked', 'seekRanked', 'seekRankedSub')}
        {!member && CAN_SIGN_IN && <p className="help">{t('rankedMembers')} <button className="btn quiet" onClick={() => go('account')}>{t('signInTitle')}</button></p>}
        <p className="help">{t('matchedTerms')}</p>
        {refused && <p className="alert" role="alert">{t(`lounge-${refused}`)}</p>}
      </section>
      <section>
        <h2 className="list-title">{t('openRooms')} <button className="btn quiet" onClick={again}>{t('refresh')}</button></h2>
        {rooms.length === 0 && <p className="help">{t('noOpenRooms')}</p>}
        <ul className="games">{rooms.map((r) => (
          <li key={r.code}><button className="game-link" onClick={() => go(`${def.id}/online/${r.code}`)}><strong>{r.host ?? t('guest')}</strong><small>{r.settings.time ? t('minutes', { n: Math.round(r.settings.time / 60) }) : t('noTimeLimit')}</small></button></li>
        ))}</ul>
      </section>
    </>
  );
}
