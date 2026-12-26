import { expect, test, type APIRequestContext } from '@playwright/test';

/** The members' server without the app: who may do what, and that results count once. */
const SERVER = 'http://localhost:8787';
const Origin = 'http://localhost:4174';
test.skip(!!process.env.E2E_URL, 'Uses the local test server and its stand-in for sign-in');

type Method = 'get' | 'put' | 'post' | 'delete';
async function member(request: APIRequestContext, name: string) {
  const email = `${name}-${Math.random()}@example.com`;
  const { idToken } = await (await request.get(`http://localhost:8788/person?email=${email}&name=${name}`)).json();
  const call = async (method: Method, path: string, data?: object) => {
    const r = await request[method](`${SERVER}/${path}`, { headers: { Origin, Authorization: `Bearer ${idToken}` }, data });
    return { status: r.status(), ...(await r.json().catch(() => ({}))) };
  };
  const me = await call('get', 'me');
  return { idToken: idToken as string, id: me.id as string, me, call };
}

test('only a valid token opens an account, and a profile accepts only allowed values', async ({ request }) => {
  const get = (Authorization: string) => request.get(`${SERVER}/me`, { headers: { Origin, Authorization } });
  const { idToken, me, call } = await member(request, 'Anna');
  expect(me).toMatchObject({ status: 200, name: 'Anna', avatar: 'blue', ratings: [], stats: [], hasPhoto: false });
  expect(JSON.stringify(me)).not.toContain('example.com');
  expect((await get('')).status()).toBe(401);
  expect((await get('Bearer nonsense')).status()).toBe(401);
  const [head, , signature] = idToken.split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(idToken.split('.')[1]!, 'base64url').toString()), sub: 'someone-else' })).toString('base64url');
  expect((await get(`Bearer ${head}.${forged}.${signature}`)).status()).toBe(401);
  expect((await call('put', 'me', { name: '  สมชาย   ใจดี ', avatar: 'go' })).status).toBe(200);
  expect(await call('get', 'me')).toMatchObject({ name: 'สมชาย ใจดี', avatar: 'go' });
  for (const bad of [{ name: 'x', avatar: 'go' }, { name: 'a'.repeat(21), avatar: 'go' }, { name: 'Anna', avatar: 'http://x' }, { name: 'Anna', avatar: 'photo' }]) expect((await call('put', 'me', bad)).status).toBe(400);
});

test('friendship needs both people, a block hides quietly, and deleting an account leaves nothing behind', async ({ request }) => {
  const [a, b] = [await member(request, 'Asker'), await member(request, 'Bella')];
  const states = async (p: typeof a) => (await p.call('get', 'friends')).friends.map((f: { name: string; state: string }) => `${f.name}:${f.state}`);
  expect((await a.call('put', `friends/${a.id}`)).status).toBe(404);
  expect((await a.call('put', 'friends/AAAAAAAAAA')).status).toBe(404);
  await a.call('put', `friends/${b.id}`);
  expect(await states(a)).toEqual(['Bella:asked']);
  await a.call('put', `friends/${b.id}`); // Asking twice does not accept it.
  expect(await states(b)).toEqual(['Asker:asking']);
  await b.call('put', `friends/${a.id}`);
  expect([await states(a), await states(b)]).toEqual([['Bella:friend'], ['Asker:friend']]);
  await b.call('put', `friends/${a.id}`, { block: true });
  expect([await states(a), await states(b)]).toEqual([[], ['Asker:blocked']]);
  await a.call('put', `friends/${b.id}`);
  expect([await states(a), await states(b)]).toEqual([['Bella:asked'], ['Asker:blocked']]);
  await a.call('delete', 'me');
  expect(await states(b)).toEqual([]);
  expect((await b.call('get', `players/${a.id}`)).status).toBe(404);
});

test('ranked players are paired, the result moves both ratings once, and private totals stay private', async ({ request, page }) => {
  const [a, b] = [await member(request, 'Rank A'), await member(request, 'Rank B')];
  await page.goto('http://localhost:4174/go-sensei/licenses.txt');
  const matches = await page.evaluate(async ([one, two]) => {
    const seek = (member: string) => new Promise<{ code: string; token: string }>((resolve, reject) => {
      const ws = new WebSocket('ws://localhost:8787/lounge');
      ws.onopen = () => { ws.send(JSON.stringify({ type: 'hello', member })); ws.send(JSON.stringify({ type: 'seek', game: 'othello', mode: 'ranked' })); };
      ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === 'matched') resolve(m); if (m.type === 'refused') reject(new Error(m.reason)); };
    });
    const [x, y] = await Promise.all([seek(one!), seek(two!)]);
    const resign = await new Promise<{ rival: unknown; change: number }>((resolve) => {
      const ws = new WebSocket(`ws://localhost:8787/othello/rooms/${x.code}/ws`);
      let sent = false;
      ws.onopen = () => ws.send(JSON.stringify({ type: 'hello', token: x.token }));
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.type !== 'room') return;
        if (!sent) { sent = true; ws.send(JSON.stringify({ type: 'command', id: 'refused-undo', version: m.room.version, command: { type: 'offer', what: 'pause' } })); ws.send(JSON.stringify({ type: 'command', id: 'resign-once', version: m.room.version, command: { type: 'resign' } })); }
        if (m.room.change !== null) resolve(m.room);
      };
    });
    return { same: x.code === y.code, resign };
  }, [a.idToken, b.idToken]);
  expect(matches.same).toBe(true);
  expect(matches.resign.change).toBe(-16);
  expect(matches.resign.rival).toMatchObject({ id: b.id, name: 'Rank B', rating: 1200 });
  expect((await a.call('get', 'me')).ratings).toEqual([{ game: 'othello', rating: 1184, played: 1 }]);
  expect(await b.call('get', 'me')).toMatchObject({ ratings: [{ rating: 1216 }], stats: [{ kind: 'ranked', wins: 1, losses: 0, draws: 0 }] });
  expect((await b.call('get', 'me/matches')).matches).toMatchObject([{ game: 'othello', kind: 'ranked', won: true, change: 16, rival: 'Rank A' }]);
  for (const list of ['leaderboard/othello', 'leaderboard/othello?month']) expect((await a.call('get', list)).players.map((p: { id: string }) => p.id)).toContain(b.id);
  await b.call('put', 'me', { name: 'Rank B', avatar: 'red', open: false });
  expect(await a.call('get', `players/${b.id}`)).toMatchObject({ stats: null, ratings: [{ rating: 1216 }] });
});
