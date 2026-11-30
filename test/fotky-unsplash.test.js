// Podmínky Unsplash API: fotku použitou na obrázku ke sdílení (public/js/sharecard.js) nahlásit na její
// download_location – přes /api/photo-download (klíč je jen na serveru), jen adresa API Unsplash, s limitem na adresu.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

process.env.ATLAS_MOCK = '1'; // DEMO: server nic ven nevolá
const { createServer } = await import('../server/index.js');

let server, base;
before(async () => {
  server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const DL = 'https://api.unsplash.com/photos/AbC-1_x/download?ixid=M3wxMjA3fDB8MXxzZWFyY2h8MXx8bGlzYm9u';
const post = (body, ip = '203.0.113.7') => fetch(`${base}/api/photo-download`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) });

test('/api/photo-download: platná adresa 204 bez obsahu, cizí 400, GET 405, nad 20 za 10 minut z adresy 429', async () => {
  const ok = await post({ u: DL });
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  for (const u of ['https://evil.example/photos/x/download', 'https://images.unsplash.com/photo-1', 'https://api.unsplash.com/me', '', null]) {
    assert.equal((await post({ u }, '203.0.113.8')).status, 400, String(u));
  }
  assert.equal((await fetch(`${base}/api/photo-download?u=${encodeURIComponent(DL)}`)).status, 405);
  const ip = '203.0.113.9';
  for (let i = 0; i < 20; i++) assert.equal((await post({ u: DL }, ip)).status, 204, `požadavek ${i + 1}`);
  assert.equal((await post({ u: DL }, ip)).status, 429);
});

test('obrázek ke sdílení: download_location z api/photos jednou za fotku, jen u fotky z Unsplash a až po načtení', () => {
  const src = readFileSync(new URL('../public/js/sharecard.js', import.meta.url), 'utf8');
  assert.match(src, /if \(!\/\^https:\\\/\\\/api\\\.unsplash\\\.com\\\/\/\.test\(dl\) \|\| dlSent\.has\(dl\)\) return;\n\s*dlSent\.add\(dl\);/);
  assert.match(src, /fetch\('api\/photo-download', \{ method: 'POST', headers: \{ 'Content-Type': 'application\/json' \}, body: JSON\.stringify\(\{ u: dl \}\)/);
  assert.match(src, /const pic = await img\(sized\);\n\s*if \(SRC\[host\] === 'Unsplash'\) unsplashUsed\(String\(\(j\.dl \|\| \{\}\)\[label\] \|\| ''\)\);/);
});
