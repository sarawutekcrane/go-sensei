import { useState, type FormEvent } from 'react';
import { AuthError, CAN_USE_GOOGLE, checkConfirmed, resetPassword, sendConfirmation, signIn, signOut, signUp, startGoogle, takeGoogleFailure, useSession } from '../account/auth.ts';
import type { MessageKey } from '../messages.ts';
import { useSettings } from '../settings.tsx';

export const authText = (e: unknown): MessageKey => `auth-${e instanceof AuthError ? e.problem : 'unreachable'}`;

export function SignIn() {
  const { t } = useSettings();
  const [fresh, setFresh] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: MessageKey; bad: boolean } | null>(() => (takeGoogleFailure() ? { text: 'auth-google', bad: true } : null));
  const run = async (action: () => Promise<unknown>, done?: MessageKey) => {
    setBusy(true);
    setNote(null);
    try {
      await action();
      if (done) setNote({ text: done, bad: false });
    } catch (e) {
      setNote({ text: authText(e), bad: true });
    }
    setBusy(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => (fresh ? signUp : signIn)(email.trim(), password));
  };
  return (
    <div className="form">
      <p className="help">{t('whySignIn')}</p>
      {CAN_USE_GOOGLE && <button className="btn big" onClick={startGoogle}>{t('withGoogle')}</button>}
      <form className="form" onSubmit={submit}>
        <label className="stack"><span>{t('email')}</span><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="stack"><span>{t('password')}</span><input type="password" autoComplete={fresh ? 'new-password' : 'current-password'} minLength={fresh ? 6 : undefined} required value={password} onChange={(e) => setPassword(e.target.value)} />
          {fresh && <small className="help">{t('passwordHint')}</small>}</label>
        {note && <p className={note.bad ? 'alert' : 'good'} role={note.bad ? 'alert' : 'status'}>{t(note.text)}</p>}
        <button className="btn primary big" type="submit" disabled={busy}>{t(busy ? 'connecting' : fresh ? 'signUpTitle' : 'signInTitle')}</button>
      </form>
      <button className="btn quiet" onClick={() => { setFresh(!fresh); setNote(null); }}>{t(fresh ? 'haveAccount' : 'noAccount')}</button>
      {!fresh && <button className="btn quiet" disabled={busy} onClick={() => (email.trim() ? void run(() => resetPassword(email.trim()), 'resetSent') : setNote({ text: 'resetFirst', bad: true }))}>{t('forgot')}</button>}
    </div>
  );
}

/** Between signing up and opening the link in the email. */
export function ConfirmEmail() {
  const { t } = useSettings();
  const session = useSession()!;
  const [note, setNote] = useState<{ text: MessageKey; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<{ text: MessageKey; bad: boolean } | null>) => {
    setBusy(true);
    setNote(await action().catch((e: unknown) => ({ text: authText(e), bad: true })));
    setBusy(false);
  };
  return (
    <div className="form">
      <h2>{t('confirmMailTitle')}</h2>
      <p>{t('confirmMailHelp', { e: session.email })}</p>
      {note && <p className={note.bad ? 'alert' : 'good'} role="status">{t(note.text)}</p>}
      <button className="btn primary big" disabled={busy} onClick={() => run(async () => ((await checkConfirmed()) ? null : { text: 'notConfirmed', bad: true }))}>{t('confirmedNow')}</button>
      <button className="btn" disabled={busy} onClick={() => run(async () => { await sendConfirmation(); return { text: 'sent', bad: false }; })}>{t('sendAgain')}</button>
      <button className="btn quiet" onClick={signOut}>{t('signOut')}</button>
    </div>
  );
}
