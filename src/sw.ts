// Network first, local copy when the network is missing or too slow (a bar's basement).
declare const self: ServiceWorkerGlobalScope;
declare const __BUILD__: string;

const CACHE = `darts-${__BUILD__}`;
const SLOW = 2500;

/** The page, and every file that it refers to. */
async function precache(): Promise<void> {
  const cache = await caches.open(CACHE);
  const page = await fetch('/', { cache: 'no-cache' });
  if (!page.ok) throw new Error(`Status ${page.status}`);
  const files = [...(await page.clone().text()).matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]!);
  await Promise.all([cache.put('/', page), cache.addAll([...new Set(files)])]);
  await self.skipWaiting();
}
async function cleanUp(): Promise<void> {
  const old = (await caches.keys()).filter((k) => k !== CACHE);
  await Promise.all(old.map((k) => caches.delete(k)));
  await self.clients.claim();
}
async function update(request: Request, path: string): Promise<Response> {
  const response = await fetch(request);
  if (response.ok) await (await caches.open(CACHE)).put(path, response.clone());
  return response;
}
async function answer(network: Promise<Response>, path: string): Promise<Response> {
  const local = await caches.match(path);
  if (!local) return network;
  if (path.startsWith('/assets/')) return local; // Hashed name: never changes.
  const slow = new Promise<Response>((resolve) => setTimeout(resolve, SLOW, local));
  return Promise.race([network.catch(() => local), slow]);
}

self.addEventListener('install', (e) => e.waitUntil(precache()));
self.addEventListener('activate', (e) => e.waitUntil(cleanUp()));
self.addEventListener('fetch', (e) => {
  const { pathname, origin } = new URL(e.request.url);
  if (e.request.method !== 'GET' || origin !== self.location.origin) return;
  const network = update(e.request, pathname);
  e.waitUntil(network.catch(() => {}));
  e.respondWith(answer(network, pathname));
});
export {};
