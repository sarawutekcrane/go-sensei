/** Checks sign-in tokens from Firebase Authentication. The server never sees a password. */
export interface Identity { sub: string; name: string | null; picture: string | null; email: string | null }

export interface AuthEnv {
  /** The Firebase project. Empty while sign-in is not set up; then every token is refused. */
  AUTH_PROJECT: string;
  /** Where the provider publishes its public keys. */
  AUTH_KEYS: string;
}

interface Key extends JsonWebKey { kid: string }
let keys: { list: Map<string, CryptoKey>; until: number } | null = null;

/** Google changes its keys every few days, so they are kept only as long as its answer allows. */
async function keyFor(kid: string, url: string): Promise<CryptoKey | undefined> {
  if (!keys || Date.now() > keys.until) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Sign-in keys: ${r.status}`);
    const age = Number(/max-age=(\d+)/.exec(r.headers.get('Cache-Control') ?? '')?.[1] ?? 300);
    const { keys: jwks } = await r.json<{ keys: Key[] }>();
    const list = await Promise.all(jwks.map(async (k) => [k.kid, await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])] as const));
    keys = { list: new Map(list), until: Date.now() + age * 1000 };
  }
  return keys.list.get(kid);
}

const bytes = (part: string) => Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (part: string) => JSON.parse(new TextDecoder().decode(bytes(part))) as Record<string, unknown>;
const text = (v: unknown) => (typeof v === 'string' && v.length > 0 && v.length <= 500 ? v : null);

/** Who a token belongs to, or null if it is not a valid, current token with a confirmed address. */
export async function identify(token: string, env: AuthEnv): Promise<Identity | null> {
  const parts = token.split('.');
  if (!env.AUTH_PROJECT || parts.length !== 3 || token.length > 4_000) return null;
  const [head, body, signature] = parts as [string, string, string];
  let claims: Record<string, unknown>;
  try {
    const { alg, kid } = json(head);
    if (alg !== 'RS256' || typeof kid !== 'string') return null;
    const key = await keyFor(kid, env.AUTH_KEYS);
    if (!key || !(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(signature), new TextEncoder().encode(`${head}.${body}`)))) return null;
    claims = json(body);
  } catch (e) {
    if (e instanceof SyntaxError || e instanceof DOMException) return null; // Not a token at all.
    throw e;
  }
  const now = Date.now() / 1000;
  const { iss, aud, exp, iat, sub, email_verified: verified } = claims;
  if (aud !== env.AUTH_PROJECT || iss !== `https://securetoken.google.com/${env.AUTH_PROJECT}`) return null;
  if (typeof exp !== 'number' || exp < now || typeof iat !== 'number' || iat > now + 60) return null;
  if (typeof sub !== 'string' || !sub || sub.length > 128 || verified !== true) return null;
  return { sub, name: text(claims.name), picture: text(claims.picture), email: text(claims.email) };
}
