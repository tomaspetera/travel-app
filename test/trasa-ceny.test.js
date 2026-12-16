// Ceny na stránkách tras (server/lib/trasa-ceny.js, obsah.js serveContent priceOf): jen z mezipaměti, kterou naplnilo
// hledání (skutečné travelpayouts.explore), stránka sama nikdy nic nestahuje; jen s ROUTE_PRICES=1 a před 23. 10. 2027;
// bez ceny stránka bajtově stejná jako dřív; cena nikdy v <head> (titulek, popis, náhled, JSON-LD).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stubFetch, ymdPlus } from './helpers.js';

process.env.ATLAS_MOCK = '1';
delete process.env.ROUTE_PRICES;
const { createServer } = await import('../server/index.js');
const { config } = await import('../server/config.js');
const { cache } = await import('../server/lib/cache.js');
const { airlineName } = await import('../server/lib/airlines.js');
const { travelpayouts, pfdKey, resetTravelpayouts } = await import('../server/providers/travelpayouts.js');
const { cheapestReturn, routePricesOn, CABIN_BAG_FROM } = await import('../server/lib/trasa-ceny.js');
const { routeHtml } = await import('../server/lib/obsah.js');

const NB = ' ';
const PAGE = '/letenky/praha-barcelona';
const BCN = { key: 'BCN', airports: ['BCN', 'GRO', 'REU'] };
const realFetch = globalThis.fetch;
const at = (ymd, hm = '06:30') => `${ymd}T${hm}:00+01:00`;
const row = (out, back, price, airline, extra = {}) => ({
  origin: 'PRG', destination: 'BCN', origin_airport: 'PRG', destination_airport: 'BCN', price, airline, flight_number: '1',
  departure_at: at(out), return_at: back && at(back, '18:00'), transfers: 0, return_transfers: 0, link: '/search/PRG0101BCN08011', ...extra,
});
const OUT = ymdPlus(30), BACK = ymdPlus(37);
const FIXTURE = [row(OUT, BACK, 1490, 'VY'), row(ymdPlus(40), ymdPlus(44), 2100, 'FR', { transfers: 1 })];
// okamžik načtení podvržený na 28. 11. 2026 9:40 pražského času (zima, +01:00)
const FETCHED = Date.parse('2026-11-28T08:40:00Z');
const keyOf = (month, { dest = 'BCN', direct = 'false', market = config.travelpayoutsMarket } = {}) =>
  pfdKey({ origin: 'PRG', ...(dest ? { destination: dest } : {}), departure_at: month, one_way: 'false', direct }, market);

let server, base, stub;
const get = async (p) => { const r = await realFetch(base + p); return { r, html: await r.text() }; };
const withPrices = async (on, fn) => {
  if (on) process.env.ROUTE_PRICES = '1'; else delete process.env.ROUTE_PRICES;
  try { return await fn(); } finally { delete process.env.ROUTE_PRICES; }
};

before(async () => {
  stub = stubFetch(() => ({ body: { success: true, currency: 'czk', data: FIXTURE } }));
  // mezipaměť naplní skutečné hledání zpátečních letů, jako by ho spustil uživatel v aplikaci
  const trips = await travelpayouts.explore({ origin: 'PRG', destination: 'BCN', dateFrom: ymdPlus(1), dateTo: ymdPlus(60), ret: { nightsMin: 1, nightsMax: 45 } });
  assert.ok(trips.length >= 2, 'explore z fixture našlo lety');
  assert.ok(stub.calls.length > 0);
  for (const k of cache.map.keys()) {
    const v = cache.get(k);
    assert.ok(Math.abs(v.fetchedAt - Date.now()) < 60e3, 'fetchPfd zapsal fetchedAt');
    v.fetchedAt = FETCHED;
  }
  stub.calls.length = 0;
  server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); stub.restore(); resetTravelpayouts(); });

test('pfdKey: stejný klíč jako hledání (explore uložilo pod ním)', () => {
  assert.ok(cache.get(keyOf(OUT.slice(0, 7))), 'klíč měsíce odletu s trhem');
  assert.match(keyOf('2027-01'), /^tp:currency=czk&sorting=price&limit=1000&page=1&unique=false&origin=PRG&destination=BCN&departure_at=2027-01&one_way=false&direct=false/);
});

test('zapnuto: stránka s nejnižší cenou z paměti, bez stahování, bez zápisu do mezipaměti, private', async () => {
  const size = cache.map.size;
  const { r, html } = await withPrices(true, () => get(PAGE));
  assert.equal(stub.calls.length, 0, 'stránka nic nestáhla');
  assert.equal(cache.map.size, size, 'mezipaměť beze změny');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'private, no-cache');
  assert.match(html, /class="pbar"/);
  assert.ok(html.includes(`>1${NB}490${NB}Kč<`), 'minimum 1 490 Kč');
  assert.ok(!html.includes(`2${NB}100`), 'dražší let ne');
  assert.ok(html.includes('<span class="lbl">Nejníž, co znám</span>'));
  assert.ok(html.includes(`za osobu, tam i${NB}zpět, <span>vč. poplatků a${NB}daní</span>`));
  assert.ok(html.includes(`7${NB}nocí`));
  assert.ok(html.includes(`Přímý · ${airlineName('VY')}`));
  assert.ok(html.includes('Jen malé zavazadlo pod sedadlo'));
  assert.ok(html.includes(`<a class="btn" href="/#hledat=PRG-BCN-${OUT}-${BACK}" rel="nofollow">`));
  assert.ok(html.includes(`<time datetime="2026-11-28T09:40+01:00">28.${NB}11.${NB}2026 v${NB}9:40</time>`));
  assert.ok(html.includes(`Cena je načtená z${NB}mezipaměti Aviasales <time`));
  assert.ok(html.includes(`</time>. Aviasales ji zaznamenalo při hledání v${NB}posledních ~48${NB}h – je orientační, před nákupem ji ověř.`));
  assert.ok(!html.includes('Odkazy na prodejce v aplikaci jsou partnerské'), 'bez partnerských odkazů věta není');
  assert.ok(!html.includes('Ceny letenek tu neukazuji'), 'věta „cenu neukazuji“ zmizí');
  assert.ok(html.includes(`Záleží na termínu a${NB}dopravci. Nejnižší cenu, kterou znám, máš nahoře – je orientační. Aktuální cenu najdu v${NB}aplikaci.<br>`), 'odpověď v častých dotazech celou větou');
});

test('cena nikdy v <head>: část před <body> stejná s cenou i bez', async () => {
  const on = (await withPrices(true, () => get(PAGE))).html;
  const off = (await withPrices(false, () => get(PAGE))).html;
  assert.notEqual(on, off);
  assert.equal(on.split('<body>')[0], off.split('<body>')[0]);
  assert.doesNotMatch(on.split('<body>')[0], /Kč|1.490/);
});

test('vypnuto: žádná cena, stránka jako dřív (veřejná mezipaměť)', async () => {
  const { r, html } = await withPrices(false, () => get(PAGE));
  assert.equal(r.headers.get('cache-control'), 'public, max-age=300, s-maxage=86400');
  assert.doesNotMatch(html, /class="pbar"|Nejníž, co znám/);
  assert.ok(html.includes(`Záleží na termínu a${NB}dopravci. Ceny letenek tu neukazuji – rychle stárnou. Najdu je v${NB}aplikaci.<br>`));
  assert.equal(cheapestReturn(BCN), null);
  assert.equal(stub.calls.length, 0);
});

test('prázdná paměť: HTML se zapnutým vypínačem bajtově stejné jako bez něj', async () => {
  const off = (await withPrices(false, () => get(PAGE))).html;
  const saved = new Map(cache.map);
  cache.map.clear();
  try {
    const { r, html } = await withPrices(true, () => get(PAGE));
    assert.equal(html, off);
    assert.equal(r.headers.get('cache-control'), 'public, max-age=300, s-maxage=86400');
  } finally {
    for (const [k, v] of saved) cache.map.set(k, v);
  }
  assert.equal(stub.calls.length, 0);
});

test('od 23. 10. 2027 (kabinový kufr v ceně) cena není ani se zapnutým vypínačem', async () => {
  const before = Date.parse('2027-10-22T21:59:59Z'), from = Date.parse('2027-10-22T22:00:00Z');
  assert.equal(CABIN_BAG_FROM, from);
  cache.set(keyOf('2027-11'), { success: true, fetchedAt: before, data: [row('2027-11-05', '2027-11-09', 990, 'VY')] }, 60e3);
  await withPrices(true, () => {
    assert.equal(routePricesOn(before), true);
    assert.equal(cheapestReturn(BCN, before)?.czk, 990);
    assert.equal(routePricesOn(from), false);
    assert.equal(cheapestReturn(BCN, from), null);
  });
  cache.map.delete(keyOf('2027-11'));
});

test('výběr: odmítnuté, bez fetchedAt, jiné město, minulé, > 45 nocí a bez návratu vypadnou; GRO, s trhem i bez platí', async () => {
  const saved = new Map(cache.map);
  cache.map.clear();
  const now = Date.parse(`${ymdPlus(0)}T12:00:00Z`);
  const m = (d) => d.slice(0, 7);
  const put = (k, data, extra = {}) => cache.set(k, { success: true, fetchedAt: FETCHED, data, ...extra }, 60e3);
  const a = ymdPlus(20), b = ymdPlus(25);
  try {
    put(keyOf(m(a)), [row(a, b, 100, 'VY')], { rejected: true });
    put(keyOf(m(a), { direct: 'true' }), [row(a, b, 110, 'VY')], { fetchedAt: undefined });
    put(keyOf(m(a), { dest: null }), [
      row(a, b, 120, 'U2', { destination: 'MAD', destination_airport: 'MAD' }),
      row(a, null, 135, 'U2'),
      // Girona patří k metropoli Barcelona (names.js METROS) – počítá se, stránka ukáže přílet kódem
      row(a, b, 940, 'U2', { destination: 'GRO', destination_airport: 'GRO', return_transfers: 1 }),
      row(a, b, 950, 'U2'),
    ]);
    put(keyOf(m(ymdPlus(0)), { dest: null, direct: 'true' }), [row(ymdPlus(0), ymdPlus(3), 140, 'FR')]);
    put(keyOf(m(a), { direct: 'true', market: '' }), [row(a, ymdPlus(20 + 46), 150, 'FR'), row(a, b, 900, 'FR')]);
    put(keyOf(m(b)), [row(b, ymdPlus(27), 1000, 'VY')]);
    await withPrices(true, () => {
      const best = cheapestReturn(BCN, now);
      assert.deepEqual(best, { czk: 900, out: a, back: b, nights: 5, to: 'BCN', carrier: 'FR', direct: true, fetchedAt: FETCHED });
      cache.map.delete(keyOf(m(a), { direct: 'true', market: '' }));
      const gro = cheapestReturn(BCN, now);
      assert.deepEqual([gro.czk, gro.to, gro.direct], [940, 'GRO', false], 'klíč bez cíle platí; zpět s přestupem → ne přímý');
      const html = routeHtml('BCN', 'https://letsi.cz', gro);
      assert.ok(html.includes('přílet na GRO') && html.includes('>S přestupem<') && html.includes(`#hledat=PRG-GRO-${a}-${b}`));
      cache.map.delete(keyOf(m(a), { dest: null }));
      assert.equal(cheapestReturn(BCN, now).czk, 1000, 'klíč s trhem');
      // shoda ceny: dřívější odlet, dřívější návrat, abeceda dopravce
      put(keyOf(m(b), { dest: null }), [row(b, ymdPlus(28), 1000, 'AA'), row(b, ymdPlus(27), 1000, 'W6'), row(b, ymdPlus(27), 1000, 'FR')]);
      const tie = cheapestReturn(BCN, now);
      assert.deepEqual([tie.back, tie.carrier], [ymdPlus(27), 'FR']);
    });
  } finally {
    cache.map.clear();
    for (const [k, v] of saved) cache.map.set(k, v);
  }
});

test('trasa-ceny.js nic nestahuje (jen cache.get) a obsah.js nenačítá zdroje cen', () => {
  const src = readFileSync(new URL('../server/lib/trasa-ceny.js', import.meta.url), 'utf8');
  for (const s of ['explore(', 'daily(', 'wrap(', 'fetch(', 'pfd(']) assert.ok(!src.includes(s), s);
  assert.ok(src.includes('cache.get('));
});

test('/api/health: routePrices false bez proměnné, true s ROUTE_PRICES=1', async () => {
  const off = await (await realFetch(`${base}/api/health`)).json();
  assert.equal(off.routePrices, false);
  const on = await withPrices(true, async () => (await realFetch(`${base}/api/health`)).json());
  assert.equal(on.routePrices, Date.now() < CABIN_BAG_FROM);
});
