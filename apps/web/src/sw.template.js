// Built by vite.config.ts. Caches the app shell and the games this player has opened; saved games live in IndexedDB and are never touched here.
const VERSION = __VERSION__;
const SHELL = __SHELL__;
/** Files of each game that are not in the shell. */
const PACKS = __PACKS__;
const BASE = __BASE__;
const PREFIX = __PREFIX__;
const CACHE = PREFIX + 'shell-' + VERSION;
/** Remembers which games to keep offline. It outlives versions. */
const MARKS = PREFIX + 'packs';
const mark = (game) => `${BASE}__pack/${game}`;

const add = async (urls) => (await caches.open(CACHE)).addAll(urls.map((u) => new Request(u, { cache: 'reload' })));

async function kept() {
  const marks = await caches.open(MARKS);
  const found = await Promise.all(Object.keys(PACKS).map(async (game) => ((await marks.match(mark(game))) ? [game] : [])));
  return found.flat();
}
const keep = async (game) => (await caches.open(MARKS)).put(mark(game), new Response(''));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // Versions before game packs kept all of Go on the device, so those players keep Go offline.
    const names = await caches.keys();
    if (!names.includes(MARKS) && names.some((n) => n.startsWith(`${PREFIX}shell-`) && n !== CACHE)) await keep('go');
    await add([...SHELL, ...(await kept()).flatMap((game) => PACKS[game])]);
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(`${PREFIX}shell-`) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
    // A game opened while this version was waiting is not in its cache yet.
    const cache = await caches.open(CACHE);
    for (const game of await kept()) {
      const missing = [];
      for (const u of PACKS[game]) if (!(await cache.match(u))) missing.push(u);
      if (missing.length > 0) await add(missing).catch(() => undefined);
    }
  })());
});

async function changePack(game, on) {
  if (!Object.hasOwn(PACKS, game)) return;
  if (on) {
    if ((await kept()).includes(game)) return;
    await add(PACKS[game]);
    await keep(game);
  } else {
    await (await caches.open(MARKS)).delete(mark(game));
    const used = new Set((await kept()).flatMap((g) => PACKS[g]));
    const cache = await caches.open(CACHE);
    for (const u of PACKS[game]) if (!used.has(u)) await cache.delete(u);
  }
}

self.addEventListener('message', (event) => {
  const { data } = event;
  if (data === 'activate-update') self.skipWaiting();
  else if (data?.type === 'pack' || data?.type === 'packs') {
    event.waitUntil((data.type === 'pack' ? changePack(data.game, data.on) : Promise.resolve()).catch(() => undefined)
      .then(kept).then((games) => event.ports[0].postMessage(games)));
  }
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  if (url.pathname.startsWith(`${BASE}preview/`)) return; // A separate copy of the site with its own service worker.
  const key = event.request.mode === 'navigate' && !SHELL.includes(url.pathname) ? BASE : event.request;
  event.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreVary: true })).then((hit) => hit ?? fetch(event.request)));
});
