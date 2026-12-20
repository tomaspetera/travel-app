import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stubFetch, ymdPlus } from './helpers.js';
import { config } from '../server/config.js';
import { toCzk } from '../server/lib/fx.js';
import { liteapi, cheapestRate, mapHotels } from '../server/providers/stays/liteapi.js';
import { normalizeStayQuery, searchStays } from '../server/lib/stays.js';

const HOTELS = [
  { id: 'lp1', name: 'Hotel Duomo', latitude: 45.465, longitude: 9.19, address: 'Piazza 1', main_photo: 'https://x/1.jpg', stars: 4, rating: 8.9, reviewCount: 2100 },
  { id: 'lp2', name: 'Ostello Navigli', latitude: 45.45, longitude: 9.17, address: 'Via 2', thumbnail: 'https://x/2t.jpg', stars: 2, rating: 7.8, reviewCount: 640 },
  { id: 'lp3', name: 'Bez ceny', latitude: 45.47, longitude: 9.2, stars: 3, rating: 9.1, reviewCount: 50 },
];
const RATES = {
  data: [
    { hotelId: 'lp1', roomTypes: [{ offerRetailRate: { amount: 420, currency: 'EUR' }, rates: [{ boardName: 'Breakfast Included', cancellationPolicies: { refundableTag: 'RFN' }, retailRate: { total: [{ amount: 420, currency: 'EUR' }] } }] }] },
    { hotelId: 'lp2', roomTypes: [{ rates: [{ boardName: 'Room Only', cancellationPolicies: { refundableTag: 'NRFN' }, retailRate: { total: [{ amount: 150, currency: 'EUR' }] } }] }, { rates: [{ retailRate: { total: [{ amount: 135, currency: 'EUR' }] } }] }] },
    { hotelId: 'lp3', roomTypes: [] },
  ],
  hotels: [{ id: 'lp2', review_count: 700 }],
};

test('LiteAPI: nejlevnější tarif z různých tvarů odpovědi', () => {
  assert.equal(cheapestRate(RATES.data[0]).amount, 420);
  assert.equal(cheapestRate(RATES.data[1]).amount, 135);
  assert.equal(cheapestRate(RATES.data[2]), null);
});

test('LiteAPI: cena nikdy pod doporučenou prodejní cenou (SSP) – nabídka za všechny pokoje', () => {
  const offer = (price, ssp) => cheapestRate({ roomTypes: [{ offerRetailRate: price, suggestedSellingPrice: ssp, rates: [{ boardName: 'BB' }] }] });
  assert.deepEqual(offer({ amount: 400, currency: 'EUR' }, { amount: 450, currency: 'EUR', source: 'providerDirect' }), { amount: 450, currency: 'EUR', rate: { boardName: 'BB' } });
  assert.equal(offer({ amount: 400, currency: 'EUR' }, { amount: 380, currency: 'EUR' }).amount, 400, 'SSP nižší → cena');
  assert.equal(offer({ amount: 400, currency: 'EUR' }, undefined).amount, 400, 'bez SSP jako dřív');
  assert.equal(offer({ amount: 400, currency: 'EUR' }, { amount: 0, currency: 'EUR' }).amount, 400, 'SSP 0 jako dřív');
  assert.equal(offer({ amount: -5, currency: 'EUR' }, { amount: 450, currency: 'EUR' }), null, 'nesmyslná cena z API → bez nabídky, ne pád');
  // nesmyslná cena bez SSP nevytlačí platnou nabídku jiného typu pokoje (hotel by se zahodil jako bez ceny)
  assert.equal(cheapestRate({ roomTypes: [{ offerRetailRate: { amount: -5, currency: 'EUR' } }, { offerRetailRate: { amount: 300, currency: 'EUR' } }] }).amount, 300);
  // záporná sazba pokoje a SSP u typu pokoje → bez nabídky, ne pád celého hledání
  assert.equal(cheapestRate({ roomTypes: [{ suggestedSellingPrice: { amount: 450, currency: 'EUR' }, rates: [{ retailRate: { total: [{ amount: -5, currency: 'EUR' }] } }] }] }), null);
  // jiná měna: porovnání v Kč, vrátí se vyšší i s měnou
  const eur = { amount: 400, currency: 'EUR' };
  const usdHi = { amount: Math.ceil((toCzk(400, 'EUR') * 1.2) / toCzk(1, 'USD')), currency: 'USD' };
  const usdLo = { amount: Math.floor((toCzk(400, 'EUR') * 0.8) / toCzk(1, 'USD')), currency: 'USD' };
  assert.deepEqual([offer(eur, usdHi).amount, offer(eur, usdHi).currency], [usdHi.amount, 'USD']);
  assert.deepEqual([offer(eur, usdLo).amount, offer(eur, usdLo).currency], [400, 'EUR']);
});

test('LiteAPI: cena nikdy pod SSP – součet nejlevnějších sazeb po pokojích', () => {
  const rate = (occ, amount, ssp, currency = 'EUR', sspCur = currency) => ({
    occupancyNumber: occ, id: `${occ}-${amount}`,
    retailRate: { total: [{ amount, currency }], ...(ssp != null && { suggestedSellingPrice: [{ amount: ssp, currency: sspCur, source: 'providerDirect' }] }) },
  });
  // pokoj 1: sazba 100 se SSP 130 je dražší než sazba 120 bez SSP → vybere se 120; pokoj 2: SSP nižší než cena
  let r = cheapestRate({ roomTypes: [{ rates: [rate(1, 100, 130), rate(1, 120), rate(2, 90, 80)] }] });
  assert.deepEqual([r.amount, r.currency, r.rate.id], [210, 'EUR', '1-120']);
  // SSP sazby vyšší než cena → počítá se SSP
  assert.equal(cheapestRate({ roomTypes: [{ rates: [rate(1, 100, 110), rate(2, 90, 95)] }] }).amount, 205);
  // chybějící / nulové SSP jako dřív
  assert.equal(cheapestRate({ roomTypes: [{ rates: [rate(1, 100), rate(2, 90, 0)] }] }).amount, 190);
  // součet se porovná i s SSP celé nabídky
  assert.equal(cheapestRate({ roomTypes: [{ suggestedSellingPrice: { amount: 250, currency: 'EUR' }, rates: [rate(1, 100), rate(2, 90)] }] }).amount, 250);
  assert.equal(cheapestRate({ roomTypes: [{ suggestedSellingPrice: { amount: 150, currency: 'EUR' }, rates: [rate(1, 100), rate(2, 90)] }] }).amount, 190);
  // SSP sazby v jiné měně: vyšší v Kč i s měnou
  const usd = Math.ceil((toCzk(100, 'EUR') * 1.2) / toCzk(1, 'USD'));
  r = cheapestRate({ roomTypes: [{ rates: [rate(1, 100, usd, 'EUR', 'USD')] }] });
  assert.deepEqual([r.amount, r.currency], [usd, 'USD']);
  // pokoje v různých měnách po dorovnání na SSP se sečtou v Kč
  r = cheapestRate({ roomTypes: [{ rates: [rate(1, 100, usd, 'EUR', 'USD'), rate(2, 90)] }] });
  assert.deepEqual([r.amount, r.currency], [toCzk(usd, 'USD') + toCzk(90, 'EUR'), 'CZK']);
  // nejlevnější nabídka hotelu se vybírá až po dorovnání na SSP
  r = cheapestRate({ roomTypes: [
    { offerRetailRate: { amount: 100, currency: 'EUR' }, suggestedSellingPrice: { amount: 160, currency: 'EUR' } },
    { rates: [rate(1, 140, 150)] },
  ] });
  assert.equal(r.amount, 150);
});

test('LiteAPI: částka v měně bez kurzu se nikdy neporovnává ani nesčítá jako Kč', () => {
  const rate = (occ, amount, currency, ssp) => ({ occupancyNumber: occ, retailRate: { total: [{ amount, currency }], ...(ssp && { suggestedSellingPrice: [ssp] }) } });
  // SSP v měně bez kurzu: nejde ověřit, že cena není pod SSP → bez ceny (dřív 500 „Kč“ < 2460 Kč → cena pod SSP)
  assert.equal(cheapestRate({ roomTypes: [{ offerRetailRate: { amount: 100, currency: 'EUR' }, suggestedSellingPrice: { amount: 500, currency: 'XYZ' } }] }), null);
  // nabídka bez kurzu nevytlačí převoditelnou (dřív 100 XYZ jako 100 Kč „levnější“ než 300 € → hotel bez ceny zmizel)
  let r = cheapestRate({ roomTypes: [{ offerRetailRate: { amount: 100, currency: 'XYZ' } }, { offerRetailRate: { amount: 300, currency: 'EUR' } }] });
  assert.deepEqual([r.amount, r.currency], [300, 'EUR']);
  // sazba pokoje bez kurzu nevyhraje nad sazbou v eurech
  r = cheapestRate({ roomTypes: [{ rates: [rate(1, 100, 'XYZ'), rate(1, 120, 'EUR'), rate(2, 90, 'EUR')] }] });
  assert.deepEqual([r.amount, r.currency], [210, 'EUR']);
  // součet pokojů v různých měnách, z nichž jedna bez kurzu → bez ceny (dřív 90 XYZ přičteno jako 90 Kč)
  assert.equal(cheapestRate({ roomTypes: [{ rates: [rate(1, 100, 'EUR', { amount: 120, currency: 'USD' }), rate(2, 90, 'XYZ')] }] }), null);
});

test('LiteAPI: hotely v cílovém městě s cenou za noc, hodnocením a odkazem', async () => {
  const prev = { key: config.liteapiKey, wl: config.liteapiWhitelabel };
  config.liteapiKey = 'sand_test';
  config.liteapiWhitelabel = '';
  const stub = stubFetch((url, init) => {
    if (url.startsWith('https://api.liteapi.travel/v3.0/data/hotels')) return { body: { data: HOTELS } };
    if (url === 'https://api.liteapi.travel/v3.0/hotels/rates') return { body: RATES };
    return { status: 404, body: '{}' };
  });
  try {
    const q = normalizeStayQuery({ city: 'Milán', iata: 'BGY', checkin: ymdPlus(20), checkout: ymdPlus(23), adults: 2 });
    assert.equal(q.cityEn, 'Milan');
    assert.equal(q.cc, 'IT');
    const items = await liteapi.search(q);
    const list = stub.calls.find((c) => c.url.includes('/data/hotels'));
    const lu = new URL(list.url);
    assert.equal(lu.searchParams.get('cityName'), 'Milan');
    assert.equal(lu.searchParams.get('countryCode'), 'IT');
    assert.equal(list.init.headers['X-API-Key'], 'sand_test');
    const rates = stub.calls.find((c) => c.url.endsWith('/hotels/rates'));
    const body = JSON.parse(rates.init.body);
    assert.deepEqual(body.hotelIds, ['lp1', 'lp2', 'lp3'], 'hodnocení × váha počtu recenzí');
    assert.equal(body.checkin, q.checkin);
    assert.deepEqual(body.occupancies, [{ adults: 2, children: [] }]);

    assert.equal(items.length, 2, 'hotel bez ceny vypadne');
    const duomo = items.find((h) => h.name === 'Hotel Duomo');
    assert.equal(duomo.rating, 8.9);
    assert.equal(duomo.reviews, 2100);
    assert.equal(duomo.breakfast, true);
    assert.equal(duomo.freeCancellation, true);
    assert.equal(duomo.pricePerNightCzk, Math.round(duomo.priceTotalCzk / 3));
    assert.ok(duomo.distanceKm < 1);
    assert.match(duomo.bookUrl, /^https:\/\/www\.booking\.com\/searchresults/);
    // hotel na Booking.com anglickým názvem místa (jako Xotelo, DEMO a OpenStreetMap), termín a hosté
    const bu = new URL(duomo.bookUrl);
    assert.deepEqual(['ss', 'checkin', 'checkout', 'group_adults', 'no_rooms'].map((k) => bu.searchParams.get(k)), ['Hotel Duomo, Milan', q.checkin, q.checkout, '2', '1']);
    const ost = items.find((h) => h.name === 'Ostello Navigli');
    assert.equal(ost.reviews, 700, 'hodnocení z bloku hotels[] v odpovědi rates má přednost');
    assert.equal(ost.freeCancellation, false);
    assert.equal(ost.photo, 'https://x/2t.jpg');
  } finally {
    stub.restore();
    config.liteapiKey = prev.key;
    config.liteapiWhitelabel = prev.wl;
  }
});

test('LiteAPI: white-label odkaz na rezervaci a hodnocení 0–100 převedené na 0–10', () => {
  const prev = config.liteapiWhitelabel;
  config.liteapiWhitelabel = 'https://atlas.nuitee.link/';
  try {
    const q = { city: 'Milán', checkin: '2026-11-10', checkout: '2026-11-12', nights: 2, adults: 2, rooms: 1 };
    const [h] = mapHotels([{ id: 'x 1', name: 'A', rating: 86 }], [{ hotelId: 'x 1', roomTypes: [{ offerRetailRate: { amount: 100, currency: 'EUR' } }] }], q, null);
    assert.equal(h.rating, 8.6);
    const u = new URL(h.bookUrl);
    assert.equal(u.host, 'atlas.nuitee.link');
    assert.equal(u.pathname, '/hotels/x%201');
    assert.deepEqual(JSON.parse(Buffer.from(u.searchParams.get('occupancies'), 'base64').toString()), [{ adults: 2, children: [] }]);
  } finally {
    config.liteapiWhitelabel = prev;
  }
});

test('searchStays: chyba poskytovatele → hlášení + odkazy na partnery (nic nespadne)', async () => {
  const prev = { key: config.liteapiKey, wl: config.liteapiWhitelabel };
  Object.assign(config, { liteapiKey: 'prod_test', liteapiWhitelabel: 'atlas.nuitee.link' }); // ostrý klíč jen s white-labelem
  const stub = stubFetch(() => ({ status: 401, body: '{"error":"bad key"}' }));
  try {
    const r = await searchStays({ city: 'Milán', iata: 'MXP', checkin: ymdPlus(30), checkout: ymdPlus(32) });
    assert.equal(r.items.length, 0);
    assert.equal(r.providers[0].id, 'liteapi');
    assert.equal(r.providers[0].ok, false);
    assert.ok(r.links.some((l) => l.url.includes('booking.com')));
  } finally {
    stub.restore();
    Object.assign(config, { liteapiKey: prev.key, liteapiWhitelabel: prev.wl });
  }
});

test('ubytování na dalších místech trasy: země podle polohy, anglický název, hotely kolem bodu, když název města nesedí', async () => {
  // Místo trasy z Wikidat / přidané ručně: bez kódu země a anglického názvu (dřív „LiteAPI: chybí město nebo země“).
  const base = { city: 'Porto Novo', lat: 6.4969, lon: 2.6289, checkin: ymdPlus(40), checkout: ymdPlus(43), adults: 2 };
  const q = normalizeStayQuery(base);
  assert.deepEqual([q.cc, q.country, q.cityEn], ['BJ', 'Benin', 'Porto Novo']);
  assert.equal(normalizeStayQuery({ ...base, cc: 'ng' }).cc, 'NG', 'zadaný kód má přednost');
  assert.equal(normalizeStayQuery({ ...base, lat: '', lon: '' }).cc, '', 'bez polohy a letiště se nehádá');
  const prev = { key: config.liteapiKey, wl: config.liteapiWhitelabel };
  Object.assign(config, { liteapiKey: 'prod_test', liteapiWhitelabel: 'atlas.nuitee.link' });
  const english = [];
  const stub = stubFetch((url) => {
    if (url.includes('/data/hotels') && url.includes('cityName=')) return { body: { data: [] } }; // „Porto-Novo“ podle názvu nenajde
    if (url.includes('/data/hotels') && url.includes('latitude=')) return { body: { data: HOTELS } };
    if (url.endsWith('/hotels/rates')) return { body: RATES };
    return { status: 404, body: '{}' };
  });
  try {
    const r = await searchStays(base, { english: async (...a) => { english.push(a); return 'Porto-Novo'; } });
    assert.deepEqual(english, [['Porto Novo', 6.4969, 2.6289, 'BJ', null]]);
    assert.equal(r.query.cityEn, 'Porto-Novo');
    const byName = new URL(stub.calls.find((c) => c.url.includes('cityName=')).url);
    assert.deepEqual([byName.searchParams.get('countryCode'), byName.searchParams.get('cityName')], ['BJ', 'Porto-Novo']);
    const near = new URL(stub.calls.find((c) => c.url.includes('latitude=')).url);
    assert.deepEqual(['countryCode', 'latitude', 'longitude', 'radius'].map((k) => near.searchParams.get(k)), ['BJ', '6.49690', '2.62890', '15000']);
    assert.equal(r.providers[0].ok, true, r.providers[0].error);
    assert.equal(r.items.length, 2);
    const hw = r.links.find((l) => l.id === 'hostelworld');
    assert.equal(hw.url, 'https://www.hostelworld.com/hostels/africa/benin/porto-novo/');
    assert.match(r.links[0].url, /ss=Porto-Novo%2C\+Benin/);
    // zadaný anglický název (z Wikidat) se nepřekládá
    english.length = 0;
    await searchStays({ ...base, cityEn: 'Porto-Novo', checkout: ymdPlus(44) }, { english: async () => { english.push(1); return 'x'; } });
    assert.equal(english.length, 0);
    // místo vybrané v hledání: ID GeoNames jde dál (anglický název podle něj), nesmyslné ID ne
    await searchStays({ ...base, gid: '2392087', checkout: ymdPlus(45) }, { english: async (...a) => { english.push(a); return null; } });
    await searchStays({ ...base, gid: '1;drop', checkout: ymdPlus(46) }, { english: async (...a) => { english.push(a); return null; } });
    assert.deepEqual(english.map((a) => a[4]), ['2392087', null]);
  } finally {
    stub.restore();
    Object.assign(config, { liteapiKey: prev.key, liteapiWhitelabel: prev.wl });
  }
});

test('pojistka klíče LiteAPI: testovací sand_/sandbox_, ostrý prod_ jen s white-labelem (ne ze samých mezer), jiný klíč nikdy', async () => {
  const { liteapiTestKey, liteapiLive } = await import('../server/providers/stays/index.js');
  const prev = { key: config.liteapiKey, wl: config.liteapiWhitelabel };
  const WL = 'atlas.nuitee.link';
  try {
    // [klíč, white-label, testovací, zapnuté]
    for (const [key, wl, isTest, live] of [
      ['sand_x', '', true, false], ['sandbox_x', '', true, false], ['SANDBOX_x', WL, true, false],
      ['prod_x', '', false, false], ['prod_x', WL, false, true], ['PROD_x', WL, false, true],
      ['x7f3k2', WL, false, false], ['sandboxx', WL, false, false], ['my_prod_x', WL, false, false], ['', WL, false, false],
    ]) {
      Object.assign(config, { liteapiKey: key, liteapiWhitelabel: wl });
      assert.deepEqual([liteapiTestKey(), liteapiLive(), liteapi.testData()], [isTest, live, isTest], `${key || '(bez klíče)'} ${wl || 'bez white-labelu'}`);
    }
    // LITEAPI_WHITELABEL ze samých mezer (překlep na Renderu) = bez white-labelu: ostrý klíč se nepoužije (bez ořezu
    // by LiteAPI běželo s odkazem na rezervaci „https:// /hotels/…“)
    const prevEnv = process.env.LITEAPI_WHITELABEL;
    process.env.LITEAPI_WHITELABEL = '  ';
    try {
      const { config: c } = await import('../server/config.js?wl=mezery');
      Object.assign(config, { liteapiKey: 'prod_x', liteapiWhitelabel: c.liteapiWhitelabel });
      assert.deepEqual([c.liteapiWhitelabel, liteapiLive()], ['', false]);
    } finally {
      if (prevEnv === undefined) delete process.env.LITEAPI_WHITELABEL;
      else process.env.LITEAPI_WHITELABEL = prevEnv;
    }
  } finally {
    Object.assign(config, { liteapiKey: prev.key, liteapiWhitelabel: prev.wl });
  }
});

test('LiteAPI v dokumentaci: žádné kroky k ostrému klíči ani „zdarma“, podmínky Nuitée v README i .env.example', () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  for (const f of ['README.md', '.env.example', 'render.yaml', 'server/providers/stays/liteapi.js']) {
    assert.doesNotMatch(read(f), /neplatí se nic|placenou verzi stačí|[Kk]líč zdarma na liteapi|\*\*zdarma\*\* klíč z \[liteapi|bez něj ceny hotelů\s+(#\s+)?z TripAdvisoru|dashboard\.liteapi\.travel/, f);
  }
  // podmínky LiteAPI, na které pojistka stojí: README (oddíl Ceny hotelů) i .env.example s odkazem na ceník Nuitée
  const ceny = read('README.md').split('## Ceny hotelů')[1].split('\n## ')[0];
  for (const s of [ceny, read('.env.example')]) assert.match(s, /5000:1[^]*https:\/\/docs\.nuitee\.com\/reference\/api-pricing-usage-costs/);
});

test('testovací klíč LiteAPI (sand_…): smyšlené hotely se v ostrém provozu neukazují, jen odkazy; zdroj vypnutý s vysvětlením', async () => {
  const { providerStatus } = await import('../server/providers/index.js');
  const prev = { key: config.liteapiKey, xotelo: config.xotelo, wl: config.liteapiWhitelabel };
  config.liteapiKey = 'sand_test';
  config.liteapiWhitelabel = 'atlas.nuitee.link'; // ani s white-labelem
  config.xotelo = false; // se zapnutým Xotelem by ceny dal TripAdvisor (test/xotelo.test.js)
  const stub = stubFetch(() => ({ body: { data: HOTELS } }));
  try {
    // ubytování z OpenStreetMap (bez Xotela i s testovacím klíčem) tu prázdné – test/osm.test.js
    const r = await searchStays({ city: 'Milán', iata: 'MXP', checkin: ymdPlus(30), checkout: ymdPlus(32) }, { lodging: async () => [] });
    assert.equal(r.items.length, 0);
    assert.equal(r.providers.length, 0);
    assert.equal(stub.calls.filter((c) => c.url.includes('liteapi')).length, 0, 'na LiteAPI se vůbec neptá');
    assert.ok(r.links.some((l) => l.url.includes('booking.com')));
    const st = providerStatus().find((p) => p.id === 'liteapi');
    if (st) {
      assert.equal(st.enabled, false);
      assert.match(st.hint, /Testovací klíč LiteAPI/);
    }
  } finally {
    stub.restore();
    config.liteapiKey = prev.key;
    config.xotelo = prev.xotelo;
    config.liteapiWhitelabel = prev.wl;
  }
});

test('englishName: podle ID GeoNames (místo z hledání) – „Benátky“ → „Venice“, jen když ID sedí k poloze', async () => {
  const { englishName } = await import('../server/lib/places.js');
  const stub = stubFetch(() => ({ status: 500, body: {} }));
  try {
    assert.equal(await englishName('Benátky', 45.4408, 12.3155, 'IT', 3164603), 'Venice');
    // ID jiného místa (sdílený odkaz) se nepoužije – anglický název podle jména v okolí, ne Venice
    assert.equal(await englishName('Praha', 50.08, 14.42, 'CZ', 3164603), 'Prague');
    assert.equal(stub.calls.length, 0, 'z vlastního seznamu míst, bez sítě');
  } finally {
    stub.restore();
  }
});

test('englishName: anglický název podle jména (i slovenského – „Boloňa“) jen v okolí místa a ve stejné zemi', async () => {
  const { englishName } = await import('../server/lib/places.js');
  assert.equal(await englishName('Boloňa', 44.4949, 11.3426, 'IT'), 'Bologna');
  assert.equal(await englishName('Mnichov', 48.1374, 11.5755, 'DE'), 'Munich');
  assert.equal(await englishName('Boloňa', 45.4642, 9.19, 'IT'), null, 'Milán je od Boloni moc daleko');
  assert.equal(await englishName('Boloňa', 44.4949, 11.3426, 'FR'), null, 'jiná země');
  assert.equal(await englishName('Civita di Bagnoregio-x', 42.6273, 12.1135, 'IT'), null, 'místo mimo seznam → null (odkazy pak s českým názvem)');
  assert.equal(await englishName('Benátky', NaN, 12.3, 'IT', 3164603), null, 'bez polohy nic');
});

test('ubytování v DEMO: anglický název místa z vlastního seznamu míst (Boloňa → Bologna), bez sítě', async () => {
  const prev = config.mock;
  config.mock = true;
  const stub = stubFetch(() => ({ status: 404, body: '{}' }));
  try {
    const r = await searchStays({ city: 'Boloňa', lat: 44.4938, lon: 11.3387, cc: 'IT', checkin: ymdPlus(20), checkout: ymdPlus(23), adults: 2 });
    assert.equal(r.query.cityEn, 'Bologna', 'DEMO doplní anglický název stejně jako provoz (seznam míst je místní)');
  } finally {
    stub.restore();
    config.mock = prev;
  }
});
