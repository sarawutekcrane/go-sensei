/**
 * Stands in for Firebase Authentication and Google's sign-in page in tests. Run with `node e2e/identity-server.ts`.
 * It keeps everything in memory and makes a new signing key each time, so no key is stored anywhere.
 */
import { createServer } from 'node:http';
import { createSign, generateKeyPairSync } from 'node:crypto';

const PORT = 8788;
const PROJECT = 'test-project';
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const KEYS = { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256', use: 'sig' }] };

interface Person { id: string; email: string; password: string | null; verified: boolean; name?: string; picture?: string }
const people = new Map<string, Person>();
const byId = (id: string) => [...people.values()].find((p) => p.id === id);

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
function sign(claims: object) {
  const body = `${b64({ alg: 'RS256', kid: 'test' })}.${b64(claims)}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(privateKey, 'base64url')}`;
}
const session = (p: Person) => {
  const now = Math.floor(Date.now() / 1000);
  const idToken = sign({ iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, sub: p.id, iat: now, exp: now + 3600, email: p.email, email_verified: p.verified, name: p.name, picture: p.picture });
  return { idToken, refreshToken: p.id, expiresIn: '3600', localId: p.id, email: p.email };
};
const readToken = (token: string) => byId(JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()).sub);
const add = (email: string, more: Partial<Person>): Person => {
  const p: Person = { id: email === 'owner@example.com' ? 'uid-owner' : `uid-${people.size}-${Math.random().toString(36).slice(2)}`, email, password: null, verified: false, ...more };
  people.set(email, p);
  return p;
};

type Answer = [status: number, body: unknown];
const fail = (message: string): Answer => [400, { error: { message } }];
function answer(method: string, b: Record<string, string>): Answer {
  switch (method) {
    case 'signUp':
      if (people.has(b.email!)) return fail('EMAIL_EXISTS');
      if (b.password!.length < 6) return fail('WEAK_PASSWORD : Password should be at least 6 characters');
      return [200, session(add(b.email!, { password: b.password! }))];
    case 'signInWithPassword': {
      const p = people.get(b.email!);
      return p && p.password === b.password ? [200, session(p)] : fail('INVALID_LOGIN_CREDENTIALS');
    }
    case 'signInWithIdp': {
      const { email, name, picture } = JSON.parse(Buffer.from(new URLSearchParams(b.postBody).get('id_token')!.split('.')[1]!, 'base64url').toString());
      return [200, session(people.get(email) ?? add(email, { verified: true, name, picture }))];
    }
    case 'sendOobCode': return [200, {}];
    case 'delete': people.delete(readToken(b.idToken!)?.email ?? ''); return [200, {}];
    case 'lookup': return [200, { users: [{ emailVerified: readToken(b.idToken!)?.verified }] }];
    default: return fail('UNKNOWN');
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url!, `http://localhost:${PORT}`);
  let raw = '';
  for await (const part of req) raw += part;
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') return send(200, {});
  if (url.pathname === '/keys') return send(200, KEYS);
  if (url.pathname === '/verify') { // Stands in for opening the link in the confirmation mail.
    people.get(url.searchParams.get('email')!)!.verified = true;
    return send(200, {});
  }
  if (url.pathname === '/person') { // A ready member for tests that are not about signing in.
    const email = url.searchParams.get('email')!;
    return send(200, session(people.get(email) ?? add(email, { password: 'secret-1', verified: true, name: url.searchParams.get('name') ?? undefined })));
  }
  if (url.pathname === '/google') {
    const q = url.searchParams;
    const token = sign({ iss: 'https://accounts.google.com', aud: q.get('client_id'), nonce: q.get('nonce'), email: 'google@example.com', name: 'Google Player', picture: 'https://lh3.googleusercontent.com/a/test' });
    res.writeHead(302, { Location: `${q.get('redirect_uri')}#state=${q.get('state')}&id_token=${token}` });
    return res.end();
  }
  if (url.pathname === '/v1/token') {
    const p = byId(new URLSearchParams(raw).get('refresh_token')!);
    if (!p) return send(400, { error: { message: 'TOKEN_EXPIRED' } });
    const s = session(p);
    return send(200, { id_token: s.idToken, refresh_token: s.refreshToken, expires_in: s.expiresIn });
  }
  return send(...answer(url.pathname.split(':')[1] ?? '', JSON.parse(raw || '{}')));
}).listen(PORT);
