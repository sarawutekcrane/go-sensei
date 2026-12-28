import { useSyncExternalStore } from 'react';
import { MEMBERS } from '../env.ts';

/**
 * Sign-in through Firebase Authentication's web address, without its library. Passwords go only to Google.
 * The device keeps a refresh token, which gives a new one-hour token when needed.
 */
const KEY: string = import.meta.env.VITE_FIREBASE_KEY ?? '';
const GOOGLE_CLIENT: string = import.meta.env.VITE_GOOGLE_CLIENT ?? '';
/** Only tests set this, to use their own stand-in. */
const TEST: string = import.meta.env.VITE_AUTH_TEST ?? '';
const ACCOUNTS = `${TEST || 'https://identitytoolkit.googleapis.com'}/v1/accounts`;
const TOKENS = `${TEST || 'https://securetoken.googleapis.com'}/v1/token`;
const GOOGLE = TEST ? `${TEST}/google` : 'https://accounts.google.com/o/oauth2/v2/auth';

export const CAN_SIGN_IN = MEMBERS && KEY !== '';
export const CAN_USE_GOOGLE = CAN_SIGN_IN && GOOGLE_CLIENT !== '';

const STORE = 'einsun-account';
const TRIP = 'einsun-google';

export interface Session { refresh: string; email: string; /** False until the address is confirmed. */ verified: boolean }

export type AuthProblem = 'unreachable' | 'taken' | 'weak' | 'wrong' | 'email' | 'often' | 'google' | 'again';
export class AuthError extends Error {
  readonly problem: AuthProblem;
  constructor(problem: AuthProblem) {
    super(problem);
    this.problem = problem;
  }
}
const PROBLEMS: Record<string, AuthProblem> = {
  EMAIL_EXISTS: 'taken', WEAK_PASSWORD: 'weak', INVALID_LOGIN_CREDENTIALS: 'wrong', INVALID_PASSWORD: 'wrong', EMAIL_NOT_FOUND: 'wrong', USER_DISABLED: 'wrong',
  INVALID_EMAIL: 'email', MISSING_EMAIL: 'email', TOO_MANY_ATTEMPTS_TRY_LATER: 'often', QUOTA_EXCEEDED: 'often', RESET_PASSWORD_EXCEED_LIMIT: 'often',
  INVALID_IDP_RESPONSE: 'google', CREDENTIAL_TOO_OLD_LOGIN_AGAIN: 'again',
  TOKEN_EXPIRED: 'again', USER_NOT_FOUND: 'again', INVALID_REFRESH_TOKEN: 'again', INVALID_ID_TOKEN: 'again',
};

function load(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? 'null') as Session | null;
  } catch {
    return null;
  }
}
let session = CAN_SIGN_IN ? load() : null;
let current: { token: string; until: number } | null = null;
const listeners = new Set<() => void>();

function keep(next: Session | null) {
  session = next;
  if (!next) current = null;
  try {
    if (next) localStorage.setItem(STORE, JSON.stringify(next));
    else localStorage.removeItem(STORE);
  } catch { /* Private mode: signed in for this visit only. */ }
  listeners.forEach((l) => l());
}
// Signing in or out in another tab counts here too.
if (CAN_SIGN_IN) window.addEventListener('storage', (e) => {
  if (e.key !== STORE) return;
  session = load();
  current = null;
  listeners.forEach((l) => l());
});

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useSession = () => useSyncExternalStore(subscribe, () => session);
/** Signed in with a confirmed address, which is what the server asks for. */
export const useMember = () => !!useSession()?.verified;

async function post(url: string, body: BodyInit, type: string): Promise<Record<string, string>> {
  let r: Response;
  try {
    r = await fetch(`${url}?key=${KEY}`, { method: 'POST', headers: { 'Content-Type': type }, body, signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new AuthError('unreachable');
  }
  const answer = await r.json().catch(() => ({}));
  if (r.ok) return answer;
  throw new AuthError(PROBLEMS[String(answer.error?.message ?? '').split(' ')[0]!] ?? 'unreachable');
}
const ask = (method: string, body: object) => post(`${ACCOUNTS}:${method}`, JSON.stringify(body), 'application/json');

const claims = (token: string) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))) as Record<string, unknown>;

function accept(idToken: string, refresh: string, seconds: string) {
  // Renewed five minutes early, so a token never runs out on its way.
  current = { token: idToken, until: Date.now() + (Number(seconds) - 300) * 1000 };
  const { email, email_verified: verified } = claims(idToken);
  keep({ refresh, email: String(email ?? ''), verified: verified === true });
}

/** A valid token for our server, or null when not signed in. */
let renewal: Promise<string | null> | null = null;
export async function memberToken(fresh = false): Promise<string | null> {
  if (!session || (!session.verified && !fresh)) return null;
  if (!fresh && current && Date.now() < current.until) return current.token;
  renewal ??= post(TOKENS, new URLSearchParams({ grant_type: 'refresh_token', refresh_token: session.refresh }), 'application/x-www-form-urlencoded')
    .then((a) => {
      accept(a.id_token!, a.refresh_token!, a.expires_in!);
      return a.id_token!;
    }, (e: unknown) => {
      if (e instanceof AuthError && e.problem === 'again') keep(null); // Signed out elsewhere, or the account is gone.
      throw e;
    })
    .finally(() => { renewal = null; });
  return renewal;
}

const confirmMail = (idToken: string) => ask('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken });

export async function signUp(email: string, password: string) {
  const a = await ask('signUp', { email, password, returnSecureToken: true });
  accept(a.idToken!, a.refreshToken!, a.expiresIn!);
  await confirmMail(a.idToken!);
}
export async function signIn(email: string, password: string) {
  const a = await ask('signInWithPassword', { email, password, returnSecureToken: true });
  accept(a.idToken!, a.refreshToken!, a.expiresIn!);
}
export async function sendConfirmation() {
  const token = await memberToken(true);
  if (token) await confirmMail(token);
}
/** Whether the address has been confirmed since the last look. */
export async function checkConfirmed(): Promise<boolean> {
  await memberToken(true);
  return !!session?.verified;
}
export const resetPassword = (email: string) => ask('sendOobCode', { requestType: 'PASSWORD_RESET', email });
export const signOut = () => keep(null);
/** Deletes the sign-in itself. The server's data goes first, through our own address. */
export async function deleteSignIn() {
  const idToken = await memberToken();
  await ask('delete', { idToken });
  keep(null);
}

const random = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Leaves for Google's own page and comes back to the address the player was at. */
export function startGoogle() {
  const trip = { state: random(), nonce: random(), back: location.hash };
  localStorage.setItem(TRIP, JSON.stringify(trip));
  const q = new URLSearchParams({
    client_id: GOOGLE_CLIENT, redirect_uri: `${location.origin}${import.meta.env.BASE_URL}`, response_type: 'id_token', scope: 'openid email profile',
    state: trip.state, nonce: trip.nonce, prompt: 'select_account',
  });
  location.assign(`${GOOGLE}?${q}`);
}

let googleFailed = false;
/** True once after coming back from Google without success. */
export const takeGoogleFailure = () => {
  const f = googleFailed;
  googleFailed = false;
  return f;
};

/** Runs before the app starts, because Google's answer arrives in the part of the address that the app uses for its screens. */
export async function finishGoogle(): Promise<void> {
  if (!CAN_SIGN_IN) return;
  const q = new URLSearchParams(location.hash.slice(1));
  if (!q.has('state') || !(q.has('id_token') || q.has('error'))) return;
  const trip = JSON.parse(localStorage.getItem(TRIP) ?? 'null') as { state: string; nonce: string; back: string } | null;
  localStorage.removeItem(TRIP);
  history.replaceState(null, '', `${location.pathname}${trip?.back || '#/'}`);
  const idToken = q.get('id_token');
  try {
    // The answer must belong to the request this device made.
    if (!trip || q.get('state') !== trip.state || !idToken || claims(idToken).nonce !== trip.nonce) throw new AuthError('google');
    const a = await ask('signInWithIdp', { postBody: new URLSearchParams({ id_token: idToken, providerId: 'google.com' }).toString(), requestUri: location.origin, returnSecureToken: true });
    accept(a.idToken!, a.refreshToken!, a.expiresIn!);
  } catch {
    googleFailed = q.get('error') !== 'access_denied';
  }
}
