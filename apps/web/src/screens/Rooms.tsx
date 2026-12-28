import { useState, type ComponentType, type FormEvent, type ReactNode } from 'react';
import type { OpenRoom } from '@go-sensei/board';
import { useApi } from '../account/api.ts';
import { invite } from '../account/lounge.ts';
import { MEMBERS, ONLINE_URL } from '../env.ts';
import { GAMES, type GameId } from '../games.ts';
import { InviteFriends } from '../members/Friends.tsx';
import type { MessageKey } from '../messages.ts';
import { useOnline } from '../pwa.ts';
import { OnlineError, readCode, type Rooms } from '../rooms.ts';
import { go, roomAddress } from '../router.ts';
import { useSettings } from '../settings.tsx';
import { Confirm, Page } from '../ui.tsx';

export const problemText = (e: unknown): MessageKey => `online-${e instanceof OnlineError ? e.problem : 'unreachable'}`;

/** What differs between the games. */
export interface RoomPlace {
  rooms: Pick<Rooms<never, never, never>, 'memberships' | 'forget' | 'join' | 'link'>;
  /** Addresses in the app: the game's home, its rooms, and where a new room is set up. */
  home: string;
  route: string;
  newRoute: string;
  Match: ComponentType<{ code: string; token: string }>;
  /** More ways to find a game, shown above the player's own rooms. */
  more?: ReactNode;
  /** Words that differ for tables with more than two seats. */
  title?: MessageKey;
  about?: MessageKey;
  create?: MessageKey;
}

/** Finding, joining and returning to rooms. The same for every game. */
export function RoomScreens({ code, place }: { code?: string; place: RoomPlace }) {
  const { t } = useSettings();
  if (!ONLINE_URL) return <Page back={place.home} title={t('playFriend')}><p className="help">{t('onlineNotYet')}</p></Page>;
  if (code === undefined) return <Lobby {...place} />;
  const valid = readCode(code);
  return valid ? <RoomDoor key={valid} code={valid} place={place} /> : <Page back={place.route} title={t('playFriend')}><p className="alert" role="alert">{t('online-missing')}</p></Page>;
}

function Lobby({ rooms: { memberships, forget }, home, route, newRoute, more, title = 'playFriend', about = 'onlineAbout', create = 'createRoom' }: RoomPlace) {
  const { t, settings } = useSettings();
  const online = useOnline();
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  const [rooms, setRooms] = useState(memberships);
  const [leaving, setLeaving] = useState<string | null>(null);
  const date = new Intl.DateTimeFormat(settings.lang === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const open = (e: FormEvent) => {
    e.preventDefault();
    const code = readCode(text);
    setBad(!code);
    if (code) go(`${route}/${code}`);
  };
  return (
    <Page back={home} title={t(title)}>
      <div className="form">
        {!online && <p className="alert" role="alert">{t('onlineNeedsNet')}</p>}
        <button className="btn primary big" onClick={() => go(newRoute)}>{t(create)}</button>
        <form className="join" onSubmit={open}>
          <label htmlFor="room-code">{t('haveCode')}</label>
          <div className="row">
            <input id="room-code" value={text} onChange={(e) => setText(e.target.value)} placeholder="ABCDE23456" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} />
            <button className="btn" type="submit">{t('openRoom')}</button>
          </div>
          {bad && <p className="alert" role="alert">{t('badCode')}</p>}
        </form>
        <p className="help">{t(about)}</p>
      </div>
      {more}
      {Object.keys(rooms).length > 0 && <h2 className="list-title">{t('yourRooms')}</h2>}
      <ul className="games">
        {Object.entries(rooms).sort(([, a], [, b]) => b.at - a.at).map(([code, m]) => (
          <li key={code}>
            <button className="game-link" onClick={() => go(`${route}/${code}`)}><strong className="code">{code}</strong><small>{date.format(m.at)}</small></button>
            <button className="btn quiet" onClick={() => setLeaving(code)}>{t('delete')}</button>
          </li>
        ))}
      </ul>
      {leaving && <Confirm text={t('confirmForget')} action={t('delete')} onClose={() => setLeaving(null)}
        onConfirm={() => { forget(leaving); setRooms(memberships()); setLeaving(null); }} />}
    </Page>
  );
}

/** An invitation link takes a seat only after a tap, so link previews and wrong taps do not use it up. */
function RoomDoor({ code, place: { rooms: { memberships, join: joinRoom }, route, Match } }: { code: string; place: RoomPlace }) {
  const { t } = useSettings();
  const [member, setMember] = useState(() => memberships()[code]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  if (member?.joined) return <Match code={code} token={member.token} />;
  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      await joinRoom(code);
      setMember(memberships()[code]);
    } catch (e) {
      setError(problemText(e));
    }
    setBusy(false);
  };
  return (
    <Page back={route} title={t('playFriend')}>
      <div className="form">
        <p>{t('invited')} <strong className="code">{code}</strong></p>
        {error && <p className="alert" role="alert">{t(error)}</p>}
        <button className="btn primary big" disabled={busy} onClick={join}>{t(busy ? 'connecting' : 'joinRoom')}</button>
      </div>
    </Page>
  );
}

/** The code and link of a room, to send to other people. */
export function InviteLink({ game, code, link }: { game: GameId; code: string; link: string }) {
  const { t } = useSettings();
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (what: string) => navigator.clipboard.writeText(what).then(() => setCopied(what), () => undefined);
  // The link looks the same for every game, so the words beside it say which one it is.
  const text = t('inviteText', { g: t(GAMES.find((g) => g.id === game)!.name) });
  const whole = `${text}\n${link}`;
  return (
    <>
      <p className="code big-code" data-testid="room-code">{code}</p>
      {'share' in navigator
        ? <button className="btn primary big" onClick={() => navigator.share({ title: 'EinsUn Game Center', text, url: link }).catch(() => undefined)}>{t('shareLink')}</button>
        : <button className="btn primary big" onClick={() => copy(whole)}>{t(copied === whole ? 'copied' : 'copyInvite')}</button>}
      <button className="btn" onClick={() => copy(link)}>{t(copied === link ? 'copied' : 'copyLink')}</button>
      <p className="link">{link}</p>
    </>
  );
}

/** Shown to the player who made the room until the other one arrives. */
export function WaitingRoom({ game, code, online, link, route, details }: { game: GameId; code: string; online: boolean; link: string; route: string; details: string }) {
  const { t } = useSettings();
  return (
    <Page back={route} title={t('waitingTitle')}>
      <div className="form">
        <p role="status">{t(online ? 'waitingFriend' : 'reconnecting')}</p>
        <InviteLink game={game} code={code} link={link} />
        <p className="help">{details}</p>
        {MEMBERS && <InviteFriends onInvite={(friend) => invite(friend, game, code)} />}
        <p className="help">{t('inviteHelp')}</p>
      </div>
    </Page>
  );
}

/** The room has expired, or this device lost its place in it. */
export function RoomGone({ onRemove, route, text = 'online-missing' }: { onRemove: () => void; route: string; text?: MessageKey }) {
  const { t } = useSettings();
  return (
    <Page back={route} title={t('playFriend')}>
      <div className="form">
        <p className="alert" role="alert">{t(text)}</p>
        <button className="btn" onClick={() => { onRemove(); go(route); }}>{t('removeRoom')}</button>
      </div>
    </Page>
  );
}

/** Rooms whose players wait for anyone to join. */
export function OpenRooms({ game }: { game: GameId }) {
  const { t } = useSettings();
  const { data, again } = useApi<{ rooms: OpenRoom[]; low?: boolean }>(`lounge/${game}`);
  const rooms = data?.rooms ?? [];
  const time = (s: number | null) => (s === null ? t('noTimeLimit') : s < 120 ? t('seconds', { n: s }) : t('minutes', { n: Math.round(s / 60) }));
  return (
    <section>
      <h2 className="list-title">{t('openRooms')} <button className="btn quiet" onClick={again}>{t('refresh')}</button></h2>
      {data?.low && <p className="notice">{t('roomsLow')}</p>}
      {rooms.length === 0 && <p className="help">{t('noOpenRooms')}</p>}
      <ul className="games">{rooms.map((r) => (
        <li key={r.code}><button className="game-link" onClick={() => go(roomAddress(game, r.code))}><strong>{r.host ?? t('guest')}</strong><small>{r.size && `${r.size}×${r.size} · `}{time(r.settings.time)}</small></button></li>
      ))}</ul>
    </section>
  );
}
