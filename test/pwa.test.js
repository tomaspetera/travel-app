// Aplikace na ploše (PWA) a offline: manifest a ikony, hlavičky serveru (sw.js, manifest, HTML), service worker
// (public/sw.js – směrování jako čistá funkce a instalace / aktivace / fetch ve falešném prostředí service workeru
// přes node:vm), verze a seznam souborů ze serveru (server/lib/pwa.js) a srozumitelné chyby sítě (public/js/pwa.js).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import http from 'node:http';
import zlib from 'node:zlib';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, copyFileSync, rmSync, renameSync, utimesSync } from 'node:fs';

process.env.ATLAS_MOCK = '1';
const { createServer } = await import('../server/index.js');
const { config } = await import('../server/config.js');
const { serviceWorker, serveIndex, shellAssets, manifestIcons, RUNTIME_ASSETS, versionAssets, contentVersion } = await import('../server/lib/pwa.js');
const { inlineScriptHashes } = await import('../server/lib/security.js');
const { MASTERS, ICONS, SOURCE, iconPng, decodePng, crc32, BG, BG_DARK, splashImages, splashLinks, solidPng } = await import('../scripts/build-icons.mjs');
const { BRAND } = await import('../server/brand.js');

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PUB = path.join(ROOT, 'public');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const INDEX = read('public/index.html');
const CSS = read('public/css/atlas.css');
const themeBg = (t) => CSS.match(new RegExp(`\\[data-theme="${t}"\\]\\{[^}]*--bg:(#[0-9a-f]{6})`))[1];
const letsiBg = (t) => read('public/css/letsi.css').match(new RegExp(`\\[data-theme="${t}"\\]\\{[^}]*--bg:(#[0-9A-Fa-f]{6})`))[1];

let server, base;
before(async () => {
  server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

/* ---------- PNG: podpis, CRC bloků, rozměry a pixely (RGBA) ---------- */
const paeth = (a, b, c) => {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};
function readPng(buf, name) {
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${name}: podpis PNG`);
  let off = 8, ihdr = null;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString('ascii', off + 4, off + 8), data = buf.subarray(off + 8, off + 8 + len);
    assert.equal(buf.readUInt32BE(off + 8 + len), crc32(buf.subarray(off + 4, off + 8 + len)), `${name}: CRC bloku ${type}`);
    if (type === 'IHDR') ihdr = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), depth: data[8], color: data[9], interlace: data[12] };
    if (type === 'IDAT') idat.push(data);
    off += 12 + len;
  }
  assert.ok(ihdr && ihdr.depth === 8 && [2, 6].includes(ihdr.color) && ihdr.interlace === 0, `${name}: 8bitové RGB/RGBA`);
  const bpp = ihdr.color === 6 ? 4 : 3, stride = ihdr.width * bpp, raw = zlib.inflateSync(Buffer.concat(idat));
  const px = new Uint8Array(ihdr.width * ihdr.height * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < ihdr.height; y++) {
    const f = raw[y * (stride + 1)], line = new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      line[i] = (raw[y * (stride + 1) + 1 + i] + [0, a, b, (a + b) >> 1, paeth(a, b, c)][f]) & 0xff;
    }
    for (let x = 0; x < ihdr.width; x++) for (let j = 0; j < 4; j++) px[(y * ihdr.width + x) * 4 + j] = j < bpp ? line[x * bpp + j] : 255;
    prev = line;
  }
  return { ...ihdr, px };
}
const alphaAt = (img, x, y) => img.px[(y * img.width + x) * 4 + 3];

test('manifest: česky, standalone, barvy Letsi (Vápno), ikony 192/512/1024 i maskovatelná – existují a mají uvedené rozměry', async () => {
  const r = await fetch(`${base}/manifest.webmanifest`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'application/manifest+json');
  const m = JSON.parse(await r.text());
  // Chrome na Androidu píše name dole na úvodní obrazovku aplikace – krátce, popis je v description; obojí dosadí
  // server z server/brand.js (test/seo.test.js)
  assert.equal(m.short_name, BRAND.name);
  assert.equal(m.name, BRAND.name);
  assert.ok(BRAND.name.length <= 12, 'pod ikonou na ploše se vejde celý');
  assert.ok(m.description.length > 40);
  assert.deepEqual([m.id, m.start_url, m.scope, m.display, m.lang], ['/', '/', '/', 'standalone', 'cs']);
  // Vápno = pozadí vzhledu Letsi ve světlém režimu (balík identity ikona/manifest.webmanifest)
  assert.equal(m.theme_color, letsiBg('light'));
  assert.equal(m.background_color, letsiBg('light'));
  assert.equal(m.theme_color, '#F3F4F0');
  const any = m.icons.filter((i) => (i.purpose || 'any').split(' ').includes('any')).map((i) => i.sizes);
  assert.ok(any.includes('192x192') && any.includes('512x512'), 'instalovatelnost: ikony 192 a 512');
  assert.ok(m.icons.some((i) => i.purpose === 'maskable' && i.sizes === '512x512'), 'Android: maskovatelná ikona');
  const all = [...m.icons, ...(m.shortcuts || []).flatMap((s) => s.icons || [])];
  for (const s of m.shortcuts || []) assert.match(s.url, /^\/#(flights|trip|planner|explore|dashboard|now)$/, 'zkratka vede na sekci aplikace (now = karta „Dnes na cestě“ na Přehledu)');
  for (const icon of all) {
    const res = await fetch(new URL(icon.src, `${base}/manifest.webmanifest`));
    assert.equal(res.status, 200, icon.src);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.equal(icon.type, 'image/png');
    const img = readPng(Buffer.from(await res.arrayBuffer()), icon.src);
    assert.equal(`${img.width}x${img.height}`, icon.sizes, `${icon.src}: skutečné rozměry`);
    // všechny (any i maskable): plný čtverec Pistácie bez průhlednosti – launcher ho jen zaoblí, nezvětší (test/ikona-splash.test.js)
    assert.ok(img.px.every((v, i) => i % 4 !== 3 || v === 255), `${icon.src}: bez průhlednosti`);
    const rgbAt = (x, y) => { const o = (y * img.width + x) * 4; return '#' + [0, 1, 2].map((j) => img.px[o + j].toString(16).padStart(2, '0')).join(''); };
    assert.equal(rgbAt(0, 0), '#d6de82', `${icon.src}: roh = Pistácie`);
    assert.equal(rgbAt(img.width - 1, img.height - 1), '#d6de82');
    // na ploše je vidět střed ikony (podle Androidu a Chromu 67–87 %): kruh 87 % i čtverec 80 % bez okraje v barvě pozadí
    const k = Math.round(img.width * (0.5 - 0.87 / 2 / Math.SQRT2)), q = Math.round(img.width * 0.1);
    assert.notEqual(rgbAt(k, k), m.background_color, `${icon.src}: na ploše žádný tmavý okraj (kruh)`);
    assert.notEqual(rgbAt(q, q), m.background_color, `${icon.src}: na ploše žádný tmavý okraj (čtverec)`);
  }
});

test('ikony v public/icons/: z ikony balíku Letsi (scripts/balik/) podle scripts/build-icons.mjs (po nové ikoně skript spustit znovu)', () => {
  assert.deepEqual(Object.values(MASTERS), ['apple-touch-icon.png']);
  const src = decodePng(readFileSync(SOURCE));
  assert.deepEqual([src.width, src.height], [1024, 1024]);
  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  const listed = new Set([...manifest.icons, ...manifest.shortcuts.flatMap((s) => s.icons)].map((i) => i.src));
  assert.deepEqual([...listed].sort(), ICONS.map((i) => `icons/${i.file}`).sort(), 'skript dělá právě ikony z manifestu');
  for (const { file, size } of ICONS) {
    const buf = readFileSync(path.join(PUB, 'icons', file));
    assert.ok(buf.equals(iconPng(size, src)), `${file}: jako ze skriptu (npm run build:icons)`);
    const img = readPng(buf, file);
    assert.deepEqual([img.width, img.height], [size, size], file);
  }
  // iOS: bez průhlednosti (průhledné místo by na ploše bylo černé), 180 × 180
  const apple = readPng(readFileSync(path.join(PUB, 'icons', 'apple-touch-icon.png')), 'apple-touch-icon.png');
  assert.equal(apple.width, 180);
  assert.equal(apple.color, 2, 'RGB bez průhlednosti');
});

test('iOS: úvodní obrazovky aplikace na ploše – jednobarevné ve Vápně i v Noci, rozlišení podle media, odkazy ze skriptu', async () => {
  const imgs = splashImages();
  assert.equal(imgs.length, 62, '(13 iPhonů na výšku + 9 iPadů na výšku i na šířku) × světlá a tmavá');
  assert.equal(new Set(imgs.map((s) => s.file)).size, imgs.length);
  assert.ok(INDEX.includes(splashLinks() + '\n'), 'odkazy v index.html = scripts/build-icons.mjs (npm run build:icons)');
  assert.equal((INDEX.match(/rel="apple-touch-startup-image"/g) || []).length, imgs.length);
  // barva = Vápno: background_color v manifestu a pozadí úvodní obrazovky (#launch) vzhledu Letsi ve světlém režimu
  const hex = '#' + BG.map((v) => v.toString(16).padStart(2, '0')).join('');
  assert.equal(hex, letsiBg('light').toLowerCase());
  assert.equal(JSON.parse(read('public/manifest.webmanifest')).background_color.toLowerCase(), hex);
  assert.match(read('public/css/letsi.css'), /:root\[data-brand="letsi"\] #launch\{background:var\(--bg\)/);
  // tmavá = Noc, pozadí #launch v tmavém režimu (jinak by před ním problikla světlá plocha)
  assert.equal('#' + BG_DARK.map((v) => v.toString(16).padStart(2, '0')).join(''), letsiBg('dark').toLowerCase());
  // ke každé světlé hned tmavá: stejný displej a rozměry, media se liší jen režimem (vylučují se → výběr nezávisí na pořadí)
  for (let i = 0; i < imgs.length; i += 2) {
    const [l, d] = [imgs[i], imgs[i + 1]];
    assert.deepEqual([l.bg, d.bg, d.file], [BG, BG_DARK, l.file.replace('.png', '-tmava.png')]);
    assert.deepEqual([l.width, l.height], [d.width, d.height]);
    assert.equal(l.media.replace(/light\)$/, 'dark)'), d.media);
    assert.ok(INDEX.indexOf(`href="icons/${l.file}"`) < INDEX.indexOf(`href="icons/${d.file}"`));
  }
  for (const s of imgs) {
    // media: CSS rozměry displeje na výšku × poměr pixelů = rozměry obrázku v dané orientaci, režim podle barvy
    const [, w, h, r, o, mode] = s.media.match(/^\(device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: ([23])\) and \(orientation: (portrait|landscape)\) and \(prefers-color-scheme: (light|dark)\)$/).map((x, i) => (i && i < 4 ? +x : x));
    assert.equal(mode, s.bg === BG_DARK ? 'dark' : 'light', s.file);
    assert.ok(INDEX.includes(`media="${s.media}" href="icons/${s.file}"`), `${s.file}: odkaz v index.html`);
    assert.deepEqual([s.width, s.height], o === 'portrait' ? [w * r, h * r] : [h * r, w * r], s.media);
    assert.ok(w < h, `${s.media}: device-width je kratší strana`);
    const buf = readFileSync(path.join(PUB, 'icons', s.file));
    assert.ok(buf.equals(solidPng(s.width, s.height, s.bg)), `${s.file}: jako ze skriptu`);
    // PNG: podpis, CRC, 1bitová paleta s jedinou barvou a samé nuly (= ta barva) v každém řádku
    assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const chunks = {};
    for (let off = 8; off < buf.length;) {
      const len = buf.readUInt32BE(off), type = buf.toString('ascii', off + 4, off + 8);
      assert.equal(buf.readUInt32BE(off + 8 + len), crc32(buf.subarray(off + 4, off + 8 + len)), `${s.file}: CRC ${type}`);
      chunks[type] = buf.subarray(off + 8, off + 8 + len);
      off += 12 + len;
    }
    assert.deepEqual([chunks.IHDR.readUInt32BE(0), chunks.IHDR.readUInt32BE(4), chunks.IHDR[8], chunks.IHDR[9], chunks.IHDR[12]], [s.width, s.height, 1, 3, 0]);
    assert.deepEqual([...chunks.PLTE], s.bg);
    const raw = zlib.inflateSync(chunks.IDAT);
    assert.equal(raw.length, (1 + Math.ceil(s.width / 8)) * s.height);
    assert.ok(raw.every((v) => v === 0));
    assert.ok(buf.length < 1024, `${s.file}: ${buf.length} B`);
  }
  // server je pošle jako obrázek; service worker si je nestahuje dopředu (iOS je načte jednou při přidání na plochu)
  for (const f of ['1170x2532.png', '1170x2532-tmava.png']) {
    const r = await fetch(`${base}/icons/splash/${f}`);
    assert.deepEqual([r.status, r.headers.get('content-type')], [200, 'image/png'], f);
  }
  assert.ok(!serviceWorker({ publicDir: PUB, dataDir: path.join(ROOT, 'data') }).precache.some((u) => /splash/.test(u)));
});

test('boční panel: ve vzhledu ATLASu (?vzhled=atlas) zůstává vlaštovka, favicon je pro všechny Letsi', () => {
  const logo = INDEX.match(/<div class="brand-logo">([\s\S]*?)<\/div>/)[1];
  // trojúhelníky horního a spodního (80 %) křídla vlaštovky ATLASu rozdělené přehybem
  assert.match(logo, /<path d="M20 6 10 13 4 10z" fill="#fff"\/><path d="M20 6 13 19 10 13z" fill="#fff" fill-opacity="\.8"\/>/);
  assert.match(CSS, /\.brand-logo svg\{width:100%;height:100%\}/);
  assert.deepEqual([...INDEX.matchAll(/<link rel="icon" href="([^"]+)"/g)].map((m) => m[1]), ['icons/icon-96.png', 'vendor/letsi/favicon-32.png', 'vendor/letsi/favicon.svg']);
  assert.doesNotMatch(INDEX, /<link rel="icon" href="data:/);
});

test('index.html: manifest, barva lišty pro tmavý i světlý motiv, ikona pro iOS a pwa.js', () => {
  assert.match(INDEX, /<link rel="manifest" href="manifest\.webmanifest">/);
  // výchozí vzhled Letsi: Noc / Vápno (úvodní skript je přepíše podle motivu a vzhledu)
  const metas = [...INDEX.matchAll(/<meta name="theme-color" content="(#[0-9A-Fa-f]{6})" media="\(prefers-color-scheme: (dark|light)\)">/g)];
  assert.deepEqual(metas.map((x) => [x[2], x[1]]), [['dark', letsiBg('dark')], ['light', letsiBg('light')]]);
  assert.match(INDEX, /<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png">/);
  // název pod ikonou na iPhonu (apple-mobile-web-app-title) dosadí server z server/brand.js – test/seo.test.js
  assert.match(INDEX, /<!-- brand\b[\s\S]*?<!-- \/brand -->/);
  assert.doesNotMatch(INDEX, /apple-mobile-web-app-title/, 'název jen v brand.js');
  assert.match(INDEX, /<meta name="mobile-web-app-capable" content="yes">/);
  assert.match(INDEX, /<script src="js\/pwa\.js" defer><\/script>/, 'pwa.js odloženě – oprava hlášek fetch je hotová před startem aplikace');
  // barvy, které pwa.js nastaví podle přepínače motivu, = --bg z atlas.css
  const W = loadPwa();
  assert.deepEqual({ ...W.Pwa.THEME }, { dark: themeBg('dark'), light: themeBg('light') });
});

test('server: /sw.js bez mezipaměti s verzí a 304, HEAD; kód aplikace (HTML, JS, CSS) vždy ověřit, obrázky a data s mezipamětí', async () => {
  const r = await fetch(`${base}/sw.js`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal(r.headers.get('cache-control'), 'no-cache', 'nová verze service workeru hned po nasazení');
  const build = r.headers.get('x-atlas-build');
  assert.match(build, /^[0-9a-f]{12}$/);
  assert.equal(r.headers.get('etag'), `"sw-${build}"`);
  const body = await r.text();
  assert.ok(body.includes(`const BUILD = '${build}';`));
  assert.doesNotThrow(() => new vm.Script(body, { filename: 'sw.js' }), 'platný JavaScript');
  const again = await fetch(`${base}/sw.js`, { headers: { 'if-none-match': r.headers.get('etag') } });
  assert.equal(again.status, 304);
  const head = await fetch(`${base}/sw.js`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('x-atlas-build'), build, 'pwa.js zjišťuje verzi na serveru přes HEAD');
  assert.equal(await head.text(), '');

  // neznámá adresa (/neexistujici-stranka) už stránku aplikace nedostane – 404, test/seo.test.js
  for (const p of ['/', '/index.html', '/?zdroj=plocha']) {
    const h = await fetch(`${base}${p}`);
    // service worker se stejnou verzí vezme soubory stránky z uložené sady (sw.js fromCache)
    assert.equal(h.headers.get('x-atlas-build'), build, `${p}: verze stránky`);
    assert.equal(h.status, 200, p);
    assert.match(h.headers.get('content-type'), /^text\/html/, p);
    assert.equal(h.headers.get('cache-control'), 'no-cache', `${p}: HTML se vždy ověří u serveru`);
    // verze aplikace přímo ve stránce (i v uložené kopii) – pwa.js podle ní pozná novou verzi i v aplikaci na ploše
    const html = await h.text();
    assert.ok(html.includes(`<meta name="atlas-build" content="${build}">`), `${p}: stránka nese verzi ${build}`);
    assert.ok(!html.includes('content="dev"'), p);
    const same = await fetch(`${base}${p}`, { headers: { 'if-none-match': h.headers.get('etag') } });
    assert.equal(same.status, 304, `${p}: nezměněná stránka = 304`);
  }
  const headPage = await fetch(`${base}/`, { method: 'HEAD' });
  assert.equal(headPage.status, 200);
  assert.equal(await headPage.text(), '');
  // Kód aplikace vždy ověřit: s max-age by ho otevřený panel po obnovení vzal z paměti bez ptaní (ani service worker
  // by se o požadavku nedozvěděl) a po nasazení by běžel starý kód. Obrázky, písma a data mapy mezipaměť mají dál.
  const cc = async (p) => (await fetch(`${base}${p}`)).headers.get('cache-control');
  for (const p of ['/js/app.js', '/js/pwa.js', '/css/atlas.css', '/css/pwa.css', '/vendor/d3.min.js', '/vendor/maplibre/maplibre-gl.css', '/manifest.webmanifest']) {
    assert.equal(await cc(p), 'no-cache', p);
  }
  assert.equal(await cc('/vendor/countries-110m.json'), 'public, max-age=2592000');
  assert.equal(await cc('/vendor/flags/TwemojiCountryFlags.woff2'), 'public, max-age=2592000');
  assert.equal(await cc('/icons/icon-192.png'), 'public, max-age=60');
  assert.equal(await cc('/data/entry.json'), 'public, max-age=3600');
  // ověření je levné: nezměněný soubor = 304 bez těla
  const app = await fetch(`${base}/js/app.js`);
  const re = await fetch(`${base}/js/app.js`, { headers: { 'if-modified-since': app.headers.get('last-modified') } });
  assert.equal(re.status, 304);
});

test('seznam pro offline: stránka, vše z index.html a data – každý soubor na serveru existuje, žádné API ani cizí weby', async () => {
  const body = await (await fetch(`${base}/sw.js`)).text();
  const list = JSON.parse(body.match(/^const PRECACHE = (\[.*\]);/m)[1]);
  assert.equal(list[0], './');
  const local = [...INDEX.matchAll(/<script src="([^"]+)"/g), ...INDEX.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((x) => x[1]).filter((u) => !/^https?:/.test(u));
  assert.ok(local.length >= 18);
  // skripty a styly pod adresou s otiskem obsahu – stejnou, jakou má stránka od serveru (jinak by je offline nenašla)
  for (const u of local) assert.ok(list.includes(`${u}?v=${contentVersion(readFileSync(path.join(PUB, u)))}`), `v seznamu chybí ${u}?v=…`);
  // + ikony z manifestu (Chrome je čte i offline) a data, která aplikace stahuje za běhu – adresy beze změny
  const icons = ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/icon-96.png'];
  for (const u of ['manifest.webmanifest', 'icons/apple-touch-icon.png', ...icons, ...RUNTIME_ASSETS]) assert.ok(list.includes(u), `v seznamu chybí ${u}`);
  assert.ok(list.every((u) => !/^(?:https?:|\/\/|api\/|data:)/.test(u)), 'jen vlastní soubory, nikdy API');
  assert.ok(list.filter((u) => /\?/.test(u)).every((u) => /^[\w/.-]+\.(?:js|css)\?v=[0-9a-f]{10}$/.test(u)), 'otisk jen u skriptů a stylů');
  assert.equal(new Set(list).size, list.length);
  const page = await (await fetch(`${base}/`)).text();
  const type = { css: /text\/css/, js: /javascript/, json: /application\/json/, png: /image\/png/, webmanifest: /manifest\+json/, woff2: /font\/woff2/, svg: /image\/svg\+xml/ };
  for (const u of list.slice(1)) {
    const res = await fetch(`${base}/${u}`);
    assert.equal(res.status, 200, u);
    assert.match(res.headers.get('content-type'), type[u.split('?')[0].split('.').pop()], `${u}: skutečný soubor, ne náhradní index.html`);
    if (u.includes('?v=')) {
      assert.equal(res.headers.get('cache-control'), 'public, max-age=31536000, immutable', `${u}: otisk sedí s obsahem`);
      assert.ok(page.includes(u), `${u}: stejná adresa jako ve stránce`);
    }
    await res.arrayBuffer();
  }
});

test('seznam pro offline: písma vzhledu Letsi a Caveat (karta ke sdílení) ano, Inter, Sora (starý vzhled) a mapa světa bez knihoven map ne', async () => {
  const body = await (await fetch(`${base}/sw.js`)).text();
  const list = JSON.parse(body.match(/^const PRECACHE = (\[.*\]);/m)[1]);
  assert.match(read('public/css/atlas.css'), /inter-v20-latin\.woff2/, 'styly je dál nabízejí – vyřadit je musí seznam');
  assert.deepEqual(list.filter((u) => /^vendor\/fonts\/(?:inter|sora)-/.test(u)), []);
  assert.ok(!list.includes('vendor/countries-110m.json'));
  assert.ok(!RUNTIME_ASSETS.some((u) => /countries-110m|inter-|sora-/.test(u)));
  for (const f of ['onest-400', 'onest-700', 'unbounded-600', 'unbounded-700']) assert.ok(list.includes(`vendor/fonts/letsi/${f}.woff2`), `v seznamu chybí ${f}`);
  assert.ok(list.includes('vendor/fonts/caveat-v23-700-latin.woff2') && list.includes('vendor/fonts/caveat-v23-700-latin-ext.woff2'));
});

test('verze v adrese: stránka má skripty a styly s otiskem obsahu → Cloudflare i prohlížeč je drží napořád; jiný otisk a holá adresa jako dřív', async () => {
  const res = await fetch(`${base}/`);
  const page = await res.text();
  const urls = [...page.matchAll(/<script src="([^"]+)"/g), ...page.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((x) => x[1]).filter((u) => !/^https?:/.test(u));
  const later = page.match(/<script src="js\/lazy\.js\?v=\w+" data-later="([^"]+)" data-files="([^"]+)">/);
  assert.ok(later, 'lazy.js: seznamy s otiskem');
  const all = [...urls, ...later[1].split(' '), ...later[2].split(' ')];
  assert.ok(all.length >= 40, String(all.length));
  for (const u of all) {
    const [file, v] = u.split('?v=');
    assert.equal(v, contentVersion(readFileSync(path.join(PUB, file))), `${u}: otisk = obsah souboru`);
  }
  // vložené skripty (CSP s jejich otisky) se nemění: stránka = index.html jen s ?v= navíc
  assert.deepEqual(inlineScriptHashes(page), inlineScriptHashes(INDEX));
  for (const h of inlineScriptHashes(page)) assert.ok(res.headers.get('content-security-policy').includes(h), h);

  const get = (u, headers = {}) => fetch(`${base}/${u}`, { headers: { 'accept-encoding': 'br', ...headers } });
  const app = all.find((u) => u.startsWith('js/app.js?v='));
  const a = await get(app);
  assert.equal(a.status, 200);
  assert.equal(a.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(a.headers.get('x-atlas-hash'), app.split('?v=')[1], 'potvrzení obsahu pro service worker');
  assert.equal(a.headers.get('content-encoding'), 'br', 'komprese jako dřív');
  assert.equal(a.headers.get('vary'), 'Accept-Encoding');
  const body = Buffer.from(await a.arrayBuffer());
  assert.deepEqual(body, readFileSync(path.join(PUB, 'js/app.js')), 'fetch brotli rozbalí sám');
  // ověření (304) i s otiskem: obnovená doba v mezipaměti
  const same = await get(app, { 'if-none-match': a.headers.get('etag') });
  assert.equal(same.status, 304);
  assert.equal(same.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  // stará stránka (service worker, mezipaměť) chce soubor bez otisku nebo s jiným: dnešní obsah, ale no-cache –
  // do mezipaměti napořád se nesmí dostat jiný obsah, než jaký otisk slibuje
  for (const u of ['js/app.js', 'js/app.js?v=0123456789', 'js/app.js?v=', 'js/app.js?x=1', `js/app.js?v=${app.split('?v=')[1].toUpperCase()}`]) {
    const r = await get(u);
    assert.equal(r.status, 200, u);
    assert.equal(r.headers.get('cache-control'), 'no-cache', u);
    assert.equal(r.headers.get('x-atlas-hash'), null, u);
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), readFileSync(path.join(PUB, 'js/app.js')), u);
  }
  // knihovny map (data-files) a styly stejně
  for (const u of [...later[2].split(' '), urls.find((x) => x.startsWith('css/atlas.css?v='))]) {
    const r = await get(u);
    assert.equal(r.headers.get('cache-control'), 'public, max-age=31536000, immutable', u);
    await r.arrayBuffer();
  }
  // otisk u obrázku nebo neexistujícího souboru nic nemění
  assert.equal((await get('icons/icon-192.png?v=0123456789')).headers.get('cache-control'), 'public, max-age=60');
  assert.equal((await get('js/neexistuje.js?v=0123456789')).status, 404);
});

test('server/lib/pwa.js: seznam z index.html, verze podle obsahu (ne času změny), přejmenovaný i smazaný soubor', () => {
  assert.deepEqual(shellAssets(`<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?x" rel="stylesheet">
    <link rel="icon" href="data:image/svg+xml,x"><link rel="stylesheet" href="./css/a.css"><link rel='manifest' href='m.webmanifest'>
    <link rel="apple-touch-icon" href="/icons/t.png"><script src="js/a.js" defer></script><script>inline()</script><script src="//cdn.example/x.js"></script>
    <script src=js/b.js></script><script src="js/a.js"></script><a href="js/c.js">`),
  ['css/a.css', 'm.webmanifest', 'icons/t.png', 'js/a.js', 'js/b.js']);

  const tmp = mkdtempSync(path.join(os.tmpdir(), 'atlas-pwa-'));
  try {
    const pub = path.join(tmp, 'public'), data = path.join(tmp, 'data');
    mkdirSync(path.join(pub, 'js'), { recursive: true });
    mkdirSync(data);
    copyFileSync(path.join(PUB, 'sw.js'), path.join(pub, 'sw.js'));
    writeFileSync(path.join(pub, 'index.html'), '<link rel="stylesheet" href="css/chybi.css"><script src="js/a.js"></script><link rel="manifest" href="app.webmanifest">');
    writeFileSync(path.join(pub, 'js/a.js'), 'console.log(1)');
    mkdirSync(path.join(pub, 'i'));
    writeFileSync(path.join(pub, 'i/a.png'), 'png');
    writeFileSync(path.join(pub, 'app.webmanifest'), JSON.stringify({ icons: [{ src: 'i/a.png' }, { src: 'https://cdn.example/x.png' }, { src: 'i/chybi.png' }], shortcuts: [{ icons: [{ src: '/i/a.png' }] }] }));
    writeFileSync(path.join(data, 'countries.json'), '[]');
    const dirs = { publicDir: pub, dataDir: data };
    const v1 = serviceWorker(dirs);
    const a1 = `js/a.js?v=${contentVersion('console.log(1)')}`;
    assert.deepEqual(v1.precache, ['./', a1, 'app.webmanifest', 'i/a.png', 'data/countries.json'],
      'skript s otiskem obsahu; ikony z manifestu ano (cizí a chybějící ne); chybějící soubory (css, entry.json, mapa) se neukládají – instalace nespadne na 404');
    assert.equal(v1.html, `<link rel="stylesheet" href="css/chybi.css"><script src="${a1}"></script><link rel="manifest" href="app.webmanifest">`,
      'stránka se stejnými adresami jako seznam; chybějící soubor a manifest beze změny');
    assert.ok(v1.body.toString().includes(`const BUILD = '${v1.build}';`));
    // stejný obsah, jiný čas změny (nové nasazení) → stejná verze i adresa
    utimesSync(path.join(pub, 'js/a.js'), new Date(), new Date(Date.now() + 5000));
    assert.equal(serviceWorker(dirs).build, v1.build);
    assert.equal(serviceWorker(dirs).precache[1], a1);
    // změna obsahu → nová verze a nová adresa souboru (stará kopie z mezipaměti se pod ni nedostane)
    writeFileSync(path.join(pub, 'js/a.js'), 'console.log(2)');
    const v2 = serviceWorker(dirs);
    assert.notEqual(v2.build, v1.build);
    assert.ok(!v2.body.equals(v1.body), 'jiný sw.js → prohlížeč nainstaluje nový service worker');
    assert.equal(v2.precache[1], `js/a.js?v=${contentVersion('console.log(2)')}`);
    assert.ok(v2.html.includes(`src="${v2.precache[1]}"`));
    // přejmenovaný skript: seznam se řídí index.html
    renameSync(path.join(pub, 'js/a.js'), path.join(pub, 'js/app-2.js'));
    writeFileSync(path.join(pub, 'index.html'), '<script src="js/app-2.js"></script>');
    assert.deepEqual(serviceWorker(dirs).precache, ['./', `js/app-2.js?v=${contentVersion('console.log(2)')}`, 'data/countries.json']);
    assert.deepEqual(manifestIcons('{"icons":[{"src":"../x.png"},{"src":"a.png"}]}', 'm/app.webmanifest'), ['x.png', 'm/a.png'], 'vůči adrese manifestu');
    assert.deepEqual(manifestIcons('nesmysl'), []);
    // data mimo public/ jsou ve verzi taky
    const v3 = serviceWorker(dirs).build;
    writeFileSync(path.join(data, 'countries.json'), '[{}]');
    assert.notEqual(serviceWorker(dirs).build, v3);
    // data/… jako server: countries.json ze složky data/ (i když je kopie v public/data/), pretrip.json z public/data/
    mkdirSync(path.join(pub, 'data'));
    writeFileSync(path.join(pub, 'data/pretrip.json'), '{}');
    writeFileSync(path.join(pub, 'data/countries.json'), 'stara kopie');
    const v4 = serviceWorker(dirs);
    assert.deepEqual(v4.precache, ['./', `js/app-2.js?v=${contentVersion('console.log(2)')}`, 'data/countries.json', 'data/pretrip.json']);
    writeFileSync(path.join(data, 'countries.json'), '[{},{}]');
    assert.notEqual(serviceWorker(dirs).build, v4.build, 'verze se řídí tím, co server opravdu posílá');
    // oprava samotného sw.js → nová verze, tedy nová mezipaměť: starou i s případnou špatně uloženou stránkou smaže aktivace
    const v5 = serviceWorker(dirs).build;
    writeFileSync(path.join(pub, 'sw.js'), `${read('public/sw.js')}\n// oprava\n`);
    assert.notEqual(serviceWorker(dirs).build, v5);
    // sw.js bez řádků pro dosazení = chyba (test na serveru by ji odhalil dřív než prohlížeč)
    writeFileSync(path.join(pub, 'sw.js'), 'self.addEventListener("fetch", () => {});');
    assert.throws(() => serviceWorker(dirs), /const BUILD/);
    // stránka se pak pošle bez verze i bez otisků v adresách – soubory server dá i tak (s no-cache), aplikace funguje
    const res = { writeHead(status, headers) { Object.assign(this, { status, headers }); }, end(b) { this.body = String(b); } };
    const err = console.error;
    console.error = () => {};
    try {
      serveIndex({ method: 'GET', headers: {} }, res, dirs);
    } finally {
      console.error = err;
    }
    assert.equal(res.status, 200);
    assert.equal(res.body, '<script src="js/app-2.js"></script>');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('versionAssets: otisk jen u místních skriptů a stylů (i v data-later / data-files), vše ostatní beze změny', () => {
  const v = (rel) => ({ 'js/a.js': '1111111111', 'js/b.js': '2222222222', 'css/a.css': '3333333333', 'vendor/m.js': '4444444444', 'vendor/m.css': '5555555555' })[rel] || null;
  const html = `<link rel="stylesheet" href="css/a.css" media="(min-width:1024px)"><link rel='stylesheet' href='./css/a.css'><link rel=stylesheet href=css/a.css>
<link rel="icon" href="js/a.js"><link rel="manifest" href="m.webmanifest"><link rel="preload" href="css/a.css" as="style"><link href="https://fonts.googleapis.com/css2?x" rel="stylesheet">
<script src="js/a.js" defer></script><script src="/js/b.js"></script><script src="js/chybi.js"></script><script src="js/a.js?x=1"></script><script src="//cdn.example/x.js"></script>
<script src="js/a.js" data-later="js/b.js  js/chybi.js https://cdn.example/y.js" data-files="vendor/m.js vendor/m.css"></script>
<script>var s = '<script src="js/a.js"><\\/script>'; // href="css/a.css"</script><a href="css/a.css">css/a.css</a><img src="js/a.js">
<!-- <script src="js/a.js"></script> -->`;
  const out = versionAssets(html, v);
  assert.equal(out, `<link rel="stylesheet" href="css/a.css?v=3333333333" media="(min-width:1024px)"><link rel='stylesheet' href='./css/a.css?v=3333333333'><link rel=stylesheet href=css/a.css?v=3333333333>
<link rel="icon" href="js/a.js"><link rel="manifest" href="m.webmanifest"><link rel="preload" href="css/a.css" as="style"><link href="https://fonts.googleapis.com/css2?x" rel="stylesheet">
<script src="js/a.js?v=1111111111" defer></script><script src="/js/b.js?v=2222222222"></script><script src="js/chybi.js"></script><script src="js/a.js?x=1"></script><script src="//cdn.example/x.js"></script>
<script src="js/a.js?v=1111111111" data-later="js/b.js?v=2222222222 js/chybi.js https://cdn.example/y.js" data-files="vendor/m.js?v=4444444444 vendor/m.css?v=5555555555"></script>
<script>var s = '<script src="js/a.js"><\\/script>'; // href="css/a.css"</script><a href="css/a.css">css/a.css</a><img src="js/a.js">
<!-- <script src="js/a.js"></script> -->`);
  // vložený skript beze změny → CSP stránky (otisky vložených skriptů) platí dál
  assert.deepEqual(inlineScriptHashes(out), inlineScriptHashes(html));
  // bez otisků (soubory nejsou) stránka beze změny
  assert.equal(versionAssets(INDEX, () => null), INDEX);
});

/* ---------- service worker ve falešném prostředí (node:vm) ---------- */
const SCOPE = 'https://atlas.test/';
class BasicResponse extends Response {
  get type() { return 'basic'; } // odpověď ze stejného původu jako v prohlížeči
}
function loadSw(src = read('public/sw.js')) {
  const handlers = {}, calls = { skip: 0, claim: 0 }, store = new Map(), puts = [];
  const net = { offline: false, delay: 0, files: {}, log: [], putFails: false };
  const keyOf = (r) => (typeof r === 'string' ? new URL(r, SCOPE).href : r.url).split('#')[0];
  const caches = {
    async open(name) {
      if (!store.has(name)) store.set(name, new Map());
      const m = store.get(name);
      return {
        put: async (r, res) => {
          if (net.putFails) throw new Error('QuotaExceededError');
          puts.push(keyOf(r));
          m.set(keyOf(r), await res.text());
        },
        match: async (r) => (m.has(keyOf(r)) ? new BasicResponse(m.get(keyOf(r)), { status: 200 }) : undefined),
      };
    },
    keys: async () => [...store.keys()],
    delete: async (n) => store.delete(n),
  };
  class Request {
    constructor(input, init = {}) {
      const src = typeof input === 'string' ? { url: new URL(input, SCOPE).href, method: 'GET', mode: 'cors' } : input;
      Object.assign(this, { url: src.url, method: init.method || src.method || 'GET', mode: init.mode || src.mode, cache: init.cache || src.cache || 'default', redirect: init.redirect || src.redirect || 'follow' });
    }
  }
  const ctx = {
    caches, Request, Response, Headers, URL, console, setTimeout, clearTimeout, crypto, btoa, TextEncoder,
    async fetch(req) {
      net.log.push(req);
      if (net.delay) await new Promise((r) => setTimeout(r, net.delay));
      if (net.offline) throw new TypeError('Failed to fetch');
      const f = net.files[req.url];
      return f ? new BasicResponse(f.body, { status: f.status || 200, headers: { 'content-type': f.type || 'text/javascript', ...f.headers } }) : new BasicResponse('', { status: 404 });
    },
    addEventListener: (type, fn) => { handlers[type] = fn; },
    registration: { scope: SCOPE },
    skipWaiting: async () => { calls.skip++; },
    clients: { claim: async () => { calls.claim++; } },
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'sw.js' });
  const event = (type, extra = {}) => {
    const ev = { ...extra, waits: [], responded: null, waitUntil(p) { this.waits.push(p); }, respondWith(p) { this.responded = Promise.resolve(p); } };
    handlers[type](ev);
    return ev;
  };
  return { ctx, handlers, calls, store, puts, net, event, CACHE: vm.runInContext('CACHE', ctx) };
}
const req = (url, { method = 'GET', mode = 'no-cors', headers = new Headers() } = {}) => ({ url: new URL(url, SCOPE).href, method, mode, headers, cache: 'default' });

test('service worker – směrování (čistá funkce): API, POST, cizí weby a sw.js nechá být; stránka a soubory aplikace síť → offline kopie', () => {
  const { ctx } = loadSw();
  const route = (url, opts, scope = SCOPE) => ctx.route(req(url, opts), scope);
  for (const u of ['/api/search', '/api/places?q=brno', '/api/health', '/api/climate?cc=TH', '/api', '/healthz', '/sw.js']) {
    assert.equal(route(u), null, `${u}: do API se service worker neplete (nikdy ho neuloží)`);
    assert.equal(route(u, { mode: 'navigate' }), null, `${u}: ani při otevření v panelu`);
  }
  assert.equal(route('/api/search', { method: 'POST', mode: 'cors' }), null);
  assert.equal(route('/api/itinerary', { method: 'POST', mode: 'cors' }), null);
  assert.equal(route('/', { method: 'POST', mode: 'navigate' }), null, 'jen GET');
  assert.equal(route('/js/app.js', { method: 'HEAD' }), null);
  // stránky serveru – krátký odkaz na cestu a pozvánka (náhled a přesměrování na /#s=…, /#jed=…), právní texty
  // (server/lib/pravni.js) a obsahové stránky (země, kam v měsíci, trasy) – nejsou aplikace: navigace 'server' (jen síť,
  // nic se neukládá – uložené by se offline otevíraly místo aplikace), jiný požadavek na ně se service workeru netýká
  for (const u of ['/c/Ab3kQ9xZ', '/c/Ab3kQ9xZ?fbclid=1', '/j/eyJkIjoiTGlzYWJvbiJ9', '/soukromi', '/podminky', '/zeme', '/zeme/portugalsko', '/kam-v-breznu', '/letenky/praha-barcelona']) {
    assert.equal(route(u, { mode: 'navigate' }), 'server', u);
    assert.equal(route(u), null, u);
  }
  // stránka Statistiky pro majitele a soubory obsahových stránek: service worker se do nich neplete vůbec
  for (const u of ['/statistiky.html?dni=7', '/js/statistiky.js', '/obsah/obsah.css', '/obsah/foto/pt.webp']) {
    assert.equal(route(u, { mode: 'navigate' }), null, u);
    assert.equal(route(u), null, u);
  }
  for (const u of ['/zemekoule', '/kam', '/letenky', '/letenkyx']) assert.equal(route(u, { mode: 'navigate' }), 'page', `${u}: jen přesná adresa`);
  assert.equal(route('/css/c/x.css'), 'asset', 'jen /c/ na začátku rozsahu');
  for (const u of ['https://tiles.openfreemap.org/planet/1/2/3.pbf', 'https://fonts.googleapis.com/css2?family=Inter', 'https://fonts.gstatic.com/s/inter.woff2',
    'https://api.open-meteo.com/v1/forecast?x=1', 'https://www.booking.com/x', 'http://atlas.test/js/app.js', 'https://atlas.test:8443/js/app.js']) {
    assert.equal(route(u), null, `${u}: cizí web beze změny`);
  }
  assert.equal(route('/vendor/maplibre/maplibre-gl.js', { headers: new Headers({ range: 'bytes=0-99' }) }), null, 'Range se neukládá');
  for (const u of ['/', '/?zdroj=plocha', '/index.html', '/neznama-adresa']) assert.equal(route(u, { mode: 'navigate' }), 'page', u);
  for (const u of ['/js/app.js', '/js/pwa.js', '/css/atlas.css', '/vendor/d3.min.js', '/data/countries.json', '/data/entry.json', '/manifest.webmanifest', '/icons/icon-192.png', '/apis.js', '/js/api/x.js']) {
    assert.equal(route(u), 'asset', u);
  }
  assert.equal(route('/data/countries.json', { mode: 'cors' }), 'asset', 'fetch() aplikace');
  // aplikace pod podadresou: API i rozsah se počítají od ní
  const sub = 'https://atlas.test/atlas/';
  assert.equal(route('/atlas/api/search', {}, sub), null);
  assert.equal(route('/atlas/js/app.js', {}, sub), 'asset');
  assert.equal(route('/atlas/zeme/portugalsko', { mode: 'navigate' }, sub), 'server');
  assert.equal(route('/jina/js/app.js', {}, sub), null, 'mimo rozsah');
  assert.equal(ctx.route({ method: 'GET', url: 'nesmysl' }, SCOPE), null);
});

test('service worker: pomalá síť nebo uspaný server → uložená stránka a k ní soubory z uložené sady; jiné stránky dál ze sítě', async () => {
  const src = read('public/sw.js').replace(/^const BUILD = .*$/m, "const BUILD = 'v1';")
    .replace(/^const PRECACHE = .*$/m, `const PRECACHE = ${JSON.stringify(['./', 'js/app.js'])};`)
    .replace(/^const PAGE_TIMEOUT = .*$/m, 'const PAGE_TIMEOUT = 30;');
  const sw = loadSw(src);
  const { net, event, handlers } = sw;
  const file = (p, body, type = 'text/javascript') => { net.files[SCOPE + p] = { body, type }; };
  const text = async (ev) => (await ev.responded).text();
  const ask = (id) => new Promise((resolve) => handlers.message({ data: 'atlas-served', ports: [{ postMessage: resolve }], source: { id } }));
  // stránka aplikace od našeho serveru má vždy svou verzi (server/lib/pwa.js serveIndex)
  const page = (build) => { net.files[SCOPE] = { body: `<html>${build}</html>`, type: 'text/html; charset=utf-8', headers: { 'x-atlas-build': build } }; };
  page('v1');
  file('js/app.js', 'app v1');
  await Promise.all(event('install').waits);

  // na serveru je nová verze, ale odpovídá pomalu (probouzí se)
  page('v2');
  file('js/app.js', 'app v2');
  net.delay = 150;
  assert.equal(await text(event('fetch', { request: req('/', { mode: 'navigate' }), resultingClientId: 'c1' })), '<html>v1</html>', 'po PAGE_TIMEOUT uložená stránka');
  assert.equal(await text(event('fetch', { request: req('/js/app.js'), clientId: 'c1' })), 'app v1', 'její soubory z uložené sady – stejná verze, žádná směs');
  assert.equal(await ask('c1'), 'cache', 'pwa.js se dozví, že stránka je z uložené kopie (verzi ověří, až server odpoví)');
  assert.equal(await text(event('fetch', { request: req('/js/app.js'), clientId: 'c2' })), 'app v2', 'stránka ze sítě: soubory dál ze sítě');
  assert.equal(await ask('c2'), 'network');
  assert.equal(await text(event('fetch', { request: req('/js/novy.js'), clientId: 'c1' })), '', 'co v uložené sadě není, jde ze sítě (tady 404)');

  // server vrací chybu (5xx při probouzení): uložená stránka místo chybové
  net.delay = 0;
  net.files[SCOPE] = { body: 'Service Unavailable', type: 'text/html', status: 503 };
  assert.equal(await text(event('fetch', { request: req('/', { mode: 'navigate' }), resultingClientId: 'c4' })), '<html>v1</html>');
  assert.equal(await ask('c4'), 'cache');
  page('v2');

  // rychlá síť: jako dřív vždy ze sítě
  assert.equal(await text(event('fetch', { request: req('/', { mode: 'navigate' }), resultingClientId: 'c3' })), '<html>v2</html>');
  assert.equal(await ask('c3'), 'network');

  // první návštěva (nic uloženého) a pomalá síť: počká na síť
  const fresh = loadSw(src);
  fresh.net.files = net.files;
  fresh.net.delay = 80;
  assert.equal(await text(fresh.event('fetch', { request: req('/', { mode: 'navigate' }), resultingClientId: 'x' })), '<html>v2</html>');
});

test('service worker: „Obnovit“ na pomalé síti (atlas-fresh) – příští stránka ze sítě, ne zase uložená stará verze; jen jednou, offline dál uložená', async () => {
  const src = read('public/sw.js').replace(/^const BUILD = .*$/m, "const BUILD = 'v1';")
    .replace(/^const PRECACHE = .*$/m, `const PRECACHE = ${JSON.stringify(['./', 'js/app.js'])};`)
    .replace(/^const PAGE_TIMEOUT = .*$/m, 'const PAGE_TIMEOUT = 30;');
  const sw = loadSw(src);
  const { net, event, handlers } = sw;
  const file = (p, body, type = 'text/javascript') => { net.files[SCOPE + p] = { body, type }; };
  const open = async (id) => (await event('fetch', { request: req('/', { mode: 'navigate' }), resultingClientId: id }).responded).text();
  const fresh = () => new Promise((resolve) => handlers.message({ data: 'atlas-fresh', ports: [{ postMessage: resolve }] }));
  const page = (build) => { net.files[SCOPE] = { body: `<html>${build}</html>`, type: 'text/html; charset=utf-8', headers: { 'x-atlas-build': build } }; };
  page('v1');
  file('js/app.js', 'app v1');
  await Promise.all(event('install').waits);
  page('v2'); // nasazená nová verze – pod uloženou v1 se neuloží
  net.delay = 120;
  assert.equal(await open('a'), '<html>v1</html>', 'pomalá síť: uložená stránka (pwa.js pak nabídne „Obnovit“)');
  assert.equal(await fresh(), 'ok');
  assert.equal(await open('b'), '<html>v2</html>', 'po „Obnovit“ počká na síť – nová verze, nabídka zmizí');
  assert.equal(await open('c'), '<html>v1</html>', 'jen jednou – další otevření zase rychle z uložené kopie');
  net.offline = true;
  await fresh();
  assert.equal(await open('d'), '<html>v1</html>', 'offline i po „Obnovit“ uložená stránka');
  assert.match(read('public/js/pwa.js'), /onclick = \(\) => reloadFresh\(\)/, 'tlačítko Obnovit posílá atlas-fresh');
});

test('service worker: uspaný server (aplikace se serveru dlouho neptala) → uložená stránka hned, bez čekání PAGE_TIMEOUT; čas posledního požadavku přežije uspání service workeru', async () => {
  const src = read('public/sw.js').replace(/^const BUILD = .*$/m, "const BUILD = 'v1';")
    .replace(/^const PRECACHE = .*$/m, `const PRECACHE = ${JSON.stringify(['./', 'js/app.js'])};`)
    .replace(/^const PAGE_TIMEOUT = .*$/m, 'const PAGE_TIMEOUT = 400;')
    .replace(/^const ASLEEP_AFTER = .*$/m, 'const ASLEEP_AFTER = 60;');
  const sw = loadSw(src);
  const { net, event, store } = sw;
  const file = (p, body, type = 'text/javascript') => { net.files[SCOPE + p] = { body, type }; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // různý obsah stránky se stejnou verzí (X-Atlas-Build) – ukládá se poslední ze sítě
  const page = (body) => { net.files[SCOPE] = { body, type: 'text/html; charset=utf-8', headers: { 'x-atlas-build': 'v1' } }; };
  page('<html>v1</html>');
  file('js/app.js', 'app v1');
  await Promise.all(event('install').waits);
  // ze sítě by přišla v2 za 150 ms – dřív než PAGE_TIMEOUT, takže bez zkratky by vyhrála síť
  page('<html>v2</html>');
  net.delay = 150;
  const open = async (worker, id) => {
    const ev = worker.event('fetch', { request: req('/', { mode: 'navigate' }), resultingClientId: id });
    const body = await (await ev.responded).text();
    await Promise.all(ev.waits);
    return body;
  };
  assert.equal(await open(sw, 'a'), '<html>v1</html>', 'o žádném požadavku nevíme (server spí) → uložená stránka hned');
  assert.equal(await open(sw, 'b'), '<html>v2</html>', 'serveru jsme se právě ptali (je vzhůru) → stránka ze sítě jako dřív');
  await wait(100);
  event('fetch', { request: req('/api/health', { mode: 'cors' }) });
  assert.equal(await open(sw, 'c'), '<html>v2</html>', 'požadavek na API před chvílí → server vzhůru');
  event('fetch', { request: req('https://fonts.googleapis.com/css2?family=Inter', { mode: 'cors' }) });
  await wait(100);
  page('<html>v3</html>');
  assert.equal(await open(sw, 'd'), '<html>v2</html>', 'dlouho nic (cizí weby se nepočítají) → zase uložená stránka (poslední ze sítě) hned');

  // čas posledního požadavku je i v mezipaměti: service worker, kterého prohlížeč mezitím uspal, ho převezme
  assert.ok(Date.now() - Number(store.get('atlas-seen').get(SCOPE)) < 1000);
  const again = loadSw(src);
  Object.assign(again.net, { files: net.files, delay: 150 });
  again.store.set('atlas-v1', store.get('atlas-v1'));
  again.store.set('atlas-seen', new Map([[SCOPE, String(Date.now())]]));
  assert.equal(await open(again, 'e'), '<html>v3</html>');
  // nová verze maže staré mezipaměti verzí, čas posledního požadavku nechá
  await Promise.all(event('activate').waits);
  assert.ok(store.has('atlas-seen'));
});

test('service worker v akci: instalace ze sítě s ověřením, aktivace smaže staré verze, síť má vždy přednost, offline kopie, API nikdy', async () => {
  const precache = ['./', 'js/app.js', 'css/atlas.css', 'data/countries.json', 'js/smazany.js'];
  const sw = loadSw(read('public/sw.js').replace(/^const BUILD = .*$/m, "const BUILD = 'v2';").replace(/^const PRECACHE = .*$/m, `const PRECACHE = ${JSON.stringify(precache)};`));
  const { net, store, calls, event } = sw;
  assert.equal(sw.CACHE, 'atlas-v2');
  const file = (p, body, type = 'text/javascript', status = 200) => { net.files[SCOPE + p] = { body, type, status }; };
  const page = (p, body) => { net.files[SCOPE + p] = { body, type: 'text/html; charset=utf-8', headers: { 'x-atlas-build': 'v2' } }; };
  page('', '<html>v2</html>');
  file('js/app.js', 'app v2');
  file('css/atlas.css', 'css v2', 'text/css');
  file('data/countries.json', '[2]', 'application/json');
  // js/smazany.js na serveru není (404) → přeskočit, instalace nespadne

  // instalace
  store.set('atlas-v1', new Map([[SCOPE + 'js/app.js', 'app v1']]));
  store.set('cizi-mezipamet', new Map([['x', 'y']]));
  const inst = event('install');
  await Promise.all(inst.waits);
  const v2 = store.get('atlas-v2');
  assert.deepEqual([...v2.keys()].sort(), [SCOPE, `${SCOPE}css/atlas.css`, `${SCOPE}data/countries.json`, `${SCOPE}js/app.js`]);
  assert.equal(v2.get(`${SCOPE}js/app.js`), 'app v2');
  assert.ok(net.log.every((r) => r.cache === 'no-cache'), 'instalace bere soubory ze sítě s ověřením, ne z mezipaměti prohlížeče');
  assert.equal(calls.skip, 1);
  // aktivace: staré verze ATLASu pryč, cizí mezipaměť zůstane, převzetí otevřených stránek
  const act = event('activate');
  await Promise.all(act.waits);
  assert.deepEqual([...store.keys()].sort(), ['atlas-v2', 'cizi-mezipamet']);
  assert.equal(calls.claim, 1);

  const run = async (r) => {
    const ev = event('fetch', { request: r });
    const res = ev.responded && (await ev.responded);
    await Promise.all(ev.waits);
    return { ev, res, text: res ? await res.text() : null };
  };
  // API: service worker se nepřihlásí (respondWith ne) – nic se neuloží, offline selže v aplikaci
  for (const r of [req('/api/search', { method: 'POST', mode: 'cors' }), req('/api/places?q=x', { mode: 'cors' }), req('https://tiles.openfreemap.org/1/2/3.pbf', { mode: 'cors' })]) {
    const { ev } = await run(r);
    assert.equal(ev.responded, null, r.url);
  }
  assert.ok([...store.get('atlas-v2').keys()].every((k) => !k.includes('/api/')));

  // online: vždy síť (i když je kopie uložená), s ověřením u serveru; nová verze souboru přepíše uloženou
  net.log.length = 0;
  file('js/app.js', 'app v3');
  let x = await run(req('/js/app.js'));
  assert.equal(x.text, 'app v3', 'síť má přednost před uloženou kopií');
  assert.equal(net.log[0].cache, 'no-cache');
  assert.equal(store.get('atlas-v2').get(`${SCOPE}js/app.js`), 'app v3', 'uložená kopie aktualizovaná');
  // navigace: nový požadavek s ověřením; HTML se ukládá jen jednou, pod adresou aplikace
  page('?zdroj=plocha', '<html>v3</html>');
  x = await run(req('/?zdroj=plocha', { mode: 'navigate' }));
  assert.equal(x.text, '<html>v3</html>');
  assert.deepEqual([net.log.at(-1).cache, net.log.at(-1).redirect], ['no-cache', 'manual']);
  assert.equal(store.get('atlas-v2').get(SCOPE), '<html>v3</html>');
  assert.ok(!store.get('atlas-v2').has(`${SCOPE}?zdroj=plocha`));
  // chybová odpověď se neukládá a uložená kopie zůstane
  file('css/atlas.css', 'chyba', 'text/plain', 500);
  x = await run(req('/css/atlas.css'));
  assert.equal(x.res.status, 500, 'online se chyba serveru ukáže, kopie z mezipaměti ne');
  assert.equal(store.get('atlas-v2').get(`${SCOPE}css/atlas.css`), 'css v2');
  // místo souboru přijde stránka se stavem 200 (wifi s přihlášením) – pod adresu souboru se neukládá
  file('apple-touch-icon-precomposed.png', '<html>v3</html>', 'text/html; charset=utf-8');
  x = await run(req('/apple-touch-icon-precomposed.png'));
  assert.equal(x.res.status, 200);
  assert.ok(!store.get('atlas-v2').has(`${SCOPE}apple-touch-icon-precomposed.png`));
  // neznámá adresa: server pošle stránku 404 (seo.js) – online ji service worker ukáže beze změny a neuloží (uložená
  // stránka aplikace zůstane), offline na ni dá uloženou stránku aplikace jako na každou jinou adresu
  file('neznama-stranka', '<html>404</html>', 'text/html; charset=utf-8', 404);
  x = await run(req('/neznama-stranka', { mode: 'navigate' }));
  assert.deepEqual([x.res.status, x.text], [404, '<html>404</html>']);
  assert.equal(store.get('atlas-v2').get(SCOPE), '<html>v3</html>', 'stránka 404 nepřepíše uloženou stránku aplikace');
  assert.ok(!store.get('atlas-v2').has(`${SCOPE}neznama-stranka`));

  // offline: uložené kopie, stránka pod libovolnou adresou = poslední uložená stránka aplikace
  net.offline = true;
  assert.equal((await run(req('/js/app.js'))).text, 'app v3');
  assert.equal((await run(req('/data/countries.json', { mode: 'cors' }))).text, '[2]');
  assert.equal((await run(req('/#planner', { mode: 'navigate' }))).text, '<html>v3</html>');
  assert.equal((await run(req('/?zdroj=plocha', { mode: 'navigate' }))).text, '<html>v3</html>');
  assert.equal((await run(req('/neznama-stranka', { mode: 'navigate' }))).text, '<html>v3</html>');
  await assert.rejects(run(req('/vendor/maplibre/maplibre-gl.js')), /Failed to fetch/, 'neuložený soubor offline selže jako bez service workeru');
  const api = await run(req('/api/search', { method: 'POST', mode: 'cors' }));
  assert.equal(api.ev.responded, null, 'API offline: prohlížeč request odmítne a aplikace ukáže svou hlášku');

  // stránka otevřená offline se ptá na verzi uložené kopie
  let answer = null;
  sw.handlers.message({ data: 'atlas-build', ports: [{ postMessage: (m) => { answer = m; } }] });
  assert.equal(answer, 'v2');
});

test('písma vzhledu Letsi: vzhled je výchozí, proto jsou v sadě pro instalaci; service worker je i bez ní uloží po prvním stažení a po nové verzi znovu', async () => {
  const fonts = [...read('public/css/letsi.css').matchAll(/url\(\.\.\/(vendor\/fonts\/letsi\/[^)]+\.woff2)\)/g)].map((m) => m[1]);
  assert.equal(fonts.length, 6);
  // v seznamu ze serveru (cssAssets z css/letsi.css): offline hned po první návštěvě, ne až po prvním použití písma
  const list = JSON.parse((await (await fetch(`${base}/sw.js`)).text()).match(/^const PRECACHE = (\[.*\]);/m)[1]);
  for (const f of fonts) assert.ok(list.includes(f), `v sadě chybí ${f}`);

  const src = (build) => read('public/sw.js').replace(/^const BUILD = .*$/m, `const BUILD = '${build}';`).replace(/^const PRECACHE = .*$/m, `const PRECACHE = ${JSON.stringify(['./'])};`);
  const sw = loadSw(src('v1'));
  const { net, store, event } = sw;
  net.files[SCOPE] = { body: '<html>v1</html>', type: 'text/html; charset=utf-8', headers: { 'x-atlas-build': 'v1' } };
  for (const f of fonts) net.files[SCOPE + f] = { body: `písmo ${f}`, type: 'font/woff2' };
  await Promise.all(event('install').waits);
  await Promise.all(event('activate').waits);
  assert.ok(fonts.every((f) => !store.get('atlas-v1').has(SCOPE + f)), 'instalace písma Letsi nestahuje');
  const run = async (worker, f) => {
    const ev = worker.event('fetch', { request: req(`/${f}`, { mode: 'cors' }) }); // @font-face ze stejného původu
    assert.ok(ev.responded, `${f}: service worker se o písmo postará`);
    const res = await ev.responded;
    await Promise.all(ev.waits);
    return res.text();
  };

  // první použití vzhledu online: ze sítě a uložit
  for (const f of fonts) assert.equal(await run(sw, f), `písmo ${f}`);
  for (const f of fonts) assert.equal(store.get('atlas-v1').get(SCOPE + f), `písmo ${f}`, `${f} uložené po prvním stažení`);
  // chybějící písmo (404) se neuloží
  delete net.files[SCOPE + fonts[0]];
  store.get('atlas-v1').delete(SCOPE + fonts[0]);
  await run(sw, fonts[0]);
  assert.ok(!store.get('atlas-v1').has(SCOPE + fonts[0]));
  net.files[SCOPE + fonts[0]] = { body: `písmo ${fonts[0]}`, type: 'font/woff2' };
  await run(sw, fonts[0]);
  // offline: z uložené kopie, žádné náhradní písmo
  net.offline = true;
  for (const f of fonts) assert.equal(await run(sw, f), `písmo ${f}`, `${f} offline`);

  // nová verze aplikace smaže starou mezipaměť i s písmy – nic se nerozbije: online se při dalším použití stáhnou
  // a uloží znovu (do nové sady se nepřenáší, ať je nedostane, kdo už vzhled Letsi nepoužívá)
  const v2 = loadSw(src('v2'));
  v2.store.set('atlas-v1', store.get('atlas-v1'));
  Object.assign(v2.net, { files: net.files });
  net.files[SCOPE] = { body: '<html>v2</html>', type: 'text/html; charset=utf-8', headers: { 'x-atlas-build': 'v2' } };
  await Promise.all(v2.event('install').waits);
  await Promise.all(v2.event('activate').waits);
  assert.deepEqual([...v2.store.keys()], ['atlas-v2']);
  for (const f of fonts) assert.equal(await run(v2, f), `písmo ${f}`);
  assert.ok(fonts.every((f) => v2.store.get('atlas-v2').has(SCOPE + f)), 'po nové verzi znovu uložená');
  v2.net.offline = true;
  assert.equal(await run(v2, fonts[5]), `písmo ${fonts[5]}`);
});

test('service worker: instalace během nasazení – stránka od starého serveru (jiná X-Atlas-Build) se neuloží, instalace selže a zkusí se znovu', async () => {
  const src = read('public/sw.js').replace(/^const BUILD = .*$/m, "const BUILD = 'v2';").replace(/^const PRECACHE = .*$/m, `const PRECACHE = ${JSON.stringify(['./', 'js/app.js'])};`);
  const page = (build) => ({ body: `<html>${build}</html>`, type: 'text/html; charset=utf-8', headers: { 'x-atlas-build': build } });
  const sw = loadSw(src);
  sw.net.files[SCOPE] = page('v1');
  sw.net.files[`${SCOPE}js/app.js`] = { body: 'app' };
  await assert.rejects(Promise.all(sw.event('install').waits), /verze v1/);
  assert.equal(sw.calls.skip, 0, 'starý service worker zůstane se svou úplnou sadou');
  assert.ok(!(sw.store.get('atlas-v2') || new Map()).has(SCOPE), 'stránka starší verze se pod novou verzi neuloží');
  // další pokus, už odpovídá nový server
  sw.net.files[SCOPE] = page('v2');
  await Promise.all(sw.event('install').waits);
  assert.equal(sw.store.get('atlas-v2').get(SCOPE), '<html>v2</html>');
  assert.equal(sw.calls.skip, 1);
});

test('service worker: uspaný server – načítací stránka Renderu (HTML bez X-Atlas-Build, 200 i 503) se místo uložené stránky aplikace neukáže a nikdy neuloží', async () => {
  const src = read('public/sw.js').replace(/^const BUILD = .*$/m, "const BUILD = 'v1';")
    .replace(/^const PRECACHE = .*$/m, `const PRECACHE = ${JSON.stringify(['./', 'js/app.js'])};`);
  const html = 'text/html; charset=utf-8';
  const app = (body, build = 'v1') => ({ body, type: html, headers: { 'x-atlas-build': build } });
  // Render ukazuje prohlížečům svou stránku, dokud se server probouzí – rychle, bez hlaviček našeho serveru
  const RENDER = { body: '<html>Render: probouzí se</html>', type: html };
  const sw = loadSw(src);
  const { net, store, event, handlers } = sw;
  net.files[SCOPE] = app('<html>v1</html>');
  net.files[`${SCOPE}js/app.js`] = { body: 'app v1' };
  await Promise.all(event('install').waits);
  const shell = () => store.get('atlas-v1').get(SCOPE);
  const ask = (id) => new Promise((resolve) => handlers.message({ data: 'atlas-served', ports: [{ postMessage: resolve }], source: { id } }));
  const open = async (worker, id, extra = {}) => {
    const ev = worker.event('fetch', { request: req('/', { mode: 'navigate' }), resultingClientId: id, ...extra });
    const res = await ev.responded;
    await Promise.all(ev.waits);
    return [res.status, await res.text()];
  };
  const page = (f) => new BasicResponse(f.body, { status: f.status || 200, headers: { 'content-type': f.type, ...f.headers } });

  // stránka Renderu přes navigation preload (je tu dřív než časovač ASLEEP_AFTER), 200 i 503: uložená stránka aplikace,
  // její soubory z uložené sady – aplikace naběhne a „Probouzím se…“ ukáže sama (dotazy na API visí)
  for (const [i, f] of [RENDER, { ...RENDER, status: 503 }].entries()) {
    net.files[SCOPE] = f;
    assert.deepEqual(await open(sw, `r${i}`, { preloadResponse: Promise.resolve(page(f)) }), [200, '<html>v1</html>'], `stav ${f.status || 200}`);
    assert.equal(await ask(`r${i}`), 'cache');
    assert.equal(shell(), '<html>v1</html>', 'stránka Renderu se neuloží');
  }
  net.files[`${SCOPE}js/app.js`] = { body: '' };
  assert.equal(await (await event('fetch', { request: req('/js/app.js'), clientId: 'r0' }).responded).text(), 'app v1');
  // i když se aplikace serveru právě ptala (server „vzhůru“ – ASLEEP_AFTER nepomůže) a bez preload
  net.files[SCOPE] = RENDER;
  assert.deepEqual(await open(sw, 'r2'), [200, '<html>v1</html>']);
  assert.equal(shell(), '<html>v1</html>');

  // server vzhůru: stránka aplikace ze sítě jako dřív (uloží se jen tahle verze), nová verze se ukáže, ale neuloží
  net.files[SCOPE] = app('<html>v1 nová</html>');
  assert.deepEqual(await open(sw, 'a1'), [200, '<html>v1 nová</html>']);
  assert.equal(shell(), '<html>v1 nová</html>');
  net.files[SCOPE] = app('<html>v2</html>', 'v2');
  assert.deepEqual(await open(sw, 'a2'), [200, '<html>v2</html>']);
  assert.equal(shell(), '<html>v1 nová</html>');
  // soubor otevřený v panelu (ne HTML) se ukáže, ale pod stránku aplikace se neuloží
  net.files[`${SCOPE}icons/icon-512.png`] = { body: 'png', type: 'image/png' };
  const ev = event('fetch', { request: req('/icons/icon-512.png', { mode: 'navigate' }) });
  assert.equal(await (await ev.responded).text(), 'png');
  await Promise.all(ev.waits);
  assert.equal(shell(), '<html>v1 nová</html>');
  assert.ok(!store.get('atlas-v1').has(`${SCOPE}icons/icon-512.png`));

  // první návštěva (nic uloženého): jiná možnost není – stránka Renderu se ukáže, ale neuloží
  const first = loadSw(src);
  first.net.files[SCOPE] = RENDER;
  assert.deepEqual(await open(first, 'f'), [200, '<html>Render: probouzí se</html>']);
  assert.ok(!(first.store.get('atlas-v1') || new Map()).has(SCOPE));

  // instalace: stránka bez verze (Render, wifi s přihlášením) se neuloží – instalace selže a prohlížeč ji zkusí znovu
  const inst = loadSw(src);
  inst.net.files = { [SCOPE]: RENDER, [`${SCOPE}js/app.js`]: { body: 'app v1' } };
  await assert.rejects(Promise.all(inst.event('install').waits), /verze žádné/);
  // ani stránka s chybou (503) se nepřeskočí jako chybějící soubor – aktivace by smazala starou mezipaměť i se stránkou
  inst.net.files[SCOPE] = { ...RENDER, status: 503 };
  await assert.rejects(Promise.all(inst.event('install').waits), /stavem 503/);
  assert.equal(inst.calls.skip, 0);
  assert.ok(!(inst.store.get('atlas-v1') || new Map()).has(SCOPE));

  // instalace se starší kopií, kterou uložil předchozí service worker (stránka Renderu pod adresou aplikace): nová
  // verze ji nepřevezme – stránku stáhne ze sítě a starou mezipaměť aktivace smaže
  inst.store.set('atlas-v0', new Map([[SCOPE, RENDER.body]]));
  inst.net.files[SCOPE] = app('<html>v1</html>');
  await Promise.all(inst.event('install').waits);
  await Promise.all(inst.event('activate').waits);
  assert.deepEqual([...inst.store.keys()], ['atlas-v1']);
  inst.net.files[SCOPE] = RENDER;
  assert.deepEqual(await open(inst, 'n'), [200, '<html>v1</html>']);
});

test('service worker: soubory s otiskem v adrese (js/app.js?v=…) bez ověření u serveru; uloží jen obsah, který server potvrdil (X-Atlas-Hash)', async () => {
  const A = 'js/app.js?v=aaaaaaaaaa', C = 'css/atlas.css?v=cccccccccc', OLD = 'js/stary.js?v=0000000000', CF = 'js/cf.js?v=dddddddddd';
  const precache = ['./', A, C, 'js/pwa.js', OLD, CF];
  const sw = loadSw(read('public/sw.js').replace(/^const BUILD = .*$/m, "const BUILD = 'v5';").replace(/^const PRECACHE = .*$/m, `const PRECACHE = ${JSON.stringify(precache)};`));
  const { net, store, event } = sw;
  // odpověď serveru na adresu, jejíž otisk sedí s obsahem (server/index.js serveFile)
  const ok = (p) => ({ 'cache-control': 'public, max-age=31536000, immutable', 'x-atlas-hash': p.split('?v=')[1] });
  const file = (p, body, type = 'text/javascript', headers = {}) => { net.files[SCOPE + p] = { body, type, headers }; };
  file('', '<html>v5</html>', 'text/html; charset=utf-8', { 'cache-control': 'no-cache', 'x-atlas-build': 'v5' });
  file(A, 'app v5', 'text/javascript', ok(A));
  file(C, 'css v5', 'text/css', ok(C));
  file('js/pwa.js', 'pwa v5', 'text/javascript', { 'cache-control': 'no-cache' });
  // během nasazení odpověděl ještě starý server: jiný obsah s no-cache, bez potvrzení – pod adresu s otiskem se neuloží
  file(OLD, 'jiný obsah', 'text/javascript', { 'cache-control': 'no-cache' });
  // Cloudflare přepsal Cache-Control (Browser Cache TTL) – potvrzení otisku zůstane, uloží se
  file(CF, 'cf v5', 'text/javascript', { 'cache-control': 'public, max-age=14400', 'x-atlas-hash': 'dddddddddd' });
  await Promise.all(event('install').waits);
  const cache = store.get('atlas-v5');
  const modes = Object.fromEntries(net.log.map((r) => [r.url.slice(SCOPE.length), r.cache]));
  assert.deepEqual(modes, { '': 'no-cache', [A]: 'default', [C]: 'default', 'js/pwa.js': 'no-cache', [OLD]: 'default', [CF]: 'default' },
    's otiskem z mezipaměti prohlížeče (stránka je právě stáhla), bez otisku s ověřením');
  assert.deepEqual([...cache.keys()].sort(), [SCOPE, SCOPE + C, SCOPE + A, `${SCOPE}js/pwa.js`, SCOPE + CF].sort());
  sw.puts.length = 0;
  await Promise.all(event('activate').waits);
  assert.deepEqual(sw.puts.sort(), [SCOPE + A, `${SCOPE}js/pwa.js`, SCOPE + CF].sort(), 'skripty s otiskem taky jednou znovu uložit (rewriteScripts)');
  delete net.files[SCOPE + CF];

  const run = async (r) => {
    const ev = event('fetch', { request: r });
    const res = ev.responded && (await ev.responded);
    await Promise.all(ev.waits);
    return { ev, text: res ? await res.text() : null };
  };
  net.log.length = 0;
  const ra = req(`/${A}`);
  assert.equal((await run(ra)).text, 'app v5');
  assert.equal(net.log[0], ra, 'požadavek beze změny – odpoví mezipaměť prohlížeče nebo Cloudflare, ne server');
  await run(req('/js/pwa.js'));
  assert.equal(net.log[1].cache, 'no-cache', 'bez otisku dál s ověřením u serveru');
  // nepotvrzený obsah se ukáže (stránka běží), ale neuloží; potvrzený se uloží
  const B = 'js/novy.js?v=bbbbbbbbbb';
  file(B, 'starý obsah', 'text/javascript', { 'cache-control': 'no-cache' });
  assert.equal((await run(req(`/${B}`))).text, 'starý obsah');
  assert.ok(!cache.has(SCOPE + B));
  file(B, 'cizí obsah', 'text/javascript', { ...ok(B), 'x-atlas-hash': 'eeeeeeeeee' });
  await run(req(`/${B}`));
  assert.ok(!cache.has(SCOPE + B), 'potvrzení jiného otisku nestačí');
  file(B, 'nový obsah', 'text/javascript', ok(B));
  await run(req(`/${B}`));
  assert.equal(cache.get(SCOPE + B), 'nový obsah');
  // offline: uložená kopie podle celé adresy i s otiskem – jiný otisk offline není (nikdy jiný obsah)
  net.offline = true;
  assert.equal((await run(req(`/${A}`))).text, 'app v5');
  assert.equal((await run(req(`/${C}`))).text, 'css v5');
  await assert.rejects(run(req('/js/app.js?v=ffffffffff')), /Failed to fetch/);
  const versioned = vm.runInContext('versioned', sw.ctx);
  assert.equal(versioned('https://atlas.test/js/app.js?v=0123456789'), true);
  for (const u of ['https://atlas.test/js/app.js', 'https://atlas.test/js/app.js?v=', 'https://atlas.test/js/app.js?v=xyz', 'https://atlas.test/js/app.js?vv=0123456789']) {
    assert.equal(versioned(u), false, u);
  }
});

test('service worker: po aktivaci skripty z uložené sady jednou znovu uloží (bez předkompilace z instalace) – bez sítě, obsah stejný', async () => {
  const precache = ['./', 'js/app.js', 'js/flights.js', 'css/atlas.css', 'data/countries.json', 'js/smazany.js'];
  const src = read('public/sw.js').replace(/^const BUILD = .*$/m, "const BUILD = 'v3';").replace(/^const PRECACHE = .*$/m, `const PRECACHE = ${JSON.stringify(precache)};`);
  const files = {
    '': ['<html>v3</html>', 'text/html; charset=utf-8', { 'x-atlas-build': 'v3' }], 'js/app.js': ['app v3'], 'js/flights.js': ['lety v3'],
    'css/atlas.css': ['css v3', 'text/css'], 'data/countries.json': ['[3]', 'application/json'],
  };
  const installed = async () => {
    const sw = loadSw(src);
    for (const [p, [body, type = 'text/javascript', headers]] of Object.entries(files)) sw.net.files[SCOPE + p] = { body, type, headers };
    await Promise.all(sw.event('install').waits);
    sw.puts.length = 0; sw.net.log.length = 0;
    return sw;
  };
  const sw = await installed();
  const before = new Map(sw.store.get('atlas-v3'));
  sw.net.files[`${SCOPE}js/app.js`] = { body: 'app v4', type: 'text/javascript' }; // server už má novější – aktivace síť nebere
  await Promise.all(sw.event('activate').waits);
  assert.deepEqual(sw.puts.sort(), [`${SCOPE}js/app.js`, `${SCOPE}js/flights.js`], 'jen skripty, které instalace uložila (smazany.js – 404 – ne)');
  assert.equal(sw.net.log.length, 0, 'bez sítě');
  assert.deepEqual(new Map(sw.store.get('atlas-v3')), before, 'uložená sada beze změny (offline stejné soubory)');
  assert.equal(sw.calls.claim, 1);
  // uložit nejde (plné úložiště): aktivace stejně doběhne, kopie z instalace zůstanou
  const full = await installed();
  const kept = new Map(full.store.get('atlas-v3'));
  full.net.putFails = true;
  await Promise.all(full.event('activate').waits);
  assert.equal(full.calls.claim, 1);
  assert.deepEqual(new Map(full.store.get('atlas-v3')), kept);
});

test('service worker: stránka přes navigation preload (požadavek odeslaný už při probouzení service workeru), jinak jako dřív', async () => {
  const src = read('public/sw.js').replace(/^const BUILD = .*$/m, "const BUILD = 'v1';").replace(/^const PRECACHE = .*$/m, `const PRECACHE = ${JSON.stringify(['./', 'js/app.js'])};`);
  const sw = loadSw(src);
  const { net, store, event, ctx } = sw;
  const file = (p, body, type = 'text/javascript') => { net.files[SCOPE + p] = { body, type }; };
  net.files[SCOPE] = { body: '<html>v1</html>', type: 'text/html; charset=utf-8', headers: { 'x-atlas-build': 'v1' } };
  file('js/app.js', 'app v1');
  await Promise.all(event('install').waits);
  // aktivace zapne navigation preload, umí-li to prohlížeč (bez navigationPreload – testy výš – nic)
  let enabled = 0;
  ctx.registration.navigationPreload = { enable: async () => { enabled++; } };
  await Promise.all(event('activate').waits);
  assert.equal(enabled, 1);

  const page = (body, build = 'v1') => new BasicResponse(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'x-atlas-build': build } });
  const run = async (extra) => {
    const ev = event('fetch', extra);
    const res = ev.responded && (await ev.responded);
    await Promise.all(ev.waits);
    return { ev, text: res ? await res.text() : null };
  };
  // odpověď z preload: žádný další požadavek na stránku, uloží se pod adresu aplikace, soubory pak z uložené sady
  net.log.length = 0;
  file('js/app.js', 'app v1 – ze sítě by přišlo tohle');
  let x = await run({ request: req('/', { mode: 'navigate' }), preloadResponse: Promise.resolve(page('<html>v1 nová</html>')), resultingClientId: 'p1' });
  assert.equal(x.text, '<html>v1 nová</html>');
  assert.equal(net.log.length, 0, 'stránka jen jedním požadavkem – tím z preload');
  assert.equal(store.get('atlas-v1').get(SCOPE), '<html>v1 nová</html>');
  assert.equal((await run({ request: req('/js/app.js'), clientId: 'p1' })).text, 'app v1', 'stejná verze → soubory z uložené sady');
  // jiná verze na serveru: stránka ze sítě se pod starou verzi neuloží (jako bez preload)
  x = await run({ request: req('/', { mode: 'navigate' }), preloadResponse: Promise.resolve(page('<html>v2</html>', 'v2')), resultingClientId: 'p2' });
  assert.equal(x.text, '<html>v2</html>');
  assert.equal(store.get('atlas-v1').get(SCOPE), '<html>v1 nová</html>');
  // prohlížeč preload neposlal (undefined) nebo selhal: nový požadavek s ověřením jako dřív
  for (const preloadResponse of [Promise.resolve(undefined), Promise.reject(new TypeError('preload zrušen'))]) {
    net.log.length = 0;
    x = await run({ request: req('/', { mode: 'navigate' }), preloadResponse, resultingClientId: 'p3' });
    assert.equal(x.text, '<html>v1</html>');
    assert.deepEqual(net.log.map((r) => [r.url, r.cache, r.redirect]), [[SCOPE, 'no-cache', 'manual']]);
  }
  // offline: preload i nový požadavek selžou → poslední uložená stránka (ta z požadavku výš)
  net.offline = true;
  x = await run({ request: req('/?zdroj=plocha', { mode: 'navigate' }), preloadResponse: Promise.reject(new TypeError('Failed to fetch')) });
  assert.equal(x.text, '<html>v1</html>');
  net.offline = false;
  // navigace, do které se service worker neplete (api/…): preload nechá prohlížeči, jen ho nezruší (i když selže)
  x = await run({ request: req('/api/health', { mode: 'navigate' }), preloadResponse: Promise.reject(new TypeError('Failed to fetch')) });
  assert.equal(x.ev.responded, null);
  assert.equal(x.ev.waits.length, 1);
});

test('service worker: stránky serveru (obsahové, právní, /c/, /j/) vždy ze sítě a nikdy do mezipaměti; místo načítací stránky Renderu vlastní „Probouzím se…“, /c/ a /j/ rovnou do uložené aplikace', async () => {
  const FONT = 'vendor/fonts/letsi/onest-400.woff2';
  const src = read('public/sw.js').replace(/^const BUILD = .*$/m, "const BUILD = 'v1';")
    .replace(/^const PRECACHE = .*$/m, `const PRECACHE = ${JSON.stringify(['./', 'js/app.js', FONT])};`);
  const html = 'text/html; charset=utf-8';
  const ours = (body, status = 200) => ({ body, status, type: html, headers: { 'x-letsi': '1' } });
  const RENDER = { body: '<html>Render: probouzí se</html>', type: html };
  const JED = 'eyJkIjoiTGlzYWJvbiIsIm8iOiIyMDI3LTAzLTEwIn0';
  const sw = loadSw(src);
  const { net, store, ctx } = sw;
  net.files[SCOPE] = { body: '<html>v1</html>', type: html, headers: { 'x-atlas-build': 'v1' } };
  net.files[`${SCOPE}js/app.js`] = { body: 'app v1' };
  net.files[SCOPE + FONT] = { body: 'font v1', type: 'font/woff2' };
  await Promise.all(sw.event('install').waits);
  const saved = () => JSON.stringify([...store.entries()].filter(([k]) => k !== 'atlas-seen').map(([k, m]) => [k, [...m.entries()]]));
  const before = saved();
  const open = async (worker, url, extra = {}) => {
    const ev = worker.event('fetch', { request: req(url, { mode: 'navigate' }), resultingClientId: 'k', ...extra });
    const res = await ev.responded;
    await Promise.all(ev.waits);
    return res;
  };

  // server vzhůru: stránka serveru beze změny (i 404 a přesměrování), ze sítě s ověřením, nic se neuloží
  const pages = ['/zeme', '/zeme/portugalsko', '/kam-v-lednu', '/letenky/praha-barcelona', '/soukromi', '/podminky', '/c/Ab3kQ9xZ', `/j/${JED}`];
  for (const u of pages) {
    net.files[SCOPE + u.slice(1)] = ours(`<html>${u}</html>`);
    net.log.length = 0;
    const res = await open(sw, u);
    assert.deepEqual([res.status, await res.text()], [200, `<html>${u}</html>`], u);
    assert.deepEqual(net.log.map((r) => [r.url, r.cache, r.redirect]), [[SCOPE + u.slice(1), 'no-cache', 'manual']], u);
  }
  net.files[`${SCOPE}zeme/neexistuje`] = ours('<html>404</html>', 404);
  assert.equal((await open(sw, '/zeme/neexistuje')).status, 404, 'stránka 404 serveru projde');
  // odpověď z navigation preload (žádný další požadavek), přesměrování (opaqueredirect bez hlaviček) a stará kopie
  // stránky z mezipaměti prohlížeče z doby před X-Letsi (jen X-Atlas-Build) jsou taky od nás
  net.log.length = 0;
  const pre = new BasicResponse('<html>z preload</html>', { headers: { 'content-type': html, 'x-letsi': '1' } });
  assert.equal(await (await open(sw, '/soukromi', { preloadResponse: Promise.resolve(pre) })).text(), '<html>z preload</html>');
  const moved = { type: 'opaqueredirect', status: 0, headers: new Headers() };
  assert.equal(await open(sw, '/zeme', { preloadResponse: Promise.resolve(moved) }), moved);
  const old = new BasicResponse('<html>obsah</html>', { headers: { 'content-type': html, 'x-atlas-build': 'obsah' } });
  assert.equal(await (await open(sw, '/zeme', { preloadResponse: Promise.resolve(old) })).text(), '<html>obsah</html>');
  assert.equal(net.log.length, 0);
  assert.equal(saved(), before, 'stránky serveru se nikdy neuloží');

  // spící server: načítací stránka Renderu (200 i 503, s preload i bez), chyba 5xx nebo spadlé spojení (zařízení
  // online) → vlastní „Probouzím se…“, stránka Renderu se neukáže
  const wakes = [];
  for (const [i, f] of [RENDER, { ...RENDER, status: 503 }, ours('<html>chyba</html>', 502)].entries()) {
    net.files[`${SCOPE}zeme/portugalsko`] = f;
    for (const preloadResponse of [undefined, Promise.resolve(new BasicResponse(f.body, { status: f.status || 200, headers: { 'content-type': html, ...f.headers } }))]) {
      wakes.push(await open(sw, '/zeme/portugalsko', { preloadResponse, resultingClientId: `w${i}` }));
    }
  }
  net.offline = true;
  wakes.push(await open(sw, '/kam-v-lednu'));
  // offline (bez sítě): chyba prohlížeče jako bez service workeru
  ctx.navigator = { onLine: false };
  await assert.rejects(open(sw, '/kam-v-lednu'), /Failed to fetch/);
  delete ctx.navigator;
  net.offline = false;
  for (const res of wakes) {
    const body = await res.text();
    assert.equal(res.status, 503);
    assert.match(res.headers.get('content-type'), /^text\/html/);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.match(body, /<h1 id="h">Probouzím se…<\/h1>/);
    assert.match(body, /<button type="button">Zkusit znovu<\/button>/);
    assert.doesNotMatch(body, /Render/);
    // jediný vložený skript podle otisku, nic cizího (žádná adresa jiného webu, žádný soubor skriptu)
    const csp = res.headers.get('content-security-policy');
    assert.equal(csp, `default-src 'none'; script-src ${inlineScriptHashes(body).join(' ')}; style-src 'unsafe-inline'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`);
    assert.equal(inlineScriptHashes(body).length, 1);
    assert.doesNotMatch(body, /https?:\/\/|<script\s[^>]*src/);
    assert.match(body, /url\(\/vendor\/fonts\/letsi\/onest-400\.woff2\)/);
  }
  // písmo stránky z uložené sady – síť visí, dokud se server neprobudí
  net.files[SCOPE + FONT] = { body: 'font ze sítě', type: 'font/woff2' };
  assert.equal(await (await sw.event('fetch', { request: req(`/${FONT}`), clientId: 'w0' }).responded).text(), 'font v1');

  // krátký odkaz a pozvánka: rovnou do uložené aplikace na stejné místo jako server (/#s=…, /#jed=…)
  net.files[`${SCOPE}c/Ab3kQ9xZ`] = RENDER;
  net.files[`${SCOPE}j/${JED}`] = { ...RENDER, status: 503 };
  for (const [u, to] of [['/c/Ab3kQ9xZ', `${SCOPE}#s=Ab3kQ9xZ`], [`/j/${JED}`, `${SCOPE}#jed=${JED}`]]) {
    const res = await open(sw, u);
    assert.deepEqual([res.status, res.headers.get('location')], [302, to], u);
  }
  // neplatná adresa odkazu: přesměrovat není kam → „Probouzím se…“ (po probuzení 404 serveru)
  net.files[`${SCOPE}c/kratky`] = RENDER;
  assert.equal((await open(sw, '/c/kratky')).status, 503);
  assert.equal(saved(), before, 'ani při spícím serveru se nic neuloží');

  // bez uložené aplikace (smazaná mezipaměť) i /c/ dostane „Probouzím se…“ – stránka Renderu nikdy
  const bare = loadSw(src);
  bare.net.files[`${SCOPE}c/Ab3kQ9xZ`] = RENDER;
  const res = await open(bare, '/c/Ab3kQ9xZ');
  assert.equal(res.status, 503);
  assert.match(await res.text(), /Probouzím se…/);
  assert.equal((bare.store.get('atlas-v1') || new Map()).size, 0);
});

test('stránka „Probouzím se…“ (sw.js WAKE_JS): jeden dotaz na stejnou adresu, cizí odpověď → znovu za 5 s, nejvýš 2,5 min, pak Zkusit znovu; naše odpověď → obnovit', async () => {
  const js = vm.runInContext('WAKE_JS', loadSw().ctx);
  const run = () => {
    const clock = { now: 0, q: [], id: 0 };
    const el = () => ({ textContent: '', hidden: true, firstElementChild: { focused: 0, focus() { this.focused++; }, onclick: null } });
    const els = { h: el(), p: el(), act: el() };
    const env = {
      calls: [], answers: [], reloads: 0,
      document: { getElementById: (id) => els[id] },
      location: { href: 'https://atlas.test/zeme/portugalsko', reload() { env.reloads++; } },
      navigator: { onLine: true },
      AbortController,
      setTimeout: (fn, ms) => { clock.q.push({ id: ++clock.id, at: clock.now + ms, fn }); return clock.id; },
      clearTimeout: (id) => { clock.q = clock.q.filter((t) => t.id !== id); },
      // odpověď podle env.answers (Response / Error / null = visí); zrušení odmítne jako fetch v prohlížeči
      fetch: (url, init) => new Promise((resolve, reject) => {
        env.calls.push([url, init.cache]);
        init.signal.addEventListener('abort', () => reject(new Error('AbortError')));
        const a = env.answers.length > 1 ? env.answers.shift() : env.answers[0];
        if (a instanceof Error) reject(a); else if (a) resolve(a);
      }),
    };
    const flush = () => new Promise((r) => setImmediate(r));
    env.tick = async (ms) => {
      const end = clock.now + ms;
      for (;;) {
        await flush();
        const t = clock.q.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!t) break;
        clock.q = clock.q.filter((x) => x !== t);
        clock.now = t.at;
        t.fn();
      }
      clock.now = end;
      await flush();
    };
    env.els = els;
    env.start = () => { vm.runInContext(js, vm.createContext(env)); return env.tick(0); };
    return env;
  };
  const RENDER = () => new Response('<html>Render</html>', { status: 200, headers: { 'content-type': 'text/html' } });
  const OURS = () => new Response('<html>naše</html>', { status: 200, headers: { 'content-type': 'text/html', 'x-letsi': '1' } });

  // Render nejdřív svou stránku, pak (probuzený server) naši → obnovit; jen dva dotazy, na stejnou adresu s ověřením
  let w = run();
  w.answers.push(RENDER(), OURS());
  await w.start();
  assert.equal(w.reloads, 0);
  assert.equal(w.els.act.hidden, true);
  await w.tick(5e3);
  assert.equal(w.reloads, 1);
  assert.deepEqual(w.calls, [['https://atlas.test/zeme/portugalsko', 'no-cache'], ['https://atlas.test/zeme/portugalsko', 'no-cache']]);

  // pořád cizí stránka: po 20 s „Ještě chvilku“, po 2,5 min konec – tlačítko Zkusit znovu s fokusem, dál žádné dotazy
  w = run();
  w.answers.push(RENDER());
  await w.start();
  await w.tick(20e3);
  assert.match(w.els.h.textContent, /Ještě chvilku/);
  await w.tick(130e3);
  assert.equal(w.els.h.textContent, 'Probouzím se déle než obvykle.');
  assert.equal(w.els.act.hidden, false);
  assert.equal(w.els.act.firstElementChild.focused, 1);
  const n = w.calls.length;
  assert.ok(n >= 25 && n <= 31, `nejvýš jeden dotaz za 5 s (${n})`);
  await w.tick(10 * 60e3);
  assert.equal(w.calls.length, n, 'po konci žádné další dotazy');
  // Zkusit znovu: zase od začátku
  w.answers[0] = OURS();
  w.els.act.firstElementChild.onclick();
  await w.tick(0);
  assert.equal(w.els.h.textContent, 'Probouzím se…');
  assert.equal(w.reloads, 1);

  // dotaz visí (Render ho drží): jediný dotaz, po 2,5 min zrušený a tlačítko
  w = run();
  w.answers.push(null);
  await w.start();
  await w.tick(150e3);
  assert.equal(w.calls.length, 1);
  assert.equal(w.els.act.hidden, false);
  await w.tick(60e3);
  assert.equal(w.calls.length, 1);

  // bez sítě: jasná hláška a tlačítko, žádné další dotazy; spadlé spojení online = znovu za 5 s
  w = run();
  w.navigator.onLine = false;
  w.answers.push(new TypeError('Failed to fetch'));
  await w.start();
  assert.equal(w.els.h.textContent, 'Jsi offline.');
  assert.equal(w.els.act.hidden, false);
  await w.tick(60e3);
  assert.equal(w.calls.length, 1);
  w = run();
  w.answers.push(new TypeError('Failed to fetch'), OURS());
  await w.start();
  await w.tick(5e3);
  assert.equal(w.reloads, 1);

  // pojistka proti smyčce obnovení: dotaz dostal naši odpověď (i starší kopii jen s X-Atlas-Build, jako fromUs), ale
  // navigace po obnovení zase cizí stránku → nová stránka do 10 s po obnovení se sama neptá, jen tlačítko
  const ss = new Map();
  const storage = { getItem: (k) => ss.get(k) ?? null, setItem: (k, v) => ss.set(k, String(v)), removeItem: (k) => ss.delete(k) };
  const runS = () => Object.assign(run(), { sessionStorage: storage });
  w = runS();
  w.answers.push(new Response('<html>stará</html>', { headers: { 'content-type': 'text/html', 'x-atlas-build': 'obsah' } }));
  await w.start();
  assert.equal(w.reloads, 1);
  w = runS();
  w.answers.push(OURS());
  await w.start();
  assert.deepEqual([w.calls.length, w.reloads, w.els.act.hidden, w.els.h.textContent], [0, 0, false, 'Probouzím se déle než obvykle.']);
  // Zkusit znovu: jeden pokus a obnovení, po něm zase jen tlačítko – každé další kolo až po klepnutí
  w.els.act.firstElementChild.onclick();
  await w.tick(0);
  assert.deepEqual([w.calls.length, w.reloads], [1, 1]);
  w = runS();
  await w.start();
  assert.deepEqual([w.calls.length, w.els.act.hidden], [0, false]);
  // obnovení před víc než 10 s nebo jiné adresy (uživatel mezitím šel jinam) → normální čekání, záznam smazaný
  for (const v of [`${Date.now() - 11e3} https://atlas.test/zeme/portugalsko`, `${Date.now()} https://atlas.test/kam-v-lednu`]) {
    ss.set('letsi-wake', v);
    w = runS();
    w.answers.push(null);
    await w.start();
    assert.deepEqual([w.calls.length, w.els.act.hidden, ss.size], [1, true, 0], v);
  }
});

test('server: X-Letsi na každé odpovědi – všechny stránky (aplikace, obsahové, právní, /c/, /j/, 404, statistiky), 304, HEAD, API, chyba i přesměrování; podle ní service worker pozná načítací stránku Renderu', async () => {
  const trip = { v: 1, dest: { label: 'Tirana', cc: 'AL' }, flight: { out: { from: 'PRG', to: 'TIA', date: '2026-11-03' }, back: { from: 'TIA', to: 'PRG', date: '2026-11-08' } }, route: { bases: [] } };
  const { id } = await (await fetch(`${base}/api/share`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: 'trip', j: JSON.stringify(trip) }) })).json();
  const jed = Buffer.from(JSON.stringify({ d: 'Lisabon', o: '2027-03-10' })).toString('base64url');
  const pages = ['/', '/index.html', '/zeme', '/zeme/portugalsko', '/kam-v-lednu', '/letenky/praha-barcelona', '/soukromi', '/podminky',
    `/c/${id}`, `/j/${jed}`, '/c/Zzzzzzzz', '/zeme/neexistuje', '/neexistuje-xyz', '/statistiky.html'];
  for (const p of pages) {
    const r = await fetch(base + p, { redirect: 'manual' });
    assert.match(r.headers.get('content-type') || '', /^text\/html/, p);
    assert.equal(r.headers.get('x-letsi'), '1', p);
    const tag = r.headers.get('etag');
    if (tag) assert.equal((await fetch(base + p, { headers: { 'If-None-Match': tag } })).headers.get('x-letsi'), '1', `${p} 304`);
  }
  assert.equal((await fetch(`${base}/zeme`, { method: 'HEAD' })).headers.get('x-letsi'), '1');
  for (const p of ['/api/health', '/api/neexistuje', '/sw.js', '/js/app.js']) assert.equal((await fetch(base + p)).headers.get('x-letsi'), '1', p);
  // chyba vyhozená z route() → errorReply v createServer (tady 400 – chybí termín)
  const bad = await fetch(`${base}/api/stays/check`);
  assert.deepEqual([bad.status, bad.headers.get('x-letsi')], [400, '1']);
  // přesměrování ze staré adresy Renderu (movedTo, writeHead s hlavičkami): X-Letsi z setHeader se k nim přidá
  const was = config.publicUrl;
  config.publicUrl = 'https://letsi.cz';
  try {
    const moved = await new Promise((resolve, reject) => {
      http.get(`${base}/zeme`, { headers: { host: 'atlas-letenky.onrender.com', 'sec-fetch-dest': 'document' } }, (r) => { r.resume(); resolve(r); }).on('error', reject);
    });
    assert.deepEqual([moved.statusCode, moved.headers.location, moved.headers['x-letsi']], [301, 'https://letsi.cz/zeme', '1']);
  } finally {
    config.publicUrl = was;
  }
});

/* ---------- pwa.js ---------- */
function loadPwaCtx() {
  const ctx = { window: {}, URL, console, setTimeout, clearTimeout, AbortController, AbortSignal, Response };
  vm.createContext(ctx);
  vm.runInContext(read('public/js/pwa.js'), ctx, { filename: 'pwa.js' });
  return ctx;
}
const loadPwa = () => loadPwaCtx().window;

test('pwa.js: místo „Failed to fetch“ česká hláška u API (offline / server nedostupný), ostatní chyby beze změny; kdy nabídnout instalaci', () => {
  const { Pwa } = loadPwa();
  const B = 'https://atlas.test/#planner';
  const fail = new TypeError('Failed to fetch');
  const off = Pwa.netError(fail, 'api/search', { online: false, base: B });
  assert.equal(off.message, Pwa.OFFLINE_MSG);
  assert.match(off.message, /^Jsi offline/);
  assert.equal(off.name, 'NetworkError');
  assert.equal(off.cause, fail);
  assert.equal(Pwa.netError(fail, 'api/places?q=x', { online: true, base: B }).message, Pwa.DOWN_MSG);
  assert.equal(Pwa.netError(fail, { url: 'https://atlas.test/api/stays?x=1' }, { online: false, base: B }).message, Pwa.OFFLINE_MSG, 'i Request');
  assert.equal(Pwa.netError(fail, new URL('https://atlas.test/api/health'), { online: false, base: B }).message, Pwa.OFFLINE_MSG);
  const abort = Object.assign(new Error('The user aborted a request.'), { name: 'AbortError' });
  assert.equal(Pwa.netError(abort, 'api/search', { online: false, base: B }), abort, 'zrušené hledání zůstane AbortError');
  for (const u of ['https://api.open-meteo.com/v1/forecast', 'data/countries.json', 'vendor/countries-110m.json', 'https://jiny.web/api/x']) {
    assert.equal(Pwa.netError(fail, u, { online: false, base: B }), fail, `${u}: jen API ATLASu`);
  }
  const http = new Error('HTTP 500');
  assert.equal(Pwa.netError(http, 'api/search', { online: false, base: B }), http, 'odpověď serveru (i chybová) beze změny');

  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  const mode = (o) => Pwa.installMode({ standalone: false, prompt: false, ua: '', platform: '', touch: 0, ...o });
  assert.equal(mode({ prompt: true }), 'prompt', 'Chrome / Edge / Android: dialog prohlížeče');
  assert.equal(mode({ prompt: true, standalone: true }), null, 'z plochy se nenabízí');
  assert.equal(mode({ ua: iphone }), 'ios');
  assert.equal(mode({ ua: iphone, standalone: true }), null);
  assert.equal(mode({ ua: mac, platform: 'MacIntel', touch: 5 }), 'ios', 'iPad se hlásí jako Mac s dotykem');
  assert.equal(mode({ ua: mac, platform: 'MacIntel', touch: 0 }), null, 'Safari na Macu: nic');
  assert.equal(mode({ ua: 'Mozilla/5.0 (X11; Linux x86_64; rv:131.0) Gecko/20100101 Firefox/131.0' }), null, 'Firefox na počítači: nic');
  assert.equal(mode({ ua: `${iphone} Instagram 300.0` }), null, 'vestavěný prohlížeč aplikace na plochu neumí');
});

test('pwa.js: stavy instalace na webu v telefonu (WEBM_MQ) – Android bez dialogu, vestavěné prohlížeče, po instalaci nic; mimo web na telefonu jako dřív', () => {
  const { Pwa } = loadPwa();
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const android = 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  const web = (o) => Pwa.installMode({ standalone: false, prompt: false, web: true, ua: '', platform: '', touch: 0, ...o });
  const old = (o) => Pwa.installMode({ standalone: false, prompt: false, ua: '', platform: '', touch: 0, ...o });
  assert.equal(web({ ua: android, prompt: true }), 'prompt', 'Chrome na Androidu s událostí: rovnou dialog');
  assert.equal(web({ ua: android }), 'android', 'Chrome ji ještě nevyslal: návod přes ⋮');
  assert.equal(web({ ua: android, installed: true }), null, 'po instalaci v tomhle prohlížeči tlačítko zmizí');
  assert.equal(web({ ua: android, installed: true, prompt: true }), 'prompt', 'prohlížeč instalaci nabízí znovu (odinstalováno)');
  // Microsoft Edge na Androidu (prohlížeč majitele): beforeinstallprompt spolehlivě neposílá – bez něj návod přes menu
  assert.equal(web({ ua: `${android} EdgA/131.0.0.0` }), 'android');
  assert.equal(web({ ua: `${android} EdgA/131.0.0.0`, prompt: true }), 'prompt');
  assert.equal(web({ ua: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0' }), 'android', 'Firefox na Androidu');
  assert.equal(web({ ua: android.replace('Chrome/131', 'SamsungBrowser/26.0 Chrome/131') }), 'android', 'Samsung Internet bez dialogu');
  assert.equal(web({ ua: iphone }), 'ios');
  assert.equal(web({ ua: iphone.replace('Version/18.0', 'CriOS/131.0.6778.73') }), 'ios', 'Chrome na iPhonu: taky Sdílet → Přidat na plochu');
  assert.equal(web({ ua: iphone.replace('iPhone; CPU iPhone OS', 'iPad; CPU OS') }), 'ios');
  for (const [ua, n] of [[`${iphone} Instagram 300.0.0.0`, 'Instagram na iPhonu'], [`${android.replace(')', '; wv)')} Instagram 300.0.0.0 Android`, 'Instagram na Androidu'],
    [`${iphone.replace(' Safari/', ' [FBAN/FBIOS;FBAV/450.0] Safari/')}`, 'Facebook'], [iphone.replace('Version/18.0 ', '').replace('Safari/604.1', 'GSA/340.0.0 Safari/604.1'), 'Google aplikace na iPhonu'],
    [`${iphone} Snapchat/13.0`, 'Snapchat'], [`${iphone} LinkedInApp`, 'LinkedIn'], [`${android} [Pinterest/Android]`, 'Pinterest'], [`${iphone} Line/14.0`, 'Line'],
    [`${android} musical_ly_2023 BytedanceWebview/d8a21c6`, 'TikTok'], [android.replace(')', '; wv)'), 'WebView Androidu']]) {
    assert.equal(web({ ua }), 'inapp', n);
  }
  assert.equal(web({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', platform: 'MacIntel' }), null, 'Safari na Macu');
  assert.equal(web({ ua: 'Mozilla/5.0 (X11; Linux x86_64; rv:131.0) Gecko/20100101 Firefox/131.0' }), null, 'Firefox na počítači');
  for (const ua of [android, iphone, `${iphone} Instagram 300.0`]) assert.equal(web({ ua, standalone: true, prompt: true }), null, 'z plochy nikdy');
  // mimo web na telefonu (počítač, iPad od 1024 px): Android bez dialogu a vestavěné prohlížeče nic, Google aplikace na iPhonu dál ios
  assert.equal(old({ ua: android }), null);
  assert.equal(old({ ua: `${iphone} Instagram 300.0` }), null);
  assert.equal(old({ ua: iphone.replace('Safari/604.1', 'GSA/340.0.0 Safari/604.1') }), 'ios');
});

test('pwa.js: co z uloženého přenést do aplikace na iPhonu – cesty, hlídané ceny, odložené nabídky, cíle, země, vlastní ceny; domov a skrytá města ne', () => {
  const { Pwa } = loadPwa();
  const bctx = { console };
  bctx.window = bctx;
  vm.createContext(bctx);
  vm.runInContext(read('public/js/backup.js'), bctx, { filename: 'backup.js' });
  const txt = bctx.Backup.countsTxt;
  const c = (o) => ({ trips: 0, watch: 0, pins: 0, fav: 0, mute: 0, visited: 0, home: false, own: 0, ...o });
  assert.equal(Pwa.movable(c({}), txt), '', 'prázdné');
  assert.equal(Pwa.movable(c({ home: true }), txt), '', 'jen domov – nastaví se znovu');
  assert.equal(Pwa.movable(c({ home: true, mute: 3 }), txt), '', 'skrytá města taky ne');
  assert.equal(Pwa.movable(c({ watch: 1 }), txt), '1 hlídaná cena');
  assert.equal(Pwa.movable(c({ trips: 2, watch: 3, home: true, mute: 1 }), txt), '2 cesty · 3 hlídané ceny', 'domov a skrytá města se do textu nepletou');
  // text stojí v upozornění: bez emoji
  assert.equal(Pwa.movable(c({ pins: 1, fav: 2, visited: 4, own: 1 }), txt), '1 odložená nabídka · 2 moje cíle · 4 země na mapě · vlastní cena na 1 letiště');
  assert.equal(Pwa.movable(null, txt), '');
});

test('pwa.js: odpověď API s načítací stránkou Renderu (HTML bez X-Letsi) = probouzení jako 502–504, ne chyba čtení JSON; jiná odpověď beze změny', async () => {
  const { Pwa } = loadPwa();
  const res = (type, headers = {}, status = 200) => new Response(type === 'application/json' ? '{"ok":true}' : '<html>', { status, headers: { 'content-type': type, ...headers } });
  // Render místo JSON své HTML (200 i 503): 503 → hlídač probouzení ji nebere jako odpověď serveru (obal fetch:
  // done(false) jako u 502–504) a aplikace hlásí „Server se právě probouzí…“ s odpočtem do dalšího pokusu
  for (const r of [res('text/html; charset=utf-8'), res('text/html', {}, 503)]) {
    const out = Pwa.wakeReply(r);
    assert.equal(out.status, 503);
    const e = await Pwa.httpError(out, 0);
    assert.equal(e.busy, true);
    assert.equal(e.message, Pwa.statusMsg(503));
    assert.match(e.message, /probouzí/);
    assert.ok(e.until > 0);
  }
  // náš server (X-Letsi), JSON, obrázek dlaždice a 502 od Renderu projdou beze změny
  for (const r of [res('text/html', { 'x-letsi': '1' }, 404), res('application/json', { 'x-letsi': '1' }), res('image/png'), res('text/plain', {}, 502)]) assert.equal(Pwa.wakeReply(r), r);
  // obal fetch ji použije u každého dotazu na API (před hlídačem probouzení i před volajícím)
  assert.match(read('public/js/pwa.js'), /withDeadline\(\(i, o\) => nativeFetch\.call\(window, i, o\), input, init\)\.then\(wakeReply\)/);
});

test('pwa.js: slabý signál – API bez hlavičky odpovědi do limitu skončí českou chybou, zaseklý stream hledání taky; zrušení volajícím zůstane AbortError', async () => {
  const ctx = loadPwaCtx(), { Pwa } = ctx.window;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // „síť“: odpoví za `after` ms (nikdy = null); zrušení signálem odmítne AbortError jako fetch v prohlížeči
  const net = (after) => (input, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    if (after != null) setTimeout(resolve, after, { ok: true, signal: init.signal });
  });
  assert.equal(Pwa.API_WAIT, 120e3, 'pokryje probouzení serveru na Renderu (~1 min) i pomalá místa v okolí');
  assert.match(Pwa.SLOW_MSG, /2 minuty/);

  // odpověď včas: projde a limit končí s hlavičkou – pozdější stream (tělo) se nezruší
  const r = await Pwa.withDeadline(net(5), 'api/health', undefined, 30);
  assert.equal(r.ok, true);
  await wait(50);
  assert.equal(r.signal.aborted, false, 'tělo odpovědi limit nemá');

  // zaseklé spojení: po limitu NetworkError s českou hláškou (aplikace ji ukáže se „Zkusit znovu“), ne AbortError
  await assert.rejects(Pwa.withDeadline(net(null), 'api/stays?x=1', { method: 'GET' }, 20),
    (e) => e.name === 'NetworkError' && e.timeout === true && e.message === Pwa.SLOW_MSG && e.cause.name === 'AbortError');

  // vlastní signál volajícího (jiné hledání, našeptávač) platí dál: zrušení = AbortError jako dřív
  const own = new AbortController();
  const p = Pwa.withDeadline(net(null), 'api/search', { method: 'POST', signal: own.signal }, 1000);
  setTimeout(() => own.abort(), 5);
  await assert.rejects(p, (e) => e.name === 'AbortError');
  // … a limit platí i u něj
  await assert.rejects(Pwa.withDeadline(net(null), 'api/search', { signal: new AbortController().signal }, 20), (e) => e.timeout === true);

  // stream hledání: data jdou dál, po limitu bez jediného bajtu chyba a zrušený stream
  // jako ReadableStream v prohlížeči (sliby téhož prostředí – pořadí jako v Chromu): cancel() ukončí čekající read()
  // jako konec streamu ({ done: true }) – kdyby vyhrál, hledání by skončilo „Server neposlal výsledek“
  const rd = vm.runInContext(`(() => {
    const chunks = [{ value: 'a', done: false }];
    let pending = null;
    return { cancelled: 0, read: () => (chunks.length ? Promise.resolve(chunks.shift()) : new Promise((r) => { pending = r; })),
      cancel() { this.cancelled++; if (pending) pending({ value: undefined, done: true }); return Promise.resolve(); } };
  })()`, ctx);
  assert.deepEqual({ ...(await Pwa.readOrStall(rd, 20)) }, { value: 'a', done: false });
  await assert.rejects(Pwa.readOrStall(rd, 20), (e) => e.name === 'NetworkError' && e.message === Pwa.SLOW_MSG);
  assert.equal(rd.cancelled, 1, 'zaseklý stream se zruší (spojení se uzavře)');
});

test('pwa.js: po návratu online se jednou znovu načte, co se offline nenačetlo (radar, Objevuj) – pod jedním klíčem jen poslední', () => {
  const { Pwa } = loadPwa();
  const calls = [];
  Pwa.whenOnline('radar', () => calls.push('radar 1'));
  Pwa.whenOnline('radar', () => calls.push('radar 2')); // opakovaný výpadek: nic se nehromadí
  Pwa.whenOnline('explore', () => { calls.push('explore'); throw new Error('chyba jednoho nezastaví ostatní'); });
  Pwa.whenOnline('x', () => calls.push('x'));
  const err = console.error;
  console.error = () => { };
  try { Pwa.flushOnline(); } finally { console.error = err; }
  assert.deepEqual(calls, ['radar 2', 'explore', 'x']);
  Pwa.flushOnline(); // další návrat online: jen jednou, žádné opakování
  assert.equal(calls.length, 3);
});

test('pwa.js: schovaná karta se po 30 min na novou verzi neptá (neprobudí uspaný server), po návratu na stránku ověří hned', async () => {
  // stránka v co nejmenším falešném DOM: stačí, aby pwa.js doběhl k části 5 (kontrola verze); http mimo localhost =
  // bez service workeru, verzi zjišťuje jen HEAD sw.js
  const el = () => ({ hidden: false, dataset: {}, setAttribute() { }, append() { }, after() { }, prepend() { }, before() { }, querySelector: () => el() });
  const on = {}, onDoc = {}, timers = [], heads = [];
  let now = 1e9;
  const document = {
    documentElement: { dataset: {} }, hidden: true, visibilityState: 'hidden', baseURI: 'http://letsi.test/', body: el(), activeElement: null,
    querySelector: (s) => (s === 'meta[name="atlas-build"]' ? { getAttribute: () => 'aaa' } : null),
    querySelectorAll: () => [], getElementById: () => null, createElement: el, addEventListener: (t, f) => { onDoc[t] = f; },
  };
  const window = {
    fetch: (u) => { heads.push(u); return Promise.resolve({ ok: true, headers: { get: () => 'bbb' } }); },
    addEventListener: (t, f) => { on[t] = f; },
  };
  const ctx = {
    window, document, navigator: { onLine: true, userAgent: '', platform: '' }, location: { protocol: 'http:', hostname: 'letsi.test' },
    URL, console, setTimeout, clearTimeout, AbortController, AbortSignal, setInterval: (f) => timers.push(f), Date: { now: () => now, parse: Date.parse },
  };
  vm.createContext(ctx);
  vm.runInContext(read('public/js/pwa.js'), ctx, { filename: 'pwa.js' });
  const settle = () => new Promise((r) => setTimeout(r, 5));

  await on.load();
  await settle();
  assert.deepEqual(heads, ['sw.js'], 'po načtení jednou (stránka z uložené kopie)');
  assert.equal(timers.length, 1);
  now += 31 * 60e3;
  timers[0]();
  await settle();
  assert.equal(heads.length, 1, 'schovaná karta: časovač nic neposílá');

  document.hidden = false;
  document.visibilityState = 'visible';
  onDoc.visibilitychange();
  await settle();
  assert.equal(heads.length, 2, 'návrat na stránku: ověří hned');
  now += 31 * 60e3;
  timers[0]();
  await settle();
  assert.equal(heads.length, 3, 'viditelná stránka se dál ptá po 30 min');
});

test('ETag podle obsahu: znovu nasazený nezměněný soubor (nový čas změny) odpoví 304, změněný 200', async () => {
  const a = await fetch(`${base}/js/app.js`, { headers: { 'accept-encoding': 'br' } });
  const tag = a.headers.get('etag');
  assert.match(tag, /^"[\w-]{22}-br"$/);
  // nasazení posune Last-Modified – starší If-Modified-Since by dal 200, shodný ETag má přednost → 304
  const old = new Date(Date.parse(a.headers.get('last-modified')) - 864e5).toUTCString();
  const same = await fetch(`${base}/js/app.js`, { headers: { 'accept-encoding': 'br', 'if-none-match': tag, 'if-modified-since': old } });
  assert.equal(same.status, 304);
  assert.equal(same.headers.get('etag'), tag);
  // jiná komprese = jiná podoba souboru
  const gz = await fetch(`${base}/js/app.js`, { headers: { 'accept-encoding': 'gzip', 'if-none-match': tag } });
  assert.equal(gz.status, 200);
  assert.match(gz.headers.get('etag'), /-gzip"$/);
  await gz.arrayBuffer();
  const other = await fetch(`${base}/js/app.js`, { headers: { 'accept-encoding': 'br', 'if-none-match': '"jiny-obsah-br"' } });
  assert.equal(other.status, 200);
  await other.arrayBuffer();
});
