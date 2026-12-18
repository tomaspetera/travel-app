import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { ONE_WAY, ROUND_TRIP, CHEAPEST_PER_DAY } from './fixtures/ryanair.js';
import { stubFetch, ymdPlus } from './helpers.js';
import { ryanair, parseOneWay, parseRoundTrip, parseCheapestPerDay, parseSchedule, bookingUrl as frUrl, warmSession } from '../server/providers/ryanair.js';
import { wizzair, parseNetwork, parseTimetable, scrapeVersion, bookingUrl as w6Url } from '../server/providers/wizzair.js';
import { travelpayouts, parsePricesForDates, cachedDuration, bookingUrl as tpUrl } from '../server/providers/travelpayouts.js';
import { setRates, FALLBACK_EUR } from '../server/lib/fx.js';
import { flightMinutes } from '../server/lib/dates.js';

setRates({ base: 'EUR', rates: { ...FALLBACK_EUR, CZK: 25, MAD: 10 }, source: 'test', date: null });

test('Ryanair: oneWayFares → jednosměrné cesty v Kč, vyprodané se zahodí', () => {
  const trips = parseOneWay(ONE_WAY, 2);
  assert.equal(trips.length, 2);
  const [bgy, rak] = trips;
  assert.equal(bgy.out.from, 'VIE');
  assert.equal(bgy.out.to, 'BGY');
  assert.equal(bgy.out.flightNo, 'FR 1234');
  assert.equal(bgy.out.czk, Math.round(14.99 * 25));
  assert.equal(bgy.out.prevCzk, Math.round(24.99 * 25));
  assert.equal(bgy.out.hasTime, true);
  assert.equal(bgy.flightCzk, bgy.out.czk);
  // Itálie a Rakousko mají stejné časové pásmo → 1 h 25 min
  assert.equal(bgy.out.durationMin, 85);
  assert.match(bgy.out.bookUrl, /originIata=VIE&destinationIata=BGY/);
  assert.match(bgy.out.bookUrl, /adults=2/);
  // Cena v marockých dirhamech se přepočte přes kurz
  assert.equal(rak.out.currency, 'MAD');
  assert.equal(rak.out.czk, Math.round((399 / 10) * 25));
  // 10:15 Vídeň → 13:40 Marrákeš místního času. Posun Maroka se v datech časových pásem mění
  // (ramadán, nová pravidla v aktualizacích tzdata), proto se očekávání počítá z dat tohoto Node:
  // 3 h 25 min + rozdíl posunů Vídně a Casablanky.
  const off = (tz, utc) => {
    const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date(utc)).find((x) => x.type === 'timeZoneName').value;
    const m = name.match(/GMT(?:([+-])(\d{2}):(\d{2}))?/);
    return m[1] ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
  };
  assert.equal(rak.out.durationMin, 205 + off('Europe/Vienna', '2026-11-12T09:15:00Z') - off('Africa/Casablanca', '2026-11-12T12:40:00Z'));
});

test('Délka letu počítá s časovými pásmy (Vídeň UTC+1 → Lisabon UTC+0)', () => {
  assert.equal(flightMinutes('2026-11-12T10:15:00', 'Europe/Vienna', '2026-11-12T12:50:00', 'Europe/Lisbon'), 215);
  assert.equal(flightMinutes('2026-07-12T10:15:00', 'Europe/Prague', '2026-07-12T16:05:00', 'Asia/Dubai'), 230); // CEST UTC+2 → Dubaj UTC+4
  assert.equal(flightMinutes('2026-07-12T10:15:00', 'Europe/Prague', null, 'Asia/Dubai'), null);
});

test('Ryanair: roundTripFares → cesta tam i zpět s rezervačním odkazem', () => {
  const [t] = parseRoundTrip(ROUND_TRIP, 1);
  assert.equal(t.out.to, 'BGY');
  assert.equal(t.back.to, 'VIE');
  assert.equal(t.nights, 4);
  assert.equal(t.flightCzk, Math.round(14.99 * 25) + Math.round(19.99 * 25));
  assert.match(t.bookUrl, /dateOut=2026-11-10&dateIn=2026-11-14/);
  assert.match(t.bookUrl, /isReturn=true/);
});

test('Ryanair: neúplná položka (bez letiště či data) se přeskočí, ostatní lety zůstanou', () => {
  const ok = ONE_WAY.fares.find((x) => x.outbound.price?.value > 0).outbound;
  const json = { fares: [
    { outbound: { ...ok, departureAirport: undefined } },
    { outbound: { ...ok, arrivalAirport: {} } },
    { outbound: { ...ok, departureDate: null } },
    { outbound: { ...ok, departureDate: 1793000000000 } },
    null,
    { outbound: ok },
  ] };
  assert.equal(parseOneWay(json, 1).length, 1);
  assert.equal(parseRoundTrip({ fares: [{ outbound: ok, inbound: { ...ok, arrivalAirport: undefined } }] }, 1).length, 0);
  assert.equal(parseRoundTrip({ fares: [null, { outbound: ok, inbound: ok }] }, 1).length, 1);
  // prázdná položka v kalendáři cen po dnech také nesmí shodit ostatní dny
  const days = { outbound: { fares: [null, ...CHEAPEST_PER_DAY.outbound.fares] } };
  assert.deepEqual(parseCheapestPerDay(days, 'VIE', 'BGY').map((l) => l.date), ['2026-11-01', '2026-11-03']);
});

test('Ryanair: cheapestPerDay vynechá nedostupné a vyprodané dny', () => {
  const legs = parseCheapestPerDay(CHEAPEST_PER_DAY, 'VIE', 'BGY');
  assert.deepEqual(legs.map((l) => l.date), ['2026-11-01', '2026-11-03']);
  assert.equal(legs[1].czk, Math.round(9.99 * 25));
});

test('Ryanair: rezervační URL', () => {
  const u = new URL(frUrl({ from: 'VIE', to: 'BGY', dateOut: '2026-11-10', adults: 3 }));
  assert.equal(u.hostname, 'www.ryanair.com');
  assert.equal(u.searchParams.get('isReturn'), 'false');
  assert.equal(u.searchParams.get('adults'), '3');
});

test('Ryanair explore: správné parametry dotazu a rozdělení dlouhého intervalu', async () => {
  const from = ymdPlus(5);
  const to = ymdPlus(100);
  // Jako skutečné API: kód země bere jen malými písmeny („it“), na „IT“ vrátí prázdný seznam.
  const stub = stubFetch((url) => {
    const cc = new URL(url).searchParams.get('arrivalCountryCode');
    return { body: cc && cc !== cc.toLowerCase() ? { fares: [] } : ONE_WAY };
  });
  try {
    const trips = await ryanair.explore({ origin: 'VIE', dateFrom: from, dateTo: to, country: 'IT', adults: 1 });
    const fares = stub.calls.filter((c) => c.url.includes('/farfnd/'));
    assert.ok(fares.length >= 2, 'interval > 62 dní se dělí na víc dotazů');
    const u = new URL(fares[0].url);
    assert.equal(u.pathname, '/farfnd/v4/oneWayFares');
    assert.equal(u.searchParams.get('departureAirportIataCode'), 'VIE');
    assert.equal(u.searchParams.get('outboundDepartureDateFrom'), from);
    assert.equal(u.searchParams.get('arrivalCountryCode'), 'it', 'kód země malými písmeny');
    assert.equal(u.searchParams.get('currency'), 'EUR');
    assert.ok(trips.length >= 2, 'do Itálie se něco najde');
  } finally {
    stub.restore();
  }
});

test('Ryanair explore zpáteční: posílá okno návratu a délku pobytu', async () => {
  const from = ymdPlus(5);
  const to = ymdPlus(20);
  const stub = stubFetch(() => ({ body: ROUND_TRIP }));
  try {
    await ryanair.explore({ origin: 'BTS', dateFrom: from, dateTo: to, ret: { nightsMin: 2, nightsMax: 5 } });
    const u = new URL(stub.calls.find((c) => c.url.includes('/farfnd/')).url);
    assert.equal(u.pathname, '/farfnd/v4/roundTripFares');
    assert.equal(u.searchParams.get('durationFrom'), '2');
    assert.equal(u.searchParams.get('durationTo'), '5');
    assert.equal(u.searchParams.get('inboundDepartureDateFrom'), from);
  } finally {
    stub.restore();
  }
});

test('Ryanair: při chybě services-api zkusí záložní doménu www.ryanair.com', async () => {
  const stub = stubFetch((url) => (url.includes('services-api') ? { status: 503, body: 'down' } : { body: ONE_WAY }));
  try {
    const trips = await ryanair.explore({ origin: 'PRG', dateFrom: ymdPlus(3), dateTo: ymdPlus(10) });
    assert.ok(stub.calls.some((c) => c.url.startsWith('https://www.ryanair.com/api/farfnd/v4/oneWayFares')));
    assert.equal(trips.length, 2);
  } finally {
    stub.restore();
  }
});

test('Ryanair: „studený“ 403 → obnoví cookies z ryanair.com a dotaz zopakuje s nimi', async () => {
  let warmed = 0;
  const stub = stubFetch((url, init) => {
    if (url === 'https://www.ryanair.com/ie/en') {
      warmed++;
      return { body: '<html></html>', headers: { 'content-type': 'text/html', 'set-cookie': `rid=session${warmed}; path=/` } };
    }
    if (url.includes('/farfnd/')) {
      return init.headers.Cookie === 'rid=session2' ? { body: ONE_WAY } : { status: 403, body: 'Forbidden' };
    }
    return { status: 404, body: '{}' };
  });
  try {
    await warmSession(true);
    assert.equal(warmed, 1);
    const trips = await ryanair.explore({ origin: 'KTW', dateFrom: ymdPlus(4), dateTo: ymdPlus(9) });
    assert.equal(warmed, 2, 'po 403 se session obnoví právě jednou');
    assert.equal(trips.length, 2);
    const fares = stub.calls.filter((c) => c.url.includes('/farfnd/'));
    assert.equal(fares.at(-1).init.headers.Cookie, 'rid=session2');
  } finally {
    stub.restore();
  }
});

test('Ryanair: trvalý 403 skončí chybou, ne nekonečným opakováním', async () => {
  const stub = stubFetch((url) => (url.includes('/farfnd/') ? { status: 403, body: 'Forbidden' } : { body: '<html></html>', headers: { 'content-type': 'text/html' } }));
  try {
    await assert.rejects(ryanair.explore({ origin: 'GDN', dateFrom: ymdPlus(4), dateTo: ymdPlus(9) }), /HTTP 403/);
    assert.equal(stub.calls.filter((c) => c.url.includes('/farfnd/')).length, 4, '2 domény × 2 pokusy');
  } finally {
    stub.restore();
  }
});

test('Wizz Air: verze API ze stránky a síť tras', () => {
  assert.equal(scrapeVersion('...apiUrl:"https://be.wizzair.com/29.14.0/Api"...'), '29.14.0');
  assert.equal(scrapeVersion('nic'), null);
  const net = parseNetwork({
    cities: [
      { iata: 'VIE', countryCode: 'AT', currencyCode: 'EUR', connections: [{ iata: 'BCN', isDirectFlight: true }, { iata: 'TLV', isDirectFlight: false, isConnected: true }, { iata: 'LTN' }] },
      { iata: 'XXX', isFakeStation: true, connections: [] },
    ],
  });
  assert.deepEqual([...net.get('VIE').connections], ['BCN', 'LTN']);
  assert.ok(!net.has('XXX'));
});

test('Wizz Air: timetable – obě podoby departureDates, vyprodané/neceněné dny pryč', () => {
  const legs = parseTimetable([
    { departureStation: 'VIE', arrivalStation: 'BCN', departureDate: '2026-11-03T00:00:00', price: { amount: 19.99, currencyCode: 'EUR' }, priceType: 'price', departureDates: [{ date: '2026-11-03T06:10:00' }, { date: '2026-11-03T18:40:00', isCheapestOfTheDay: true }] },
    { departureStation: 'VIE', arrivalStation: 'BCN', departureDate: '2026-11-04T00:00:00', price: { amount: 29.99, currencyCode: 'EUR' }, priceType: 'price', departureDates: ['2026-11-04T07:00:00'] },
    { departureStation: 'VIE', arrivalStation: 'BCN', departureDate: '2026-11-05T00:00:00', price: { amount: 0, currencyCode: 'EUR' }, priceType: 'checkPrice' },
    { departureStation: 'VIE', arrivalStation: 'BCN', departureDate: '2026-11-06T00:00:00', price: { amount: 49, currencyCode: 'EUR' }, priceType: 'soldOut' },
  ], 2);
  assert.equal(legs.length, 2);
  assert.equal(legs[0].dep, '2026-11-03T18:40:00');
  assert.equal(legs[1].dep, '2026-11-04T07:00:00');
  // další odlety téhož dne (bez ceny) – jen ty, které nejsou samotným letem
  assert.deepEqual(legs[0].otherDeps, ['06:10']);
  assert.equal(legs[1].otherDeps, undefined);
  assert.equal(legs[0].carrierName, 'Wizz Air');
  // bez času příletu: přílet i délka letu jen odhadem (estMin – pro filtr délky cesty, durationMin zůstává prázdná)
  assert.equal(legs[0].arrEst, true);
  assert.equal(legs[0].durationMin, null);
  assert.ok(legs[0].estMin > 120 && legs[0].estMin < 180, `VIE→BCN ~2 h 20 min, ne ${legs[0].estMin}`);
  assert.equal(legs[0].layovers, undefined);
  assert.equal(legs[0].bookUrl, 'https://www.wizzair.com/cs-cz/booking/select-flight/VIE/BCN/2026-11-03/null/2/0/0/null');
  assert.equal(w6Url({ from: 'BUD', to: 'LTN', dateOut: '2026-11-03', dateIn: '2026-11-07' }), 'https://www.wizzair.com/cs-cz/booking/select-flight/BUD/LTN/2026-11-03/2026-11-07/1/0/0/null');
});

test('Wizz Air: session, verze a POST timetableV2 s tokenem', async () => {
  const from = ymdPlus(5);
  const to = ymdPlus(40);
  const stub = stubFetch((url, init) => {
    if (url.startsWith('https://www.wizzair.com/')) return { body: '<script>apiUrl:"https://be.wizzair.com/30.1.0/Api"</script>', headers: { 'content-type': 'text/html' } };
    if (url.endsWith('/userSession/new')) return { body: '{}', headers: { 'set-cookie': 'RequestVerificationToken=abc123; path=/' } };
    if (url.includes('/search/timetableV2')) {
      const body = JSON.parse(init.body);
      const f = body.flightList[0];
      return { body: { outboundFlights: [{ departureStation: f.departureStation, arrivalStation: f.arrivalStation, departureDate: `${f.from}T00:00:00`, price: { amount: 9.99, currencyCode: 'EUR' }, priceType: 'price', departureDates: [`${f.from}T09:00:00`] }] } };
    }
    return { status: 404, body: '{}' };
  });
  try {
    const legs = await wizzair.daily({ from: 'VIE', to: 'BCN', dateFrom: from, dateTo: to });
    const posts = stub.calls.filter((c) => c.url.includes('timetableV2'));
    assert.equal(posts.length, 2, '36 dní = 2 okna po max. 30 dnech');
    assert.ok(posts[0].url.startsWith('https://be.wizzair.com/30.1.0/Api/search/timetableV2'));
    assert.equal(posts[0].init.headers['X-RequestVerificationToken'], 'abc123');
    const body = JSON.parse(posts[0].init.body);
    assert.equal(body.flightList[0].from, from);
    assert.equal(body.priceType, 'regular');
    assert.equal(legs.length, 2);
  } finally {
    stub.restore();
  }
});

test('Wizz Air: dny kolem přesného data (near) v témž dotazu, ne dotaz navíc', async () => {
  const day = ymdPlus(60);
  const stub = stubFetch((url, init) => {
    if (url.startsWith('https://www.wizzair.com/')) return { body: '<script>apiUrl:"https://be.wizzair.com/30.1.0/Api"</script>', headers: { 'content-type': 'text/html' } };
    if (url.endsWith('/userSession/new')) return { body: '{}' };
    if (url.includes('/search/timetableV2')) {
      const f = JSON.parse(init.body).flightList[0];
      const days = [];
      for (let d = f.from; d <= f.to; d = new Date(Date.parse(`${d}T12:00:00Z`) + 864e5).toISOString().slice(0, 10)) days.push(d);
      return { body: { outboundFlights: days.map((d) => ({ departureStation: 'VIE', arrivalStation: 'CRL', departureDate: `${d}T00:00:00`, price: { amount: 19.99, currencyCode: 'EUR' }, priceType: 'price', departureDates: [`${d}T08:00:00`, `${d}T20:00:00`] })) } };
    }
    return { status: 404, body: '{}' };
  });
  try {
    const near = { from: ymdPlus(57), to: ymdPlus(63) };
    const legs = await wizzair.daily({ from: 'VIE', to: 'CRL', dateFrom: day, dateTo: day, near });
    const posts = stub.calls.filter((c) => c.url.includes('timetableV2'));
    assert.equal(posts.length, 1, '±3 dny jedním dotazem');
    assert.deepEqual([JSON.parse(posts[0].init.body).flightList[0].from, JSON.parse(posts[0].init.body).flightList[0].to], [near.from, near.to]);
    assert.equal(legs.length, 7);
    assert.deepEqual(legs.find((l) => l.date === day).otherDeps, ['20:00']);
  } finally {
    stub.restore();
  }
});

test('Ryanair daily: dny kolem přesného data i přes přelom měsíce (sousední měsíc jedním dotazem navíc)', async () => {
  const dayFare = (d, value) => ({ day: d, departureDate: `${d}T07:00:00`, arrivalDate: `${d}T09:00:00`, price: { value, currencyCode: 'EUR' }, soldOut: false, unavailable: false });
  // poslední den v měsíci: sousední dny zčásti v dalším měsíci
  const base = new Date(Date.parse(`${ymdPlus(70)}T12:00:00Z`));
  const last = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  const prev = new Date(Date.parse(`${last}T12:00:00Z`) - 2 * 864e5).toISOString().slice(0, 10);
  const next1 = new Date(Date.parse(`${last}T12:00:00Z`) + 864e5).toISOString().slice(0, 10); // 1. den dalšího měsíce
  const stub = stubFetch((url) => {
    if (url.includes('cheapestPerDay')) {
      const m = new URL(url).searchParams.get('outboundMonthOfDate').slice(0, 7);
      return { body: { outbound: { fares: [dayFare(last, 30), dayFare(prev, 20), dayFare(next1, 15)].filter((f) => f.day.startsWith(m)) } } };
    }
    return { body: '<html></html>', headers: { 'content-type': 'text/html' } };
  });
  try {
    const next = new Date(Date.parse(`${last}T12:00:00Z`) + 3 * 864e5).toISOString().slice(0, 10);
    const legs = await ryanair.daily({ from: 'BTS', to: 'STN', dateFrom: last, dateTo: last, near: { from: prev, to: next } });
    assert.equal(stub.calls.filter((c) => c.url.includes('cheapestPerDay')).length, 2, 'měsíc přesného data + sousední');
    assert.deepEqual(legs.map((l) => l.date).sort(), [prev, last, next1], 'i 1. den dalšího měsíce');
    const n = stub.calls.length;
    const plain = await ryanair.daily({ from: 'BTS', to: 'STN', dateFrom: last, dateTo: last });
    assert.deepEqual(plain.map((l) => l.date), [last], 'bez near jen zadané dny');
    assert.equal(stub.calls.length, n, 'měsíc už v mezipaměti – žádný dotaz');
  } finally {
    stub.restore();
  }
});

test('Ryanair daily: chyba sousedního měsíce (jen „Nejbližší dny“) neshodí ceny hledaného dne', async () => {
  const base = new Date(Date.parse(`${ymdPlus(100)}T12:00:00Z`));
  const last = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  const next = new Date(Date.parse(`${last}T12:00:00Z`) + 3 * 864e5).toISOString().slice(0, 10);
  const stub = stubFetch((url) => {
    if (!url.includes('cheapestPerDay')) return { body: '<html></html>', headers: { 'content-type': 'text/html' } };
    const m = new URL(url).searchParams.get('outboundMonthOfDate').slice(0, 7);
    if (m !== last.slice(0, 7)) return { status: 500, body: { message: 'boom' } };
    return { body: { outbound: { fares: [{ day: last, departureDate: `${last}T07:00:00`, arrivalDate: `${last}T09:00:00`, price: { value: 25, currencyCode: 'EUR' }, soldOut: false, unavailable: false }] } } };
  });
  try {
    const legs = await ryanair.daily({ from: 'BTS', to: 'BGY', dateFrom: last, dateTo: last, near: { from: last, to: next } });
    assert.deepEqual(legs.map((l) => l.date), [last]);
  } finally {
    stub.restore();
  }
});

test('Ryanair: letový řád trasy (timtbl) → další odlety dne, jeden dotaz na trasu a měsíc', async () => {
  assert.deepEqual(parseSchedule({ month: 11, days: [{ day: 3, flights: [{ departureTime: '17:25' }, { departureTime: '06:10' }, { departureTime: '06:10' }] }, { day: 4, flights: [{ departureTime: '09:00' }] }] }, '2026-11', ['2026-11-03']),
    { '2026-11-03': ['06:10', '17:25'] });
  const d1 = ymdPlus(40);
  const d2 = ymdPlus(41);
  const stub = stubFetch((url) => {
    if (url.includes('/timtbl/')) {
      return { body: { month: Number(d1.slice(5, 7)), days: [{ day: Number(d1.slice(8)), flights: [{ carrierCode: 'FR', number: '1', departureTime: '06:10' }, { carrierCode: 'RK', number: '2', departureTime: '19:40' }] }] } };
    }
    return { body: '<html></html>', headers: { 'content-type': 'text/html' } };
  });
  try {
    const t = await ryanair.departures('PRG', 'STN', [d1]);
    const calls = stub.calls.filter((c) => c.url.includes('/timtbl/'));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, `https://www.ryanair.com/api/timtbl/3/schedules/PRG/STN/years/${d1.slice(0, 4)}/months/${Number(d1.slice(5, 7))}`);
    assert.deepEqual(t[d1], ['06:10', '19:40']);
    if (d2.slice(0, 7) === d1.slice(0, 7)) {
      await ryanair.departures('PRG', 'STN', [d2]);
      assert.equal(stub.calls.filter((c) => c.url.includes('/timtbl/')).length, 1, 'měsíc trasy z mezipaměti');
    }
  } finally {
    stub.restore();
  }
});

test('Travelpayouts: přesné datum → departure_at/return_at po dnech, rozsah → po měsících', async () => {
  const { config } = await import('../server/config.js');
  const token = config.travelpayoutsToken;
  config.travelpayoutsToken = 'tok';
  const out = ymdPlus(33);
  const back = ymdPlus(38);
  const stub = stubFetch(() => ({ body: { success: true, data: [
    { origin: 'PRG', destination: 'BCN', origin_airport: 'PRG', destination_airport: 'BCN', price: 3100, airline: 'VY', flight_number: '1', departure_at: `${out}T10:40:00+02:00`, return_at: `${back}T07:30:00+02:00`, transfers: 0, return_transfers: 0, link: '/x' },
  ] } }));
  try {
    const trips = await travelpayouts.explore({ origin: 'PRG', destination: 'BCN', dateFrom: out, dateTo: out, ret: { nightsMin: 5, nightsMax: 5, backFrom: back, backTo: back } });
    let u = new URL(stub.calls[0].url);
    assert.equal(u.searchParams.get('departure_at'), out);
    assert.equal(u.searchParams.get('return_at'), back);
    assert.equal(trips.length, 1);
    await travelpayouts.daily({ from: 'PRG', to: 'BCN', dateFrom: out, dateTo: out });
    u = new URL(stub.calls.at(-1).url);
    assert.equal(u.searchParams.get('departure_at'), out);
    assert.equal(u.searchParams.get('return_at'), null);
    await travelpayouts.explore({ origin: 'PRG', destination: 'BCN', dateFrom: ymdPlus(50), dateTo: ymdPlus(60) });
    assert.match(new URL(stub.calls.at(-1).url).searchParams.get('departure_at'), /^\d{4}-\d{2}$/, 'rozsah dat = měsíc');
  } finally {
    stub.restore();
    config.travelpayoutsToken = token;
  }
});

test('Travelpayouts: jednosměrné i zpáteční letenky (zpáteční = jedna společná cena)', () => {
  const trips = parsePricesForDates({
    success: true,
    currency: 'czk',
    data: [
      { origin: 'PRG', destination: 'BKK', origin_airport: 'PRG', destination_airport: 'BKK', price: 14990, airline: 'QR', flight_number: '290', departure_at: '2026-11-03T15:25:00+01:00', return_at: '2026-11-17T08:10:00+07:00', transfers: 1, return_transfers: 1, duration: 1500, duration_to: 760, duration_back: 740, link: '/search/PRG0311BKK17111?t=QR' },
      { origin: 'PRG', destination: 'LON', origin_airport: 'PRG', destination_airport: 'STN', price: 899, airline: 'FR', flight_number: '3005', departure_at: '2026-11-05T06:00:00+01:00', transfers: 0, duration: 115, link: '/search/PRG0511LON1?t=FR' },
    ],
  });
  assert.equal(trips.length, 2);
  const [bkk, stn] = trips;
  assert.equal(bkk.combined, true);
  assert.equal(bkk.flightCzk, 14990);
  assert.equal(bkk.out.czk, null);
  assert.equal(bkk.back.from, 'BKK');
  assert.equal(bkk.back.dep, '2026-11-17T08:10:00');
  assert.equal(bkk.out.stops, 1);
  assert.equal(bkk.out.carrierName, 'Qatar Airways');
  assert.equal(bkk.out.live, false);
  assert.equal(bkk.bookUrl, 'https://www.aviasales.com/search/PRG0311BKK17111?t=QR&currency=eur');
  assert.equal(stn.out.to, 'STN');
  assert.equal(stn.flightCzk, 899);
  assert.equal(stn.out.durationMin, 115);
  assert.equal(tpUrl(null, { from: 'VIE', to: 'BCN', dateOut: '2026-11-03', dateIn: '2026-11-10', adults: 2 }), 'https://www.aviasales.com/search/VIE0311BCN10112?currency=eur', 'v eurech – korunovou verzi Aviasales nemá, bez měny dolary');
  // odkaz z API má vždy 1 cestujícího – počet z hledání
  assert.equal(tpUrl('/search/PRG0511LON1?t=W6', { adults: 3 }), 'https://www.aviasales.com/search/PRG0511LON3?t=W6&currency=eur');
  assert.equal(tpUrl('search/PRG0311BKK17111?t=QR', { adults: 2 }), 'https://www.aviasales.com/search/PRG0311BKK17112?t=QR&currency=eur');
  assert.equal(tpUrl('/search/PRG0311BKK17111?t=QR'), 'https://www.aviasales.com/search/PRG0311BKK17111?t=QR&currency=eur');
});

test('Travelpayouts: let s přestupem s nemožnou délkou → přílet a délka neznámé (ne vymyšlené), přímý let beze změny', () => {
  // QA 6: U2 PRG→BCN 20:30 → 23:35 „3 h 05, 1× přestup“ (přímý let trvá 2 h 30), FR LIS→PRG 4 h 15 s přestupem
  const trips = parsePricesForDates({ success: true, data: [
    { origin: 'PRG', destination: 'BCN', origin_airport: 'PRG', destination_airport: 'BCN', price: 1173, airline: 'U2', flight_number: '5', departure_at: '2026-10-30T20:30:00+01:00', transfers: 1, duration_to: 185, link: '/a' },
    { origin: 'LIS', destination: 'PRG', origin_airport: 'LIS', destination_airport: 'PRG', price: 2851, airline: 'FR', flight_number: '7', departure_at: '2026-11-04T06:00:00+00:00', transfers: 1, duration_to: 255, link: '/b' },
    { origin: 'PRG', destination: 'BCN', origin_airport: 'PRG', destination_airport: 'BCN', price: 1990, airline: 'VY', flight_number: '9', departure_at: '2026-10-30T10:40:00+01:00', transfers: 0, duration_to: 150, link: '/c' },
    { origin: 'PRG', destination: 'BCN', origin_airport: 'PRG', destination_airport: 'BCN', price: 2500, airline: 'LX', flight_number: '1', departure_at: '2026-10-30T07:00:00+01:00', transfers: 1, duration_to: 300, link: '/d' },
    { origin: 'PRG', destination: 'BCN', origin_airport: 'PRG', destination_airport: 'BCN', price: 3100, airline: 'VY', flight_number: '1', departure_at: '2026-10-30T10:40:00+01:00', return_at: '2026-11-04T07:30:00+01:00', transfers: 0, return_transfers: 1, duration_to: 150, duration_back: 170, link: '/e' },
  ] });
  const [u2, fr, vy, lx, rt] = trips;
  for (const l of [u2.out, fr.out, rt.back]) {
    assert.deepEqual([l.stops, l.durationMin, l.arr, l.arrEst, l.arrUnknown, l.estMin], [1, null, null, false, true, undefined], `${l.from}→${l.to}`);
    assert.equal(l.hasTime, true, 'čas odletu zůstává');
  }
  assert.deepEqual([vy.out.durationMin, vy.out.arr, vy.out.arrUnknown], [150, '2026-10-30T13:10:00', undefined], 'přímý let: délka i přílet ze zdroje');
  assert.deepEqual([lx.out.durationMin, lx.out.arr], [300, '2026-10-30T12:00:00'], 'věrohodná délka s přestupem (5 h) zůstává');
  assert.deepEqual([rt.out.durationMin, rt.out.arrUnknown], [150, undefined]);
  // hranice: přímý let (odhad ze vzdálenosti) +10 % a 80 min na každý přestup
  assert.equal(cachedDuration('PRG', 'BCN', 185, 1), null);
  assert.equal(cachedDuration('PRG', 'BCN', 245, 1), 245);
  assert.equal(cachedDuration('PRG', 'BKK', 760, 1), null, 'Praha–Bangkok s přestupem za 12 h 40 – jen čas ve vzduchu');
  assert.equal(cachedDuration('PRG', 'BKK', 910, 1), 910);
  assert.equal(cachedDuration('PRG', 'BCN', 150, 0), 150, 'přímý let se nekontroluje');
  assert.equal(cachedDuration('XXX', 'BCN', 400, 1), null, 'neznámé letiště → neověřitelné');
  assert.equal(cachedDuration('PRG', 'BCN', 0, 1), null);
});

after(() => setRates({ base: 'EUR', rates: FALLBACK_EUR, source: 'approx', date: null }));

// Paměť tras Wizz Air: stejné dny podruhé bez dotazu, jen z paměti se stářím, vyprodaný den nezůstane se starou cenou
function wizzStub(seen) {
  return stubFetch((url, init) => {
    if (url.startsWith('https://www.wizzair.com/')) return { body: '<script>apiUrl:"https://be.wizzair.com/30.1.0/Api"</script>', headers: { 'content-type': 'text/html' } };
    if (url.endsWith('/userSession/new')) return { body: '{}' };
    if (url.includes('/search/timetableV2')) {
      const f = JSON.parse(init.body).flightList[0];
      const days = [];
      for (let d = f.from; d <= f.to; d = new Date(Date.parse(`${d}T12:00:00Z`) + 864e5).toISOString().slice(0, 10)) if (!seen.soldOut || !seen.soldOut.has(d)) days.push(d);
      return { body: { outboundFlights: days.map((d) => ({ departureStation: f.departureStation, arrivalStation: f.arrivalStation, departureDate: `${d}T00:00:00`, price: { amount: seen.price || 19.99, currencyCode: 'EUR' }, priceType: 'price', departureDates: [`${d}T08:00:00`] })) } };
    }
    return { status: 404, body: '{}' };
  });
}

test('Wizz Air: paměť tras – stejné dny bez dotazu, překryv jen chybějící dny, memoryOnly se stářím, vyprodaný den pryč', async () => {
  wizzair._resetMemory();
  const seen = {};
  const stub = wizzStub(seen);
  const realNow = Date.now;
  try {
    const a = ymdPlus(40), b = ymdPlus(75);
    const posts = () => stub.calls.filter((c) => c.url.includes('timetableV2'));
    await wizzair.daily({ from: 'BTS', to: 'LTN', dateFrom: a, dateTo: b });
    assert.equal(posts().length, 2, '36 dní = 2 okna');
    await wizzair.daily({ from: 'BTS', to: 'LTN', dateFrom: a, dateTo: b });
    assert.equal(posts().length, 2, 'podruhé do 30 min bez dotazu');
    await wizzair.daily({ from: 'BTS', to: 'LTN', dateFrom: ymdPlus(41), dateTo: ymdPlus(76) });
    assert.equal(posts().length, 3, 'posunuté období: jen chybějící poslední den');
    assert.equal(JSON.parse(posts()[2].init.body).flightList[0].from, ymdPlus(76));
    // o 2 h později: jen z paměti, se stářím; stav trasy říká, kolik dotazů by čerstvé ceny stály
    Date.now = () => realNow() + 2 * 3600e3;
    const st = wizzair.routeState({ from: 'BTS', to: 'LTN', dateFrom: a, dateTo: b });
    assert.deepEqual([st.calls, st.usable], [2, true]);
    const mem = await wizzair.daily({ from: 'BTS', to: 'LTN', dateFrom: a, dateTo: b, memoryOnly: true });
    assert.equal(posts().length, 3, 'memoryOnly bez dotazu');
    assert.ok(mem.length > 30 && mem.every((l) => l.memAgeMin >= 119 && l.memAgeMin <= 121), 'stáří ~120 min');
    // nové ceny: den, který mezitím zmizel (vyprodáno), se nesmí vrátit se starou cenou
    seen.soldOut = new Set([ymdPlus(50)]);
    const fresh = await wizzair.daily({ from: 'BTS', to: 'LTN', dateFrom: a, dateTo: b });
    assert.equal(posts().length, 5);
    assert.ok(!fresh.some((l) => l.date === ymdPlus(50)), 'vyprodaný den pryč');
    assert.ok(fresh.every((l) => !l.memAgeMin), 'čerstvé ceny bez stáří');
    // po 7 h nic z paměti
    Date.now = () => realNow() + 9 * 3600e3;
    assert.deepEqual(wizzair.routeState({ from: 'BTS', to: 'LTN', dateFrom: a, dateTo: b }).usable, false);
    Date.now = realNow;
    // jen z paměti: neznámá trasa se nezakládá (hledání si nevytlačí trasy, které má v plánu)
    assert.deepEqual(await wizzair.daily({ from: 'BTS', to: 'XXX', dateFrom: a, dateTo: b, memoryOnly: true }), []);
    assert.equal(wizzair.routeState({ from: 'BTS', to: 'XXX', dateFrom: a, dateTo: b }).calls, 2);
    // trasa bez jediného letu v období (sezónní): empty – zpáteční směr plán nepotřebuje
    seen.soldOut = new Set(Array.from({ length: 40 }, (_, i) => ymdPlus(100 + i)));
    await wizzair.daily({ from: 'BTS', to: 'TFS', dateFrom: ymdPlus(105), dateTo: ymdPlus(115) });
    const emp = wizzair.routeState({ from: 'BTS', to: 'TFS', dateFrom: ymdPlus(105), dateTo: ymdPlus(115) });
    assert.deepEqual([emp.calls, emp.usable, emp.empty], [0, true, true]);
    assert.equal(wizzair.routeState({ from: 'BTS', to: 'LTN', dateFrom: ymdPlus(41), dateTo: ymdPlus(76) }).empty, false);
  } finally {
    Date.now = realNow;
    stub.restore();
    wizzair._resetMemory();
  }
});

test('Wizz Air: 503 → nová relace a dotaz znovu (Wizz tak odmítá „podezřelou“ relaci)', async () => {
  const from = ymdPlus(6);
  const to = ymdPlus(12);
  let sessionsMade = 0;
  let tt = 0;
  const realNow = Date.now;
  Date.now = () => realNow() + 3600e3; // případná obnova po 503 z dřívějších testů je „stará“ – povolená znovu
  const stub = stubFetch((url, init) => {
    if (url.startsWith('https://www.wizzair.com/')) return { body: '<script>apiUrl:"https://be.wizzair.com/30.1.0/Api"</script>', headers: { 'content-type': 'text/html' } };
    if (url.endsWith('/userSession/new')) { sessionsMade++; return { body: '{}', headers: { 'set-cookie': `RequestVerificationToken=t${sessionsMade}; path=/` } }; }
    if (url.includes('/search/timetableV2')) {
      tt++;
      if (sessionsMade < 2) return { status: 503, body: 'Service Unavailable', headers: { 'content-type': 'text/plain' } };
      const f = JSON.parse(init.body).flightList[0];
      return { body: { outboundFlights: [{ departureStation: f.departureStation, arrivalStation: f.arrivalStation, departureDate: `${f.from}T00:00:00`, price: { amount: 19.99, currencyCode: 'EUR' }, priceType: 'price', departureDates: [`${f.from}T09:00:00`] }] } };
    }
    return { status: 404, body: '{}' };
  });
  try {
    const legs = await wizzair.daily({ from: 'PRG', to: 'TIA', dateFrom: from, dateTo: to });
    assert.ok(sessionsMade >= 2, 'po 503 vznikla nová relace');
    assert.ok(tt >= 2);
    assert.equal(legs.length, 1);
  } finally {
    stub.restore();
    Date.now = realNow;
  }
});
