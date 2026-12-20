import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planItinerary, dayCapacities, orderRoute } from '../server/lib/itinerary.js';
import { rankStays, adjustedRating, normalizeStayQuery, searchStays } from '../server/lib/stays.js';
import { normalizeCarQuery, searchCars } from '../server/lib/cars.js';
import { stayLinks, googleHotelsTs } from '../server/lib/links.js';
import { haversineKm } from '../server/lib/geo.js';
import { ymdPlus } from './helpers.js';

// Milán: centrum + místa ve třech čtvrtích a jeden celodenní výlet (Como).
const C = { lat: 45.4642, lon: 9.19 };
const P = (id, lat, lon, score, category = 'sight') => ({ id, name: id, lat, lon, score, category });
const POIS = [
  P('duomo', 45.4641, 9.1919, 100, 'church'), P('galleria', 45.4659, 9.19, 90, 'sight'), P('scala', 45.4674, 9.1895, 80, 'theatre'),
  P('castello', 45.4705, 9.1793, 95, 'castle'), P('sempione', 45.4728, 9.1765, 70, 'park'), P('arco', 45.4757, 9.1724, 50, 'monument'),
  P('navigli', 45.4505, 9.1745, 75, 'sight'), P('lorenzo', 45.4581, 9.1813, 55, 'church'), P('eustorgio', 45.4542, 9.1817, 45, 'church'),
  P('brera', 45.4719, 9.1879, 85, 'gallery'), P('cenacolo', 45.466, 9.1709, 98, 'museum'), P('ambrogio', 45.4623, 9.1757, 60, 'church'),
  P('como', 45.8081, 9.0852, 90, 'daytrip'),
];

test('dayCapacities: kratší den příletu a odletu', () => {
  const caps = dayCapacities({ start: '2026-11-10', end: '2026-11-13', arrivalTime: '16:00', departureTime: '11:00', pace: 'normal' });
  assert.equal(caps.length, 4);
  assert.ok(caps[0].cap < caps[1].cap, 'den příletu odpoledne je kratší');
  assert.equal(caps[3].cap, 0, 'odlet v 11:00 → poslední den bez programu');
  assert.equal(caps[1].cap, 360);
});

test('planItinerary: rozdělí místa do dnů podle polohy, nic se neopakuje, kapacita sedí', () => {
  const plan = planItinerary(POIS, { center: C, start: '2026-11-10', end: '2026-11-13', arrivalTime: '10:00', departureTime: '20:00', pace: 'normal' });
  assert.equal(plan.days.length, 4);
  const ids = plan.days.flatMap((d) => d.items.map((p) => p.id));
  assert.equal(new Set(ids).size, ids.length, 'žádné místo dvakrát');
  assert.ok(ids.includes('duomo') && ids.includes('cenacolo'), 'nejvýznamnější místa jsou v plánu');
  for (const d of plan.days) {
    assert.ok(d.minutes <= d.cap * 1.1 + 1, `${d.date}: ${d.minutes} min > kapacita ${d.cap}`);
    for (const p of d.items) assert.ok(Number.isFinite(p.fromPrevKm));
  }
  // Místa jednoho dne leží u sebe (max. vzdálenost v rámci dne < 4 km).
  for (const d of plan.days.filter((x) => x.items.length > 1)) {
    const maxD = Math.max(...d.items.flatMap((a) => d.items.map((b) => haversineKm(a.lat, a.lon, b.lat, b.lon))));
    assert.ok(maxD < 4, `${d.date}: rozptyl ${maxD.toFixed(1)} km`);
  }
});

test('planItinerary: celodenní výlet až při delším pobytu', () => {
  const short = planItinerary(POIS, { center: C, start: '2026-11-10', end: '2026-11-11' });
  assert.ok(!short.days.some((d) => d.kind === 'daytrip'));
  const long = planItinerary(POIS, { center: C, start: '2026-11-10', end: '2026-11-16', arrivalTime: '09:00', departureTime: '21:00' });
  const trip = long.days.find((d) => d.kind === 'daytrip');
  assert.ok(trip, 'týdenní pobyt obsahuje výlet');
  assert.equal(trip.items[0].id, 'como');
});

test('orderRoute: trasa není delší než pořadí podle významu', () => {
  const pts = POIS.slice(0, 8);
  const len = (r) => r.reduce((s, p, i) => s + haversineKm((i ? r[i - 1] : C).lat, (i ? r[i - 1] : C).lon, p.lat, p.lon), 0);
  assert.ok(len(orderRoute(C, pts)) <= len(pts));
});

test('rankStays: nejlepší poměr cena/hodnocení, málo recenzí se nepřeceňuje', () => {
  const items = rankStays([
    { id: 'a', name: 'Drahý skvělý', rating: 9.4, reviews: 2000, pricePerNightCzk: 6000, priceTotalCzk: 24000 },
    { id: 'b', name: 'Levný dobrý', rating: 8.6, reviews: 1500, pricePerNightCzk: 1800, priceTotalCzk: 7200 },
    { id: 'c', name: 'Levný špatný', rating: 6.1, reviews: 900, pricePerNightCzk: 1200, priceTotalCzk: 4800 },
    { id: 'd', name: 'Nový 10/10', rating: 10, reviews: 2, pricePerNightCzk: 1700, priceTotalCzk: 6800 },
  ]);
  assert.equal(items[0].id, 'b');
  assert.ok(items[0].badges.includes('best-value'));
  assert.ok(items.find((h) => h.id === 'c').badges.includes('cheapest'));
  assert.ok(adjustedRating(10, 2) < 8, 'hodnocení ze 2 recenzí se stáhne k průměru');
  assert.ok(items.find((h) => h.id === 'a').badges.includes('top-rated'));
});

test('stays/cars: validace dotazu a odkazy s předvyplněnými daty', () => {
  assert.throws(() => normalizeStayQuery({ city: 'Milán' }), /datum/);
  const q = normalizeStayQuery({ city: 'Milán', country: 'Itálie', checkin: ymdPlus(10), checkout: ymdPlus(14), adults: 2 });
  assert.equal(q.nights, 4);
  const booking = new URL(stayLinks(q)[0].url);
  assert.equal(booking.hostname, 'www.booking.com');
  assert.equal(booking.searchParams.get('checkin'), ymdPlus(10));
  assert.equal(booking.searchParams.get('group_adults'), '2');
  assert.equal(booking.searchParams.get('order'), 'price', 'nejlevnější…');
  assert.equal(booking.searchParams.get('nflt'), 'review_score=80', '…s hodnocením 8+');
  assert.equal(new URL(stayLinks(q)[1].url).searchParams.get('order'), 'review_score_and_price');

  const [d1, d3, d5] = [ymdPlus(40), ymdPlus(42), ymdPlus(44)];
  assert.throws(() => normalizeCarQuery({ pickup: 'XXX', from: `${d1}T09:00`, to: `${d3}T09:00` }), /letiště/);
  assert.throws(() => normalizeCarQuery({ pickup: 'BGY', from: `${d3}T09:00`, to: `${d1}T09:00` }), /po vyzvednutí/);
  const r = searchCars({ pickup: 'BGY', dropoff: 'MXP', from: `${d1}T08:30`, to: `${d5}T19:00` });
  assert.equal(r.query.days, 5);
  assert.match(r.query.pickupName, /Bergamo/);
  const kayak = r.links.find((l) => l.id === 'kayak').url;
  // vyzvednutí 8:30 → 9h (ne před příletem), vrácení 19:00 → 19h
  assert.equal(kayak, `https://www.cz.kayak.com/cars/BGY/MXP/${d1}-9h/${d5}-19h?sort=price_a`, 'česká verze Kayaku v Kč');
});

test('planItinerary: nejvýš 3 kostely za den', () => {
  const churches = Array.from({ length: 8 }, (_, i) => P(`ch${i}`, 45.464 + i * 0.0008, 9.19 + i * 0.0008, 90 - i, 'church'));
  const plan = planItinerary(churches, { center: C, start: '2026-11-10', end: '2026-11-12', arrivalTime: '08:00', departureTime: '21:00', pace: 'intense' });
  for (const d of plan.days) assert.ok(d.items.filter((p) => p.category === 'church').length <= 3, `${d.date}: příliš mnoho kostelů`);
});

test('cars: Rentalcars/Booking Cars s kódem letiště, celé půlhodiny (vyzvednutí nahoru, vrácení dolů), řazení podle ceny', () => {
  const [d1, d5] = [ymdPlus(40), ymdPlus(44)];
  const r = searchCars({ pickup: 'BGY', dropoff: 'MXP', from: `${d1}T08:45`, to: `${d5}T19:10` });
  const rc = new URL(r.links.find((l) => l.id === 'rentalcars').url);
  assert.equal(rc.pathname, '/search-results');
  assert.equal(rc.searchParams.get('locationIata'), 'BGY');
  assert.equal(rc.searchParams.get('dropLocationIata'), 'MXP');
  assert.equal(rc.searchParams.get('ftsType'), 'A');
  assert.deepEqual(['puDay', 'puMonth', 'puHour', 'puMinute', 'doHour', 'doMinute'].map((k) => rc.searchParams.get(k)), [String(+d1.slice(8)), String(+d1.slice(5, 7)), '9', '0', '19', '0']);
  assert.deepEqual([rc.searchParams.get('locationName'), rc.searchParams.get('dropLocationName')].map((x) => x.split(' – ')[0]), ['Milán-Bergamo', 'Milán'], 'vrácení se stejným popisem jako vyzvednutí');
  assert.deepEqual([r.query.pickupCc, r.query.dropoffCc], ['IT', 'IT']);
  assert.equal(rc.searchParams.get('filterCriteria_sortBy'), 'PRICE');
  assert.equal(new URL(r.links.find((l) => l.id === 'bookingcars').url).host, 'cars.booking.com');
  assert.ok(!r.links.some((l) => l.id === 'google'), 'žádný neověřený formát');
});

test('cars: vyzvednutí po příletu se zaokrouhlí nahoru i přes půlnoc a konec roku, vrácení dolů; vrácení v jiné zemi', async () => {
  const { carTimeParts, carLinks } = await import('../server/lib/links.js');
  // přílet 13:10 + 45 min = 13:55: Kayak dřív dal 13h – rezervaci před přistáním
  assert.deepEqual([carTimeParts('2026-11-10T13:55', 60, true).hh, carTimeParts('2026-11-10T13:55', 30, true).hh, carTimeParts('2026-11-10T13:55', 30, true).mm], [14, 14, 0]);
  assert.deepEqual([carTimeParts('2026-11-10T13:00', 60, true).hh, carTimeParts('2026-11-10T13:20', 30, true).mm], [13, 30], 'celé hodiny a půlhodiny beze změny, jinak nahoru');
  assert.deepEqual([carTimeParts('2026-11-15T12:59', 60).hh, carTimeParts('2026-11-15T12:59', 30).mm], [12, 30], 'vrácení dolů');
  const nye = carTimeParts('2026-12-31T23:40', 60, true);
  assert.deepEqual([nye.d, nye.y, nye.m, nye.day, nye.hh, nye.mm], ['2027-01-01', 2027, 1, 1, 0, 0]);
  const links = carLinks({ pickup: 'LIS', dropoff: 'LIS', pickupName: 'Lisabon', from: '2026-12-31T23:40', to: '2027-01-03T08:10', age: 30 });
  assert.equal(links.find((l) => l.id === 'kayak').url, 'https://www.cz.kayak.com/cars/LIS/2027-01-01-0h/2027-01-03-8h?sort=price_a');
  const rc = new URL(links.find((l) => l.id === 'rentalcars').url).searchParams;
  assert.deepEqual(['puDay', 'puMonth', 'puYear', 'puHour', 'puMinute', 'doDay', 'doHour', 'doMinute'].map((k) => rc.get(k)), ['1', '1', '2027', '0', '0', '3', '8', '0']);
  // DiscoverCars je partner s provizí – popis neutrální, ne „často nejlevnější“ (zákon o ochraně spotřebitele)
  assert.equal(links.find((l) => l.id === 'discovercars').note, 'srovnání půjčoven – letiště a data zadej na webu');
  const d1 = ymdPlus(30);
  const q = searchCars({ pickup: 'MUC', dropoff: 'VIE', from: `${d1}T10:00`, to: `${ymdPlus(33)}T10:00` }).query;
  assert.deepEqual([q.pickupCc, q.dropoffCc], ['DE', 'AT']);
});

test('cars: vyzvednutí ve městě – srovnávače na nejbližším letišti (Florencie → FLR, ne letiště příletu PSA), pobočky ve městě na Google Mapách', () => {
  const [d1, d2] = [ymdPlus(40), ymdPlus(41)];
  // auto jen na 2 dny uprostřed pobytu v Lisabonu: letiště příletu LIS je ve městě (7 km)
  const lis = searchCars({ pickup: 'LIS', dropoff: 'LIS', from: `${d1}T09:00`, to: `${d2}T18:00`, puCity: 'Lisabon', puLat: '38.7223', puLon: '-9.1393', puCc: 'PT', doCity: 'Lisabon', doLat: '38.7223', doLon: '-9.1393' });
  assert.deepEqual([lis.query.pickupCity.name, lis.query.pickupCity.iata, lis.query.pickupCity.km, lis.query.dropoffCity.iata, lis.query.days], ['Lisabon', 'LIS', 7, 'LIS', 2]);
  assert.equal(lis.links.find((l) => l.id === 'kayak').url, `https://www.cz.kayak.com/cars/LIS/${d1}-9h/${d2}-18h?sort=price_a`);
  const maps = lis.links.filter((l) => /^mapy/.test(l.id));
  assert.equal(maps.length, 1, 'stejné město vyzvednutí i vrácení jen jednou');
  const mu = new URL(maps[0].url);
  assert.deepEqual([mu.origin + mu.pathname, mu.searchParams.get('api'), mu.searchParams.get('query')], ['https://www.google.com/maps/search/', '1', 'půjčovna aut Lisabon, Portugalsko']);
  // trasa Pisa → Florencie (vlak) → Siena (auto) → Pisa: vyzvednutí ve Florencii, vrácení na letišti PSA
  const fi = searchCars({ pickup: 'PSA', dropoff: 'PSA', from: `${d1}T09:00`, to: `${d2}T10:00`, puCity: 'Florencie', puLat: '43.7696', puLon: '11.2558' });
  assert.deepEqual([fi.query.pickupCity.iata, fi.query.pickupCity.km, fi.query.pickupCc, fi.query.dropoffCity], ['FLR', 6, 'IT', null]);
  assert.match(fi.query.pickupName, /^Florencie/);
  assert.equal(fi.links.find((l) => l.id === 'kayak').url, `https://www.cz.kayak.com/cars/FLR/PSA/${d1}-9h/${d2}-10h?sort=price_a`);
  const rc = new URL(fi.links.find((l) => l.id === 'rentalcars').url).searchParams;
  assert.deepEqual([rc.get('locationIata'), rc.get('dropLocationIata'), rc.get('ftsType')], ['FLR', 'PSA', 'A'], 'jen ověřený tvar (kód letiště)');
  assert.equal(fi.links.filter((l) => /^mapy/.test(l.id)).length, 1);
  // bez polohy (nebo s nesmyslnou) jako dřív – jen letiště
  const bad = searchCars({ pickup: 'LIS', from: `${d1}T09:00`, to: `${d2}T18:00`, puCity: 'Lisabon', puLat: 'x', puLon: '' }).query;
  assert.deepEqual([bad.pickupCity, bad.dropoffCity], [null, null]);
  assert.ok(!searchCars({ pickup: 'LIS', from: `${d1}T09:00`, to: `${d2}T18:00` }).links.some((l) => /^mapy/.test(l.id)));
  assert.equal(searchCars({ pickup: 'LIS', from: `${d1}T09:00`, to: `${d2}T18:00`, puCity: '<b>Lisabon</b>', puLat: '38.72', puLon: '-9.14' }).query.pickupCity.name, 'bLisabon/b');
});

test('affiliate: bez čísla projektu (trs) zůstávají odkazy přímé; s ním jen ověřené značky přes tp.media', async () => {
  const { config } = await import('../server/config.js');
  const { affiliate } = await import('../server/lib/links.js');
  const prev = { m: config.travelpayoutsMarker, t: config.travelpayoutsTrs, p: config.travelpayoutsPrograms };
  try {
    config.travelpayoutsMarker = '123456';
    config.travelpayoutsTrs = '';
    const q = normalizeStayQuery({ city: 'Milán', iata: 'BGY', checkin: ymdPlus(10), checkout: ymdPlus(12) });
    assert.match(stayLinks(q)[0].url, /^https:\/\/www\.booking\.com\//, 'marker bez trs → přímý odkaz (tp.media by hlásil chybu)');
    assert.ok(!stayLinks(q).some((l) => l.sponsored));

    config.travelpayoutsTrs = '987654';
    // Booking.com projekt ještě nemá schválený (výchozí TRAVELPAYOUTS_PROGRAMS = jen aviasales) → přímý odkaz, ne 403 z tp.media
    config.travelpayoutsPrograms = ['aviasales'];
    assert.match(stayLinks(q)[0].url, /^https:\/\/www\.booking\.com\//, 'neschválený program → přímý odkaz');
    assert.equal(affiliate('https://www.aviasales.com/search/PRG1001ROM1', 'aviasales').startsWith('https://tp.media/r?'), true);
    config.travelpayoutsPrograms = ['aviasales', 'booking', 'discovercars'];
    const links = stayLinks(q);
    const tp = new URL(links[0].url);
    assert.equal(tp.host, 'tp.media');
    assert.equal(tp.pathname, '/r');
    assert.deepEqual(['marker', 'trs', 'p', 'campaign_id'].map((k) => tp.searchParams.get(k)), ['123456', '987654', '2076', '84']);
    assert.match(tp.searchParams.get('u'), /^https:\/\/www\.booking\.com\/searchresults/);
    assert.equal(links[0].sponsored, true);
    const hw = links.find((l) => l.id === 'hostelworld');
    assert.match(hw.url, /^https:\/\/www\.hostelworld\.com\//, 'značka bez ověřených ID se neobaluje');
    assert.ok(!hw.sponsored);
    assert.equal(affiliate('https://www.kayak.com/cars/BGY', 'kayak'), 'https://www.kayak.com/cars/BGY');
  } finally {
    config.travelpayoutsMarker = prev.m;
    config.travelpayoutsTrs = prev.t;
    config.travelpayoutsPrograms = prev.p;
  }
});

test('stays: cíl bez letiště („Letenku už mám“ do Olomouce, přílet OSR) hledá v odkazech svoje město, ne Ostravu', async () => {
  const olo = { city: 'Olomouc', cc: 'CZ', iata: 'OSR', lat: 49.5955, lon: 17.2518, checkin: ymdPlus(20), checkout: ymdPlus(55), adults: 2 };
  assert.notEqual(normalizeStayQuery(olo).cityEn, 'Ostrava');
  const asked = [];
  const r = await searchStays(olo, { english: async (...a) => { asked.push(a[0]); return 'Olomouc'; } });
  assert.deepEqual(asked, ['Olomouc']);
  assert.match(r.links.find((l) => l.id === 'booking').url, /ss=Olomouc%2C/);
  // město letiště nebo metropole dál bere anglický název z letiště, bez dohledávání
  assert.equal(normalizeStayQuery({ ...olo, city: 'Řím', iata: 'FCO', lat: null, lon: null }).cityEn, 'Rome');
  assert.equal(normalizeStayQuery({ ...olo, city: 'Lisabon', iata: 'LIS', lat: null, lon: null }).cityEn, 'Lisbon');
  await searchStays({ ...olo, city: 'Ostrava', checkout: ymdPlus(56) }, { english: async (...a) => { asked.push(a[0]); return null; } });
  assert.deepEqual(asked, ['Olomouc']);
  // popisek bez závorky („Kréta“ u letiště „Kréta (Heraklion)“) je dál město letiště → Heraklion, ne „Kréta, Greece“
  assert.equal(normalizeStayQuery({ ...olo, city: 'Kréta', cc: 'GR', iata: 'HER', lat: 35.3397, lon: 25.1803 }).cityEn, 'Heraklion');
  // region bez polohy (Toskánsko, přílet FLR): anglický název dohledat nejde → město letiště, ne český region
  assert.equal(normalizeStayQuery({ ...olo, city: 'Toskánsko', cc: '', iata: 'FLR', lat: null, lon: null }).cityEn, 'Florence');
});

test('auto: kód metropole z uložené cesty (ROM) → její první letiště, ne „Neznámé letiště“', () => {
  const q = normalizeCarQuery({ pickup: 'ROM', from: `${ymdPlus(20)}T09:00`, to: `${ymdPlus(23)}T09:00` });
  assert.equal(q.pickup, 'FCO');
  assert.equal(q.dropoff, 'FCO');
  assert.equal(normalizeCarQuery({ pickup: 'VCE', dropoff: 'LON', from: `${ymdPlus(20)}T09:00`, to: `${ymdPlus(23)}T09:00` }).dropoff, 'LHR');
});

test('stays: pokoje po dvou, poloha letiště se nebere jako centrum, delší pobyt jen s odkazy', async () => {
  const base = { city: 'Vídeň', iata: 'VIE', checkin: ymdPlus(20), checkout: ymdPlus(23) };
  assert.equal(normalizeStayQuery({ ...base, adults: 6 }).rooms, 3);
  assert.equal(normalizeStayQuery({ ...base, adults: 2, rooms: 3 }).rooms, 2, 'víc pokojů než lidí nejde');
  const vie = normalizeStayQuery({ ...base, lat: 48.1103, lon: 16.5697 });
  assert.equal(vie.lat, null, 'souřadnice letiště Schwechat nejsou centrum Vídně');
  assert.equal(normalizeStayQuery({ ...base, lat: 48.2082, lon: 16.3738 }).lat, 48.2082);
  const { occupancies } = await import('../server/providers/stays/liteapi.js');
  assert.deepEqual(occupancies({ adults: 5, rooms: 2 }).map((o) => o.adults), [3, 2]);
  const long = await searchStays({ ...base, checkout: ymdPlus(60) });
  assert.equal(long.query.nights, 40);
  assert.equal(long.providers.length, 0);
  assert.ok(long.links.length > 0);
});

test('cars: nesmyslné nebo minulé datum → 400', () => {
  assert.throws(() => normalizeCarQuery({ pickup: 'BGY', from: '2026-13-45T09:00', to: '2026-14-50T09:00' }), /datum/);
  assert.throws(() => normalizeCarQuery({ pickup: 'BGY', from: '2020-01-10T09:00', to: '2020-01-12T09:00' }), /minulosti/);
});

test('planItinerary: hodně kostelů nevyčerpá čas – dny se doplní muzei', () => {
  const pts = [
    ...Array.from({ length: 20 }, (_, i) => P(`ch${i}`, 45.46 + i * 0.001, 9.19, 200 - i, 'church')),
    ...Array.from({ length: 20 }, (_, i) => P(`mu${i}`, 45.46 + i * 0.001, 9.191, 100 - i, 'museum')),
  ];
  const plan = planItinerary(pts, { center: C, start: '2026-11-10', end: '2026-11-11', arrivalTime: '09:00', departureTime: '21:00' });
  const all = plan.days.flatMap((d) => d.items);
  assert.ok(all.some((p) => p.category === 'museum'), 'muzea v plánu');
  for (const d of plan.days) {
    assert.ok(d.items.filter((p) => p.category === 'church').length <= 3);
    assert.ok(d.minutes >= d.cap * 0.6, `${d.date}: jen ${d.minutes} z ${d.cap} min`);
  }
});

test('planItinerary: jednodenní cesta respektuje odlet; krátký den nedostane dlouhou návštěvu', () => {
  const sameDay = planItinerary(POIS, { center: C, start: '2026-11-10', end: '2026-11-10', arrivalTime: '08:00', departureTime: '13:00' });
  assert.ok(sameDay.days[0].minutes <= 20, `${sameDay.days[0].minutes} min programu, i když se letí ve 13:00`);
  const evening = planItinerary(POIS, { center: C, start: '2026-11-10', end: '2026-11-12', arrivalTime: '18:00', departureTime: '13:00' });
  assert.ok(evening.days[0].minutes <= evening.days[0].cap * 1.1, `večer po příletu ${evening.days[0].minutes} min při kapacitě ${evening.days[0].cap}`);
  assert.ok(evening.days.at(-1).minutes <= evening.days.at(-1).cap * 1.1 + 1);
});

test('planItinerary: výlet mimo město nikdy v den odletu; připnutý výlet se naplánuje i u kratšího pobytu', () => {
  const trips = [P('como', 45.81, 9.08, 90, 'daytrip'), P('bergamo', 45.69, 9.67, 85, 'daytrip')];
  const six = planItinerary([...POIS.slice(0, 12), ...trips], { center: C, start: '2026-11-01', end: '2026-11-06', arrivalTime: '09:00', departureTime: '21:00' });
  assert.notEqual(six.days.at(-1).kind, 'daytrip');
  assert.notEqual(six.days[0].kind, 'daytrip');
  const pinned = planItinerary([...POIS.slice(0, 12), { ...trips[1], pinned: true }], { center: C, start: '2026-11-10', end: '2026-11-12', arrivalTime: '10:00', departureTime: '18:00' });
  assert.equal(pinned.days.filter((d) => d.kind === 'daytrip').length, 1);
  assert.equal(pinned.days.find((d) => d.kind === 'daytrip').date, '2026-11-11');
  const tooShort = planItinerary([...POIS.slice(0, 12), { ...trips[1], pinned: true }], { center: C, start: '2026-11-10', end: '2026-11-11', arrivalTime: '10:00', departureTime: '18:00' });
  assert.ok(tooShort.warnings.length > 0);
});

test('planItinerary: limit kostelů platí i s krátkým dnem příletu a odletu (Řím)', () => {
  const pool = Array.from({ length: 40 }, (_, i) => P(`r${i}`, 41.9 + (i % 8) * 0.002, 12.49 + Math.floor(i / 8) * 0.002, 200 - i, i % 2 ? 'church' : ['museum', 'square', 'monument', 'sight'][i % 4 === 0 ? 0 : 3]));
  for (const [arr, dep, pace, end] of [['18:00', '13:00', 'normal', '2026-11-13'], ['18:00', '13:00', 'intense', '2026-11-13'], ['16:00', '14:00', 'intense', '2026-11-12']]) {
    const plan = planItinerary(pool, { center: { lat: 41.9, lon: 12.49 }, start: '2026-11-10', end, arrivalTime: arr, departureTime: dep, pace });
    for (const d of plan.days) {
      const ch = d.items.filter((p) => p.category === 'church').length;
      assert.ok(ch <= 3, `${pace} ${arr}/${dep} ${d.date}: ${ch} kostelů`);
      assert.ok(d.items.filter((p) => p.category === 'square').length <= 2);
    }
  }
});

test('stayLinks: víc partnerů – co je předvyplněné (místo, termín, hosté) a co jen otevře místo', async () => {
  const q = normalizeStayQuery({ city: 'Kutná Hora', cityEn: 'Kutná Hora', lat: 49.948, lon: 15.268, checkin: ymdPlus(30), checkout: ymdPlus(33), adults: 3, rooms: 2 });
  assert.equal(q.cc, 'CZ', 'země podle polohy');
  const links = stayLinks(q);
  const by = Object.fromEntries(links.map((l) => [l.id, l]));
  assert.deepEqual(links.map((l) => l.id), ['booking', 'booking-best', 'airbnb', 'trip', 'hotelscom', 'kayak', 'google', 'hostelworld', 'agoda']);
  assert.deepEqual(links.filter((l) => l.prefill !== 'full').map((l) => [l.id, l.prefill]), [['hostelworld', 'city'], ['agoda', 'none']]);
  assert.ok(links.filter((l) => l.prefill !== 'full').every((l) => /zadej/.test(l.note)), 'bez termínu v odkazu: „zadej data“');
  const trip = new URL(by.trip.url);
  assert.equal(trip.origin + trip.pathname, 'https://www.trip.com/hotels/list');
  assert.deepEqual(['searchWord', 'checkin', 'checkout', 'adult', 'crn'].map((k) => trip.searchParams.get(k)), ['Kutná Hora, Czechia', q.checkin, q.checkout, '3', '2']);
  const hc = new URL(by.hotelscom.url);
  assert.equal(hc.origin + hc.pathname, 'https://www.hotels.com/Hotel-Search');
  assert.deepEqual(['destination', 'startDate', 'endDate', 'adults', 'rooms'].map((k) => hc.searchParams.get(k)), ['Kutná Hora, Czechia', q.checkin, q.checkout, '3', '2']);
  // Kayak: „Město-Země“ (samotné jméno pošle Lagos do Portugalska, „Město, Země“ s čárkou na úvodní stránku), česká
  // verze webu (cz.kayak.com – česky a v Kč, ověřeno 10/2026)
  assert.equal(by.kayak.url, `https://www.cz.kayak.com/hotels/Kutn%C3%A1-Hora-Czech-Republic/${q.checkin}/${q.checkout}/3adults`);
  const gh = new URL(by.google.url);
  assert.equal(gh.searchParams.get('q'), 'hotels Kutná Hora, Czechia');
  assert.equal(gh.searchParams.get('ts'), googleHotelsTs(q.checkin, q.checkout, 3));
  assert.equal(by.hostelworld.url, 'https://www.hostelworld.com/hostels/europe/czechia/kutna-hora/', 'stránka města (jiný název země Hostelworld přesměruje)');
  assert.equal(by.agoda.url, 'https://www.agoda.com/cs-cz/');
  assert.equal(by.trip.note, 'silný v Asii – potvrď Hledat', 'jen s názvem Trip.com nabídky ukáže až po potvrzení');
  assert.match(by.airbnb.url, /^https:\/\/www\.airbnb\.cz\/s\/Kutn%C3%A1%20Hora--Czechia\/homes\?checkin=/);
  // s ID místa u partnerů (dohledá server, partnerids.js): Trip.com, Agoda i Hostelworld rovnou s termínem a hosty
  const ids = stayLinks(q, { trip: 38742, agoda: 67491, hostelworld: 10508 });
  const withId = Object.fromEntries(ids.map((l) => [l.id, l]));
  assert.ok(ids.every((l) => l.prefill === 'full'), 'všechny odkazy předvyplněné');
  assert.ok(ids.every((l) => !/zadej|potvrď/.test(l.note)), ids.map((l) => l.note).join(' | '));
  assert.equal(withId.trip.url, `https://www.trip.com/hotels/list?cityId=38742&checkin=${q.checkin}&checkout=${q.checkout}&crn=2&adult=3&children=0&curr=EUR&locale=cs-CZ`);
  assert.equal(withId.agoda.url, `https://www.agoda.com/search?city=67491&checkIn=${q.checkin}&checkOut=${q.checkout}&los=3&rooms=2&adults=3&children=0&currency=CZK`);
  assert.equal(withId.hostelworld.url, `https://www.hostelworld.com/pwa/s?type=city&id=10508&from=${q.checkin}&to=${q.checkout}&guests=3&currency=CZK`);
  assert.deepEqual(ids.filter((l) => !['trip', 'agoda', 'hostelworld'].includes(l.id)), links.filter((l) => !['trip', 'agoda', 'hostelworld'].includes(l.id)), 'ostatní beze změny');
  // Hostelworld v místě hostely nemá (404 nebo „0 Hostels“) → stránka země, poctivá poznámka a až na konec seznamu;
  // neplatné ID → odkaz bez něj
  const none = stayLinks(q, { hostelworld: false });
  const country = none.at(-1);
  assert.deepEqual([country.id, country.url, country.prefill, country.note], ['hostelworld', 'https://www.hostelworld.com/hostels/europe/czechia/', 'none', 'v místě hostely nemá – zkus jinde v zemi']);
  assert.deepEqual(none.slice(0, -1), links.filter((l) => l.id !== 'hostelworld'), 'ostatní beze změny a ve stejném pořadí');
  assert.deepEqual(stayLinks(q, { trip: '38742', agoda: -1, hostelworld: true }).map((l) => l.url), links.map((l) => l.url));
  // Benin, Afrika; neznámá země → Hostelworld jen úvodní stránka
  const bj = stayLinks({ city: 'Porto Novo', cityEn: 'Porto-Novo', cc: 'BJ', checkin: '2026-11-10', checkout: '2026-11-13', adults: 2, rooms: 1 });
  assert.equal(bj.find((l) => l.id === 'hostelworld').url, 'https://www.hostelworld.com/hostels/africa/benin/porto-novo/');
  assert.equal(bj.find((l) => l.id === 'kayak').url, 'https://www.cz.kayak.com/hotels/Porto-Novo-Benin/2026-11-10/2026-11-13/2adults');
  const nowhere = stayLinks({ city: 'Nikde', cc: '', checkin: '2026-11-10', checkout: '2026-11-13', adults: 2, rooms: 1 }).find((l) => l.id === 'hostelworld');
  assert.deepEqual([nowhere.url, nowhere.prefill, nowhere.note], ['https://www.hostelworld.com/', 'none', 'hostely a levná lůžka – zadej místo a data']);
  // partnerský odkaz jen u značky, kterou má aplikace nastavenou (Booking.com) – ostatní vždy přímo
  const { config } = await import('../server/config.js');
  const prev = { m: config.travelpayoutsMarker, t: config.travelpayoutsTrs, p: config.travelpayoutsPrograms };
  try {
    Object.assign(config, { travelpayoutsMarker: '123456', travelpayoutsTrs: '987654', travelpayoutsPrograms: ['aviasales', 'booking', 'discovercars'] });
    const aff = stayLinks(q);
    assert.deepEqual(aff.filter((l) => l.sponsored).map((l) => l.id), ['booking', 'booking-best']);
    assert.ok(aff.filter((l) => !l.id.startsWith('booking')).every((l) => !l.url.includes('tp.media')));
  } finally {
    Object.assign(config, { travelpayoutsMarker: prev.m, travelpayoutsTrs: prev.t, travelpayoutsPrograms: prev.p });
  }
});

test('googleHotelsTs: termín a hosté pro Google Hotels (formát ověřený v Chromu 10/2026)', () => {
  assert.equal(googleHotelsTs('2026-11-22', '2026-11-23', 1), 'CAESBgoCCAMQABogCgIaABIaEhIKBwjqDxALGBYSBwjqDxALGBcYATICEAAqCQoFOgNDWksaAA');
  assert.match(googleHotelsTs('2026-12-27', '2027-01-10', 4), /^[\w-]+$/, 'přes konec roku, 4 hosté – base64url bez výplně');
  assert.equal(googleHotelsTs('2026-11-22', '2026-11-22', 2), null, 'žádná noc');
  assert.equal(googleHotelsTs('2026-01-01', '2026-06-01', 2), null, 'nad 127 nocí jednobajtová délka nestačí');
  assert.equal(googleHotelsTs('2026-11-22', '2026-11-23', 0), null);
});

test('normalizeStayQuery: příjezd víc než rok a půl dopředu odmítne (9999-12-01 neprojde)', () => {
  const base = { lat: 50.08, lon: 14.43, city: 'Praha', adults: 2 };
  assert.throws(() => normalizeStayQuery({ ...base, checkin: '9999-12-01', checkout: '9999-12-03' }), /moc daleko/);
  assert.throws(() => normalizeStayQuery({ ...base, checkin: ymdPlus(600), checkout: ymdPlus(602) }), /moc daleko/);
  assert.equal(normalizeStayQuery({ ...base, checkin: ymdPlus(300), checkout: ymdPlus(303) }).nights, 3);
});
