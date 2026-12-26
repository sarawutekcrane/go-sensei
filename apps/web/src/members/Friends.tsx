import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, api, useApi, type Friend } from '../account/api.ts';
import { useMember } from '../account/auth.ts';
import { useLounge } from '../account/lounge.ts';
import type { MessageKey } from '../messages.ts';
import { readCode } from '../rooms.ts';
import { go } from '../router.ts';
import { useSettings } from '../settings.tsx';
import { Page } from '../ui.tsx';
import { Avatar } from './Avatar.tsx';

const ORDER: Record<Friend['state'], number> = { asking: 0, friend: 1, asked: 3, blocked: 4 };

/** The member's friends, read again whenever the server says that they changed. */
export function useFriends(on: boolean) {
  const { online, friendsVersion } = useLounge();
  const { data, failed, again } = useApi<{ friends: Friend[] }>(on ? 'friends' : null);
  useEffect(() => { if (friendsVersion > 0) again(); }, [friendsVersion]);
  return { friends: data?.friends ?? null, online, failed, again };
}

export function Friends() {
  const { t } = useSettings();
  const member = useMember();
  const { friends, online, failed, again } = useFriends(member);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<MessageKey | null>(null);
  if (!member) return <Page title={t('friends')}><div className="form"><p>{t('whySignIn')}</p><button className="btn primary" onClick={() => go('account')}>{t('signInTitle')}</button></div></Page>;
  const change = (method: 'PUT' | 'DELETE', id: string, body?: object) => api(method, `friends/${id}`, body).then(() => { setProblem(null); setCode(''); again(); }, (e: unknown) => {
    const status = e instanceof ApiError ? e.status : 0;
    setProblem(status === 404 ? 'friendMissing' : status === 409 ? 'friendsFull' : 'membersDown');
  });
  const add = (e: FormEvent) => {
    e.preventDefault();
    const id = readCode(code);
    if (id) void change('PUT', id);
    else setProblem('friendMissing');
  };
  const button = (label: MessageKey, run: () => void, primary = false) => <button className={`btn ${primary ? 'primary' : 'quiet'}`} onClick={run}>{t(label)}</button>;
  const rank = (f: Friend) => ORDER[f.state] + (f.state === 'friend' && !online.has(f.id) ? 1 : 0);
  return (
    <Page title={t('friends')}>
      <form className="join form" onSubmit={add}>
        <label htmlFor="friend-code">{t('addFriend')}</label>
        <div className="row"><input id="friend-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCDE23456" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} /><button className="btn" type="submit">{t('add')}</button></div>
        {problem && <p className="alert" role="alert">{t(problem)}</p>}
      </form>
      {failed && !friends && <p className="alert" role="alert">{t('membersDown')}</p>}
      {friends?.length === 0 && <p className="help section">{t('noFriends')}</p>}
      <ul className="people section">
        {[...(friends ?? [])].sort((a, b) => rank(a) - rank(b)).map((f) => (
          <li key={f.id}>
            <button className="person" onClick={() => go(`player/${f.id}`)}><Avatar player={f} /><span><strong>{f.name}</strong><small className={online.has(f.id) ? 'good' : 'help'}>{t(f.state !== 'friend' ? `friend-${f.state}` : online.has(f.id) ? 'onlineNow' : 'offlineFriend')}</small></span></button>
            {f.state === 'asking' && <>{button('accept1', () => change('PUT', f.id), true)}{button('decline', () => change('DELETE', f.id))}</>}
            {f.state === 'asked' && button('cancel', () => change('DELETE', f.id))}
            {f.state === 'blocked' && button('unblock', () => change('DELETE', f.id))}
          </li>
        ))}
      </ul>
    </Page>
  );
}

/** Friends who are online, each with a button that sends them this room. */
export function InviteFriends({ onInvite }: { onInvite: (friend: string) => void }) {
  const { t } = useSettings();
  const member = useMember();
  const { friends, online } = useFriends(member);
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const { refused } = useLounge();
  const here = (friends ?? []).filter((f) => f.state === 'friend' && online.has(f.id));
  if (here.length === 0) return null;
  return (
    <section>
      <h2 className="list-title">{t('inviteFriend')}</h2>
      <ul className="people">{here.map((f) => (
        <li key={f.id}><span className="person"><Avatar player={f} /><strong>{f.name}</strong></span>
          <button className="btn" disabled={asked.has(f.id)} onClick={() => { onInvite(f.id); setAsked(new Set([...asked, f.id])); }}>{t(asked.has(f.id) ? 'sent' : 'invite')}</button></li>
      ))}</ul>
      {refused && <p className="alert" role="alert">{t(`lounge-${refused}`)}</p>}
    </section>
  );
}
