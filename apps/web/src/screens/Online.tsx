import { useState, type FormEvent } from 'react';
import { go } from '../router.ts';
import { ONLINE_URL } from '../env.ts';
import type { MessageKey } from '../messages.ts';
import { OnlineError, forget, joinRoom, memberships, readCode } from '../online.ts';
import { useOnline } from '../pwa.ts';
import { useSettings } from '../settings.tsx';
import { Confirm, Page } from '../ui.tsx';
import { OnlineMatch } from './OnlineMatch.tsx';

export const problemText = (e: unknown): MessageKey => `online-${e instanceof OnlineError ? e.problem : 'unreachable'}`;

export function Online({ code }: { code?: string }) {
  const { t } = useSettings();
  if (!ONLINE_URL) return <Page back="go" title={t('playFriend')}><p className="help">{t('onlineNotYet')}</p></Page>;
  if (code === undefined) return <Lobby />;
  const valid = readCode(code);
  return valid ? <RoomDoor key={valid} code={valid} /> : <Page back="online" title={t('playFriend')}><p className="alert" role="alert">{t('online-missing')}</p></Page>;
}

function Lobby() {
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
    if (code) go(`online/${code}`);
  };
  return (
    <Page back="go" title={t('playFriend')}>
      <div className="form">
        {!online && <p className="alert" role="alert">{t('onlineNeedsNet')}</p>}
        <button className="btn primary big" onClick={() => go('online-new')}>{t('createRoom')}</button>
        <form className="join" onSubmit={open}>
          <label htmlFor="room-code">{t('haveCode')}</label>
          <div className="row">
            <input id="room-code" value={text} onChange={(e) => setText(e.target.value)} placeholder="ABCDE23456" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} />
            <button className="btn" type="submit">{t('openRoom')}</button>
          </div>
          {bad && <p className="alert" role="alert">{t('badCode')}</p>}
        </form>
        <p className="help">{t('onlineAbout')}</p>
      </div>
      {Object.keys(rooms).length > 0 && <h2 className="list-title">{t('yourRooms')}</h2>}
      <ul className="games">
        {Object.entries(rooms).sort(([, a], [, b]) => b.at - a.at).map(([code, m]) => (
          <li key={code}>
            <button className="game-link" onClick={() => go(`online/${code}`)}><strong className="code">{code}</strong><small>{date.format(m.at)}</small></button>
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
function RoomDoor({ code }: { code: string }) {
  const { t } = useSettings();
  const [member, setMember] = useState(() => memberships()[code]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  if (member?.joined) return <OnlineMatch code={code} token={member.token} />;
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
    <Page back="online" title={t('playFriend')}>
      <div className="form">
        <p>{t('invited')} <strong className="code">{code}</strong></p>
        {error && <p className="alert" role="alert">{t(error)}</p>}
        <button className="btn primary big" disabled={busy} onClick={join}>{t(busy ? 'connecting' : 'joinRoom')}</button>
      </div>
    </Page>
  );
}
