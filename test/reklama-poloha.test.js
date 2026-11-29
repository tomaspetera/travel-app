// Předstartovní kontrola (sit-soukromi-2, -3, -4): tlačítka koupě letenky přes partnerský tp.media označená jako partnerský
// odkaz (rel=sponsored + věta pod tlačítky nebo štítek „partnerský odkaz“, jako ubytování v Cestě), domov z 📍 Moje poloha jen na ~1 km (i dřív uložený) a Objevuj → Tady
// na ~100 m v prohlížeči i na serveru. Funkce front-endu jsou skutečné řádky vybrané podle jména.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';

process.env.ATLAS_MOCK = '1';
const { createServer } = await import('../server/index.js');

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const FL = read('public/js/flights.js');
const APP = read('public/js/app.js');
const PLACES = read('public/js/places.js');
const plain = (v) => JSON.parse(JSON.stringify(v));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const safeUrl = (u) => (/^https?:\/\//i.test(String(u ?? '').trim()) ? String(u).trim() : '#');

const TP = 'https://tp.media/r?marker=1&p=4114&u=https%3A%2F%2Fwww.aviasales.com%2Fsearch%2FPRG0112LIS1';
const RYR = 'https://www.ryanair.com/cz/cs/trip/flights/select?originIata=PRG&destinationIata=STN';

/** bookButtons z flights.js i s pomůckami affBuy/buyRel/adTag/srAff. */
function bookButtonsFn() {
  const helpers = FL.match(/^ *const affBuy = [^\n]+\n *const buyRel = [^\n]+\n *const adTag = [^\n]+\n *\/\/[^\n]+\n *const srAff = [^\n]+\n/m);
  const fn = FL.match(/^ *function bookButtons\(t\) \{\n[\s\S]*?\n {2}\}\n/m);
  assert.ok(helpers && fn, 'flights.js: affBuy/buyRel/adTag/srAff a bookButtons');
  return new Function('esc', 'safeUrl', 'provColor', 'shopName', 'SearchHelp', 'sameRound', `${helpers[0]}${fn[0]} return bookButtons;`)(
    esc, safeUrl, () => '#123', (id) => (id === 'travelpayouts' ? 'Aviasales' : 'Ryanair'), { isCached: () => true }, () => null);
}

test('koupě letenky přes tp.media: rel="sponsored nofollow noopener", štítek ne (označí ho věta pod tlačítky); přímý odkaz aerolinky beze změny', () => {
  const bb = bookButtonsFn();
  const aff = bb({ bookUrl: TP, provider: 'travelpayouts' });
  // hlavní tlačítko bez viditelného štítku – „Partnerský odkaz – …“ je hned pod ním (affNote v buyBlock,
  // test/ux-lety-nakup.test.js); čtečka ho slyší v názvu odkazu (Tabem větu pod tlačítky přeskočí)
  assert.match(aff, /rel="sponsored nofollow noopener">Otevřít na Aviasales ↗<span class="sr-only"> \(partnerský odkaz\)<\/span><\/a>$/);
  const own = bb({ bookUrl: RYR, provider: 'ryanair' });
  assert.match(own, /rel="noopener">Otevřít u Ryanair ↗<\/a>/);
  assert.doesNotMatch(own, /ad-tag|sponsored|sr-only/);
  // tam a zpět zvlášť: sponsored jen u partnerského letu; podobná adresa jinde (http, jiná doména) partnerská není
  const two = bb({ out: { bookUrl: TP, provider: 'travelpayouts' }, back: { bookUrl: RYR, provider: 'ryanair' } });
  assert.equal((two.match(/sponsored/g) || []).length, 1);
  assert.equal((two.match(/sr-only/g) || []).length, 1);
  assert.doesNotMatch(two, /ad-tag/);
  for (const u of ['http://tp.media/r?x', 'https://evil.cz/https://tp.media/', 'https://tp.media.evil.cz/r']) assert.doesNotMatch(bb({ bookUrl: u, provider: 'travelpayouts' }), /sponsored/, u);
  // demo bez odkazu: šedé tlačítko jako dřív
  assert.match(bb({ out: { provider: 'ryanair' } }), /^<span class="btn sm ghost"/);
});

test('všechna tlačítka koupě ve flights.js (výsledky, víc měst, detail radaru, poznámka karty, odložené, sdílená nabídka) jdou přes buyRel a jsou označená', () => {
  // štítek „partnerský odkaz“ v tlačítku tam, kde pod ním věta není (víc měst, detail radaru)
  for (const name of ['mBuy', 'dpBuy']) {
    const body = FL.match(new RegExp(`function ${name}\\([^)]*\\) \\{\\n[\\s\\S]*?\\n {2}\\}\\n`));
    assert.ok(body, name);
    assert.match(body[0], /rel="\$\{buyRel\((url|u)\)\}">[^\n]*\$\{adTag\((url|u)\)\}/, name);
  }
  assert.match(FL, /const adTag = u => \(affBuy\(u\) \? ' <span class="ad-tag">partnerský odkaz<\/span>' : ''\);/);
  // blok tlačítek jako na kartě nabídky (výsledky, sdílená nabídka, odložené z radaru): věta affNote pod nimi, ne štítek
  assert.match(FL, /<div class="tr-buy">\$\{bookButtons\(t\)\}<\/div>\$\{affNote\(\[t\.bookUrl, t\.out\.bookUrl, t\.back && t\.back\.bookUrl\]\)\}/);
  const offer = FL.match(/function openOffer\(o\) \{\n[\s\S]*?\n {2}\}\n/);
  assert.ok(offer, 'openOffer');
  assert.match(offer[0], /rel="\$\{buyRel\(u\)\}"[^\n]+↗\$\{srAff\(u\)\}<\/a>/);
  assert.match(offer[0], /<div class="tr-buy">\$\{buy\}<\/div>\$\{affNote\(o\.buy\.map\(b => b\[0\]\)\)\}/);
  assert.match(FL, /const buy = \(r\.buy \|\| \[\]\)[^\n]+rel="\$\{buyRel\(u\)\}"[^\n]+↗\$\{srAff\(u\)\}<\/a>`\)\.join\(''\);/);
  assert.match(FL, /<div class="tr-buy">\$\{buy\}<\/div>\$\{affNote\(r\.buy\.map\(b => b\[0\]\)\)\}/);
  // poznámka „Na kartě radaru bylo…“: odkazy v textu, štítek za odkazem
  assert.match(FL, /Koupit nabídku z karty'\} \$\{esc\(shop\(p\)\)\} ↗<\/a>\$\{adTag\(u\)\}/);
  // žádné tlačítko koupě (class book) s pevným rel="noopener"
  assert.doesNotMatch(FL, /class="btn sm book"[^\n]*?rel="noopener"/);
});

test('štítek na tlačítku: barva textu tlačítka (šedý by na barevné ploše nebyl čitelný), na úzkém tlačítku pod textem', () => {
  const css = read('public/css/trip.css');
  assert.match(css, /^\.btn \.ad-tag\{color:inherit;border-color:currentColor;margin-left:0\}/m);
  // „partnerský odkaz“ malými písmeny a vcelku (verzálky by byly dlouhé a křiklavé)
  const tag = css.match(/^\.ad-tag\{[^}]+\}/m)[0];
  assert.doesNotMatch(tag, /uppercase/);
  assert.match(tag, /white-space:nowrap/);
  // Tam/Zpět vedle sebe na 412 px: bez zalomení by se text vedle štítku zúžil na tři řádky („Tam:“ / „Aviasales“ / „↗“)
  assert.match(read('public/css/flights.css'), /^\.btn\.book\{flex-wrap:wrap;row-gap:4px\}$/m);
});

test('v public/ už žádný štítek „reklama“: partnerské odkazy jsou „partnerský odkaz“ (rozhodnutí majitele)', () => {
  const files = readdirSync(new URL('../public/', import.meta.url), { recursive: true }).filter((f) => /\.(js|html)$/.test(f) && !f.includes('vendor'));
  assert.ok(files.length > 20, 'public/*.js a *.html');
  const found = [];
  for (const f of files) {
    const src = read(`public/${f}`);
    // <span class="ad-tag" …>reklama</span> v jakémkoli psaní; jinde slovo zůstává („bez reklamních bannerů“)
    if (/class="ad-tag"[^>]*>\s*reklam/i.test(src) || /ad-tag[^\n]{0,80}REKLAMA/.test(src)) found.push(f);
  }
  assert.deepEqual(found, []);
  // a štítek „partnerský odkaz“ se pořád používá (Lety, Cesta, O aplikaci)
  for (const f of ['js/flights.js', 'js/trip.js', 'js/app.js', 'js/about.js']) assert.match(read(`public/${f}`), /class="ad-tag"[^>]*>partnerský odkaz</, f);
});

/** load() z app.js s uloženým stavem (jako test/migrate.test.js). */
const pick = (...names) => names.map((n) => {
  const m = APP.match(new RegExp(`^(const ${n} = .*|function ${n}\\([^\\n]*\\}|function ${n}\\([\\s\\S]*?^\\})$`, 'm'));
  assert.ok(m, `app.js: ${n}`);
  return m[0];
}).join('\n');
function loadWith(stored) {
  const ctx = { localStorage: { getItem: () => JSON.stringify(stored) } };
  vm.createContext(ctx);
  vm.runInContext(`${pick('LS', 'load', 'fixState', 'coarseGeo', 'migrateGeo', 'migratePrices', 'defState')}\nvar S = load();`, ctx, { filename: 'app-state.js' });
  return plain(ctx.S);
}

test('📍 Moje poloha: nový domov na 2 desetinná místa (~1 km)', () => {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(read('public/js/searchhelp.js'), ctx);
  assert.equal(ctx.window.SearchHelp.myPlace(50.087654, 14.421234).id, 'geo:50.09,14.42|Moje poloha');
  assert.equal(ctx.window.SearchHelp.myPlace(-33.86785, -151.20732).id, 'geo:-33.87,-151.21|Moje poloha');
});

test('načtení stavu: dřív uložená přesná 📍 Moje poloha (domov, formulář Letů, Nedávno) se zaokrouhlí, ostatní data zůstanou', () => {
  const me = { id: 'geo:50.0877,14.4212|Moje poloha', label: 'Moje poloha', flag: '📍', type: 'place' };
  const city = { id: 'geo:49.1952,16.6080|Brno', label: 'Brno', type: 'city' };
  const s = loadWith({
    pv: 2, trips: [{ id: 1, days: {}, checklist: [] }], visited: ['CZ'],
    home: { from: [me], radius: 150, adults: 2 },
    form: { from: [me, city], to: [], radius: 100 },
    recent: [{ form: { from: [me] }, at: 5 }, { at: 6 }],
  });
  const coarse = { ...me, id: 'geo:50.09,14.42|Moje poloha' };
  assert.deepEqual(s.home, { from: [coarse], radius: 150, adults: 2 });
  assert.deepEqual(s.form, { from: [coarse, city], to: [], radius: 100 }, 'město s přesnou polohou se nemění');
  assert.deepEqual(s.recent, [{ form: { from: [coarse] }, at: 5 }, { at: 6 }]);
  assert.deepEqual([s.trips, s.visited, s.pv], [[{ id: 1, days: {}, checklist: [] }], ['CZ'], 2]);
  // bez domova a formuláře (nový uživatel, starý stav) nic nespadne
  const empty = loadWith({ pv: 2 });
  assert.deepEqual([empty.home, empty.form, empty.recent], [null, null, []]);
});

test('načtení stavu v pořadí jako v app.js: zaokrouhlení nespadne a ostatní data zůstanou (const před load() = prázdný stav)', () => {
  // vybírání podle jména výše pořadí změní – tady skutečný úsek app.js od LS po defState, jak běží v prohlížeči
  const a = APP.indexOf("const LS = 'atlas_v1';"), b = APP.indexOf('\n', APP.indexOf('function defState()'));
  assert.ok(a > 0 && b > a, 'app.js: úsek stavu');
  const me = { id: 'geo:50.0877,14.4212|Moje poloha', label: 'Moje poloha', flag: '📍', type: 'place' };
  const ctx = { localStorage: { getItem: () => JSON.stringify({ pv: 2, visited: ['CZ', 'AT'], trips: [{ id: 1, days: {}, checklist: [] }], home: { from: [me], radius: 150 } }) } };
  vm.createContext(ctx);
  vm.runInContext(`${APP.slice(a, b)}\nthis.S = S;`, ctx, { filename: 'app-state-order.js' });
  const s = plain(ctx.S);
  assert.deepEqual([s.visited, s.trips], [['CZ', 'AT'], [{ id: 1, days: {}, checklist: [] }]]);
  assert.equal(s.home.from[0].id, 'geo:50.09,14.42|Moje poloha');
});

test('Objevuj → Tady: poloha na 3 desetinná místa před openOther (adresa /api/poi i atlas_explore_v1)', () => {
  const m = PLACES.match(/( *const geo3 = [^\n]+\n *\$\('#exGeo', root\)\.onclick = \(\) => \{\n[\s\S]*?\n {4}\};\n)/);
  assert.ok(m, 'places.js: geo3 a exGeo');
  let opened = null;
  const root = {};
  const $ = () => root;
  const navigator = { geolocation: { getCurrentPosition: (ok) => ok({ coords: { latitude: 50.087654, longitude: 14.421234 } }) } };
  new Function('$', 'root', 'navigator', 'dd', 'openOther', 'toast', m[1])($, root, navigator, {}, (p) => { opened = p; }, () => {});
  root.onclick();
  assert.deepEqual(opened, { lat: 50.088, lon: 14.421, label: 'Moje okolí', geo: true });
});

test('přespání v plánu roadtripu a „Otevřít nabídku“ u ubytování bez ceny: tp.media je označený a sponsored', () => {
  // places.js: odkaz „najít ubytování“ vede s Booking v TRAVELPAYOUTS_PROGRAMS na tp.media (affiliate) – štítek i rel
  const line = PLACES.split('\n').find((l) => l.includes('najít ubytování ↗'));
  assert.ok(line, 'řádek s odkazem na přespání');
  assert.match(line, /TP_AFF\.test\(d\.overnight\.bookUrl[^)]*\) \? 'sponsored nofollow noopener'/);
  assert.match(line, /TP_AFF\.test\(d\.overnight\.bookUrl[^)]*\) \? ' <span class="ad-tag">partnerský odkaz<\/span>'/);
  const TP_AFF = new Function(`${PLACES.match(/const TP_AFF = [^;]+;/)[0]} return TP_AFF;`)();
  assert.ok(TP_AFF.test(TP) && !TP_AFF.test('https://www.booking.com/searchresults.html'));
  // trip.js noPriceHtml: „Otevřít nabídku ↗“ na tp.media má vedle sebe štítek
  const TRIP = read('public/js/trip.js');
  const np = TRIP.split('\n').find((l) => l.includes('const noPriceHtml'));
  assert.match(np, /Otevřít nabídku ↗<\/a>\$\{affUrl\(s\.url\) \? ' <span class="ad-tag">partnerský odkaz<\/span>'/);
});

let server, base;
before(async () => {
  server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('server /api/poi a /api/poi/trips: přesná poloha ze staršího klienta se zaokrouhlí na 3 desetinná místa', async () => {
  // demo místo 0 leží přesně na zadané poloze (mockPlaces/mockTrips) – ukáže, s čím server dál pracuje
  const r = await (await fetch(`${base}/api/poi?lat=50.087654&lon=14.421234&radius=10`)).json();
  assert.equal(r.items[0].lat, 50.088);
  const t = await (await fetch(`${base}/api/poi/trips?lat=-33.867851&lon=151.207321`)).json();
  assert.equal(t.items[0].lat, -33.868);
  // chybějící poloha dál 400 (zaokrouhlení z NaN neudělá 0)
  assert.equal((await fetch(`${base}/api/poi?lat=&lon=14.4`)).status, 400);
});
