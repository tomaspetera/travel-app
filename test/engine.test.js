import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLeg } from '../server/lib/fares.js';
import { bestRoundTrips, bestOneWays, cheapestPerDay, dateOk, oneWayCalendar } from '../server/lib/optimizer.js';
import { localSuggestions, resolveOrigins, resolveDestinations, describe } from '../server/lib/places.js';
import { groundEstimate, haversineKm } from '../server/lib/geo.js';
import { convert, setRates, FALLBACK_EUR } from '../server/lib/fx.js';
import { chunkRange, monthsInRange, weekday } from '../server/lib/dates.js';
import { PARTIAL, normalizeQuery, originBests, planRoutes, referencePrice, routesNote, routesNoteNearest, search } from '../server/lib/search.js';
import { makeMock, mockProviders } from '../server/providers/mock.js';
import { stubFetch, ymdPlus } from './helpers.js';

const leg = (provider, from, to, date, czk) => makeLeg({ provider, from, to, dep: `${date}T10:00:00`, czk, price: czk, currency: 'CZK' });

test('cheapestPerDay ponechá jen nejlevnější let pro (odkud, kam, den)', () => {
  const r = cheapestPerDay([leg('a', 'VIE', 'BGY', '2026-11-03', 900), leg('b', 'VIE', 'BGY', '2026-11-03', 700), leg('a', 'VIE', 'BGY', '2026-11-04', 800)]);
  assert.equal(r.length, 2);
  assert.equal(r.find((l) => l.date === '2026-11-03').provider, 'b');
});

test('dateOk: počet nocí a dny v týdnu', () => {
  // 2026-11-06 je pátek, 2026-11-08 neděle
  assert.equal(weekday('2026-11-06'), 5);
  const c = { nightsMin: 1, nightsMax: 3, outDays: [4, 5], backDays: [0, 1] };
  assert.equal(dateOk('2026-11-06', '2026-11-08', c), true);
  assert.equal(dateOk('2026-11-07', '2026-11-08', c), false); // sobota není povolený odlet
  assert.equal(dateOk('2026-11-06', '2026-11-10', c), false); // 4 noci
});

test('bestRoundTrips: kombinuje aerolinky, open-jaw domov i cíl a započítá dopravu', () => {
  const ground = { VIE: 300, BTS: 50 };
  const groundOf = (i) => ground[i] ?? 0;
  const out = [leg('ryanair', 'VIE', 'BGY', '2026-11-03', 500), leg('wizzair', 'BTS', 'BGY', '2026-11-03', 650)];
  const back = [
    leg('wizzair', 'MXP', 'BTS', '2026-11-06', 400), // Milán MXP → BTS (open-jaw v cíli i doma)
    leg('ryanair', 'BGY', 'VIE', '2026-11-06', 700),
    leg('ryanair', 'BGY', 'VIE', '2026-11-20', 100), // mimo rozsah nocí
  ];
  const trips = bestRoundTrips(out, back, groundOf, { nightsMin: 2, nightsMax: 5, openJawHome: true, openJawDest: true, limit: 10, perDestLimit: 10 });
  assert.ok(trips.length >= 2);
  const best = trips[0];
  // Nejlevnější celkem: BTS→BGY 650 + doprava 50, zpět MXP→BTS 400 + 50 = 1150
  // (VIE→BGY je levnější letenka, ale doprava do Vídně 300 Kč ji prodraží).
  const totals = trips.map((t) => t.flightCzk + groundOf(t.out.from) + groundOf(t.back.to));
  assert.deepEqual(totals, [...totals].sort((a, b) => a - b));
  assert.equal(totals[0], 1150);
  assert.equal(best.out.from, 'BTS');
  assert.equal(best.back.from, 'MXP');
  assert.equal(best.provider, 'wizzair');
  assert.ok(trips.some((t) => t.provider === 'mix'), 'umí kombinovat dvě aerolinky');
  assert.ok(trips.every((t) => t.nights >= 2 && t.nights <= 5));

  const strict = bestRoundTrips(out, back, groundOf, { nightsMin: 2, nightsMax: 5, openJawHome: false, openJawDest: false, limit: 10, perDestLimit: 10 });
  assert.ok(strict.every((t) => t.back.from === t.out.to && t.back.to === t.out.from));
});

test('bestRoundTrips: kalendář nejlevnějších celých cest podle dne', () => {
  const out = [leg('a', 'VIE', 'BCN', '2026-11-03', 500), leg('a', 'VIE', 'BCN', '2026-11-04', 300)];
  const back = [leg('a', 'BCN', 'VIE', '2026-11-07', 400), leg('a', 'BCN', 'VIE', '2026-11-08', 200)];
  const maps = { out: new Map(), back: new Map() };
  bestRoundTrips(out, back, () => 0, { nightsMin: 3, nightsMax: 4, limit: 10, perDestLimit: 10, perDay: 2, calendar: maps });
  assert.equal(maps.out.get('2026-11-03').cost, 900); // 3.→7. (4 noci); 8. by bylo 5 nocí
  assert.equal(maps.out.get('2026-11-04').cost, 500); // 4.→8.
  assert.equal(maps.back.get('2026-11-08').cost, 500);
});

test('bestOneWays + oneWayCalendar respektují dny odletu', () => {
  const out = [leg('a', 'PRG', 'STN', '2026-11-06', 500), leg('a', 'PRG', 'STN', '2026-11-07', 300)];
  const trips = bestOneWays(out, () => 0, { outDays: [5], limit: 10, perDestLimit: 10 });
  assert.deepEqual(trips.map((t) => t.out.date), ['2026-11-06']);
  assert.deepEqual(oneWayCalendar(out, () => 100, { outDays: [5] }).map((d) => d.cost), [600]);
});

test('našeptávač: české názvy, země, metropole, regiony a IATA kódy', () => {
  assert.equal(localSuggestions('Vídeň')[0].id, 'ap:VIE');
  assert.equal(localSuggestions('cesko')[0].id, 'cc:CZ');
  assert.equal(localSuggestions('Německo')[0].id, 'cc:DE');
  assert.equal(localSuggestions('lond')[0].id, 'metro:LON');
  assert.equal(localSuggestions('kanáry')[0].id, 'rg:kanary');
  assert.equal(localSuggestions('STN')[0].id, 'ap:STN');
  assert.equal(localSuggestions('mnichov')[0].id, 'ap:MUC');
  assert.ok(!localSuggestions('Vídeň').some((s) => s.id === 'ap:PLS'), 'žádný šum typu proVIDENciales');
  assert.equal(describe('geo:49.3961,15.5912|Jihlava').label, 'Jihlava');
});

test('resolveOrigins: libovolné místo → letiště v okruhu se vzdáleností a odhadem dopravy', () => {
  const r = resolveOrigins(['geo:49.3961,15.5912|Jihlava'], { radiusKm: 200 });
  const codes = r.airports.map((a) => a.iata);
  for (const c of ['PRG', 'BRQ', 'VIE']) assert.ok(codes.includes(c), `${c} je do 200 km od Jihlavy`);
  assert.ok(r.airports.every((a) => a.distKm <= 200));
  const prg = r.airports.find((a) => a.iata === 'PRG');
  assert.ok(prg.ground.czk > 100 && prg.ground.minutes > 60);
  // Země → všechna (větší) letiště země, bez dopravy
  const cz = resolveOrigins(['cc:CZ'], { radiusKm: 0 });
  assert.ok(['PRG', 'BRQ', 'OSR'].every((c) => cz.airports.some((a) => a.iata === c)));
  assert.equal(cz.home, null);
  // Konkrétní letiště + okruh
  const vie = resolveOrigins(['ap:VIE'], { radiusKm: 80 });
  assert.deepEqual(vie.airports.map((a) => a.iata), ['VIE', 'BTS']);
  assert.equal(resolveOrigins(['ap:VIE'], { radiusKm: 0 }).airports.length, 1);
});

test('resolveDestinations', () => {
  assert.equal(resolveDestinations([]).kind, 'anywhere');
  assert.deepEqual(resolveDestinations(['cc:ES', 'cc:PT']).countries, ['ES', 'PT']);
  const lon = resolveDestinations(['metro:LON']);
  assert.equal(lon.kind, 'airports');
  assert.ok(lon.airports.includes('STN') && lon.airports.includes('LTN'));
  assert.deepEqual(resolveDestinations(['rg:kreta']).airports, ['HER', 'CHQ']);
});

test('geo + čas cesty mezi letištěm a městem', () => {
  const d = haversineKm(50.0755, 14.4378, 48.2082, 16.3738); // Praha–Vídeň
  assert.ok(d > 245 && d < 260);
  const g = groundEstimate(d);
  assert.ok(g.minutes > 200 && g.minutes < 300);
  assert.equal(g.czk, undefined, 'cena cesty na letiště je v access.js');
  assert.deepEqual(groundEstimate(10), { km: 10, minutes: 42, local: true });
});

test('fx: převod měn přes EUR', () => {
  setRates({ base: 'EUR', rates: { ...FALLBACK_EUR, CZK: 25, PLN: 4 }, source: 'test' });
  assert.equal(convert(100, 'EUR', 'CZK'), 2500);
  assert.equal(convert(40, 'PLN', 'CZK'), 250);
  assert.equal(convert(10, 'XYZ', 'CZK'), null);
  // bez částky, měny nebo kurzu radši bez ceny než 0 Kč nebo NaN
  assert.equal(convert(10, undefined, 'CZK'), null);
  assert.equal(convert('', 'EUR', 'CZK'), null, 'prázdná částka není 0 Kč');
  assert.equal(convert('  ', 'CZK', 'CZK'), null);
  setRates({ base: 'EUR', rates: { ...FALLBACK_EUR, CZK: 25, PLN: 0 }, source: 'test' });
  assert.equal(convert(40, 'PLN', 'CZK'), null, 'kurz 0');
  assert.equal(convert(100, 'CZK', 'PLN'), null, 'kurz 0');
  setRates({ base: 'EUR', rates: { ...FALLBACK_EUR, CZK: 25, PLN: 4 }, source: 'test' });
});

test('data: rozdělení intervalů', () => {
  assert.deepEqual(chunkRange('2026-11-01', '2026-11-10', 4), [['2026-11-01', '2026-11-04'], ['2026-11-05', '2026-11-08'], ['2026-11-09', '2026-11-10']]);
  assert.deepEqual(monthsInRange('2026-11-20', '2027-01-03'), ['2026-11-01', '2026-12-01', '2027-01-01']);
});

test('normalizeQuery: validace a výchozí hodnoty', () => {
  assert.throws(() => normalizeQuery({}), /odkud/);
  const q = normalizeQuery({ from: ['ap:VIE'], dateFrom: '2000-01-01', dateTo: '2000-01-05', nightsMin: 9, nightsMax: 2, adults: 50, outDays: [5, 9, 'x'] });
  assert.ok(q.dateFrom >= ymdPlus(-1), 'minulost se posune na dnešek');
  // začátek za hranicí 360 dní se ořízne stejně jako konec – rozsah nikdy nevyjde obrácený
  const far = normalizeQuery({ from: ['ap:VIE'], dateFrom: ymdPlus(400), dateTo: ymdPlus(410) });
  assert.ok(far.dateFrom <= far.dateTo, `${far.dateFrom} – ${far.dateTo}`);
  assert.equal(far.dateFrom, far.dateTo);
  assert.equal(q.nightsMin, 2);
  assert.equal(q.nightsMax, 9);
  assert.equal(q.adults, 9);
  assert.deepEqual(q.outDays, [5]);
  assert.equal(q.trip, 'return');
  assert.ok(referencePrice(1000) < referencePrice(5000));
});

test('makeLeg: chybějící přílet se dopočte v místním čase cíle (z délky letu, jinak odhad)', async () => {
  const { makeLeg } = await import('../server/lib/fares.js');
  // Travelpayouts: odlet + délka letu, Praha (UTC+1 v listopadu) → Dubaj (UTC+4)
  const tp = makeLeg({ provider: 'travelpayouts', from: 'PRG', to: 'DXB', dep: '2026-11-10T22:00:00', durationMin: 345, czk: 5000 });
  assert.equal(tp.arr.slice(0, 16), '2026-11-11T06:45');
  assert.equal(tp.arrEst, false);
  // Zóny letišť pro export do kalendáře; neznámé letiště → null
  assert.deepEqual([tp.fromTz, tp.toTz], ['Europe/Prague', 'Asia/Dubai']);
  assert.equal(makeLeg({ provider: 'x', from: 'PRG', to: 'ZZZ', dep: '2026-11-10T10:00:00', czk: 1 }).toTz, null);
  // Wizz: jen čas odletu → odhad ze vzdálenosti, označený
  const wz = makeLeg({ provider: 'wizzair', from: 'VIE', to: 'BCN', dep: '2026-11-10T20:15:00', czk: 1200 });
  assert.equal(wz.arrEst, true);
  assert.ok(wz.arr > '2026-11-10T22:00' && wz.arr < '2026-11-10T23:15', wz.arr);
  // Bez času odletu nic nevymýšlí
  assert.equal(makeLeg({ provider: 'x', from: 'VIE', to: 'BCN', dep: '2026-11-10', czk: 1 }).arr, null);
  // Let s přestupem bez věrohodné délky (cache): přílet neznámý – ani odhad ze vzdálenosti (byl by jako přímý let)
  const unk = makeLeg({ provider: 'travelpayouts', from: 'PRG', to: 'BCN', dep: '2026-10-30T20:30:00', stops: 1, durationMin: null, arrUnknown: true, czk: 1173 });
  assert.deepEqual([unk.arr, unk.arrEst, unk.arrUnknown, unk.durationMin, unk.estMin, unk.hasTime], [null, false, true, null, undefined, true]);
});

test('přesná data: odlet i návrat jen v zadané dny (± tolerance)', async () => {
  const { normalizeQuery } = await import('../server/lib/search.js');
  const { dateOk } = await import('../server/lib/optimizer.js');
  const out = ymdPlus(20);
  const back = ymdPlus(27);
  const q = normalizeQuery({ from: ['ap:VIE'], trip: 'return', exactOut: out, exactBack: back, outDays: [5] });
  assert.equal(q.dateFrom, out);
  assert.equal(q.dateTo, out);
  assert.deepEqual([q.nightsMin, q.nightsMax], [7, 7]);
  assert.deepEqual(q.outDays, [], 'dny v týdnu se při přesných datech ignorují');
  const c = { nightsMin: q.nightsMin, nightsMax: q.nightsMax, outFrom: q.dateFrom, outTo: q.dateTo, backFrom: q.exact.backFrom, backTo: q.exact.backTo };
  assert.ok(dateOk(out, back, c));
  assert.ok(!dateOk(ymdPlus(21), ymdPlus(28), c), 'stejný počet nocí, ale jiné dny → ne');

  const f = normalizeQuery({ from: ['ap:VIE'], trip: 'return', exactOut: out, exactBack: back, flexDays: 1 });
  assert.deepEqual([f.dateFrom, f.dateTo, f.exact.backFrom, f.exact.backTo], [ymdPlus(19), ymdPlus(21), ymdPlus(26), ymdPlus(28)]);
  assert.deepEqual([f.nightsMin, f.nightsMax], [5, 9]);
  const fc = { nightsMin: f.nightsMin, nightsMax: f.nightsMax, outFrom: f.dateFrom, outTo: f.dateTo, backFrom: f.exact.backFrom, backTo: f.exact.backTo };
  assert.ok(dateOk(ymdPlus(21), ymdPlus(26), fc));
  assert.ok(!dateOk(ymdPlus(19), ymdPlus(24), fc), 'návrat mimo ±1 den');

  const ow = normalizeQuery({ from: ['ap:VIE'], trip: 'oneway', exactOut: out });
  assert.deepEqual([ow.dateFrom, ow.dateTo, ow.exact.back], [out, out, null]);
  assert.throws(() => normalizeQuery({ from: ['ap:VIE'], trip: 'return', exactOut: out, exactBack: ymdPlus(10) }), /Návrat/);
  assert.throws(() => normalizeQuery({ from: ['ap:VIE'], trip: 'return', exactOut: out }), /návratu/);
});


test('legsPerDay: na den nejlevnější + nejlevnější přímý + jiné aerolinky (pro přesná data)', async () => {
  const { legsPerDay } = await import('../server/lib/optimizer.js');
  const L = (carrier, dep, czk, stops) => makeLeg({ provider: 'kiwi', carrier, from: 'VIE', to: 'BCN', dep: `2026-11-06T${dep}:00`, czk, price: czk, currency: 'CZK', stops });
  const day = [L('FR', '06:10', 900, 1), L('FR', '07:00', 950, 1), L('OS', '09:55', 2400, 0), L('VY', '12:00', 1500, 1), L('FR', '17:10', 1200, 0)];
  const one = legsPerDay(day, 1);
  assert.equal(one.length, 1);
  assert.equal(one[0].czk, 900);
  const four = legsPerDay(day, 4);
  assert.deepEqual(four.map((l) => l.czk), [900, 1200, 1500, 2400], 'nejlevnější, nejlevnější přímý, VY, OS');
  assert.ok(four.some((l) => !l.stops), 'přímý let se neztratí');
  // Zpáteční: přímé lety se nabídnou i vedle levnějšího s přestupem.
  const back = [makeLeg({ provider: 'kiwi', carrier: 'FR', from: 'BCN', to: 'VIE', dep: '2026-11-10T06:10:00', czk: 800, price: 800, currency: 'CZK', stops: 1 }),
    makeLeg({ provider: 'ryanair', carrier: 'FR', from: 'BCN', to: 'VIE', dep: '2026-11-10T11:15:00', czk: 1300, price: 1300, currency: 'CZK', stops: 0 })];
  const trips = bestRoundTrips(day, back, () => 0, { nightsMin: 4, nightsMax: 4, legsPerDay: 4, limit: 50, perDestLimit: 50 });
  assert.ok(trips.length >= 4);
  assert.ok(trips.some((t) => !t.out.stops && !t.back.stops), 'existuje varianta přímo tam i zpět');
});

test('přesná data (variety): všechny přímé lety, přestupní let nezabere místo přímému téže aerolinky, různé části dne', async () => {
  const { legsPerDay, dayVariety } = await import('../server/lib/optimizer.js');
  const L = (provider, carrier, dep, czk, stops = 0) => makeLeg({ provider, carrier, from: 'PRG', to: 'BCN', dep: `2026-11-06T${dep}:00`, czk, price: czk, currency: 'CZK', stops });
  const day = [
    L('kiwi', 'FR', '21:55', 2400, 2), // levnější FR s přestupy (self-transfer)
    L('kiwi', 'FR', '06:30', 2500, 1),
    L('kiwi', 'FR', '07:10', 2550, 1),
    L('kiwi', 'DE', '12:10', 4100, 2),
    L('kiwi', 'SN', '06:50', 4300, 1),
    L('kiwi', 'W4', '15:10', 4600, 1),
    L('ryanair', 'FR', '10:05', 2700), // přímý FR – dřív ho vytlačil přestupní FR
    L('kiwi', 'FR', '10:05', 2690), // týž let přes Kiwi (o 10 Kč levněji) → přednost má Ryanair
    L('kiwi', 'QS', '11:35', 5300),
    L('kiwi', 'VY', '10:40', 6400),
    L('kiwi', 'VY', '16:20', 7400), // druhý přímý let téže aerolinky
    L('kiwi', 'LH', '18:30', 6900, 1),
  ];
  const old = legsPerDay(day, 4);
  assert.ok(!old.some((l) => l.provider === 'ryanair'), 'flexibilní hledání beze změny (přímý FR od Ryanairu tam chybí)');
  const v = legsPerDay(day, 12, () => 0, { variety: true });
  const direct = v.filter((l) => !l.stops);
  assert.deepEqual(direct.map((l) => `${l.carrier} ${l.dep.slice(11, 16)}`).sort(), ['FR 10:05', 'QS 11:35', 'VY 10:40', 'VY 16:20'], 'všechny přímé lety, i 2× VY');
  assert.equal(direct.find((l) => l.carrier === 'FR').provider, 'ryanair', 'týž let: přímo od aerolinky');
  assert.equal(v.filter((l) => `${l.carrier}|${l.dep}` === 'FR|2026-11-06T10:05:00').length, 1, 'stejný let jen jednou');
  const conns = v.filter((l) => l.stops);
  assert.equal(conns[0].czk, 2400, 'nejlevnější let s přestupem zůstává');
  assert.ok(v.length <= 12);
  // málo místa: z přestupních nejlevnější + jiná část dne (ráno), ne dva nejlevnější za sebou
  const tight = dayVariety([...day].sort((a, b) => a.czk - b.czk), 6);
  const tc = tight.filter((l) => l.stops).map((l) => l.dep.slice(11, 13));
  assert.deepEqual(tc, ['21', '06'], 'večer (nejlevnější) a ráno');
});

test('přesná data: týž let Wizz Air z Kiwi (W4 Wizz Air Malta) a z wizzair.com (W6) jen jednou', async () => {
  const { dayVariety } = await import('../server/lib/optimizer.js');
  const { carrierFamily } = await import('../server/lib/airlines.js');
  const L = (provider, carrier, dep, czk) => makeLeg({ provider, carrier, from: 'PRG', to: 'FCO', dep: `2026-11-12T${dep}:00`, czk, price: czk, currency: 'CZK', stops: 0 });
  const sorted = (a) => a.sort((x, y) => x.czk - y.czk);
  const a = dayVariety(sorted([L('kiwi', 'W4', '15:05', 1216), L('wizzair', 'W6', '15:05', 1279), L('ryanair', 'FR', '06:15', 1370)]), 8);
  assert.deepEqual(a.map((l) => `${l.provider} ${l.carrier} ${l.czk}`), ['kiwi W4 1216', 'ryanair FR 1370'], 'Kiwi o 5 % levněji → jen Kiwi');
  const b = dayVariety(sorted([L('kiwi', 'W4', '15:05', 1260), L('wizzair', 'W6', '15:05', 1270)]), 8);
  assert.deepEqual(b.map((l) => `${l.provider} ${l.carrier}`), ['wizzair W6'], 'skoro stejná cena → přímo od aerolinky');
  assert.deepEqual(['W4', 'W9', 'RK', 'AL', 'EC', 'QS'].map(carrierFamily), ['W6', 'W6', 'FR', 'FR', 'U2', 'QS']);
});

test('přesná data: zpáteční kombinace – každý let tam i zpět aspoň jednou, párování omezené, přímo tam i zpět', () => {
  const L = (from, to, date, carrier, dep, czk, stops = 0) => makeLeg({ provider: 'kiwi', carrier, from, to, dep: `${date}T${dep}:00`, czk, price: czk, currency: 'CZK', stops });
  const out = [];
  const back = [];
  for (let i = 0; i < 10; i++) out.push(L('PRG', 'BCN', '2026-11-06', `C${i}`, `${String(6 + i).padStart(2, '0')}:00`, 2000 + i * 300, i % 3 ? 1 : 0));
  for (let i = 0; i < 14; i++) back.push(L('BCN', 'PRG', '2026-11-10', `R${i}`, `${String(6 + i).padStart(2, '0')}:30`, 1500 + i * 200, i < 11 ? 1 : 0));
  const trips = bestRoundTrips(out, back, () => 0, { nightsMin: 4, nightsMax: 4, legsPerDay: 12, variety: true, limit: 20, perDestLimit: 20 });
  assert.equal(new Set(trips.map((t) => t.out.carrier)).size, 10, 'každý let tam ve výsledcích');
  const backs = new Set(trips.map((t) => t.back.carrier));
  assert.ok(['R11', 'R12', 'R13'].every((r) => backs.has(r)), 'dražší přímé návraty se nabídnou');
  assert.ok(trips.some((t) => !t.out.stops && !t.back.stops), 'varianta přímo tam i zpět');
  // počet kombinací: nejvýš (8 + 3) návratů na let tam, ne 10 × 14
  const all = bestRoundTrips(out, back, () => 0, { nightsMin: 4, nightsMax: 4, legsPerDay: 12, variety: true, limit: 1000, perDestLimit: 1000 });
  assert.ok(all.length <= 10 * 11, `${all.length} kombinací`);
  assert.ok(all.length > 10 * 8);
});

test('zpáteční kombinace: návrat nesmí odletět dřív, než let tam přistane (stejný den / přílet po půlnoci)', () => {
  const L = (from, to, dep, arr, czk) => makeLeg({ provider: 'kiwi', carrier: 'FR', from, to, dep, arr, czk, price: czk, currency: 'CZK' });
  const out = [L('PRG', 'BCN', '2026-11-06T18:00:00', '2026-11-06T20:20:00', 1000), L('PRG', 'BCN', '2026-11-06T06:00:00', '2026-11-06T08:20:00', 1500)];
  const back = [L('BCN', 'PRG', '2026-11-06T07:00:00', '2026-11-06T09:20:00', 900), L('BCN', 'PRG', '2026-11-06T21:00:00', '2026-11-06T23:20:00', 1200)];
  const trips = bestRoundTrips(out, back, () => 0, { nightsMin: 0, nightsMax: 0, legsPerDay: 12, variety: true, limit: 50, perDestLimit: 50 });
  const pairs = trips.map((t) => `${t.out.dep.slice(11, 16)}>${t.back.dep.slice(11, 16)}`).sort();
  // 18:00 (přílet 20:20) → 21:00 je moc těsně (< 2 h na místě), 07:00 je před příletem
  assert.deepEqual(pairs, ['06:00>21:00'], 'jen návrat, který stihneš');
  // přílet po půlnoci (dálkový let), návrat ten den ráno → nejde
  const late = [L('PRG', 'JFK', '2026-11-06T22:00:00', '2026-11-07T01:30:00', 9000)];
  const early = [L('JFK', 'PRG', '2026-11-07T00:30:00', '2026-11-07T14:00:00', 8000), { ...L('JFK', 'PRG', '2026-11-07T18:00:00', '2026-11-08T08:00:00', 8500), carrier: 'LO' }];
  const lt = bestRoundTrips(late, early, () => 0, { nightsMin: 0, nightsMax: 2, legsPerDay: 2, limit: 50, perDestLimit: 50 });
  assert.deepEqual(lt.map((t) => t.back.dep.slice(11, 16)), ['18:00']);
});

test('routesNote: průběh hledání u Wizz Air česky, bez názvu proměnné z konfigurace, předložka podle čtení čísla', () => {
  assert.equal(routesNoteNearest(15, 22), 'prohledáno 15 nejbližších ze 22 tras – zbytek kvůli limitu dotazů');
  assert.equal(routesNoteNearest(5, 15), 'prohledáno 5 nejbližších z 15 tras – zbytek kvůli limitu dotazů', 'z patnácti, ze dvaceti dvou');
  assert.equal(routesNote({ total: 39, live: 15, memory: 0, skipped: 24 }), 'prohledáno 15 ze 39 tras – zbylých 24 přijde na řadu při dalším hledání');
  assert.equal(routesNote({ total: 39, live: 25, memory: 10, skipped: 4, oldestMin: 120 }), 'prohledáno 35 ze 39 tras, 10 z nich s cenami z hledání před 2 h – zbylé 4 přijdou na řadu při dalším hledání');
  assert.equal(routesNote({ total: 39, live: 38, memory: 0, skipped: 1 }), 'prohledáno 38 ze 39 tras – zbylá 1 přijde na řadu při dalším hledání');
  assert.equal(routesNote({ total: 39, live: 15, memory: 24, skipped: 0, oldestMin: 45 }), 'všech 39 tras, 24 z nich s cenami z hledání před 45 min (ověř v rezervaci)');
  assert.equal(routesNote({ total: 1, live: 0, memory: 1, skipped: 0, oldestMin: 45 }), 'jediná trasa s cenami z hledání před 45 min (ověř v rezervaci)', 'ne „všech 1 tras“');
  assert.equal(routesNote({ total: 39, live: 39, memory: 0, skipped: 0 }), null, 'vše čerstvé – bez poznámky');
  assert.match(routesNote({ total: 39, live: 0, memory: 30, skipped: 9, oldestMin: 40, blocked: true }), /^Wizz Air teď blokuje dotazy – 30 ze 39 tras jen z paměti/);
  for (const t of [routesNoteNearest(1, 2), routesNote({ total: 2, live: 1, memory: 0, skipped: 1 })]) assert.doesNotMatch(t, /WIZZ|MAX_CALLS/);
});

test('planRoutes: čerstvé trasy zdarma, rozpočet na trasy bez dat a pak nejstarší, zbytek z paměti nebo příště', () => {
  const NOW = 1e12;
  const mk = (states) => ({ routeState: ({ from, to }) => states[`${from}-${to}`] || { calls: 2, usable: false, at: null } });
  const routes = Array.from({ length: 6 }, (_, i) => ({ o: 'BTS', d: 'D' + i }));
  const q = { dateFrom: '2026-11-01', dateTo: '2026-11-30', adults: 1 };
  // nic v paměti: 2 + 2 dotazy na trasu, rozpočet 10 → 2 trasy (od nejbližších), zbytek příště
  let p = planRoutes(mk({}), routes, { q, backFrom: '2026-11-04', backTo: '2026-12-05', ret: true, budget: 10, now: NOW });
  assert.deepEqual(p.list.map((r) => r.d), ['D0', 'D1']);
  assert.deepEqual([p.summary.live, p.summary.skipped, p.summary.calls], [2, 4, 8]);
  // D0, D1 čerstvé (0 dotazů), D2 v paměti 3 h, D3 1 h: nejdřív trasy bez dat, pak nejstarší
  const fresh = { calls: 0, usable: true, at: NOW - 600e3 };
  const st = { 'BTS-D0': fresh, 'D0-BTS': fresh, 'BTS-D1': fresh, 'D1-BTS': fresh,
    'BTS-D2': { calls: 1, usable: true, at: NOW - 3 * 3600e3 }, 'D2-BTS': { calls: 1, usable: true, at: NOW - 3 * 3600e3 },
    'BTS-D3': { calls: 1, usable: true, at: NOW - 3600e3 }, 'D3-BTS': { calls: 1, usable: true, at: NOW - 3600e3 } };
  p = planRoutes(mk(st), routes, { q, backFrom: '2026-11-04', backTo: '2026-12-05', ret: true, budget: 6, now: NOW });
  const mode = Object.fromEntries(p.list.map((r) => [r.d, r.mode]));
  // D4 bez dat první (4 dotazy), D5 (4) se nevejde, zbylé 2 dotazy na nejstarší D2; D3 z paměti
  assert.deepEqual(mode, { D0: 'live', D1: 'live', D2: 'live', D3: 'memory', D4: 'live' });
  assert.deepEqual([p.summary.skipped, p.summary.memory, p.summary.oldestMin, p.summary.calls], [1, 1, 60, 6]);
  // rozpočet 0 (blokace): jen čerstvé a z paměti
  p = planRoutes(mk(st), routes, { q, backFrom: '2026-11-04', backTo: '2026-12-05', ret: true, budget: 0, now: NOW });
  assert.deepEqual(p.list.map((r) => r.mode), ['live', 'live', 'memory', 'memory']);
  // trasa bez letů tam (v paměti, empty): zpáteční směr se nerezervuje – nestojí nic a nepředbíhá nehledané trasy
  const emptyOut = { 'BTS-D0': { calls: 0, usable: true, at: NOW - 600e3, empty: true } };
  p = planRoutes(mk(emptyOut), routes.slice(0, 2), { q, backFrom: '2026-11-04', backTo: '2026-12-05', ret: true, budget: 4, now: NOW });
  assert.deepEqual(p.list.map((r) => [r.d, r.mode, r.calls]), [['D0', 'live', 0], ['D1', 'live', 4]]);
});

test('outageOf: Wizz Air po 429 (vlastní blokace bez ctx) = blocked s odpočtem, jiná chyba = down', async () => {
  const { outageOf } = await import('../server/lib/search.js');
  const wizz = { isBlocked: () => true, retryAfter: () => 540 };
  assert.deepEqual([outageOf({ state: 'error' }, wizz).outage, outageOf({ state: 'error' }, wizz).retryAfter], ['blocked', 540]);
  assert.equal(outageOf({ state: 'error' }, { isBlocked: () => false }).outage, 'down');
  assert.equal(outageOf({ state: 'done' }, wizz).outage, null, 'prošlo – žádný výpadek');
  assert.equal(outageOf({ state: 'error' }, {}).outage, 'down');
  // Wizz Air z paměti tras: částečný výsledek, ale zdroj dál blokuje – panel Zdroje cen ho nesmí brát jako obnovený
  assert.deepEqual([outageOf({ state: 'partial' }, wizz).outage, outageOf({ state: 'partial' }, wizz).blocked], ['partial', true]);
  assert.equal(outageOf({ state: 'done' }, { isBlocked: () => false }).blocked, false);
});

test('resolveOrigins: z okolí letiště, odkud se opravdu létá (cestující z Wikidat), ne podle typu z OurAirports', async () => {
  const { sizePenaltyKm, getAirport } = await import('../server/lib/airports.js');
  const ids = (o) => o.airports.map((a) => a.iata);
  const brno = ids(resolveOrigins(['ap:BRQ'], { radiusKm: 300, maxAirports: 8 }));
  assert.ok(brno.includes('KRK') && brno.includes('KTW') && brno.includes('VIE'), brno.join());
  assert.ok(!brno.includes('PED'), 'Pardubice (~100 tis. cestujících) ustoupí Krakovu');
  assert.equal(brno[0], 'BRQ', 'zadané letiště zůstane');
  assert.ok(sizePenaltyKm(getAirport('VIE')) < sizePenaltyKm(getAirport('BRQ')) && sizePenaltyKm(getAirport('BRQ')) < sizePenaltyKm(getAirport('PED')));
  assert.ok(sizePenaltyKm(getAirport('KLV')) >= 150, 'Karlovy Vary jsou „large_airport“, ale skoro bez letů');
  assert.equal(sizePenaltyKm(null), 130);
});

test('build-airport-pax: rok po covidu, jinak před covidem, součet 12 měsíců, jen známá letiště', async () => {
  const { paxTable } = await import('../scripts/build-airport-pax.mjs');
  const known = new Set(['AAA', 'BBB', 'CCC', 'DDD']);
  const rows = [
    ['AAA', '9000000', '2021-01-01T00:00:00Z', '9'], ['AAA', '11000000', '2023-01-01T00:00:00Z', '9'], ['AAA', '12000000', '2019-01-01T00:00:00Z', '9'],
    ['BBB', '500000', '2018-01-01T00:00:00Z', '9'], ['BBB', '200000', '2021-01-01T00:00:00Z', '9'],
    ...Array.from({ length: 12 }, (_, i) => ['CCC', '10000', `2024-${String(i + 1).padStart(2, '0')}-01T00:00:00Z`, '10']),
    ['DDD', '5000', '2024-03-01T00:00:00Z', '10'],
    ['ZZZ', '1000000', '2024-01-01T00:00:00Z', '9'],
  ];
  assert.deepEqual(paxTable(rows, known), { AAA: [11000, 2023], BBB: [500, 2018], CCC: [120, 2024] });
});

test('resolveOrigins: vypnutá letiště nezaberou místo a pořadí výběru (rank) pro náhled ve formuláři', () => {
  const all = resolveOrigins(['ap:BRQ'], { radiusKm: 300, maxAirports: 20 });
  const top8 = new Set([...all.airports].sort((x, y) => x.rank - y.rank).slice(0, 8).map((a) => a.iata));
  const used = resolveOrigins(['ap:BRQ'], { radiusKm: 300, maxAirports: 8 }).airports.map((a) => a.iata);
  assert.deepEqual([...top8].sort(), [...used].sort(), 'náhled (rank) = to, co se prohledá');
  const off = resolveOrigins(['ap:BRQ'], { radiusKm: 300, maxAirports: 8, exclude: ['VIE', 'BTS'] }).airports.map((a) => a.iata);
  assert.equal(off.length, 8);
  assert.ok(!off.includes('VIE') && !off.includes('BTS'));
  assert.ok(off.includes('BUD'), 'místo vypnutých další velké: ' + off.join());
});

test('normalizeQuery: depAfter (předvečer prodlouženého víkendu) jen platný, v rozsahu odletu a bez přesných dat', () => {
  const a = ymdPlus(20), b = ymdPlus(21);
  const base = { from: ['ap:VIE'], dateFrom: a, dateTo: b, trip: 'return', nightsMin: 2, nightsMax: 4 };
  assert.deepEqual(normalizeQuery({ ...base, depAfter: { date: a, time: '16:00' } }).depAfter, { date: a, time: '16:00' });
  assert.equal(normalizeQuery(base).depAfter, null);
  assert.equal(normalizeQuery({ ...base, depAfter: { date: ymdPlus(25), time: '16:00' } }).depAfter, null, 'mimo rozsah odletu');
  assert.equal(normalizeQuery({ ...base, depAfter: { date: a, time: '25:00' } }).depAfter, null, 'nesmyslný čas');
  assert.equal(normalizeQuery({ ...base, depAfter: { date: a, time: '16:00x' } }).depAfter, null);
  assert.equal(normalizeQuery({ ...base, depAfter: 'x' }).depAfter, null);
  assert.equal(normalizeQuery({ ...base, exactOut: a, exactBack: ymdPlus(24), depAfter: { date: a, time: '16:00' } }).depAfter, null, 'přesná data');
});

test('našeptávač: velká letiště (big) – plánovač podle nich pozná, o které město jde', () => {
  const big = (q) => Object.fromEntries(localSuggestions(q).filter((s) => s.id.startsWith('ap:')).map((s) => [s.iata, s.big]));
  assert.deepEqual([big('Florencie').FLR, big('Florencie').FLO], [true, false]);
  assert.deepEqual([big('Sydney').SYD, big('Sydney').YQY], [true, false]);
  assert.deepEqual([big('Birmingham').BHX, big('Birmingham').BHM], [true, true], 'obě velká → plánovač nehádá');
});

test('originBests: nejlevnější celá cesta a počet nabídek podle letiště odletu, bez ceny se nepočítá', () => {
  const t = (from, perPersonCzk) => ({ out: { from }, perPersonCzk });
  assert.deepEqual(originBests([t('PRG', 3000), t('PRG', 2500), t('VIE', 2000)]), { PRG: { czk: 2500, n: 2 }, VIE: { czk: 2000, n: 1 } });
  assert.deepEqual(originBests([]), {});
  assert.deepEqual(originBests([t('PRG', NaN), t('PRG', 2499.6), t('BRQ', undefined), null]), { PRG: { czk: 2500, n: 1 } });
  // zpáteční jen s návratem na totéž letiště: s návratem jinam (open-jaw) k žádnému – filtr letišť ji u obou schová
  const rt = (from, to, perPersonCzk) => ({ out: { from }, back: { to }, perPersonCzk });
  assert.deepEqual(originBests([rt('PED', 'BRQ', 1617), rt('PED', 'PED', 1807), rt('BRQ', 'BRQ', 1845), rt('BTS', 'VIE', 1500)]),
    { PED: { czk: 1807, n: 1 }, BRQ: { czk: 1845, n: 1 } });
});

// Průběžné výsledky: tři DEMO zdroje doběhnou postupně – pomalejší čekají (závora), až rychlejší doběhne a (s náhledy)
// až přijde náhled (nanejvýš 300 ms – zdroj bez tras doběhne hned a další náhled nevyvolá), takže lety přibývají ve
// stejném pořadí s náhledy i bez nich. Konečný výsledek (bez časů ms) musí být stejný jako s opts.noPartial /
// raw.noPartial a náhledy se po konečném skládání nesmí změnit (jsou z kopií).
test('průběžné výsledky: náhled, dokud pomalejší zdroj hledá; konečný výsledek stejný jako bez náhledů', async () => {
  const stub = stubFetch(() => ({ status: 404, body: {} })); // kurzy: orientační, bez opakování dotazu
  const keep = { ...PARTIAL };
  Object.assign(PARTIAL, { firstMs: 20, gapMs: 40 });
  const plain = (v) => JSON.parse(JSON.stringify(v));
  // bez časů a bez toho, kolik letů kombinací se drželo a zahodilo naráz (stats.mix peak, dropped) – to záleží na tom,
  // jak se kousky hledání střídají s náhledem, který jde taky po kouscích (crowd.js breathe); nabídky ne
  const strip = (r) => {
    const x = plain(r);
    x.stats.ms = 0;
    if (x.stats.mix) x.stats.mix.peak = x.stats.mix.dropped = 0;
    for (const p of x.providers) p.ms = 0;
    return x;
  };
  const third = makeMock({ id: 'demo-three', name: 'Demo Three', code: 'D3', seed: 'c', share: 0.2 });
  async function run(raw, partials) {
    const events = [];
    const seen = [];
    let status = null;
    const finished = (id) => Boolean(status && !['pending', 'running'].includes(status.find((s) => s.id === id)?.state));
    const parts = () => events.filter((e) => e.type === 'partial').length;
    // závora: zdroj id doběhl a (s náhledy) přišel n. náhled, nejdéle 300 ms po doběhnutí
    const after = (id, n) => {
      let p = null;
      return () => (p = p || new Promise((resolve) => {
        let at = 0;
        const iv = setInterval(() => {
          if (!finished(id)) return;
          at = at || Date.now();
          if (!partials || parts() >= n || Date.now() - at > 300) { clearInterval(iv); resolve(); }
        }, 2);
      }));
    };
    const slow = (p, wait) => ({ ...p, daily: async (x) => { await wait(); return p.daily(x); } });
    const providers = [mockProviders[0], slow(mockProviders[1], after('demo-air', 1)), slow(third, after('demo-jet', 2))];
    const res = await search(raw, (ev) => {
      if (ev.type === 'progress') status = ev.providers;
      events.push(ev);
      if (ev.type === 'partial') seen.push(JSON.stringify(ev.result));
    }, { providers, ...(partials === false ? { noPartial: true } : {}) });
    return { res, partials: events.filter((e) => e.type === 'partial').map((e) => e.result), seen };
  }
  const D = (n) => ymdPlus(n);
  const cases = [
    ['kamkoliv z víc letišť', { from: ['ap:VIE'], radiusKm: 60, dateFrom: D(20), dateTo: D(32), trip: 'return', nightsMin: 2, nightsMax: 5, adults: 2 }],
    ['do země, jen tam', { from: ['ap:PRG'], radiusKm: 0, to: ['cc:ES'], dateFrom: D(25), dateTo: D(40), trip: 'oneway', adults: 1, noPartial: 'raw' }],
    ['konkrétní cíl, rozsah nocí (mřížka)', { from: ['ap:VIE', 'ap:BTS'], radiusKm: 0, to: ['metro:LON'], dateFrom: D(20), dateTo: D(45), trip: 'return', nightsMin: 2, nightsMax: 6, adults: 1, bags: 'cabin', arrival: true }],
    ['přesná data ± 1 den', { from: ['ap:VIE'], radiusKm: 60, to: ['metro:LON'], exactOut: D(30), exactBack: D(34), flexDays: 1, adults: 2, noPartial: 'raw' }],
  ];
  try {
    for (const [name, q0] of cases) {
      const { noPartial, ...q } = q0;
      const a = await run(q, true);
      // bez náhledů: raw.noPartial (z prohlížeče – kontrola hlídaných cen, radar), jinak opts.noPartial (úseky cesty přes víc měst)
      const b = noPartial === 'raw' ? await run({ ...q, noPartial: true }, null) : await run(q, false);
      assert.equal(b.partials.length, 0, `${name}: bez náhledů`);
      assert.ok(a.partials.length >= 1 && a.partials.length <= PARTIAL.max, `${name}: ${a.partials.length} náhledů`);
      assert.equal(a.res.partial, undefined, `${name}: konečný výsledek není náhled`);
      assert.deepEqual(strip(a.res), strip(b.res), `${name}: konečný výsledek stejný jako bez náhledů`);
      assert.ok(a.res.groups.length > 0, name);
      a.partials.forEach((p, i) => {
        assert.equal(JSON.stringify(p), a.seen[i], `${name}: náhled ${i + 1} se konečným skládáním nezměnil`);
        assert.equal(p.partial, true);
        assert.ok(p.groups.length > 0 && p.groups.length <= PARTIAL.groups, `${name}: ${p.groups.length} cílů`);
        assert.equal(p.providers.find((s) => s.id === 'demo-three').state, 'running', `${name}: náhled, dokud zdroj hledá`);
        assert.equal(p.nearby, null);
        assert.ok(!p.calendar || !p.calendar.grid, `${name}: náhled bez mřížky termínů`);
        if (p.top) {
          const prices = p.top.map((t) => t.perPersonCzk);
          assert.deepEqual(prices, [...prices].sort((x, y) => x - y));
          assert.ok(p.top.length <= PARTIAL.top + p.origins.length + new Set(p.top.map((t) => t.out.date)).size, `${name}: ${p.top.length} nabídek ve výpisu náhledu`);
        }
      });
      // náhled z části zdrojů: méně nabídek než konečný výsledek, první z jediného rychlého zdroje
      const found = (r) => r.providers.reduce((s, p) => s + p.found, 0);
      assert.ok(found(a.partials[0]) < found(a.res), name);
      assert.deepEqual([...new Set(a.partials[0].groups.flatMap((g) => g.options.map((t) => t.provider)))], ['demo-air'], name);
      if (q.exactOut) assert.ok(a.res.nearby && a.res.nearby.out, `${name}: konečný výsledek má nejbližší dny`);
      // Kamkoliv: kombinace aerolinek a letišť z už stažených letů jen v konečném výsledku (v náhledech ne)
      const mixed = (r) => r.groups.some((g) => g.options.some((t) => t.back && (t.provider === 'mix' || t.back.to !== t.out.from || t.back.from !== t.out.to)));
      if (!q.to && q.trip === 'return') assert.ok(mixed(a.res) && !a.partials.some(mixed), `${name}: kombinace jen v konečném`);
      if (q.nightsMax > q.nightsMin && q.to) assert.ok(a.res.calendar.grid.cells.length, `${name}: konečný výsledek má mřížku`);
    }
  } finally {
    Object.assign(PARTIAL, keep);
    stub.restore();
  }
});

// 🙈 Nezajímá mě v prohlížeči neschová hledaný cíl: hledaná země s jediným cílovým městem (Malta, Lucembursko) = to město.
test('hledání do země s jediným cílovým městem: destination.sole = jeho klíč (světadíl, víc měst ani konkrétní cíl ne)', async () => {
  const stub = stubFetch(() => ({ status: 404, body: {} })); // kurzy: orientační
  try {
    const q = { from: ['ap:BRQ'], radiusKm: 200, dateFrom: ymdPlus(20), dateTo: ymdPlus(40), trip: 'return', nightsMin: 3, nightsMax: 7, adults: 1, noPartial: true };
    const run = (to) => search({ ...q, to }, () => {}, { providers: mockProviders });
    const mt = await run(['cc:MT']);
    assert.equal(mt.mode, 'explore');
    assert.deepEqual(mt.destination.sole, ['MLA']);
    assert.deepEqual(mt.groups.map((g) => g.dest.key), ['MLA'], 'demo: jediné město Malty');
    assert.deepEqual((await run(['cc:LU', 'cc:ES', 'cc:LV'])).destination.sole, ['LUX', 'RIX'], 'Španělsko má měst víc');
    assert.equal((await run(['cc:ES'])).destination.sole, undefined);
    assert.equal((await run(['ct:europe'])).destination.sole, undefined, 'světadíl není hledání do Malty');
    const ap = await run(['ap:MLA']);
    assert.deepEqual([ap.mode, ap.destination.sole], ['route', undefined], 'konkrétní cíl se neschovává nikdy (route)');
  } finally { stub.restore(); }
});

test('místa: mešita a synagoga nejsou „Kostel / chrám“', async () => {
  const { catLabel } = await import('../server/lib/poi.js');
  assert.equal(catLabel({ category: 'church', name: 'Atik Behram-begova (Šarena) džamija' }), 'Mešita');
  assert.equal(catLabel({ category: 'church', name: 'Staronová synagoga' }), 'Synagoga');
  assert.equal(catLabel({ category: 'church', name: 'Katedrála sv. Víta' }), 'Kostel / chrám');
  assert.equal(catLabel({ category: 'museum', name: 'Mešita (muzeum)' }), 'Muzeum');
});

test('makeLeg: Ryanair a Wizz Air účtují v měně země odletu (siteCur, sitePrice), Kiwi ne', () => {
  const L = (provider, from, to, price, currency) => makeLeg({ provider, carrier: 'FR', from, to, dep: '2026-11-15T06:25:00', price, currency });
  const back = L('ryanair', 'CIA', 'PRG', 45.99, 'EUR');
  assert.deepEqual([back.siteCur, back.sitePrice], ['EUR', 45.99], 'zpět z Říma v eurech, cena jak ji API poslalo');
  assert.equal(L('ryanair', 'PRG', 'CIA', 56.3, 'EUR').siteCur, 'CZK', 'z Prahy v Kč (API vrací eura)');
  const uk = L('ryanair', 'STN', 'PRG', 30, 'EUR');
  assert.equal(uk.siteCur, 'GBP');
  assert.ok(uk.sitePrice > 15 && uk.sitePrice < 30, `přepočet na libry: ${uk.sitePrice}`);
  assert.equal(L('wizzair', 'FCO', 'PRG', 45.99, 'EUR').siteCur, 'EUR');
  assert.equal(L('kiwi', 'FCO', 'PRG', 2267, 'CZK').siteCur, undefined);
});
