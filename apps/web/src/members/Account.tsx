import { useEffect, useState } from 'react';
import { forgetAiTotals, sendAiTotals, aiTotals } from '../account/ai-stats.ts';
import { api, useApi, type Match, type Me, type Sitting, type Tally } from '../account/api.ts';
import { CAN_SIGN_IN, deleteSignIn, signOut, useSession } from '../account/auth.ts';
import { GAMES, type GameId } from '../games.ts';
import type { MessageKey } from '../messages.ts';
import { go } from '../router.ts';
import { useSettings } from '../settings.tsx';
import { Confirm, Page } from '../ui.tsx';
import { Avatar, COLOURS } from './Avatar.tsx';
import { ConfirmEmail, SignIn, authText } from './SignIn.tsx';
import { Stats } from './Stats.tsx';

export function Account() {
  const { t } = useSettings();
  const session = useSession();
  return (
    <Page title={t(session ? 'account' : 'signInTitle')}>
      {!CAN_SIGN_IN ? null : !session ? <SignIn /> : !session.verified ? <ConfirmEmail /> : <Profile email={session.email} />}
      {!session && <DeviceStats />}
    </Page>
  );
}

function DeviceStats() {
  const { t } = useSettings();
  const stats: Tally[] = Object.entries(aiTotals()).map(([game, x]) => ({ game: game as GameId, kind: 'ai', ...x }));
  return <section><h2 className="list-title">{t('aiStatsHere')}</h2><Stats stats={stats} /></section>;
}

function Profile({ email }: { email: string }) {
  const { t, settings } = useSettings();
  const { data: me, failed, again } = useApi<Me>('me');
  const { data: history } = useApi<{ matches: Match[]; sittings: Sitting[] }>('me/matches');
  const [draft, setDraft] = useState<{ name: string; avatar: string; open: boolean } | null>(null);
  const [note, setNote] = useState<{ text: MessageKey; bad: boolean } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => void sendAiTotals(true).then(again), [again]);
  if (!me) return failed ? <div className="form"><p className="alert" role="alert">{t('membersDown')}</p><button className="btn" onClick={again}>{t('retry')}</button><button className="btn quiet" onClick={signOut}>{t('signOut')}</button></div> : <p className="help" role="status">{t('connecting')}</p>;

  const form = draft ?? { name: me.name, avatar: me.avatar, open: me.open };
  const edit = (c: Partial<typeof form>) => { setDraft({ ...form, ...c }); setNote(null); };
  const save = () => api('PUT', 'me', form).then(() => { setNote({ text: 'saved', bad: false }); setDraft(null); again(); }, () => setNote({ text: 'membersDown', bad: true }));
  const remove = async () => {
    setDeleting(false);
    try {
      await api('DELETE', 'me');
      await deleteSignIn();
      forgetAiTotals();
    } catch (e) {
      setNote({ text: authText(e), bad: true });
    }
  };
  const date = new Intl.DateTimeFormat(settings.lang === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const nameOf = (id: GameId) => t(GAMES.find((g) => g.id === id)!.name);
  return (
    <div className="form">
      <div className="who"><Avatar player={{ ...me, name: form.name || me.name }} /><div><strong>{me.name}</strong><small className="help">{email}</small></div></div>
      <div className="field"><span>{t('myCode')}<br /><strong className="code" data-testid="member-code">{me.id}</strong></span>
        <button className="btn" onClick={() => navigator.clipboard.writeText(me.id).then(() => setCopied(true), () => undefined)}>{t(copied ? 'copied' : 'copyCode')}</button></div>
      <label className="stack"><span>{t('displayName')}</span><input value={form.name} maxLength={40} onChange={(e) => edit({ name: e.target.value })} /><small className="help">{t('nameHelp')}</small></label>
      <fieldset className="avatars"><legend>{t('avatar')}</legend>
        {[...(me.hasPhoto ? ['photo'] : []), ...COLOURS, ...GAMES.map((g) => g.id)].map((a) => (
          <label key={a} className={form.avatar === a ? 'selected' : ''}><input type="radio" name="avatar" checked={form.avatar === a} onChange={() => edit({ avatar: a })} aria-label={a === 'photo' ? t('googlePhoto') : a} />
            <Avatar player={{ name: form.name || me.name, avatar: a, photo: a === 'photo' ? me.photo : null }} /></label>
        ))}
      </fieldset>
      <label className="toggle"><span>{t('openStats')}</span><input type="checkbox" role="switch" checked={form.open} onChange={(e) => edit({ open: e.target.checked })} /></label>
      <p className="help">{t('openStatsHelp')}</p>
      {note && <p className={note.bad ? 'alert' : 'good'} role="status">{t(note.text)}</p>}
      <button className="btn primary" disabled={!draft || [...form.name.trim()].length < 2 || [...form.name.trim()].length > 20} onClick={save}>{t('save')}</button>
      <section>
        <h2 className="list-title">{t('stats')}</h2>
        {me.ratings.map((r) => <p key={r.game}>{nameOf(r.game)}: {t('rating')} <strong>{r.rating}</strong></p>)}
        <Stats stats={me.stats ?? []} cards={me.cards ?? []} />
      </section>
      {history && history.matches.length + history.sittings.length > 0 && (
        <section>
          <h2 className="list-title">{t('recentMatches')}</h2>
          <ul className="games">{history.matches.map((m) => (
            <li key={m.id} className="offline-game"><span><strong>{t(m.won === null ? 'draw' : m.won ? 'won' : 'lost')} · {m.rival ?? t('guest')}{m.change !== null && ` (${m.change > 0 ? '+' : ''}${m.change})`}</strong><small>{nameOf(m.game)} · {t(`kind-${m.kind}`)} · {date.format(m.ended)}</small></span></li>
          ))}
          {history.sittings.map((s) => (
            <li key={s.id} className="offline-game"><span><strong>{t('handsWon', { n: s.hands, w: s.wins })}</strong><small>{nameOf(s.game)} · {t(`kind-${s.kind}`)} · {date.format(s.ended)}</small></span></li>
          ))}</ul>
          <p className="help">{t('matchesKept')}</p>
        </section>
      )}
      {me.owner && <button className="btn" onClick={() => go('admin')}>{t('admin')}</button>}
      <button className="btn" onClick={() => { signOut(); forgetAiTotals(); }}>{t('signOut')}</button>
      <button className="btn quiet" onClick={() => setDeleting(true)}>{t('deleteAccount')}</button>
      {deleting && <Confirm text={t('confirmDeleteAccount')} action={t('deleteAccount')} onClose={() => setDeleting(false)} onConfirm={remove} />}
    </div>
  );
}
