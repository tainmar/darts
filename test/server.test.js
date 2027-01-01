import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../server.js';
let base;
before(async () => { await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => server.close());
const put = (body) => fetch(base + '/api/joueurs', { method: 'PUT', body });

test('les noms font l’aller-retour dans le cookie', async () => {
  const r = await put(JSON.stringify(['Léa', ' Zoé ', 'Léa', 3, 'x;y=z']));
  const c = r.headers.get('set-cookie');
  assert.match(c, /HttpOnly/); assert.match(c, /Max-Age=34560000/);
  const back = await fetch(base + '/api/joueurs', { headers: { cookie: 'a=b; ' + c.split(';')[0] } });
  assert.deepEqual(await back.json(), ['Léa', 'Zoé', 'x;y=z']);
});
test('entrées invalides refusées, cookie jamais trop gros', async () => {
  assert.equal((await put('{')).status, 400);
  assert.equal((await put('{"a":1}')).status, 400);
  assert.equal((await put('x'.repeat(5000))).status, 413);
  const r = await put(JSON.stringify(Array.from({ length: 40 }, (_, i) => 'é'.repeat(14) + i)));
  assert.ok(r.headers.get('set-cookie').length < 4096);
});
test('fichiers servis, chemins inconnus refusés', async () => {
  assert.equal((await fetch(base + '/')).status, 200);
  assert.equal((await fetch(base + '/engine.js')).headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal((await fetch(base + '/..%2fserver.js')).status, 404);
  assert.equal((await fetch(base + '/server.js')).status, 404);
});
