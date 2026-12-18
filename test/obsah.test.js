// Obsahové stránky webu (server/lib/obsah.js, /zeme, /zeme/<slug>, /kam-v-<měsíc> a /letenky/praha-<cíl>): hlavičky a CSP bez skriptů, noindex a sitemap podle vypínačů,
// 404 pro neznámé adresy, žádné ceny letenek v titulku ani náhledu, odkazy jen tam, kde stránka existuje, odkaz do
// aplikace (#hledat=) s rel="nofollow", deterministický výstup (stejný ETag po probuzení serveru), země v data/obsah.json
// s úplnými daty, čísla na stránce shodná s daty, štítek dokladu shodný s aplikací, drobečky = BreadcrumbList,
// rozcestník se všemi zeměmi a odkazy na všech 12 měsíců, Podobné země podle pravidla, stránky měsíců podle pravidla teplých zemí (čísla jako na
// stránce země), trasy z Prahy (data, čísla shodná se stránkou země a s daty, cesta z centra do centra, žádné ceny
// letenek ani tvrzení o přímém letu), krajní případy rozvržení, stáří zdrojových dat a odkazy z aplikace na stránky.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

process.env.ATLAS_MOCK = '1';
const { createServer } = await import('../server/index.js');
const { config } = await import('../server/config.js');
const { SECURITY_HEADERS } = await import('../server/lib/security.js');
const { COUNTRY_BY_ISO, getAirport } = await import('../server/lib/airports.js');
const { haversineKm } = await import('../server/lib/geo.js');
const { airportClimate } = await import('../server/lib/climate.js');
const { ARRIVAL, ARRIVAL_CHECKED, ARRIVAL_FX, arrivalTransfer } = await import('../server/lib/arrival.js');
const O = await import('../server/lib/obsah.js');
const { commonsCredit } = await import('../server/lib/photos.js');
const { contentVersion } = await import('../server/lib/pwa.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PATHS = O.contentPaths();
const CCS = Object.keys(O.OBSAH.zeme);
const CC_OF = Object.fromEntries(CCS.map((cc) => [O.countryPath(cc), cc]));
const COUNTRY_PATHS = Object.keys(CC_OF);
const ROUTE_KEYS = Object.keys(O.OBSAH.trasy);
const ROUTE_OF = Object.fromEntries(ROUTE_KEYS.map((k) => [O.routePath(k), k]));
const ROUTE_PATHS = Object.keys(ROUTE_OF);
const MON_PATHS = ['lednu', 'unoru', 'breznu', 'dubnu', 'kvetnu', 'cervnu', 'cervenci', 'srpnu', 'zari', 'rijnu', 'listopadu', 'prosinci'].map((m) => `/kam-v-${m}`);
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sp = (s) => String(s).replace(/ /g, ' ');
const metaOf = (html, k) => (new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)">`).exec(html) || [])[1];
// sekce aplikace (#flights…), na které smí stránka odkazovat – stejný seznam jako isView() v app.js
const VIEWS = new Set(['planner', ...[...read('public/js/app.js').split('const NAV = [')[1].split(']];')[0].matchAll(/\['(\w+)', '/g)].map((m) => m[1])]);
// gramatika odkazu do aplikace (stejný regex jako parser v aplikaci, plan-faze2 §0.13)
const HLEDAT = /^#hledat=([A-Z]{3})?-([A-Z]{2,3})?(?:-(\d{2}|\d{4}-\d{2}-\d{2}(?:-\d{4}-\d{2}-\d{2})?))?$/;

let server, base;
const pages = {};
before(async () => {
  server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const p of PATHS) pages[p] = await (await fetch(base + p)).text();
});
after(() => server.close());

test('HTTP: 200, HTML, CSP bez skriptů a cizích zdrojů, X-Atlas-Build obsah, mezipaměť, HEAD bez těla, ETag → 304', async () => {
  assert.ok(PATHS.includes('/zeme/portugalsko') && PATHS.includes('/zeme') && PATHS.includes('/letenky/praha-barcelona'));
  for (const p of PATHS) {
    const r = await fetch(base + p);
    assert.equal(r.status, 200, p);
    assert.equal(r.headers.get('content-type'), 'text/html; charset=utf-8');
    const csp = r.headers.get('content-security-policy');
    // doslovně podle plánu, ne proti konstantě v kódu – volnější politika (třeba img-src data:) by jinak prošla
    assert.equal(csp, "default-src 'none'; script-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    assert.match(csp, /script-src 'none'/);
    assert.doesNotMatch(csp, /http|\*/, 'nic cizího');
    assert.equal(r.headers.get('x-atlas-build'), 'obsah', 'service worker ji neuloží jako stránku aplikace');
    assert.equal(r.headers.get('cache-control'), 'public, max-age=300, s-maxage=86400');
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) assert.equal(r.headers.get(k), v, k);
    const etag = r.headers.get('etag');
    assert.ok(etag);
    assert.equal((await fetch(base + p, { headers: { 'if-none-match': etag } })).status, 304);
    const head = await fetch(base + p, { method: 'HEAD' });
    assert.deepEqual([head.status, await head.text(), head.headers.get('etag')], [200, '', etag]);
  }
});

test('sitemap: jen spuštěné stránky – rozcestník, země a měsíce s LIVE, trasy s vlastním TRASY_LIVE; každá bez noindex, kanonická na sebe', async () => {
  const xml = await (await fetch(`${base}/sitemap.xml`)).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].slice(config.publicUrl.length));
  const live = PATHS.filter((p) => (p.startsWith('/letenky/') ? O.TRASY_LIVE : O.LIVE));
  assert.deepEqual(O.livePaths(), live);
  assert.deepEqual(locs, ['/', '/soukromi', '/podminky', ...live], 'aplikace, právní texty a spuštěné stránky, každá jednou');
  const n = (re) => locs.filter((p) => re.test(p)).length;
  assert.equal(n(/^\/zeme(?:\/|$)/), O.LIVE ? CCS.length + 1 : 0, 'rozcestník a všechny země');
  assert.equal(n(/^\/kam-v-/), O.LIVE ? 12 : 0, 'všech 12 měsíců');
  // trasy mají vlastní vypínač – spuštění zemí je nesmí pustit do Googlu
  assert.equal(n(/^\/letenky\//), O.TRASY_LIVE ? ROUTE_KEYS.length : 0, 'všechny trasy, jen s TRASY_LIVE');
  for (const p of live) {
    assert.doesNotMatch(pages[p], /<meta name="robots"/, `${p}: v sitemap, tedy bez noindex`);
    assert.equal(/<link rel="canonical" href="([^"]+)">/.exec(pages[p])[1], config.publicUrl + p);
  }
});

test('odkazy z aplikace na obsahové stránky: každá adresa /zeme…, /kam-v-…, /letenky/… v index.html a public/js existuje, obyčejný odkaz', () => {
  const files = ['public/index.html', ...readdirSync(new URL('../public/js', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `public/js/${f}`)];
  const found = new Set();
  for (const f of files) {
    // jen celé adresy v uvozovkách: skládaná ('/kam-v-' + …, `/zeme/${…}`) skončí neúplná a test ji odmítne
    for (const [, url] of read(f).matchAll(/["'`](\/(?:zeme|kam-v-|letenky)[^"'`$#?\s]*)/g)) {
      assert.ok(PATHS.includes(url), `${f}: ${url} není obsahová stránka (contentPaths)`);
      found.add(url);
    }
  }
  // patička webu: rozcestník a země; měsíce (patička, „Kam v jiném měsíci“) z MON_WEB v app.js – všech 12 po měsících
  const mw = /^const MON_WEB = (\[[^\]]+\]);/m.exec(read('public/js/app.js'));
  assert.ok(mw, 'MON_WEB v app.js');
  assert.deepEqual(JSON.parse(mw[1].replace(/'/g, '"')), MON_PATHS);
  for (const p of ['/zeme', '/zeme/spanelsko', ...MON_PATHS]) assert.ok(found.has(p), p);
  // stránky serveru, ne sekce aplikace: bez data-view (buildNav by klik přesměroval na sekci) a ve stejné kartě
  const html = read('public/index.html');
  for (const [a] of html.matchAll(/<a\b[^>]*href="\/(?:zeme|kam-v-|letenky)[^>]*>/g)) assert.doesNotMatch(a, /data-view|data-act|target=/, a);
  const jiny = /<a\b[^>]*id="whWarmJiny"[^>]*>/.exec(html);
  assert.ok(jiny, 'Kam v jiném měsíci v index.html');
  assert.doesNotMatch(jiny[0], /data-view|data-act|target=/, jiny[0]);
});

test('odkazy na stránky měsíců: patička tři příští měsíce, „Kam v jiném měsíci“ příští měsíc – i přes konec roku', () => {
  const app = read('public/js/app.js');
  const src = (re) => { const m = re.exec(app); assert.ok(m, String(re)); return m; };
  const els = {};
  const ctx = vm.createContext({ $: (s) => (els[s] ||= {}), today: '' });
  vm.runInContext([src(/^const MNS_LOC = .*$/m)[0], src(/^const MON_WEB = .*$/m)[0], src(/^function webFootMonths\(\) \{[\s\S]*?^\}$/m)[0], 'var todayLocal = () => today;'].join('\n'), ctx);
  const foot = (d) => { ctx.today = d; vm.runInContext('webFootMonths()', ctx); return [...els['#wfMes'].innerHTML.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => `${m[1]} ${m[2]}`); };
  assert.deepEqual(foot('2026-11-29'), ['/kam-v-prosinci Kam v prosinci', '/kam-v-lednu Kam v lednu', '/kam-v-unoru Kam v únoru']);
  assert.deepEqual(foot('2026-12-31'), ['/kam-v-lednu Kam v lednu', '/kam-v-unoru Kam v únoru', '/kam-v-breznu Kam v březnu']);
  assert.deepEqual(foot('2027-01-01'), ['/kam-v-unoru Kam v únoru', '/kam-v-breznu Kam v březnu', '/kam-v-dubnu Kam v dubnu']);
  // renderWarm: m = měsíc tabulky 1–12 (MNS_LOC[m - 1]); odkaz na měsíc po něm, z prosince na leden
  const jiny = vm.runInContext(`(m) => ${src(/\$\('#whWarmJiny'\)\.href = ([^;]+);/)[1]}`, ctx);
  assert.deepEqual([1, 11, 12].map(jiny), ['/kam-v-unoru', '/kam-v-prosinci', '/kam-v-lednu']);
});

test('neznámá adresa, velká písmena i lomítko na konci → 404 bez verze aplikace', async () => {
  for (const p of ['/zeme/neexistuje', '/zeme/Portugalsko', '/zeme/portugalsko/', '/kam-v-nicem', '/zeme/', '/kam-v-Breznu', '/kam-v-breznu/', '/kam-v-brezen',
    '/letenky', '/letenky/', '/letenky/praha-neexistuje', '/letenky/Praha-Barcelona', '/letenky/praha-barcelona/']) {
    const r = await fetch(base + p);
    assert.equal(r.status, 404, p);
    assert.equal(r.headers.get('x-atlas-build'), null, p);
  }
});

test('HTML: bez skriptů, jeden h1, česky, kanonická adresa, noindex jen s vypnutým vypínačem, velikost, ikony místo emoji', () => {
  for (const p of PATHS) {
    const html = pages[p];
    assert.match(html, /^<!DOCTYPE html>\n<html lang="cs">/);
    assert.doesNotMatch(html, /<script(?![^>]*type="application\/ld\+json")/i, 'jen datové bloky JSON-LD, žádný spustitelný skript');
    assert.doesNotMatch(html, /\son[a-z]+=/i, 'žádné obsluhy událostí');
    assert.equal(html.match(/<h1[\s>]/g).length, 1);
    assert.equal(/<link rel="canonical" href="([^"]+)">/.exec(html)[1], config.publicUrl + p);
    // trasy mají vlastní vypínač – spuštění zemí je nesmí pustit do Googlu
    assert.equal(/<meta name="robots" content="noindex">/.test(html), p.startsWith('/letenky/') ? !O.TRASY_LIVE : !O.LIVE, `${p}: noindex právě když stránky nejsou spuštěné`);
    assert.ok(Buffer.byteLength(html) <= 40000, `${p}: ${Buffer.byteLength(html)} B`);
    // emoji jen vlajka (font Flags) – v nadpisech a tlačítkách nikdy (CLAUDE.md)
    const noFlags = html.replace(/<span class="flag" aria-hidden="true">(?:\p{Regional_Indicator}{2})<\/span>/gu, '');
    assert.doesNotMatch(noFlags.replace(/©/g, ''), /\p{Extended_Pictographic}|\p{Regional_Indicator}/u);
    assert.match(html, /<a class="skip" href="#obsah">/);
    assert.match(html, /<main id="obsah">/);
    // hlavička: tlačítko „Hledat lety“ (počítač a telefon), ne „Otevřít Letsi“ – rozhodnutí majitele, plan-mobil §11.2
    const head = html.slice(html.indexOf('<header class="top">'), html.indexOf('</header>'));
    assert.equal(head.match(/<a class="pill(?: tel)?" href="\/"><svg class="ico" aria-hidden="true"[^>]*>.*?<\/svg> Hledat lety<\/a>/g).length, 2, p);
    assert.doesNotMatch(head, /Otevřít/, p);
  }
});

test('SEO: titulek do 60 a popis do 155 znaků, jedineční, bez slibů a bez cen letenek v hlavičce a náhledu', () => {
  const titles = new Set(), descs = new Set();
  for (const p of PATHS) {
    const html = pages[p];
    const title = /<title>([^<]*)<\/title>/.exec(html)[1], desc = metaOf(html, 'description');
    assert.ok(sp(title).length <= 60, title);
    assert.ok(desc && sp(desc).length <= 155, `${desc} (${desc?.length})`);
    titles.add(title);
    descs.add(desc);
    const head = html.split('</head>')[0];
    const texts = [title, desc, ...[...head.matchAll(/<meta property="og:[^"]+" content="([^"]*)">/g)].map((m) => m[1]), ...[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1])];
    for (const t of texts) {
      assert.doesNotMatch(t, /nejlevn|živ|aktuáln|ryanair|wizz|kiwi|easyjet|smartwings|ATLAS/i, t);
      assert.doesNotMatch(t, /\d\s*(Kč|€|CZK|EUR)/, `cena v hlavičce: ${t}`);
    }
  }
  assert.equal(titles.size, PATHS.length);
  assert.equal(descs.size, PATHS.length);
});

test('zdroje a odkazy: vlastní web, každý interní odkaz vede na existující stránku nebo soubor; #hledat= s nofollow', () => {
  for (const p of PATHS) {
    const html = pages[p];
    for (const [, tag, attrs] of html.matchAll(/<(link|img)\b([^>]*)>/g)) {
      const url = /(?:src|href)="([^"]+)"/.exec(attrs)[1];
      if (/rel="canonical"/.test(attrs)) continue;
      assert.match(url, /^\/(?!\/)/, `${tag} ${url}: jen vlastní web`);
      const file = url.split('?')[0];
      assert.ok(existsSync(new URL(`../public${file}`, import.meta.url)), `${file} existuje v public/`);
    }
    for (const [, attrs] of html.matchAll(/<a\b([^>]*)>/g)) {
      const href = /href="([^"]+)"/.exec(attrs)[1];
      if (/^https:\/\//.test(href)) continue; // zdroj (mzv.gov.cz) – cizí web, ne stránka Letsi
      const hash = href.startsWith('/#') ? href.slice(1) : null;
      if (hash?.startsWith('#hledat=')) {
        assert.match(hash, HLEDAT, href);
        assert.match(attrs, /rel="nofollow"/, `${href}: nofollow`);
        continue;
      }
      const ok = href === '#obsah' || href === '/' || PATHS.includes(href) || ['/soukromi', '/podminky'].includes(href) || (hash && VIEWS.has(hash.slice(1)));
      assert.ok(ok, `${p}: odkaz ${href} nevede na existující stránku`);
    }
  }
});

test('CSS: sdílený soubor jen s písmy z vlastního serveru (žádné Google Fonts ani cizí adresy)', () => {
  const css = read('public/obsah/obsah.css');
  assert.doesNotMatch(css, /https?:|@import/);
  const fonts = [...css.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]);
  assert.ok(fonts.length >= 6);
  for (const f of fonts) assert.ok(existsSync(new URL(`../public${f}`, import.meta.url)), f);
  assert.match(css, /font-family:Flags;font-display:swap/);
});

test('determinismus: stejné bajty při každém vykreslení i v jiný den – v HTML není datum vykreslení', () => {
  const p = COUNTRY_PATHS[0], cc = CC_OF[p];
  const a = O.countryHtml(cc, config.publicUrl), idx = O.indexHtml(config.publicUrl), mon = O.monthHtml(3, config.publicUrl), rt = O.routeHtml('BCN', config.publicUrl);
  assert.equal(a, pages[p]);
  assert.equal(idx, pages['/zeme']);
  assert.equal(mon, pages['/kam-v-breznu']);
  assert.equal(rt, pages['/letenky/praha-barcelona']);
  const RealDate = Date, fake = RealDate.UTC(2031, 0, 1);
  globalThis.Date = class extends RealDate {
    constructor(...x) { super(...(x.length ? x : [fake])); }
    static now() { return fake; }
  };
  try {
    assert.equal(O.countryHtml(cc, config.publicUrl), a, 'jiný den → stejné HTML (a stejný ETag)');
    assert.equal(O.indexHtml(config.publicUrl), idx, 'rozcestník taky');
    assert.equal(O.monthHtml(3, config.publicUrl), mon, 'měsíc taky');
    assert.equal(O.routeHtml('BCN', config.publicUrl), rt, 'trasa taky');
  } finally {
    globalThis.Date = RealDate;
  }
  assert.doesNotMatch(a + rt, /2031/);
});

test('data/obsah.json: každá země projde pravidlem výběru (POPULAR nebo arrival.json, bezpečnost ≥ 3, ne soused, úplná data)', () => {
  const POPULAR = new Set(read('public/js/recs.js').match(/const POPULAR = new Set\(\[([^\]]+)\]/)[1].match(/[A-Z]{2}/g));
  const NEIGHBORS = new Set(['AT', 'DE', 'PL', 'SK', 'HU', 'SI']);
  assert.match(O.OBSAH.checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Set(PATHS).size, PATHS.length, 'adresy jedinečné');
  for (const [cc, z] of Object.entries(O.OBSAH.zeme)) {
    const c = COUNTRY_BY_ISO.get(cc), e = O.ENTRY.countries.find((x) => x.iso2 === cc), why = [];
    if (!c) { assert.fail(`${cc}: není v countries.json`); }
    if (!POPULAR.has(cc) && !z.letiste.some((i) => ARRIVAL[i])) why.push('není v POPULAR ani nemá letiště v arrival.json');
    if (!(c.safety >= 3)) why.push(`bezpečnost ${c.safety}`);
    if (NEIGHBORS.has(cc)) why.push('soused Česka');
    if (!e?.verified) why.push('vstup v entry.json chybí nebo není ověřený');
    if (!O.entryKind(e)) why.push('neznámý režim vstupu');
    if (!/^(do|na) \S/.test(z.kam || '')) why.push('chybí vazba „kam“ (do Portugalska, na Kypr)');
    if (!O.CUR_CS[c.cur]) why.push(`chybí český název měny ${c.cur}`);
    if (!ARRIVAL_FX.czk[c.cur]) why.push(`chybí kurz ČNB pro ${c.cur} (fx v arrival.json)`);
    if (!c.months?.length) why.push('chybí doporučené měsíce');
    if (!O.PRETRIP.plugs[cc]) why.push('chybí zásuvky v pretrip.json');
    if (!z.letiste?.length || new Set(z.letiste).size !== z.letiste.length) why.push('letiště chybí nebo se opakují');
    for (const i of z.letiste || []) {
      if (getAirport(i)?.cc !== cc) why.push(`${i}: letiště nepatří do ${cc}`);
      const k = airportClimate(i);
      if (!k || k.hi.length !== 12 || k.p.length !== 12) why.push(`${i}: chybí podnebí`);
      // stránka vypisuje jízdné, měnu, zdroj a datum – ty má jen řádek z tabulky (ne 'access' ani odhad)
      if (arrivalTransfer(i)?.basis !== 'table') why.push(`${i}: cesta do centra není v tabulce arrival.json`);
    }
    assert.deepEqual(why, [], cc);
  }
});

test('konzistence: vzdálenosti v popisu a pásu = řádky letišť, měsíce v odpovědi = doporučené řádky, buňky = podnebí', () => {
  const num = (s) => Number(sp(s).replace(/\s/g, ''));
  let unlinked = 0;
  for (const p of COUNTRY_PATHS) {
    const html = sp(pages[p]), cc = CC_OF[p], z = O.OBSAH.zeme[cc];
    const rows = [...html.matchAll(/<td class="km"><b class="num">([\d ]+) km<\/b>/g)].map((m) => num(m[1]));
    assert.equal(rows.length, z.letiste.length);
    // jedno číslo, když jsou letiště stejně daleko (Brusel a Charleroi) – nikdy „697–697 km“
    const [, lo, hi] = /(?:([\d ]+)–)?([\d ]+) km od Prahy/.exec(metaOf(html, 'description'));
    assert.deepEqual([num(lo ?? hi), num(hi)], [Math.min(...rows), Math.max(...rows)]);
    assert.notEqual(num(lo ?? ''), num(hi), `${p}: rozsah se stejnými čísly`);
    assert.equal(num(/<dd class="num">([\d ]+) km<\/dd>/.exec(html)[1]), Math.min(...rows), 'nejbližší v pásu');
    const mins = z.letiste.map((i) => arrivalTransfer(i).min);
    const [, mLo, mHi] = /<p class="odp">Z letiště do centra za (\d+)(?:–(\d+))? min\.<\/p>/.exec(html);
    assert.deepEqual([Number(mLo), Number(mHi ?? mLo)], [Math.min(...mins), Math.max(...mins)], 'cesta do centra v nadpisu = řádky');
    // tučný začátek poznámky o vstupu je z dat (2. pád), ne první „věta“ poznámky – ta se láme u zkratek a dat (od 1. 1.)
    assert.match(html, new RegExp(`<p class="stamp">.*?<span><b>Vstup ${z.kam}:</b> `), 'začátek poznámky o vstupu');

    const MON = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
    const MON_S = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
    // výčet („květen, červen, září a říjen“) nebo úsek přes zimu („říjen až duben“); vyjmenovaný měsíc je odkaz na
    // svou stránku měsíce, jen když je tam země v tabulce (žádná slepá cesta) – podle vykreslené stránky měsíce
    const odp = /<p class="odp">Nejhezčí je (.+?)\.<\/p>/.exec(html)[1], odpTxt = odp.replace(/<[^>]+>/g, '');
    const inTable = (m) => pages[O.monthPath(m)].split('<tbody>')[1].split('</tbody>')[0].includes(`<a class="row" href="${p}">`);
    const named = odpTxt.match(/\p{L}+/gu).filter((w) => MON.includes(w)).map((w) => [w, MON.indexOf(w) + 1]);
    assert.deepEqual([...odp.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((x) => [x[2], x[1]]),
      named.filter(([, m]) => inTable(m)).map(([w, m]) => [w, O.monthPath(m)]), `${p}: odkazy měsíců`);
    unlinked += named.filter(([, m]) => !inTable(m)).length;
    const said = odpTxt.split(/, | a /).flatMap((part) => {
      const [a, b = a] = part.split(' až ').map((m) => MON.indexOf(m) + 1);
      assert.ok(a > 0 && b > 0, part);
      const out = [a];
      for (let m = a; m !== b; m = (m % 12) + 1) out.push((m % 12) + 1);
      return out;
    });
    const dopRows = [...html.matchAll(/<tr class="dop"><td><span>([^<]+)<\/span>/g)].map((m) => MON_S.indexOf(m[1]) + 1);
    assert.deepEqual(said, COUNTRY_BY_ISO.get(cc).months);
    assert.deepEqual(dopRows, [...said].sort((a, b) => a - b), 'tabulka je od ledna, doporučené měsíce v pořadí sezóny');

    const body = html.split('<tbody>')[1].split('</tbody>')[0];
    [...body.matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].forEach(([, tr], m) => {
      const cells = [...tr.matchAll(/<b>(−?\d+) °C<\/b>(\d+) mm/g)];
      z.letiste.forEach((iata, i) => {
        const k = airportClimate(iata);
        assert.deepEqual([Number(cells[i][1].replace('−', '-')), Number(cells[i][2])], [k.hi[m], k.p[m]], `${iata} ${MON_S[m]}`);
      });
    });
  }
  // Island, Norsko… v létě pod 20 °C: měsíc ve větě zůstane, ale bez odkazu na stránku, kde země není
  assert.ok(unlinked > 0, 'pravidlo se aspoň jednou uplatní');
  assert.doesNotMatch(pages['/zeme/island'], /<p class="odp">Nejhezčí je [^<]*<a /, 'Island v létě v žádné tabulce měsíce není');
});

test('rozcestník /zeme: stránek = země v obsah.json + rozcestník + 12 měsíců + trasy, každá země jednou, abecedně, čísla jako na stránce země, odkazy na 12 měsíců', () => {
  assert.equal(PATHS.length, CCS.length + 1 + 12 + ROUTE_KEYS.length);
  assert.equal(new Set(COUNTRY_PATHS).size, CCS.length);
  const html = sp(pages['/zeme']);
  const rows = [...html.matchAll(/<tr><td class="fl">.*?<\/tr>/g)].map(([tr]) => tr);
  const links = rows.map((tr) => /<a class="row" href="([^"]+)">([^<]+)<\/a>/.exec(tr));
  assert.deepEqual(links.map((m) => m[1]).sort(), [...COUNTRY_PATHS].sort(), 'každá země právě jednou');
  const names = links.map((m) => m[2]);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'cs')), 'abecedně česky (ch za h, ř za r)');
  rows.forEach((tr, i) => {
    const cc = CC_OF[links[i][1]], k = O.entryKind(O.ENTRY.countries.find((x) => x.iso2 === cc));
    assert.equal(links[i][2], O.nameOf(cc));
    assert.ok(tr.includes(`<td class="mes"><span class="k">Nejhezčí: </span>${O.monthRanges(COUNTRY_BY_ISO.get(cc).months)}</td>`), cc);
    assert.match(tr, k.key === 'op' ? /Doklad: <\/span>občanka</ : /Doklad: <\/span>pas(?: \+ [^<]+)?</, cc);
    // let k nejbližšímu letišti = stejné číslo jako v pásu stránky země
    const fly = /<td class="let num">~([^<]+)<span/.exec(tr)[1];
    assert.ok(sp(pages[links[i][1]]).includes(`<dd class="num">~${fly}</dd>`), `${cc}: let ~${fly} jako v pásu země`);
  });
  const op = CCS.filter((cc) => O.entryKind(O.ENTRY.countries.find((x) => x.iso2 === cc)).key === 'op').length;
  assert.ok(html.includes(`<p class="odp">S občankou do ${op} z ${CCS.length} zemí.</p>`));
  // pás: počet zemí, s občankou, nejbližší a nejvzdálenější let = nejkratší a nejdelší let v tabulce
  const flies = rows.map((tr) => /<td class="let num">~([^<]+)<span/.exec(tr)[1]);
  const mins = (t) => (Number(/(\d+) h/.exec(t)?.[1] || 0) * 60) + Number(/(\d+) min/.exec(t)?.[1] || 0);
  const band = [...html.matchAll(/<dd class="num">([^<]+)<\/dd>/g)].map((m) => m[1]);
  const byMin = [...flies].sort((a, b) => mins(a) - mins(b));
  assert.deepEqual(band, [String(CCS.length), String(op), `~${byMin[0]}`, `~${byMin.at(-1)}`]);
  // Kam v měsíci: z rozcestníku vede odkaz na všech 12 stránek měsíců, od ledna (jinak by na ně vyhledávač z /zeme nedošel)
  const mes = /<nav class="rel" aria-labelledby="h-mesice">([\s\S]*?)<\/nav>/.exec(html)?.[1] || '';
  const loc = ['lednu', 'únoru', 'březnu', 'dubnu', 'květnu', 'červnu', 'červenci', 'srpnu', 'září', 'říjnu', 'listopadu', 'prosinci'];
  assert.deepEqual([...mes.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => `${m[1]} ${m[2]}`), MON_PATHS.map((p, i) => `${p} Kam v ${loc[i]}`));
  assert.equal(O.monthRanges([5, 6, 9, 10]), 'květen–červen, září–říjen');
  assert.equal(O.monthRanges([10, 11, 12, 1, 2, 3, 4]), 'říjen–duben', 'úsek přes Nový rok');
  assert.equal(O.monthRanges([6, 7, 8, 12]), 'červen–srpen, prosinec');
  // celý rok nemá měsíc, před kterým by doporučený nebyl – dřív prázdný text a věta „Nejhezčí je .“; jako app.js
  assert.equal(O.monthRanges([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), 'celý rok');
  assert.equal(O.monthRanges([]), '');
});

test('drobečky = BreadcrumbList (stejné názvy, absolutní adresy, poslední = kanonická); Země vede na /zeme a svítí, na trase Lety', () => {
  for (const p of PATHS) {
    const html = pages[p];
    const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const bc = lds.find((x) => x['@type'] === 'BreadcrumbList');
    assert.ok(bc && bc['@context'] === 'https://schema.org', p);
    const nav = /<nav class="crumbs"[^>]*>(.*?)<\/nav>/.exec(html)[1];
    const seen = [...nav.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => [m[2], config.publicUrl + m[1]]);
    seen.push([/<span aria-current="page">(?:<span class="flag"[^>]*>[^<]*<\/span>)?([^<]+)<\/span>/.exec(nav)[1], config.publicUrl + p]);
    assert.deepEqual(bc.itemListElement.map((x) => [x['@type'], x.position, x.name, x.item]), seen.map(([n, u], i) => ['ListItem', i + 1, n, u]), p);
    assert.equal(bc.itemListElement.at(-1).item, /<link rel="canonical" href="([^"]+)">/.exec(html)[1]);
    // položka Země: rozcestník je ta stránka (page), stránka země je v té sekci (true), na stránce měsíce nesvítí;
    // trasa je v sekci Lety (odkaz vede do aplikace, proto true) a svítí jen ta
    const on = p === '/zeme' ? ' class="on" aria-current="page"' : p.startsWith('/zeme/') ? ' class="on" aria-current="true"' : '';
    assert.ok(html.includes(`<a href="/zeme"${on}>Země</a>`), p);
    assert.ok(html.includes(`<a href="/#flights"${p.startsWith('/letenky/') ? ' class="on" aria-current="true"' : ''}>Lety</a>`), p);
    assert.equal(html.match(/ class="on" aria-current=/g)?.length ?? 0, p.startsWith('/kam-v-') ? 0 : 1, `${p}: svítí nejvýš jedna položka`);
    // jediný strukturovaný údaj jsou drobečky – žádná nabídka s cenou (Offer, price), ani schovaná hlouběji
    assert.deepEqual(lds.map((x) => x['@type']), ['BreadcrumbList'], p);
    for (const raw of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) assert.doesNotMatch(raw[1], /"(?:offers|price|priceCurrency|lowPrice|highPrice)"|Offer/, p);
    assert.doesNotMatch(html, /href="\/#countries"/, 'Země vede na web, ne do aplikace');
  }
});

test('Podobné země: stejný světadíl, společný doporučený měsíc, ceny ±1, jen země se stránkou, nejvýš 4; bez nich blok není', () => {
  // teplo v doporučených měsících u prvního letiště, spočítané znovu tady (ne přes O.warmth)
  const warm = (cc) => { const ms = COUNTRY_BY_ISO.get(cc).months, hi = airportClimate(O.OBSAH.zeme[cc].letiste[0]).hi; return ms.reduce((s, m) => s + hi[m - 1], 0) / ms.length; };
  const fits = (cc, x) => {
    const c = COUNTRY_BY_ISO.get(cc), d = COUNTRY_BY_ISO.get(x);
    return x !== cc && d.cont === c.cont && Math.abs(d.cost - c.cost) <= 1 && d.months.some((m) => c.months.includes(m)) && Math.abs(warm(x) - warm(cc)) <= 8;
  };
  for (const cc of CCS) {
    const sim = O.similar(cc), html = pages[O.countryPath(cc)];
    assert.ok(sim.length <= 4, cc);
    for (const x of sim) assert.ok(CCS.includes(x) && fits(cc, x), `${cc} → ${x}`);
    // když je místo, žádná vhodná země nechybí
    if (sim.length < 4) assert.deepEqual(CCS.filter((x) => fits(cc, x)).sort(), [...sim].sort(), cc);
    const block = /<nav class="rel" aria-labelledby="h-podobne">([\s\S]*?)<\/nav>/.exec(html);
    assert.equal(Boolean(block), sim.length > 0, cc);
    if (block) assert.deepEqual([...block[1].matchAll(/<a class="rn" href="([^"]+)">/g)].map((m) => m[1]), sim.map(O.countryPath), cc);
    // bez podobných zemí místo prázdného sloupce odkaz na rozcestník
    else assert.match(html, /<nav class="rel" aria-labelledby="h-dalsi">[\s\S]*?<a href="\/zeme">Všechny země/, cc);
  }
  assert.deepEqual(O.similar('PT'), ['ES', 'FR', 'IT', 'MT'], 'stejné měsíce → nejbližší první: Španělsko, Francie, Itálie, Malta');
  assert.deepEqual(O.similar('EE'), ['FI', 'LV', 'SE', 'LT'], 'sousedé, ne Chorvatsko podle abecedy');
  assert.deepEqual(O.similar('JP'), [], 'Maledivy (31 °C) nejsou jako Japonsko (18 °C)');
});

test('názvy a adresy: výjimky z obsah.json (Velká Británie, USA), jinak název z countries.json; jména letišť jedinečná', () => {
  assert.equal(O.countryPath('GB'), '/zeme/velka-britanie');
  assert.equal(O.countryPath('US'), '/zeme/usa');
  assert.match(pages['/zeme/velka-britanie'], /<h1 style="--n:8">Velká Británie<\/h1>/, 'nadpis podle nejdelšího slova, ne celého názvu');
  assert.match(pages['/zeme/usa'], /Kdy letět do USA/);
  // ostrovní státy s „na“: Kdy letět na Kypr, Vstup na Maltu – nikdy „do Kypru“
  for (const [cc, kam] of [['CY', 'na Kypr'], ['MT', 'na Maltu'], ['IS', 'na Island'], ['MV', 'na Maledivy']]) {
    const html = pages[O.countryPath(cc)];
    assert.equal(O.OBSAH.zeme[cc].kam, kam);
    for (const t of [`<h2 id="h-kdy">Kdy letět ${kam}</h2>`, `<b>Vstup ${kam}:</b>`, `aria-label="Najít lety ${kam} v aplikaci`]) assert.ok(html.includes(t), `${cc}: ${t}`);
    assert.doesNotMatch(html, /do (Kypru|Malty|Islandu|Malediv)/, cc);
  }
  for (const cc of CCS) {
    assert.match(O.countryPath(cc), /^\/zeme\/[a-z0-9]+(?:-[a-z0-9]+)*$/);
    for (const i of Object.keys(O.OBSAH.zeme[cc].mesta || {})) assert.ok(O.OBSAH.zeme[cc].letiste.includes(i), `${cc}: výjimka jména ${i} bez letiště`);
  }
  // ostrov místo letoviska (DJE Houmt Souk, DPS Kuta): pás „na Džerbu“, popis i hledání podle ostrova; otázka na cestu
  // z letiště míří do letoviska, kam jízda opravdu vede
  for (const [cc, city, kam, to] of [['TN', 'Džerba', 'na Džerbu', 'Houmt Souku'], ['ID', 'Bali', 'na Bali', 'Kuty']]) {
    const html = sp(pages[O.countryPath(cc)]);
    for (const t of [`<meta name="description" content="${city} je `, `z Prahy ${kam}</dt>`, `odhad přímého letu ${kam}</dt>`, `Hledat Praha → ${city}<`, `Jak se dostanu z letiště do ${to}?`]) assert.ok(html.includes(t), `${cc}: ${t}`);
    assert.doesNotMatch(html, new RegExp(`do (${city}|${kam.slice(3)})\\b`), cc);
    assert.ok(sp(pages['/zeme']).includes(`<span class="s">${kam}</span>`), `/zeme: ${kam}`);
  }
});

test('rozvržení: graf 1–4 letiště bez přetečení (horko, deště, mráz), čísla v pásu se vejdou, A, nebo B jen u dvou různých', () => {
  for (const p of COUNTRY_PATHS) {
    const html = pages[p], cc = CC_OF[p], n = O.OBSAH.zeme[cc].letiste.length;
    const [, nn, k, kr] = /<div class="kl k3" style="--n:(\d+);--k:([\d.]+)px;--kr:([\d.]+)px"/.exec(html).map(Number);
    assert.equal(nn, n);
    assert.ok(n >= 1 && n <= 4, `${p}: ${n} letišť – graf i tabulka na telefonu jsou dělané pro 1–4`);
    const t = [...html.matchAll(/<div class="t(?: dop)?" style="--v:(-?\d+)">/g)].map((m) => Number(m[1]));
    const r = [...html.matchAll(/<div class="r" style="--v:(-?\d+)">/g)].map((m) => Number(m[1]));
    assert.deepEqual([t.length, r.length], [12 * n, 12 * n]);
    assert.ok(Math.min(...t, ...r) >= 0, `${p}: mráz → nulový sloupec, ne záporná výška`);
    assert.ok(Math.max(...t) * k <= 109.5, `${p}: nejvyšší sloupec ${Math.max(...t) * k} px z 109`);
    assert.ok(Math.max(...r) * kr <= 55.5, `${p}: nejdelší srážky ${Math.max(...r) * kr} px z 55`);
    const cities = [...html.matchAll(/<div class="ax mesto">([^<]+)<\/div>/g)].map((m) => m[1]);
    assert.equal(new Set(cities).size, n, `${p}: dvě letiště se stejným jménem (${cities})`);
    const ab = /<summary>([^<]+), nebo ([^<]+)\?<i/.exec(html);
    assert.equal(Boolean(ab), n > 1, p);
    if (ab) assert.notEqual(ab[1], ab[2]);
  }
  // pás 2×2 na telefonu (360 px): sloupec ~150 px písmem 22 px – delší hodnota by tlačila stránku do strany
  for (const p of PATHS) for (const [, v] of sp(pages[p]).matchAll(/<dd class="num">([^<]+)<\/dd>/g)) assert.ok(v.length <= 12, `${p}: „${v}“`);
});

test('stránky měsíců: 12 adres, aspoň 5 řádků, 20–33 °C od nejteplejší, bezpečnost ≥ 3, řádek vede na zemi, čísla jako na stránce země', (t) => {
  assert.deepEqual(PATHS.filter((p) => p.startsWith('/kam-v-')), MON_PATHS);
  assert.deepEqual(MON_PATHS, [...Array(12).keys()].map((i) => O.monthPath(i + 1)));
  const idx = sp(pages['/zeme']), counts = [];
  MON_PATHS.forEach((p, i) => {
    const m = i + 1, html = sp(pages[p]), body = html.split('<tbody>')[1].split('</tbody>')[0];
    const rows = [...body.matchAll(/<tr>(.*?)<\/tr>/g)].map(([, tr]) => {
      const [, href, name, city] = /<a class="row" href="([^"]+)">([^<]+)<\/a><span class="s">([^<]+)<\/span>/.exec(tr);
      return { href, name, city, hi: Number(/<td class="tep"><b[^>]*>(\d+) °C<\/b>/.exec(tr)[1]), p: Number(/(\d+) mm<\/span>/.exec(tr)[1]),
        fly: /<td class="let num"><span class="k">let <\/span>~([^<]+)<\/td>/.exec(tr)[1], cost: /(\d z 5)<\/td>/.exec(tr)[1], doc: /<td class="dok"><span class="k">doklad <\/span>([^<]+)<\/td>/.exec(tr)[1] };
    });
    counts.push(`${m}: ${rows.length}`);
    assert.ok(rows.length >= 5, `${p}: jen ${rows.length} řádků`);
    // sloupek srážek (--v mm × --mm px): nejdeštivější řádek nejvýš 80 px a pod stropem max-width – 87 a 317 mm nesmí
    // vypadat stejně; do 80 mm 1 px na mm
    const mm = Number(/<table class="tab tep" style="--mm:([\d.]+)px">/.exec(html)[1]), pMax = Math.max(...rows.map((r) => r.p));
    assert.ok(Math.abs(pMax * mm - Math.min(pMax, 80)) < 0.5, `${p}: měřítko srážek ${mm} při ${pMax} mm`);
    // pravidlo spočítané znovu z dat (ne přes O.monthRows): země s bezpečností ≥ 3, nejteplejší letiště s 20–33 °C;
    // Horko = přes 33 °C všechna letiště země (tak to tvrdí text), ukázané nejchladnějším; nejbližší teplo ze všech letišť v pásmu
    const want = [], heat = [];
    let near = { km: Infinity };
    for (const cc of CCS) {
      if (!(COUNTRY_BY_ISO.get(cc).safety >= 3)) continue;
      const his = O.OBSAH.zeme[cc].letiste.map((a) => airportClimate(a).hi[m - 1]), ok = his.filter((h) => h >= 20 && h <= 33);
      if (ok.length) want.push(`${O.countryPath(cc)} ${Math.max(...ok)}`);
      else if (his.every((h) => h > 33)) heat.push(`${O.countryPath(cc)} ${Math.min(...his)}`);
      O.OBSAH.zeme[cc].letiste.forEach((iata, k) => {
        const a = getAirport(iata), km = haversineKm(getAirport('PRG').lat, getAirport('PRG').lon, a.lat, a.lon);
        if (his[k] >= 20 && his[k] <= 33 && km < near.km) near = { km, cc, hi: his[k] };
      });
    }
    assert.deepEqual(rows.map((r) => `${r.href} ${r.hi}`).sort(), want.sort(), `${p}: řádky podle pravidla`);
    const hor = /<p class="hor">(.*?)<\/p>/.exec(html);
    assert.equal(Boolean(hor), heat.length > 0, `${p}: řádek Horko právě když je někde přes 33 °C`);
    if (hor) assert.deepEqual([...hor[1].matchAll(/<a href="([^"]+)">[^<]+<\/a> \([^)]*? (\d+) °C\)/g)].map((x) => `${x[1]} ${x[2]}`).sort(), heat.sort(), `${p}: Horko`);
    assert.deepEqual(rows.map((r) => r.hi), rows.map((r) => r.hi).sort((a, b) => b - a), `${p}: od nejteplejší`);
    for (const r of rows) {
      const cc = CC_OF[r.href];
      assert.ok(cc, `${p}: ${r.href} není stránka země`);
      assert.ok(COUNTRY_BY_ISO.get(cc).safety >= 3, `${p}: ${cc} bezpečnost`);
      assert.ok(r.hi >= 20 && r.hi <= 33, `${p}: ${cc} ${r.hi} °C`);
      assert.equal(r.name, O.nameOf(cc));
      // čísla jako na stránce země: buňka podnebí letiště v tom měsíci, odhad letu, ceny na místě; doklad jako v rozcestníku
      const ch = sp(pages[r.href]), cities = [...ch.split('<thead>')[1].split('</thead>')[0].matchAll(/<th>([^<]+)<\/th>/g)].map((x) => x[1]).slice(1);
      const j = cities.indexOf(r.city), tr = [...ch.split('<tbody>')[1].split('</tbody>')[0].matchAll(/<tr[^>]*>(.*?)<\/tr>/g)][m - 1][1];
      const cell = [...tr.matchAll(/<b>(−?\d+) °C<\/b>(\d+) mm/g)][j];
      assert.ok(j >= 0, `${p}: ${r.city} není letiště stránky ${r.href}`);
      assert.deepEqual([Number(cell[1]), Number(cell[2])], [r.hi, r.p], `${p}: ${r.city} jako v tabulce podnebí`);
      // první odhad letu za jménem letiště = buňka Z Prahy toho řádku (řádek tabulky je na víc řádcích HTML)
      assert.equal(new RegExp(`<span class="mn">${reEsc(r.city)}</span>[\\s\\S]*?odhad přímého letu ~([^<]+)</span>`).exec(ch)?.[1], r.fly, `${p}: ${r.city} let`);
      assert.ok(ch.includes(`<dt>Ceny na místě</dt><dd><b>${r.cost}</b>`), `${p}: ${cc} ceny ${r.cost}`);
      assert.ok(idx.includes(`<a class="row" href="${r.href}">`) && new RegExp(`href="${r.href}">.*?Doklad: </span>${reEsc(r.doc)}</td>`).test(idx), `${p}: ${cc} doklad ${r.doc}`);
    }
    // pás: nejtepleji = první řádek a při shodě teplot všechny stejně teplé země, nejbližší teplo = nejbližší letiště
    // v pásmu ze všech (i to, které v tabulce není), počet = řádky
    const band = [...html.matchAll(/<dd class="num">([^<]+)<\/dd>/g)].map((x) => x[1]), dts = [...html.matchAll(/<dt>([^<]+)<\/dt>/g)].map((x) => x[1]);
    assert.equal(band[0], `${rows[0].hi} °C`);
    for (const r of rows.filter((x) => x.hi === rows[0].hi)) assert.ok(dts[0].includes(r.name), `${p}: „${dts[0]}“ bez ${r.name}`);
    assert.equal(band[1], `~${sp(O.dur(O.flyMin(near.km)))}`, `${p}: nejbližší teplo`);
    assert.ok(dts[1].startsWith(`nejbližší teplo: ${O.nameOf(near.cc)}`) && dts[1].includes(` ${near.hi} °C`), `${p}: „${dts[1]}“`);
    assert.equal(band.at(-1), String(rows.length));
    assert.ok(html.includes(`<p class="odp">${rows.length} zemí z ${CCS.length} má v `), p);
    // pruh 12 měsíců: všechny měsíce, tento označený
    assert.deepEqual([...html.matchAll(/<a class="chip[^"]*"(?: aria-current="page")? href="([^"]+)">/g)].map((x) => x[1]), MON_PATHS, p);
    assert.ok(html.includes(`<a class="chip on" aria-current="page" href="${p}">`), p);
    assert.ok(html.includes(`href="/#hledat=--${String(m).padStart(2, '0')}" rel="nofollow"`), `${p}: Kamkoliv v tom měsíci`);
  });
  t.diagnostic(`řádků po měsících: ${counts.join(', ')}`);
});

test('Na místě a zdroje: den kurzu ČNB podle měny, jízdné nejvýš od–do, tisíce s mezerou, cíl cesty u přejmenovaného letiště', () => {
  // seznam ostatních měn ve fx.other = seznam v textu fx.source (ať se při aktualizaci kurzů nerozejdou)
  assert.deepEqual([...ARRIVAL_FX.source.match(/\(([^)]*):/)[1].matchAll(/[A-Z]{3}/g)].map((m) => m[0]).sort(), [...ARRIVAL_FX.other.cur].sort());
  const dmy = (d) => d.split('-').reverse().map(Number).join('. ');
  for (const cc of CCS) {
    const html = sp(pages[O.countryPath(cc)]), cur = COUNTRY_BY_ISO.get(cc).cur;
    const dayOf = (c) => (ARRIVAL_FX.other.cur.includes(c) ? ARRIVAL_FX.other.date : ARRIVAL_FX.date), day = dayOf(cur);
    if (ARRIVAL_FX.czk[cur]) assert.match(html, new RegExp(`<dt>Měna</dt><dd><b>[^<]+</b><span>1(?:00)? \\S+ = [\\d,]+ Kč \\(ČNB ${dmy(day)}\\)`), cc);
    const src = /<p class="src">Jízdné ověřeno (.*?) u dopravců.*?(?:, kurz ČNB ([^<]*?))?\.<\/p>/.exec(html);
    assert.ok(src[1].split(' – ').length <= 2, `${cc}: ${src[1]}`);
    // kurz pod tabulkou letišť je k měně jízdného (Punta Cana: dolar), ne k měně země (peso)
    const fareDays = [...new Set(O.OBSAH.zeme[cc].letiste.map((i) => dmy(dayOf(arrivalTransfer(i).cur))))];
    if (src[2]) assert.deepEqual(src[2].split(/, | a\s/).sort(), fareDays.sort(), cc);
    assert.doesNotMatch(html, /\d{4} [A-Z]{3}\b/, `${cc}: částka bez oddělení tisíců`);
    // letiště přejmenované v obsah.json (Charleroi) jede jinam než do „svého“ města – odpověď to musí říct
    const ab = /<summary>[^<]+, nebo [^<]+\?<i[^>]*><\/i><\/summary><p>(.*?)<\/p>/.exec(html);
    for (const i of O.OBSAH.zeme[cc].letiste.slice(0, ab ? 2 : 0)) {
      const t = arrivalTransfer(i), m = O.OBSAH.zeme[cc].mesta?.[i], own = m?.city || m;
      if (own && own !== t.city) assert.ok(ab[1].includes(`${own} ~${t.min} min do ${t.gen || t.city}`), `${cc} ${i}: ${ab[1]}`);
    }
  }
  assert.ok(sp(pages['/zeme/island']).includes('3 999 ISK'));
});

test('taxi z letiště (mode taxi): jízdné na osobu ve dvou a k němu cena za auto; stránky bez taxi beze změny', () => {
  // arrival.json: u taxi je fare cena za auto děleno dvěma → auto = fare × 2 (Punta Cana 17,50 $ → 35 $)
  const fmt = (x) => (Number.isInteger(x) ? O.nb(x) : x.toFixed(2).replace('.', ','));
  const taxiOf = (iatas) => iatas.filter((i) => arrivalTransfer(i).mode === 'taxi');
  // měna jako na stránce (obsah.js SYM): Punta Cana $, Tivat €, jinde kód
  const sym = (c) => ({ EUR: '€', GBP: '£', USD: '$' })[c] || c;
  const txt = (t) => `${fmt(t.fare)} ${sym(t.cur)}`;
  const per = (t) => ` na osobu ve dvou (auto ${fmt(t.fare * 2)} ${sym(t.cur)})`;
  assert.equal(per(arrivalTransfer('PUJ')), ' na osobu ve dvou (auto 35 $)');
  let seen = 0;
  for (const cc of CCS) {
    const html = sp(pages[O.countryPath(cc)]), taxi = taxiOf(O.OBSAH.zeme[cc].letiste);
    if (!taxi.length) { assert.ok(!html.includes('na osobu ve dvou'), `${cc}: bez taxi`); continue; }
    for (const i of taxi) {
      const t = arrivalTransfer(i);
      // řádek tabulky letišť: „17,50 $ (~410 Kč) na osobu ve dvou (auto 35 $)“
      assert.match(html, new RegExp(`<td class="cen">[^<]*<span class="s num">~${t.min} min · ${reEsc(txt(t))}(?: \\(~[\\d ]+ Kč\\))?${reEsc(per(t))}</span>`), `${cc} ${i}: tabulka`);
      seen++;
    }
    // otázka „Jak se dostanu z letiště“ je o letišti hlavního města (Egypt: Káhira, bez taxi), jinak o prvním
    const faq = /<summary>Jak se dostanu z letiště[^<]*<i[^>]*><\/i><\/summary><p>(.*?)<\/p>/.exec(html)[1];
    const t0 = O.OBSAH.zeme[cc].letiste.map(arrivalTransfer).find((t) => new RegExp(`jízdné (?:od )?${reEsc(txt(t))}`).test(faq));
    assert.ok(t0, `${cc}: otázka bez jízdného`);
    assert.equal(faq.includes(`jízdné ${txt(t0)}${per(t0)}.`), t0.mode === 'taxi', `${cc}: otázka`);
    if (t0.mode !== 'taxi') assert.ok(!faq.includes('na osobu ve dvou'), `${cc}: otázka bez taxi`);
  }
  for (const cc of ['TN', 'DO']) assert.ok(sp(pages[O.countryPath(cc)]).includes(`jízdné ${txt(arrivalTransfer(O.OBSAH.zeme[cc].letiste[0]))} na osobu ve dvou`), `${cc}: otázka s taxi`);
  assert.ok(seen >= 4, 'Egypt, Tunisko, Dominikánská republika');
  for (const p of ROUTE_PATHS) {
    const html = sp(pages[p]), main = /href="\/#hledat=PRG-([A-Z]{3})"/.exec(html)[1], t = arrivalTransfer(main);
    const noc = /<section class="noc"[\s\S]*?<\/section>/.exec(html)[0];
    if (t.mode !== 'taxi') { assert.ok(!html.includes('na osobu ve dvou'), `${p}: bez taxi`); continue; }
    const kc = Math.round(t.fare * ARRIVAL_FX.czk[t.cur]);
    assert.ok(noc.includes(`${txt(t)}${per(t)}.</p>`), `${p}: pás cesty`);
    assert.ok(html.includes(`jízdné ${txt(t)} (~${O.nb(kc)} Kč)${per(t)}.`), `${p}: otázka`);
    // součet na osobu a směr počítá dál s jízdným na osobu (fare), ne s cenou za auto
    assert.match(noc, new RegExp(`připočítám asi ${reEsc(O.nb(Math.round((arrivalTransfer('PRG').czk + kc) / 10) * 10))} Kč na osobu a směr\\.`), p);
  }
  for (const k of ['HRG', 'SSH', 'DJE']) assert.ok(sp(pages[O.routePath(k)]).includes('na osobu ve dvou'), `trasa ${k}`);
});

test('texty z dat: posun času podle toho, co se mění, teplota pod nulou „až“', () => {
  const band = (p) => [...sp(pages[p]).matchAll(/<dt>([^<]+)<\/dt><dd class="num">([^<]+)<\/dd>/g)].map((m) => `${m[2]} | ${m[1]}`);
  assert.ok(band('/zeme/japonsko').includes('+8 / +7 h | časový posun v zimě / v létě'), 'jedno letiště, jen roční období');
  assert.ok(band('/zeme/spanelsko').includes('0 / −1 h | časový posun podle letiště'), 'Kanáry: jen letiště');
  assert.ok(band('/zeme/turecko').includes('+2 / +1 h | časový posun v zimě / v létě'), 'tři letiště v jednom pásmu');
  assert.ok(band('/zeme/sri-lanka').includes('+4,5/+3,5 h | časový posun v zimě / v létě'), 'půlhodinové pásmo: lomítko bez mezer, aby se vešlo');
  assert.ok(sp(pages['/zeme/finsko']).includes('<p class="pod">Přes den −5 až 23 °C.</p>'));
});

test('doklad: štítek na serveru = Entry.kind() z public/js/entry.js pro každou zemi sady', () => {
  const ctx = { window: {}, URLSearchParams, TextEncoder, TextDecoder, btoa, atob, console, URL };
  vm.createContext(ctx);
  vm.runInContext(read('public/js/ics.js'), ctx);
  const helpers = read('public/js/app.js').match(/^const (esc|safeUrl|pad|fmtYMD|fmtDate|czk) = .*$/gm);
  vm.runInContext(`const Ics = window.Ics;\n${helpers.join('\n')}\nvar byIso = {}; var S = {}; var flag = (iso) => iso;`, ctx);
  vm.runInContext(read('public/js/entry.js'), ctx);
  const { Entry } = ctx.window;
  Entry.set(JSON.parse(JSON.stringify(O.ENTRY)));
  for (const cc of Object.keys(O.OBSAH.zeme)) {
    const app = Entry.kind(Entry.get(cc)), srv = O.entryKind(O.ENTRY.countries.find((x) => x.iso2 === cc));
    assert.deepEqual([srv.key, srv.label, srv.text], [app.key, app.label, app.text], cc);
  }
  // všechny režimy, ne jen ty, které sada zrovna má
  for (const r of O.ENTRY.countries) {
    const app = Entry.kind(r), srv = O.entryKind(r);
    assert.deepEqual([srv.key, srv.label, srv.text], [app.key, app.label, app.text], r.iso2);
  }
});

// rozměry z hlavičky WebP (ztrátový VP8, bezeztrátový VP8L, rozšířený VP8X)
function webpSize(b) {
  assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12), 'RIFFWEBP');
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  assert.equal(kind, 'VP8X');
  return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
}

test('fotky: každá země má WebP 236×368 do 35 kB z Commons (licence s komerčním užitím, autor, stránka souboru, český popis)', async () => {
  assert.deepEqual(Object.keys(O.FOTO).sort(), [...CCS].sort(), 'fotka ke každé zemi, žádná navíc');
  for (const cc of CCS) {
    const f = O.FOTO[cc], buf = readFileSync(new URL(`../public/obsah/foto/${f.file}`, import.meta.url));
    assert.equal(f.file, `${O.countryPath(cc).slice('/zeme/'.length)}.webp`, cc);
    assert.ok(buf.length <= 35000, `${f.file}: ${buf.length} B`);
    assert.deepEqual([f.w, f.h], [236, 368], cc);
    assert.deepEqual(webpSize(buf), [f.w, f.h], `${f.file}: rozměry v hlavičce = data`);
    // stejná pravidla jako fotky měst v aplikaci (LIC_OK, autor, stránka souboru na Commons, odkaz na licenci)
    const ii = { descriptionurl: f.pg, extmetadata: { Artist: { value: f.by }, LicenseShortName: { value: f.lic }, LicenseUrl: { value: f.lu } } };
    assert.deepEqual(commonsCredit(ii), { by: f.by, lic: f.lic, lu: f.lu, pg: f.pg }, cc);
    assert.match(f.lic, /^(CC0|Public domain|CC BY(-SA)? [\d.]+( [a-z]{2})?)$/, `${cc}: jen CC0, volné dílo, CC BY, CC BY-SA`);
    assert.ok(f.lu || /^(CC0|Public domain)$/.test(f.lic), `${cc}: CC BY a BY-SA mají odkaz na znění licence`);
    assert.ok(f.alt.length >= 20 && /[áčďéěíňóřšťúůýž]/i.test(f.alt) && !/\.(jpe?g|webp|png)|File:/i.test(f.alt), `${cc}: popis fotky česky – ${f.alt}`);
    assert.match(f.src, /^https:\/\/(upload|thumb)\.wikimedia\.org\//, cc);
    // ořez je z téhož souboru, jehož autor a licence jsou v kreditu
    assert.equal(decodeURIComponent(f.src.split('/').at(-2)), decodeURIComponent(f.pg.split('File:')[1]), `${cc}: src = pg`);
    assert.ok(f.crop.length === 3 && f.crop.every((x) => x > 0) && f.crop[0] <= 1 && f.crop[1] <= 1 && f.crop[2] >= 1, `${cc}: ořez`);
  }
  // soubor jde se správným typem a s otiskem ?v= napořád (jako obsah.css)
  const src = /<img src="(\/obsah\/foto\/[^"]+)"/.exec(pages['/zeme/portugalsko'])[1];
  const r = await fetch(base + src);
  assert.equal(r.headers.get('content-type'), 'image/webp');
  assert.match(r.headers.get('cache-control'), /immutable/);
});

test('fotky na stránkách: pás (popis, fetchpriority) a Podobné země (líně), autor a licence jen pod „i“ v details.fi', () => {
  // autor a licence na dva řádky, volné dílo česky (v datech „Public domain“ kvůli commonsCredit())
  const lic = (f) => O.esc(f.lic === 'Public domain' ? 'volné dílo' : f.lic).replace(/ /g, '\u00a0').replace(/-/g, '-\u2060');
  // web = autor chce i odkaz na svůj web (ID – vascoplanet.com)
  const web = (f) => (f.web ? ` / <a href="${O.esc(f.web)}">${f.web.replace(/^https?:\/\/(www\.)?|\/$/g, '')}</a>` : '');
  const credit = (f) => `Foto: <a href="${O.esc(f.pg)}">${O.esc(f.by)}</a>${web(f)}<br>${f.lu ? `<a href="${O.esc(f.lu)}">${lic(f)}</a>` : lic(f)}\u00a0· oříznuto`;
  assert.equal(O.FOTO.ID.web, 'https://www.vascoplanet.com/', 'jak autor žádá v Attribution na Commons');
  // show = autor chce jméno viditelně hned u fotky (Anton Zelenov u MT a CY): „Foto: jméno“ pod okénkem
  assert.deepEqual(Object.keys(O.FOTO).filter((cc) => O.FOTO[cc].show).sort(), ['CY', 'MT']);
  const OKF = /(?:<span class="ofo-c">)?<span class="ofo"><span class="okf (xl|s)"><img src="\/obsah\/foto\/([a-z-]+\.webp)\?v=([0-9a-f]{10})" width="(\d+)" height="(\d+)" alt="([^"]*)" (fetchpriority="high"|loading="lazy")><\/span><details class="fi"><summary aria-label="Kdo fotku vyfotil"><svg [^>]*>.*?<\/svg><\/summary><span class="fi-t">(.*?)<\/span><\/details><\/span>(?:<span class="fo-by">([^<]*)<\/span><\/span>)?/g;
  const byFile = Object.fromEntries(Object.values(O.FOTO).map((f) => [f.file, f]));
  for (const p of PATHS) {
    const html = pages[p], cc = CC_OF[p];
    for (const [img] of html.matchAll(/<img\b[^>]*>/g)) for (const re of [/ src="\/(?!\/)/, / width="\d+"/, / height="\d+"/, / alt="/]) assert.match(img, re, `${p}: ${img}`);
    const oko = [...html.matchAll(OKF)];
    assert.equal(oko.length, (html.match(/class="okf /g) || []).length, `${p}: každé okénko má „i“ s autorem`);
    // rozcestník a měsíce fotky ve v1 nemají; země: pás + každá podobná země
    assert.deepEqual(oko.map((m) => byFile[m[2]]), cc ? [O.FOTO[cc], ...O.similar(cc).map((x) => O.FOTO[x])] : [], p);
    oko.forEach(([all, size, file, v, w, h, alt, load, txt, shown], i) => {
      const f = byFile[file];
      assert.equal(shown, f.show ? `Foto: ${O.esc(f.by)}` : undefined, `${p} ${file}: viditelný autor jen u show`);
      assert.equal(all.startsWith('<span class="ofo-c">'), Boolean(f.show), `${p} ${file}: obal jen s viditelným autorem`);
      assert.equal(v, contentVersion(readFileSync(new URL(`../public/obsah/foto/${file}`, import.meta.url))), `${file}: otisk`);
      assert.deepEqual([size, w, h, alt, load], i ? ['s', '52', '81', '', 'loading="lazy"'] : ['xl', '116', '181', O.esc(f.alt), 'fetchpriority="high"'], `${p} ${file}`);
      assert.equal(txt, credit(f), `${p} ${file}: kredit`);
    });
    // autor a licence se netisknou (přání majitele): mimo details.fi na stránce nejsou – kromě autora, který chce
    // jméno viditelně u fotky (show)
    const rest = html.replace(/<details class="fi">.*?<\/details>/g, '').replace(/<span class="fo-by">Foto: [^<]*<\/span>/g, '');
    for (const [, , file] of oko) {
      assert.ok(!rest.includes(O.esc(byFile[file].by)) && !rest.includes(byFile[file].pg), `${p}: autor ${byFile[file].by} mimo „i“`);
    }
    assert.doesNotMatch(rest, /Foto:|commons\.wikimedia|creativecommons/, `${p}: kredit jako viditelný text`);
  }
});

test('izolace: obsah.js nenačítá nic, co drží ceny letenek', () => {
  const src = read('server/lib/obsah.js');
  for (const [, from] of src.matchAll(/^import .* from '([^']+)';$/gm)) assert.doesNotMatch(from, /search\.js|providers\/|fares\.js|pricelevel/, from);
});

test('stáří dat na stránkách: po 6 měsících upozornění, po 12 chyba', (t) => {
  const today = Date.now();
  const sources = {
    'entry.json checked': O.ENTRY.checked, 'arrival.json checked': ARRIVAL_CHECKED, 'arrival.json fx.date': ARRIVAL_FX.date, 'arrival.json fx.other.date': ARRIVAL_FX.other.date,
    'pretrip.json checked': O.PRETRIP.checked, 'obsah.json safetyChecked': O.OBSAH.safetyChecked, 'obsah.json prgChecked': O.OBSAH.prgChecked,
    ...Object.fromEntries(Object.entries(O.FOTO).map(([cc, f]) => [`obsah-foto.json ${cc} checked`, f.checked])),
    ...Object.fromEntries(Object.values(O.OBSAH.zeme).flatMap((z) => z.letiste).map((i) => [`arrival.json ${i}`, ARRIVAL[i].date])),
  };
  for (const [k, d] of Object.entries(sources)) {
    assert.match(d, /^\d{4}-\d{2}(-\d{2})?$/, k);
    const months = (today - Date.parse(d.length === 7 ? `${d}-01` : d)) / (30.44 * 864e5);
    assert.ok(months < 12, `${k}: data z ${d} jsou starší než rok – ověř a aktualizuj`);
    if (months > 6) t.diagnostic(`${k}: data z ${d} jsou starší než půl roku`);
  }
});

test('trasy v obsah.json: země se stránkou, hlavní letiště země do 4 000 km od Prahy s cestou do centra a podnebím, adresa ASCII a jedinečná', () => {
  const PRG = getAirport('PRG'), METROS = new Map((read('server/lib/names.js').match(/export const METROS = \[([\s\S]*?)\n\];/)[1].match(/\{ code: '[A-Z]{3}'.*?airports: \[[^\]]*\]/g) || []).map((m) => [/code: '([A-Z]{3})'/.exec(m)[1], [.../airports: \[([^\]]*)\]/.exec(m)[1].matchAll(/'([A-Z]{3})'/g)].map((x) => x[1])]));
  assert.ok(ROUTE_KEYS.length >= 1 && ROUTE_PATHS.length === ROUTE_KEYS.length, 'adresy tras jedinečné');
  for (const key of ROUTE_KEYS) {
    const x = O.OBSAH.trasy[key], main = (METROS.get(key) || [key])[0], a = getAirport(main), why = [];
    const z = O.OBSAH.zeme[a?.cc];
    if (!z) why.push(`${main}: země ${a?.cc} nemá stránku`);
    else if (!z.letiste.includes(main)) why.push(`${main}: hlavní letiště není mezi letišti stránky země (graf a čísla by se rozešly)`);
    if (haversineKm(PRG.lat, PRG.lon, a.lat, a.lon) > 4000) why.push(`${main}: dál než 4 000 km – odhad „přímého letu“ by sváděl k představě, že let existuje`);
    if (arrivalTransfer(main)?.basis !== 'table') why.push(`${main}: cesta do centra není v tabulce arrival.json`);
    const k = airportClimate(main);
    if (!k || k.hi.length !== 12 || k.p.length !== 12) why.push(`${main}: chybí podnebí`);
    // výjimky jen u ostrovů, kde lidé hledají ostrov, ne hlavní město (plan-faze3 §3.1)
    if ((x.nazev || x.kam) && !['PMI', 'MLA', 'DJE'].includes(key)) why.push('nazev/kam jen u PMI, MLA, DJE');
    if (x.kam && !/^na \S/.test(x.kam)) why.push(`kam „${x.kam}“`);
    assert.deepEqual(why, [], key);
    assert.match(O.routePath(key), /^\/letenky\/praha-[a-z0-9]+(?:-[a-z0-9]+)*$/, key);
  }
  assert.equal(O.routePath('BCN'), '/letenky/praha-barcelona');
});

test('stránka trasy: fakta = řádek letiště na stránce země, cesta z centra do centra = data s datem, odkazy do aplikace jen PRG → letiště trasy', () => {
  const num = (s) => Number(sp(s).replace(/\s/g, ''));
  for (const p of ROUTE_PATHS) {
    const html = sp(pages[p]), key = ROUTE_OF[p], main = /<a class="search s3" href="\/#hledat=PRG-([A-Z]{3})" rel="nofollow"/.exec(html)?.[1];
    assert.ok(main, `${p}: hledání v pásu vede z Prahy na hlavní letiště`);
    const a = getAirport(main), t = arrivalTransfer(main), P = arrivalTransfer('PRG'), cc = a.cc, country = sp(pages[O.countryPath(cc)]);
    // pás: km a minuty do centra = buňky řádku téhož letiště v tabulce na stránce země
    const row = new RegExp(`<span class="s">${main}[^<]*</span></td>\\s*<td class="km"><b class="num">([\\d ]+) km</b><span class="s">odhad přímého letu ~([^<]+)</span></td>\\s*<td class="cen">.*?<span class="s num">~(\\d+) min`).exec(country);
    assert.ok(row, `${p}: řádek ${main} na stránce země`);
    const band = [...html.matchAll(/<dt>([^<]+)<\/dt><dd class="num">([^<]+)<\/dd>/g)].map((m) => [m[2], m[1]]);
    assert.equal(band.length, 4, `${p}: čtyři fakta`);
    assert.equal(num(band[0][0].replace(' km', '')), num(row[1]), `${p}: km jako na stránce země`);
    assert.equal(band[1][0], `~${row[2]}`, `${p}: odhad letu jako na stránce země`);
    assert.equal(band[2][0], `~${row[3]} min`, `${p}: minuty do centra jako na stránce země`);
    assert.equal(Number(row[3]), t.min);
    assert.match(band[1][1], /^odhad /, 'let je odhad, ne jízdní řád');
    // cesta z centra do centra: Praha MHD z access.js, let jako v pásu, letiště → centrum z arrival.json v Kč kurzem ČNB
    const noc = /<section class="noc"[\s\S]*?<\/section>/.exec(html)[0];
    const kol = [...noc.matchAll(/<span class="kol num">~([^<]+?)(?:<span>~?([\d ]+) Kč<\/span>)?<\/span>/g)].map((m) => [m[1], m[2] && num(m[2])]);
    const kc = Math.round((t.typ > 0 ? t.typ : t.fare) * ARRIVAL_FX.czk[t.cur]);
    assert.deepEqual(kol, [[`${P.min} min`, P.czk], [band[1][0].slice(1), undefined], [`${t.min} min`, kc]], p);
    const total = Number(/připočítám asi (?:od )?([\d ]+) Kč na osobu a směr\./.exec(noc)[1].replace(/ /g, ''));
    assert.equal(total, Math.round((P.czk + kc) / 10) * 10, `${p}: součet ${P.czk} + ${kc} zaokrouhlený na desítky`);
    assert.deepEqual([P.czk, P.min, P.how], [46, 45, 'MHD – autobus linky 59 + metro A (PID 90 min; Airport Express 200 Kč)'],
      'Praha → PRG (access.js ACCESS.PRG) – změna ceny, času nebo spoje? ověř a posuň obsah.json prgChecked');
    const [py, pm] = O.OBSAH.prgChecked.split('-'), dmy = (d) => d.split('-').reverse().map(Number).join('. ');
    assert.ok(noc.includes(`Jízdné ověřeno: Praha ${+pm}/${py}, ${t.city} ${dmy(t.date)}`), `${p}: datum ověření jízdného`);
    assert.ok(noc.includes(`kurz ČNB ${dmy(t.cur === 'CZK' ? ARRIVAL_FX.date : (ARRIVAL_FX.other.cur.includes(t.cur) ? ARRIVAL_FX.other.date : ARRIVAL_FX.date))}`), `${p}: den kurzu`);
    // podnebí: sloupky = podnebí hlavního letiště, doporučené měsíce země
    const k = airportClimate(main), months = COUNTRY_BY_ISO.get(cc).months;
    const cols = [...html.matchAll(/<div class="t( dop)?" style="--v:(\d+)"><b>(−?\d+)°<\/b>/g)];
    assert.deepEqual(cols.map((m) => Number(m[3].replace('−', '-'))), k.hi, `${p}: teploty`);
    assert.deepEqual(cols.flatMap((m, i) => (m[1] ? [i + 1] : [])), [...months].sort((x, y) => x - y), `${p}: doporučené měsíce`);
    assert.deepEqual([...html.matchAll(/<div class="r" style="--v:(\d+)"><i><\/i>(\d+) mm<\/div>/g)].map((m) => Number(m[2])), k.p, `${p}: srážky`);
    // každý odkaz do aplikace: z Prahy na letiště trasy (hlavní nebo další letiště metropole), nikdy kód metropole;
    // z Brna a Vídně (Do … odjinud) jen na hlavní letiště
    const airports = [...html.matchAll(/<span class="mn">[^<]+<\/span><span class="s">([A-Z]{3})<\/span>/g)].map((m) => m[1]);
    for (const [, to] of html.matchAll(/href="\/#hledat=([^"]*)"/g)) {
      if (to === '-') continue; // Kamkoliv v hlavičce
      assert.match(to, /^(?:PRG|BRQ|VIE)-[A-Z]{3}$/, `${p}: ${to}`);
      if (to.startsWith('PRG-')) assert.ok(to.slice(4) === main || airports.includes(to.slice(4)), `${p}: ${to} není letiště trasy`);
      else assert.equal(to.slice(4), main, `${p}: ${to} z Brna/Vídně na hlavní letiště`);
    }
    for (const o of ['BRQ', 'VIE']) assert.match(html, new RegExp(`<a href="/#hledat=${o}-${main}" rel="nofollow">`), `${p}: odjinud ${o}`);
    assert.ok(airports.length === 0 || airports[0] === main, 'tabulka letišť začíná hlavním');
    // propojení: stránka země a stránky doporučených měsíců (jiné trasy přijdou s T2)
    assert.ok(html.includes(`<a href="${O.countryPath(cc)}">`), `${p}: odkaz na zemi`);
    // jen měsíce, jejichž stránka zemi nabízí (Velká Británie v květnu pod 20 °C ne) – jinak by odkaz vedl na stránku bez ní
    for (const m of months) assert.equal(html.includes(`<a href="${O.monthPath(m)}">`), O.monthRows(m).rows.some((x) => x.cc === cc), `${p}: odkaz na měsíc ${m}`);
    const rel = /<nav class="rel"[\s\S]*?<\/nav>/.exec(html)[0];
    assert.deepEqual([...rel.matchAll(/<a href="(\/kam-v-[^"]+)">/g)].map((m) => m[1]), months.filter((m) => O.monthRows(m).rows.some((x) => x.cc === cc)).map(O.monthPath),
      `${p}: Kam dál jen měsíce, jejichž stránka zemi nabízí`);
    const entry = O.ENTRY.countries.find((x) => x.iso2 === cc);
    assert.match(html, new RegExp(`<dt>Doklad</dt><dd><b>[^<]+</b><span>[^<]*<a href="${reEsc(entry.source)}">`), `${p}: doklad se zdrojem`);
    assert.equal(key in O.OBSAH.trasy, true);
  }
});

test('propojení tras: stránka země odkazuje své trasy, Další trasy (≤ 6) vedou jen na existující trasy, #hledat= nikdy s kódem metropole', () => {
  const METRO_CODES = new Set([...read('server/lib/names.js').match(/export const METROS = \[([\s\S]*?)\n\];/)[1].matchAll(/code: '([A-Z]{3})'.*?airports: \[([^\]]*)\]/g)]
    .filter((m) => !m[2].includes(`'${m[1]}'`)).map((m) => m[1])); // BCN, OSL… jsou i letiště – ty smí
  assert.ok(['LON', 'PAR', 'MIL', 'ROM', 'STO', 'BUH'].every((k) => METRO_CODES.has(k)), 'metropole bez letiště stejného kódu');
  for (const p of PATHS) {
    for (const [, hash] of pages[p].matchAll(/href="\/#hledat=([^"]*)"/g)) {
      for (const code of hash.split('-')) assert.ok(!METRO_CODES.has(code), `${p}: #hledat=${hash} s kódem metropole`);
    }
  }
  for (const cc of CCS) {
    const html = pages[O.countryPath(cc)], mine = ROUTE_PATHS.filter((p) => getAirport(/href="\/#hledat=PRG-([A-Z]{3})"/.exec(pages[p])[1]).cc === cc);
    const block = /<nav class="rel" aria-labelledby="h-trasy">[\s\S]*?<\/nav>/.exec(html)?.[0];
    if (!mine.length) { assert.equal(block, undefined, `${cc}: bez trasy blok není`); continue; }
    assert.deepEqual([...block.matchAll(/<a href="([^"]+)">Praha → /g)].map((m) => m[1]), mine, `${cc}: Letenky z Prahy = trasy země`);
  }
  for (const p of ROUTE_PATHS) {
    const key = ROUTE_OF[p], block = /<nav class="rel" aria-labelledby="h-trasy">[\s\S]*?<\/nav>/.exec(pages[p])?.[0] || '';
    const hrefs = [...block.matchAll(/<a href="([^"]+)">/g)].map((m) => m[1]);
    assert.deepEqual(hrefs, O.relatedRoutes(key).map(O.routePath), p);
    assert.ok(hrefs.length <= 6 && hrefs.every((h) => ROUTE_PATHS.includes(h) && h !== p), `${p}: Další trasy`);
    assert.doesNotMatch(block, /nofollow/, `${p}: Další trasy jsou obyčejné odkazy`);
  }
  // pořadí: Madrid a Mallorca (Španělsko) před první trasou podobné země
  assert.deepEqual(O.relatedRoutes('BCN').slice(0, 2), ['MAD', 'PMI']);
});

test('stránka trasy: žádná cena letenky ani tvrzení, že přímý let existuje; každá částka v Kč pochází z dat', () => {
  for (const p of ROUTE_PATHS) {
    const html = sp(pages[p]), body = html.split('<body>')[1], text = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const main = /href="\/#hledat=PRG-([A-Z]{3})"/.exec(html)[1], cc = getAirport(main).cc, fx = ARRIVAL_FX.czk;
    // dovolené částky: MHD Praha, jízdné z letišť stránky (jak jsou v tabulce i bez zaokrouhlení), součet, čísla
    // v popisu spoje („Airport Express 200 Kč“) a kurz měny země
    const ap = [main, ...[...html.matchAll(/<span class="s">([A-Z]{3})<\/span><\/td>/g)].map((m) => m[1])];
    const ok = new Set([String(arrivalTransfer('PRG').czk), ...[...arrivalTransfer('PRG').how.matchAll(/(\d[\d ]*) Kč/g)].map((m) => m[1].replace(/ /g, ''))]);
    for (const i of ap) {
      const t = arrivalTransfer(i);
      ok.add(String(Math.round(t.fare * fx[t.cur]))).add(String(Math.round((t.typ > 0 ? t.typ : t.fare) * fx[t.cur])));
    }
    const kc = Math.round(((t) => (t.typ > 0 ? t.typ : t.fare) * fx[t.cur])(arrivalTransfer(main)));
    ok.add(String(Math.round((arrivalTransfer('PRG').czk + kc) / 10) * 10));
    const rate = fx[COUNTRY_BY_ISO.get(cc).cur];
    for (const [, n] of text.matchAll(/(\d[\d ]*(?:,\d+)?) Kč/g)) {
      const v = n.replace(/ /g, '');
      assert.ok(ok.has(v) || Number(v.replace(',', '.')) === +(rate * (rate < 1 ? 100 : 1)).toFixed(3), `${p}: částka ${n} Kč nepochází z dat`);
    }
    assert.doesNotMatch(text, /letenk\S*\s+(?:od|za)\s+\d|\d\s*Kč\s+(?:za\s+)?letenk/i, `${p}: cena letenky`);
    // „přímý let by trval“ a „odhad přímého letu“ ano, „přímý let/spoj/linka“ jako fakt nikdy (data o linkách nejsou)
    for (const [m] of text.matchAll(/přím\p{L}*(?:\s+\S+){0,2}/giu)) assert.match(m, /^(?:přímého letu|přímý let by)\b/i, `${p}: „${m}“`);
    assert.doesNotMatch(text, /nejlevn|ryanair|wizz|easyjet|smartwings|vueling|nalezeno/i, p);
    // titulek podle plánu (bez slova „cesta z letiště“ – přes 60 znaků by bylo 17 z 41 názvů)
    assert.match(/<title>([^<]*)<\/title>/.exec(html)[1], /^Letenky Praha → .+ – kdy letět \| Letsi$/);
  }
});

test('stránka země: Moldavsko má roaming jako doma (od 1. 1. 2026), Turecko podle operátora', () => {
  // pevné mezery (jednopísmenné předložky, data) na běžné, ať test hlídá text, ne sazbu
  const md = O.countryHtml('MD', 'https://letsi.cz').replace(/\s+/g, ' ');
  assert.ok(md.includes('roaming bez příplatku jako v EU (od 1. 1. 2026)'));
  assert.doesNotMatch(md, /se roaming platí zvlášť/);
  assert.match(O.countryHtml('TR', 'https://letsi.cz'), /se roaming platí zvlášť/);
});
