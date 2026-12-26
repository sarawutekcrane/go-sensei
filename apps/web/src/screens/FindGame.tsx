import { useEffect, useState } from 'react';
import type { SeekMode } from '@go-sensei/board';
import { CAN_SIGN_IN, useMember } from '../account/auth.ts';
import { seek, stopSeeking, takeMatch, useLounge } from '../account/lounge.ts';
import { RATED, type GameId } from '../games.ts';
import type { MessageKey } from '../messages.ts';
import { go, roomAddress } from '../router.ts';
import { OpenRooms } from './Rooms.tsx';
import { useSettings } from '../settings.tsx';
import { clockText } from '../time-text.ts';

/** Meeting players who are not friends yet: the matchmaker and the list of open rooms. */
export function FindGame({ game, take, table = false }: { game: GameId; /** Keeps the seat the matchmaker gave. */ take: (code: string, token: string) => void; /** A table for several people, with statistics in place of a rating. */ table?: boolean }) {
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
    if (matched?.game !== game) return;
    take(matched.code, matched.token);
    takeMatch();
    go(roomAddress(game, matched.code));
  }, [matched]);
  useEffect(() => stopSeeking, []); // Leaving this page ends the search.

  if (seeking?.game === game) {
    const waited = Math.max(0, now - seeking.since);
    return (
      <div className="notice" role="status">
        <p><strong>{t(table ? 'seekingTable' : 'seekingNow', { t: clockText(waited) })}</strong></p>
        {seeking.unknown && <p className="help">{t('seekNoStats')}</p>}
        {waited > 45_000 && <p className="help">{t('seekLong')}</p>}
        <button className="btn" onClick={stopSeeking}>{t('stopSeeking')}</button>
      </div>
    );
  }
  const option = (mode: SeekMode, label: MessageKey, sub: MessageKey) => <button className="btn wide" onClick={() => seek(game, mode)}>{t(label)}<small>{t(sub)}</small></button>;
  return (
    <>
      <section className="form">
        <h2 className="list-title">{t(table ? 'findTable' : 'findGame')}</h2>
        {option('random', table ? 'seekAnyTable' : 'seekRandom', table ? 'seekAnyTableSub' : 'seekRandomSub')}
        {member && option('skill', 'seekSkill', table ? 'seekSkillTableSub' : 'seekSkillSub')}
        {member && RATED.includes(game) && option('ranked', 'seekRanked', 'seekRankedSub')}
        {!member && CAN_SIGN_IN && <p className="help">{t(table ? 'skillMembers' : 'rankedMembers')} <button className="btn quiet" onClick={() => go('account')}>{t('signInTitle')}</button></p>}
        <p className="help">{t(table ? 'tableTerms' : game === 'go' ? 'goTerms' : 'matchedTerms')}</p>
        {refused && <p className="alert" role="alert">{t(`lounge-${refused}`)}</p>}
      </section>
      <OpenRooms game={game} />
    </>
  );
}
