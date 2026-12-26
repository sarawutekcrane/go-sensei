import { useEffect, useState } from 'react';
import type { SeekMode } from '@go-sensei/board';
import { CAN_SIGN_IN, useMember } from '../account/auth.ts';
import { seek, stopSeeking, takeMatch, useLounge } from '../account/lounge.ts';
import { RATED } from '../games.ts';
import type { MessageKey } from '../messages.ts';
import { go } from '../router.ts';
import { OpenRooms } from '../screens/Rooms.tsx';
import { useSettings } from '../settings.tsx';
import { clockText } from '../time-text.ts';
import type { BoardDef } from './def.ts';

/** Meeting players who are not friends yet: the matchmaker and the list of open rooms. */
export function FindGame<S, M>({ def }: { def: BoardDef<S, M> }) {
  const { t } = useSettings();
  const member = useMember();
  const { seeking, refused, matched } = useLounge();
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
      <OpenRooms game={def.id} />
    </>
  );
}
