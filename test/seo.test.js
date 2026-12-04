// Vyhledávače a náhledy sdílených odkazů (server/lib/seo.js): titulek, popis, kanonická adresa, Open Graph, Twitter
// Card a JSON-LD ve stránce podle server/brand.js a PUBLIC_URL, manifest s názvem, robots.txt, sitemap.xml, stránka 404
// pro neznámé adresy a náhledový obrázek (scripts/build-og-image.mjs) – rozměry, velikost a otisk šablony.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

process.env.ATLAS_MOCK = '1';
const { createServer } = await import('../server/index.js');
const { config, cleanSiteUrl } = await import('../server/config.js');
const { BRAND } = await import('../server/brand.js');
const { headTags, manifestFor, notFoundHtml, movedTo } = await import('../server/lib/seo.js');
const { livePaths } = await import('../server/lib/obsah.js');
const http = await import('node:http');
const { inlineScriptHashes, SECURITY_HEADERS } = await import('../server/lib/security.js');
const { serviceWorker } = await import('../server/lib/pwa.js');
const { ogSource, pngChunks, TEXT_KEY } = await import('../scripts/build-og-image.mjs');
const { crc32 } = await import('../scripts/build-icons.mjs');

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url));
let server, base;
before(async () => {
  server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Obsah <meta property|name="key" content="…"> – musí být právě jednou. */
function meta(html, key) {
  const all = [...html.matchAll(new RegExp(`<meta (?:property|name)="${key.replace(/[.:]/g, '\\$&')}" content="([^"]*)">`, 'g'))];
  assert.equal(all.length, 1, `${key}: právě jednou (${all.length}×)`);
  return all[0][1];
}
const page = async (url = config.publicUrl) => {
  const was = config.publicUrl;
  config.publicUrl = url;
  try {
    const r = await fetch(`${base}/`);
    return { r, html: await r.text() };
  } finally {
    config.publicUrl = was;
  }
};

test('stránka: titulek, popis, kanonická adresa, Open Graph a Twitter Card z brand.js; obrázek absolutní adresou', async () => {
  const { r, html } = await page();
  assert.equal(r.status, 200);
  const home = `${config.publicUrl}/`;
  assert.match(html, /^<!DOCTYPE html>\n<html lang="cs"/);
  assert.equal(html.match(/<title>([^<]*)<\/title>/g).length, 1, 'jeden <title>');
  assert.ok(html.includes(`<title>${esc(BRAND.title)}</title>`));
  assert.equal(meta(html, 'description'), esc(BRAND.description));
  assert.equal([...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map((m) => m[1]).join(), home);
  const og = {
    'og:type': 'website', 'og:site_name': BRAND.name, 'og:locale': 'cs_CZ', 'og:url': home, 'og:title': BRAND.title,
    'og:description': BRAND.description, 'og:image': `${config.publicUrl}/${BRAND.image.path}`, 'og:image:type': 'image/png',
    'og:image:width': String(BRAND.image.width), 'og:image:height': String(BRAND.image.height), 'og:image:alt': BRAND.image.alt,
    'twitter:card': 'summary_large_image', 'twitter:image:alt': BRAND.image.alt,
    'application-name': BRAND.name, 'apple-mobile-web-app-title': BRAND.name,
  };
  for (const [k, v] of Object.entries(og)) assert.equal(meta(html, k), esc(v), k);
  // popis pro Google do ~155 znaků, titulek do ~60
  assert.ok(BRAND.description.length <= 155 && BRAND.title.length <= 60, `${BRAND.title.length} / ${BRAND.description.length}`);
  // roboti (Facebook, WhatsApp) čtou jen začátek stránky: značky hned na začátku <head>, před úvodními obrazovkami iOS
  const at = html.indexOf('property="og:image"');
  assert.ok(at > 0 && at < 4096 && at < html.indexOf('apple-touch-startup-image'), `og:image na ${at}. znaku`);
  assert.ok(!html.includes('<!-- brand') && !html.includes('<!-- /brand'), 'blok z index.html nahrazený celý');
  // ostatní základ pro vyhledávače a instalaci zůstává v index.html
  assert.match(html, /<meta name="theme-color" content="#[0-9a-fA-F]{6}" media="\(prefers-color-scheme: light\)">/);
  assert.match(html, /<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png">/);
  assert.match(html, /<link rel="icon" href="icons\/icon-96\.png" sizes="96x96" type="image\/png">/);
  assert.match(html, /<meta name="viewport" content="width=device-width/);
});

test('JSON-LD WebSite, Organization a WebApplication: jen stálá fakta (název, zdarma, česky), žádná hodnocení ani osobní údaje; CSP ho nehashuje', async () => {
  const { r, html } = await page();
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(blocks.length, 1, 'jeden blok s @graph (Google chce název webu v jediném uzlu WebSite)');
  const all = JSON.parse(blocks[0][1]);
  assert.equal(all['@context'], 'https://schema.org');
  const node = (t) => { const n = all['@graph'].filter((x) => x['@type'] === t); assert.equal(n.length, 1, t); return n[0]; };
  const home = `${config.publicUrl}/`, ld = node('WebApplication'), web = node('WebSite'), org = node('Organization');
  assert.deepEqual(
    { name: ld.name, url: ld.url, lang: ld.inLanguage, free: ld.isAccessibleForFree, price: ld.offers.price, desc: ld.description },
    { name: BRAND.name, url: home, lang: 'cs', free: true, price: '0', desc: BRAND.description },
  );
  assert.equal(ld.applicationCategory, 'TravelApplication');
  // název webu ve výsledcích Googlu: WebSite na úvodní stránce, záložní název = doména
  assert.deepEqual([web.name, web.url, web.alternateName], [BRAND.name, home, new URL(config.publicUrl).hostname]);
  assert.deepEqual(Object.keys(org).sort(), ['@id', '@type', 'logo', 'name', 'url'], 'Organization bez adresy, IČO, e-mailu a telefonu');
  assert.ok(existsSync(new URL(`../public/${org.logo.slice(config.publicUrl.length + 1)}`, import.meta.url)), `logo ${org.logo} je v public/`);
  for (const n of [web, ld]) assert.equal(n.publisher['@id'], org['@id']);
  for (const k of ['aggregateRating', 'review', 'ratingValue']) assert.ok(!JSON.stringify(all).includes(k), `${k} – žádná vymyšlená hodnocení`);
  // datový blok se nespouští: otisk do script-src nepatří (ostatní vložené skripty dál ano)
  const ldHash = `'sha256-${createHash('sha256').update(blocks[0][1]).digest('base64')}'`;
  const csp = r.headers.get('content-security-policy');
  assert.ok(!csp.includes(ldHash), 'JSON-LD bez otisku v CSP');
  assert.deepEqual(inlineScriptHashes('<script type="application/ld+json">{"a":1}</script><script type="module">m()</script><script type="text/javascript">j()</script>'),
    inlineScriptHashes('<script>m()</script><script>j()</script>'), 'module a text/javascript se hashují, JSON-LD ne');
  // text z konfigurace <script> nikdy neukončí
  const evil = headTags('https://a.cz', { ...BRAND, description: '</script><img src=x onerror=alert(1)>"&', title: 'A"<b>' });
  assert.ok(!/<\/script><img/.test(evil) && !evil.includes('<b>') && evil.includes('content="&lt;/script&gt;&lt;img src=x onerror=alert(1)&gt;&quot;&amp;"'));
  assert.equal((evil.match(/<\/script>/g) || []).length, 1);
});

test('texty značky poctivě pro čistý režim: ceny jen orientační z mezipaměti, bez jmen aerolinek a slibů', () => {
  // slib „nejlevnější“, „živé“ nebo „aktuální“ ceny a jména aerolinek by v náhledu odkazu a ve vyhledávači neplatily
  const texts = [BRAND.name, BRAND.title, BRAND.description, BRAND.appDescription, BRAND.tagline, ...BRAND.points, BRAND.image.alt];
  for (const t of texts) assert.doesNotMatch(t, /nejlevn|živ|aktuáln|ryanair|wizz|kiwi|easyjet|smartwings|ATLAS/i, t);
});

test('PUBLIC_URL: vlastní doména (.cz) v kanonické adrese, náhledu, robots.txt i sitemap.xml; neplatná → výchozí z brand.js', async () => {
  assert.equal(cleanSiteUrl('https://atlas.cz/'), 'https://atlas.cz');
  assert.equal(cleanSiteUrl(' https://www.atlas.cz/?x=1#y '), 'https://www.atlas.cz');
  assert.equal(cleanSiteUrl('http://localhost:8080'), 'http://localhost:8080');
  for (const bad of ['', 'atlas.cz', 'ftp://atlas.cz', 'javascript:alert(1)', 'https://user:heslo@atlas.cz', null, undefined]) assert.equal(cleanSiteUrl(bad), '', String(bad));
  assert.match(BRAND.url, /^https:\/\/[^/]+$/, 'výchozí adresa bez lomítka na konci');
  const { html } = await page('https://atlas.example.cz');
  assert.equal(html.match(/<link rel="canonical" href="([^"]+)">/)[1], 'https://atlas.example.cz/');
  assert.equal(meta(html, 'og:url'), 'https://atlas.example.cz/');
  assert.equal(meta(html, 'og:image'), `https://atlas.example.cz/${BRAND.image.path}`);
  const was = config.publicUrl;
  config.publicUrl = 'https://atlas.example.cz';
  try {
    assert.match(await (await fetch(`${base}/robots.txt`)).text(), /^Sitemap: https:\/\/atlas\.example\.cz\/sitemap\.xml$/m);
    assert.match(await (await fetch(`${base}/sitemap.xml`)).text(), /<loc>https:\/\/atlas\.example\.cz\/<\/loc>/);
  } finally {
    config.publicUrl = was;
  }
});

test('robots.txt a sitemap.xml: 200, správný typ, vše povolené, mapa webu s veřejnou adresou; HEAD a 304', async () => {
  const r = await fetch(`${base}/robots.txt`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'text/plain; charset=utf-8');
  const robots = await r.text();
  assert.match(robots, /^User-agent: \*\nAllow: \/\n/);
  assert.doesNotMatch(robots, /^Disallow: \/\s*$/m, 'nic zakázaného celé');
  // jen API: robot, který vykreslí úvodní stránku, nespouští hledání letů; obsahové stránky a soubory zůstávají povolené
  assert.deepEqual([...robots.matchAll(/^Disallow: (.*)$/gm)].map((m) => m[1]), ['/api/']);
  assert.match(robots, new RegExp(`^Sitemap: ${config.publicUrl.replace(/[.]/g, '\\.')}/sitemap\\.xml$`, 'm'));
  assert.equal((await fetch(`${base}/robots.txt`, { headers: { 'if-none-match': r.headers.get('etag') } })).status, 304);
  const head = await fetch(`${base}/robots.txt`, { method: 'HEAD' });
  assert.deepEqual([head.status, await head.text()], [200, '']);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) assert.equal(r.headers.get(k), v, k);

  const s = await fetch(`${base}/sitemap.xml`);
  assert.equal(s.status, 200);
  assert.equal(s.headers.get('content-type'), 'application/xml; charset=utf-8');
  const xml = await s.text();
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.deepEqual([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]), [`${config.publicUrl}/`, `${config.publicUrl}/soukromi`, `${config.publicUrl}/podminky`, ...livePaths().map((p) => config.publicUrl + p)],
    'stránka aplikace (sekce jsou za #), právní texty a spuštěné obsahové stránky (obsah.js livePaths, podrobně test/obsah.test.js)');
});

test('llms.txt: popis Letsi bez slibů a cen, odkazy na všechny spuštěné obsahové stránky a nic jiného z webu', async () => {
  const r = await fetch(`${base}/llms.txt`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'text/plain; charset=utf-8');
  const txt = await r.text();
  assert.match(txt, new RegExp(`^# ${BRAND.name}\\n\\n> `), 'nadpis a shrnutí podle llmstxt.org');
  assert.match(txt, /orientační/, 'ceny poctivě orientační');
  assert.doesNotMatch(txt, /nejlevn|živ|aktuáln|garant|ryanair|wizz|kiwi|ATLAS/i);
  assert.doesNotMatch(txt, /\d\s*(Kč|€|CZK|EUR)/, 'žádné ceny');
  const links = [...txt.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]);
  const pub = config.publicUrl;
  assert.deepEqual(new Set(links), new Set([`${pub}/`, `${pub}/zeme`, ...livePaths().map((p) => pub + p), `${pub}/podminky`, `${pub}/soukromi`]), 'stejné stránky jako sitemap');
  assert.equal(links.length, new Set(links).size, 'každá stránka jednou');
  assert.equal((await fetch(`${base}/llms.txt`, { headers: { 'if-none-match': r.headers.get('etag') } })).status, 304);
});

test('neznámá adresa mimo API: česká stránka 404 s odkazem do aplikace; stránka aplikace, API a soubory beze změny', async () => {
  for (const p of ['/neexistujici-stranka', '/trip/abc', '/js/neexistuje.js', '/icons/', '/.env', '/index.htm']) {
    const r = await fetch(`${base}${p}`);
    assert.equal(r.status, 404, p);
    assert.equal(r.headers.get('content-type'), 'text/html; charset=utf-8', p);
    assert.equal(r.headers.get('x-atlas-build'), null, `${p}: bez verze aplikace (service worker ji neuloží)`);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) assert.equal(r.headers.get(k), v, `${p}: ${k}`);
    const html = await r.text();
    assert.match(html, /<html lang="cs">/);
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.match(html, /Tahle stránka neexistuje/);
    assert.ok(html.includes(`<title>Stránka nenalezena · ${esc(BRAND.name)}</title>`));
    assert.ok(html.includes(`<a id="home" href="/">Otevřít ${esc(BRAND.name)}</a>`), 'odkaz do aplikace');
    // CSP: nic cizího, jen vložené styly, dva skripty (motiv a odkaz) podle otisku a logo s písmem z vlastního serveru
    const csp = r.headers.get('content-security-policy');
    assert.equal(csp, `default-src 'none'; script-src ${inlineScriptHashes(html).join(' ')}; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`);
    assert.equal(inlineScriptHashes(html).length, 2);
  }
  // vzhled Letsi 2.1: Vápno/Noc, Pistácie pod textem Noc, žádný přechod ani stará modrá a fialová ATLASu
  const html = await (await fetch(`${base}/c/neplatny`)).text();
  assert.doesNotMatch(html, /gradient|background-clip/i);
  assert.doesNotMatch(html, /#22d3ee|#5b8cff|#a855f7|#eef2fb|#080c1a/i);
  assert.ok(html.includes('<meta name="theme-color" content="#F3F4F0" media="(prefers-color-scheme: light)">'));
  assert.ok(html.includes('<meta name="theme-color" content="#14161F" media="(prefers-color-scheme: dark)">'));
  assert.match(html, /--bg:#F3F4F0;[^}]*--text:#14161F/);
  assert.match(html, /prefers-color-scheme:dark\)\{:root:not\(\[data-theme=light\]\)\{[^}]*--bg:#14161F;[^}]*--text:#F3F4F0/);
  assert.match(html, /background:#D6DE82;color:#14161F/);
  assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic|<svg/);
  // logo a písmo absolutní cestou ze značky – soubory musí existovat (i z hluboké adresy)
  const files = [...html.matchAll(/(?:src|srcset)="(\/[^"]+)"|url\((\/[^)]+)\)/g)].map((m) => m[1] || m[2]);
  assert.ok(files.includes('/vendor/letsi/letsi-logo-hlavni.svg') && files.includes('/vendor/letsi/letsi-logo-negativ.svg'), 'logo Letsi');
  for (const f of files) assert.equal((await fetch(`${base}${f}`)).status, 200, f);
  const head = await fetch(`${base}/neexistujici-stranka`, { method: 'HEAD' });
  assert.deepEqual([head.status, await head.text()], [404, '']);
  // odkaz s cestou navíc a sdílenou cestou za #: tlačítko ji vezme s sebou (část za # server nevidí)
  const script = [...notFoundHtml().matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes("'home'"));
  for (const [hash, href] of [['#trip=zABC', '/#trip=zABC'], ['', '/'], ['#', '/']]) {
    const a = { href: '/' };
    vm.runInNewContext(script, { document: { getElementById: (id) => (id === 'home' ? a : null) }, location: { hash } });
    assert.equal(a.href, href, hash);
  }
  // stránka aplikace (i s ?parametrem – start z plochy, odkaz z Facebooku s fbclid), API a soubory jako dřív
  for (const p of ['/', '/index.html', '/?zdroj=plocha', '/?fbclid=abc']) {
    const r = await fetch(`${base}${p}`);
    assert.equal(r.status, 200, p);
    assert.match(await r.text(), /<meta name="atlas-build" content="[0-9a-f]{12}">/, p);
  }
  const api = await fetch(`${base}/api/neznamy`);
  assert.deepEqual([api.status, api.headers.get('content-type')], [404, 'application/json; charset=utf-8']);
  assert.equal((await fetch(`${base}/js/app.js`)).status, 200);
  // „//“ (roboti, překlep) URL nepřečte: 400 jako poškozená adresa, ne chyba serveru 500 s výpisem do logu
  const slashes = await fetch(`${base}//`);
  assert.deepEqual([slashes.status, slashes.headers.get('content-type'), await slashes.text()], [400, 'text/plain; charset=utf-8', 'Neplatná adresa.']);
});

test('přejmenování na Letsi: stránka 404, náhledy sdílených odkazů a právní texty už „ATLAS“ jako název nemají', async () => {
  // 404 bere název jen z brand.js – natvrdo v ní starý název zůstat nesmí (adresy a klíče malými písmeny nevadí)
  const page = notFoundHtml({ ...BRAND, name: 'Letsi' });
  assert.doesNotMatch(page, /ATLAS/);
  assert.ok(page.includes('Otevřít Letsi'));
  const { sharePage, invitePage } = await import('../server/lib/shortlinks.js');
  for (const html of [sharePage('Ab3kQ9xZ', { m: {} }, 'https://letsi.example', 'https://letsi.example/og.png'), invitePage('zAbcdefgh', { title: 'Jede někdo se mnou?', desc: 'x' }, 'https://letsi.example', 'https://letsi.example/og.png')]) {
    assert.doesNotMatch(html, /ATLAS/);
    assert.match(html, /<meta property="og:site_name" content="Letsi">/);
  }
  for (const f of ['docs/pravni/zasady-ochrany-osobnich-udaju.md', 'docs/pravni/podminky-uzivani.md']) {
    const md = read(f).toString();
    assert.doesNotMatch(md, /ATLAS/, f);
    assert.match(md, /^# .+ – Letsi \(návrh pro advokáta\)/, f);
  }
});

test('manifest: název a popis z brand.js (v souboru nejsou – jedno místo), instalace: ikony, start, rozsah, jazyk', async () => {
  const file = JSON.parse(read('public/manifest.webmanifest'));
  for (const k of ['name', 'short_name', 'description']) assert.ok(!(k in file), `${k} jen v server/brand.js`);
  const r = await fetch(`${base}/manifest.webmanifest`);
  assert.deepEqual([r.status, r.headers.get('content-type'), r.headers.get('cache-control')], [200, 'application/manifest+json', 'no-cache']);
  const m = JSON.parse(await r.text());
  assert.deepEqual(Object.keys(m).slice(0, 4), ['id', 'name', 'short_name', 'description']);
  assert.deepEqual([m.name, m.short_name, m.description], [BRAND.name, BRAND.name, BRAND.appDescription]);
  assert.deepEqual([m.id, m.start_url, m.scope, m.lang, m.dir, m.display], ['/', '/', '/', 'cs', 'ltr', 'standalone']);
  assert.ok(m.categories.includes('travel'));
  assert.ok(m.icons.some((i) => i.purpose === 'maskable') && m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'));
  assert.deepEqual({ ...m, name: 0, short_name: 0, description: 0 }, { ...file, name: 0, short_name: 0, description: 0 }, 'ostatní pole beze změny ze souboru');
  assert.equal((await fetch(`${base}/manifest.webmanifest`, { headers: { 'if-none-match': r.headers.get('etag') } })).status, 304);
  assert.equal(JSON.parse(manifestFor('{"id":"/","name":"x","icons":[]}', { ...BRAND, name: 'Nový' })).name, 'Nový');
});

test('název, popis a adresa webu patří do verze aplikace: jejich změna = nový service worker (aplikace na ploše nevezme starý název)', () => {
  const dirs = { publicDir: new URL('../public', import.meta.url).pathname, dataDir: new URL('../data', import.meta.url).pathname };
  const a = serviceWorker({ ...dirs, salt: JSON.stringify([BRAND, 'https://a.cz']) }).build;
  assert.equal(serviceWorker({ ...dirs, salt: JSON.stringify([BRAND, 'https://a.cz']) }).build, a);
  assert.notEqual(serviceWorker({ ...dirs, salt: JSON.stringify([{ ...BRAND, name: 'Nový' }, 'https://a.cz']) }).build, a);
  assert.notEqual(serviceWorker({ ...dirs, salt: JSON.stringify([BRAND, 'https://b.cz']) }).build, a);
});

test('náhledový obrázek: PNG 1200 × 630 do 300 kB, vygenerovaný z aktuálního brand.js (jinak npm run build:og)', async () => {
  const buf = read(`public/${BRAND.image.path}`);
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (let off = 8; off < buf.length;) {
    const len = buf.readUInt32BE(off);
    assert.equal(buf.readUInt32BE(off + 8 + len), crc32(buf.subarray(off + 4, off + 8 + len)), `CRC bloku ${buf.toString('ascii', off + 4, off + 8)}`);
    off += 12 + len;
  }
  const c = pngChunks(buf);
  const [w, h, depth, color] = [c.IHDR.readUInt32BE(0), c.IHDR.readUInt32BE(4), c.IHDR[8], c.IHDR[9]];
  assert.deepEqual([w, h], [BRAND.image.width, BRAND.image.height]);
  assert.deepEqual([w, h], [1200, 630], 'doporučený rozměr Facebooku, X, LinkedInu i WhatsAppu (1,91 : 1)');
  assert.ok(depth === 8 && (color === 2 || color === 6));
  assert.equal(zlib.inflateSync(c.IDAT).length, h * (1 + w * (color === 6 ? 4 : 3)), 'obrazová data celá');
  assert.ok(buf.length < 300 * 1024, `${(buf.length / 1024).toFixed(0)} kB – WhatsApp větší náhled nemusí ukázat`);
  assert.equal(c.text[TEXT_KEY], ogSource(BRAND), 'obrázek je z jiného názvu, sloganu nebo šablony – spusť npm run build:og');
  const r = await fetch(`${base}/${BRAND.image.path}`);
  assert.deepEqual([r.status, r.headers.get('content-type')], [200, 'image/png']);
  assert.ok(Buffer.from(await r.arrayBuffer()).equals(buf));
});

test('stará adresa Renderu: stránky trvale na vlastní doménu, API, soubory a /healthz ne; bez domény nic', async () => {
  const L = 'https://letsi.cz', R = 'atlas-letenky.onrender.com';
  const go = (o, url = L, opt) => movedTo({ host: R, method: 'GET', path: '/', search: '', ...o }, url, opt);
  assert.equal(go({}), 'https://letsi.cz/');
  assert.equal(go({ path: '/c/Ab3kQ9xZ', search: '?fbclid=1' }), 'https://letsi.cz/c/Ab3kQ9xZ?fbclid=1', 'sdílený odkaz i s parametry');
  assert.equal(go({ host: `${R}:443`, dest: 'document', method: 'HEAD' }), 'https://letsi.cz/', 'port, navigace, HEAD');
  assert.equal(go({ path: '/statistiky.html' }), 'https://letsi.cz/statistiky.html', 'stránka .html i bez Sec-Fetch-Dest');
  for (const o of [{ path: '/api/health' }, { path: '/healthz' }, { path: '/sw.js' }, { method: 'POST' },
    { path: '/js/app.js', dest: 'script' }, { path: '/manifest.webmanifest', dest: 'manifest' }, { host: 'letsi.cz' },
    { path: '/js/app.js' }, { path: '/css/atlas.css' }, { path: '/manifest.webmanifest' }, // bez Sec-Fetch-Dest (starý Safari)
    { host: 'localhost:3000' }, { host: '127.0.0.1' }]) assert.equal(go(o), null, JSON.stringify(o));
  assert.equal(go({}, `https://${R}`), null, 'bez vlastní domény se nikam nepřesměrovává');
  assert.equal(go({}, 'není adresa'), null);
  assert.equal(go({}, L, { preview: true }), null, 'náhled PR (IS_PULL_REQUEST) má vlastní adresu');
  // skutečný požadavek přes server: Host staré adresy a vlastní doména v PUBLIC_URL
  const was = config.publicUrl;
  config.publicUrl = L;
  const ask = (path, headers = {}) => new Promise((resolve, reject) => {
    const r = http.request(`${base}${path}`, { headers: { host: R, ...headers } }, (res) => { res.resume(); resolve(res); });
    r.on('error', reject); r.end();
  });
  try {
    const page = await ask('/?v=1', { 'sec-fetch-dest': 'document' });
    assert.equal(page.statusCode, 301);
    assert.equal(page.headers.location, 'https://letsi.cz/?v=1');
    assert.equal(page.headers['cache-control'], 'public, max-age=3600');
    assert.equal((await ask('/healthz')).statusCode, 200);
    assert.equal((await ask('/api/health')).statusCode, 200);
    assert.notEqual((await ask('/css/atlas.css', { 'sec-fetch-dest': 'style' })).statusCode, 301);
    assert.equal((await ask('/', { host: '127.0.0.1' })).statusCode, 200, 'jiný host se nepřesměruje');
  } finally {
    config.publicUrl = was;
  }
});

test('headTags: ověřovací značka Seznam Webmasteru na úvodní stránce', () => {
  assert.match(headTags('https://letsi.cz'), /<meta name="seznam-wmt" content="Dw30Fh1auXseYYX1HSsIdUuxlgrWjCnP">/);
});
