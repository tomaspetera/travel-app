// Vlak nebo bus místo letadla v prohlížeči: public/js/ground.js (texty, převod spojů, HTML bez vložení cizích
// řetězců), chytrá nápověda (searchhelp.js), průvodce cestou s vlakem/busem místo letu (trip.js – ceny, termíny,
// kalendář, sdílený odkaz) a plán ze sdíleného odkazu (planshare.js). Klasické skripty načtené přes node:vm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), 'utf8');
function load() {
  const ctx = { window: {}, URLSearchParams, TextEncoder, TextDecoder, btoa, atob, console };
  vm.createContext(ctx);
  vm.runInContext(src('ics.js'), ctx, { filename: 'ics.js' });
  vm.runInContext(src('planshare.js'), ctx, { filename: 'planshare.js' });
  const helpers = src('app.js').match(/^const (esc|safeUrl|pad|fmtYMD|fmtDate|czk) = .*$/gm);
  assert.equal(helpers.length, 6);
  vm.runInContext(`const Ics = window.Ics;\n${helpers.join('\n')}`, ctx, { filename: 'app-helpers.js' });
  vm.runInContext(src('ground.js'), ctx, { filename: 'ground.js' });
  vm.runInContext(src('searchhelp.js'), ctx, { filename: 'searchhelp.js' });
  vm.runInContext(src('offershare.js'), ctx, { filename: 'offershare.js' }); // odkazy ze sdílené cesty (safeLink)
  vm.runInContext(src('trip.js'), ctx, { filename: 'trip.js' });
  return ctx;
}
const CTX = load();
const W = CTX.window;
const { Ground, SearchHelp, Trip, Ics, PlanShare } = W;
const plain = (x) => JSON.parse(JSON.stringify(x));
const XSS = '<img src=x onerror=alert(1)>"\'`';

const live = (over = {}) => ({
  id: '8730597632', dep: '2026-11-10T06:01', arr: '2026-11-10T10:21', min: 260, transfers: 0, kinds: ['TRAIN'], priceFrom: 299, priceTo: 649,
  seats: 339, bookable: true, fromStation: 'hl.n.', toStation: 'Wien Hbf', ...over,
});

test('Ground.worth / planeOptions v prohlížeči = server (stejné pravidlo i texty, jen nad nabídkami po filtrech)', async () => {
  const S = await import('../server/lib/ground.js');
  const e = (minutes, czk = 299) => ({ ok: true, km: 280, minutes, czk, basis: 'measured' });
  const cases = [
    [e(234), { doorMin: 1085, czk: 4045, trips: 2, fast: { doorMin: 275, czk: 11994 } }],
    [e(320), { doorMin: 1085, czk: 4045, trips: 2, fast: { doorMin: 275, czk: 11994 } }],
    [e(540, 600), { doorMin: 1085, czk: 4045, trips: 2, fast: { doorMin: 275, czk: 11994 } }],
    [e(540, 600), { doorMin: null, czk: 4045, trips: 2, fast: { doorMin: 275, czk: 11994 } }],
    [e(700, 300), { doorMin: 1085, czk: 4045, trips: 1, fast: { doorMin: 275, czk: 11994 } }],
    [e(400), { doorMin: 350 }], [e(200), { doorMin: 300 }], [e(360)], [e(540, 900), { doorMin: 300, czk: 4000, trips: 2 }],
    [e(700), { doorMin: 300 }], [e(234), { doorMin: 300, fast: { doorMin: 400, czk: 1 } }], [{ ok: false, why: 'ostrov' }],
    // běžná cena rozhoduje (od 600 by bylo o polovinu levněji, běžně 1 300 ne; běžně 900 → rozdíl z ní)
    [{ ...e(540, 600), typ: 1300 }, { doorMin: 1085, czk: 2400, trips: 1 }], [{ ...e(540, 600), typ: 900 }, { doorMin: 1085, czk: 2400, trips: 1 }],
    [{ ...e(540, 300), typ: 450 }, { doorMin: 1085, czk: 4045, trips: 2, fast: { doorMin: 275, czk: 11994 } }],
  ];
  for (const [est, f] of cases) assert.deepEqual(plain(Ground.worth(est, f)), plain(S.worth(est, f)), JSON.stringify([est, f]));
  // od dveří ke dveřím z letu tam (i odhad délky), neznámá délka → null
  assert.equal(Ground.flightDoor({ durationMin: 50 }, 40, 25), S.flightDoor({ accessMin: 40, flightMin: 50, egressMin: 25 }));
  assert.equal(Ground.flightDoor({ estMin: 155 }), 120 + 155 + 45);
  assert.equal(Ground.flightDoor({ stops: 1, durationMin: null }), null);
  const trips = [{ out: { durationMin: 860, stops: 1 }, perPersonCzk: 4045 }, { out: { durationMin: 50 }, perPersonCzk: 11994 }, { out: { durationMin: 50 }, perPersonCzk: 12500 }];
  const doorOf = (t) => Ground.flightDoor(t.out, 30, 30);
  const a = Ground.planeOptions(trips, doorOf), b = S.planeOptions(trips, doorOf);
  assert.deepEqual([a.cheap.t.perPersonCzk, a.cheap.doorMin, a.fast.t.perPersonCzk, a.fast.doorMin], [b.cheap.t.perPersonCzk, b.cheap.doorMin, b.fast.t.perPersonCzk, b.fast.doorMin]);
  assert.deepEqual([a.cheap.t.perPersonCzk, a.fast.t.perPersonCzk, a.fast.doorMin], [4045, 11994, 275]);
  // zpáteční: nejrychlejší podle pomalejšího směru (tripDoor) – v prohlížeči stejně jako na serveru
  const legDoor = (l, ap) => Ground.flightDoor(l, ap === 'PRG' ? 30 : 0, 30);
  const rts = [{ out: { from: 'PRG', durationMin: 860 }, back: { to: 'PRG', durationMin: 1135 }, perPersonCzk: 4045 },
    { out: { from: 'PRG', durationMin: 50 }, back: { to: 'PRG', durationMin: 1135 }, perPersonCzk: 10282 },
    { out: { from: 'PRG', durationMin: 50 }, back: { to: 'PRG', durationMin: 50 }, perPersonCzk: 11994 }];
  for (const t of rts) assert.equal(Ground.tripDoor(t, legDoor), S.tripDoor(t, legDoor));
  const c = Ground.planeOptions(rts, (t) => legDoor(t.out, 'PRG'), (t) => Ground.tripDoor(t, legDoor));
  const d = S.planeOptions(rts, (t) => legDoor(t.out, 'PRG'), (t) => S.tripDoor(t, legDoor));
  assert.deepEqual([c.cheap.doorMin, c.fast.t.perPersonCzk, c.fast.doorMin], [d.cheap.doorMin, d.fast.t.perPersonCzk, d.fast.doorMin]);
  assert.equal(c.fast.t.perPersonCzk, 11994, 'ne přímý let tam s návratem s přestupem (10 282 Kč)');
});

test('„Kdy vyrazit z domu“ (SearchHelp.REACH) počítá se stejným časem na letišti jako srovnání s vlakem/busem i server', async () => {
  const S = await import('../server/lib/ground.js');
  assert.equal(Ground.AIRPORT_BEFORE, SearchHelp.REACH.before);
  assert.equal(Ground.AIRPORT_AFTER, SearchHelp.REACH.after);
  assert.deepEqual([Ground.AIRPORT_BEFORE, Ground.AIRPORT_AFTER], [S.AIRPORT_BEFORE, S.AIRPORT_AFTER]);
});

test('Ground: text čipu, délka cesty, převod spoje a odhadu na úsek cesty, cena za všechny', () => {
  // běžná cena (co typicky zaplatíš v daný den), „od“ jen v popisku a ve srovnání
  assert.equal(Ground.chipText({ min: 260, czk: 299, typ: 450 }), '~4\u00a0h\u00a020 · běžně ~450 Kč');
  // zpáteční hledání: cena tam i zpět jako u letenek vedle čipu
  assert.equal(Ground.chipText({ min: 260, czk: 299, typ: 450 }, true), '~4\u00a0h\u00a020 · tam\u00a0i\u00a0zpět\u00a0běžně\u00a0~900\u00a0Kč');
  // starší uložený výsledek bez běžné ceny: „od“ jako dřív
  assert.equal(Ground.chipText({ min: 260, czk: 299 }), '~4\u00a0h\u00a020 · od ~299 Kč');
  assert.equal(Ground.chipText({ min: 260, czk: 299 }, true), '~4\u00a0h\u00a020 · tam\u00a0i\u00a0zpět\u00a0od\u00a0~598\u00a0Kč');
  // cena s „od“: stejné ceny jen běžně, tam i zpět ×2
  assert.equal(Ground.priceTxt({ czk: 299, typ: 450 }), 'běžně ~450\u00a0Kč (od ~299\u00a0Kč)');
  assert.equal(Ground.priceTxt({ czk: 299, typ: 450 }, 2), 'běžně ~900\u00a0Kč (od ~598\u00a0Kč)');
  assert.equal(Ground.priceTxt({ czk: 249, typ: 249 }), 'běžně ~249\u00a0Kč');
  assert.equal(Ground.priceTxt({ czk: 299 }), 'od ~299\u00a0Kč');
  assert.deepEqual([Ground.typOf({ czk: 299, typ: 450 }), Ground.typOf({ czk: 299 }), Ground.typOf(null)], [450, 299, 0]);
  assert.equal(Ground.hm(45), '45\u00a0min');
  assert.equal(Ground.hm(720), '12\u00a0h');
  assert.equal(Ground.hm(65), '1\u00a0h\u00a005');
  assert.match(Ground.basisTxt('measured'), /skutečných spojů/);
  assert.match(Ground.basisTxt('distance'), /vzdálenosti/);
  assert.match(Ground.basisTxt('distance', 'Alpy'), /přes Alpy déle/);
  assert.match(Ground.basisTxt('distance', 'Dinárské hory'), /přes hory déle/);
  const l = plain(Ground.legFromLive(live(), '2026-11-10'));
  assert.deepEqual(l, { source: 'regiojet', id: '8730597632', date: '2026-11-10', dep: '2026-11-10T06:01', arr: '2026-11-10T10:21', min: 260, czk: 299, kinds: ['TRAIN'], transfers: 0, fromStation: 'hl.n.', toStation: 'Wien Hbf' });
  const e = plain(Ground.legFromEst('2026-11-14', { minutes: 234, czk: 299, basis: 'measured' }));
  assert.deepEqual([e.source, e.date, e.dep, e.min, e.czk, e.fromCzk], ['estimate', '2026-11-14', null, 234, 299, undefined], 'starší odhad: od');
  // odhad s běžnou cenou: do ceny cesty jde běžná, „od“ jen pro popisek
  const et = plain(Ground.legFromEst('2026-11-14', { minutes: 371, czk: 399, typ: 569, basis: 'measured' }));
  assert.deepEqual([et.czk, et.fromCzk], [569, 399]);
  assert.equal(Ground.tripCzk({ out: et, back: null }, 2), 569 * 2);
  assert.equal(Ground.tripCzk({ out: l, back: e }, 2), (299 + 299) * 2);
  assert.equal(Ground.legTxt(l), '10. 11. 06:01 → 10:21 · 4\u00a0h\u00a020 · vlak, přímý');
  assert.equal(Ground.legTxt({ ...l, arr: '2026-11-11T04:00', transfers: 1, kinds: ['TRAIN', 'BUS'] }), '10. 11. 06:01 → 04:00 +1 · 4\u00a0h\u00a020 · vlak + bus, 1× přestup');
  assert.match(Ground.legTxt(e), /odhad/);
});

test('Ground: HTML spojů a odkazů – cizí texty escapované, odkazy jen http(s), štítky odhad / živé ceny / jen odkaz', () => {
  const j = {
    est: { minutes: 234, czk: 299, basis: 'measured' },
    links: [{ id: 'regiojet', name: 'RegioJet', url: 'https://regiojet.cz/?x=1' }, { id: 'flixbus', name: `Flix${XSS}`, url: 'javascript:alert(1)' }, { id: 'idos', name: 'IDOS', url: 'https://idos.cz/' }],
    live: { ok: true, count: 2, items: [live({ fromStation: XSS, toStation: 'Wien Hbf' }), live({ id: 'x2', dep: '2026-11-10T23:00', arr: '2026-11-11T04:00', priceFrom: null, bookable: false, seats: 0 })] },
  };
  const html = Ground.liveHtml(j);
  assert.ok(!html.includes('<img'), 'název zastávky escapovaný');
  assert.match(html, /RegioJet – živé ceny/);
  assert.match(html, /vyprodáno/);
  assert.match(html, /<small>\+1<\/small>/, 'příjezd další den');
  assert.match(html, /href="https:\/\/regiojet\.cz\/\?x=1"/);
  const links = Ground.linksHtml(j.links);
  assert.ok(!links.includes('javascript:'), 'javascript: odkaz neprojde');
  assert.ok(!links.includes('<img'));
  assert.match(links, /FlixBus|Flix/);
  assert.match(links, /jen odkaz/);
  // Výběr spoje v průvodci: přepínače, vyprodaný spoj nejde vybrat, „ponechat odhad“
  const sel = Ground.liveHtml(j, { sel: 'ov-out', picked: '8730597632' });
  assert.match(sel, /type="radio" name="ov-out" value="8730597632" checked/);
  assert.match(sel, /value="x2"\s+disabled/);
  assert.match(sel, /value="" >|value=""\s*>/, 'odhad bez výběru');
  // Bez živých dat: vysvětlení a odhad
  const off = Ground.liveHtml({ est: j.est, live: { ok: false, error: `RegioJet ${XSS} vypnutý` } });
  assert.match(off, /odhad/);
  assert.ok(!off.includes('<img'));
  assert.match(off, /<b>od ~299\u00a0Kč<\/b>/, 'starší odhad bez běžné ceny');
  // řádek odhadu s běžnou cenou: běžně tučně, od pod ní
  const typ = Ground.estRow({ minutes: 371, czk: 399, typ: 569, basis: 'measured' });
  assert.match(typ, /<b>běžně ~569\u00a0Kč<\/b><small>od ~399\u00a0Kč · odhad<\/small>/);
  assert.match(Ground.estRow({ minutes: 234, czk: 249, typ: 249, basis: 'measured' }), /<b>běžně ~249\u00a0Kč<\/b><small>odhad<\/small>/);
  assert.match(typ, /skutečných spojů a cen z 15\. 10\./);
});

test('Ground: poslední volná místa a „další spoje“ v českých tvarech (1 místo, 3 místa, 12 míst; další 1 spoj, další 3 spoje, dalších 5 spojů)', () => {
  const seats = n => Ground.connRow(live({ seats: n })).match(/<span class="warn">([^<]*)<\/span>/)[1];
  assert.deepEqual([1, 3, 12].map(seats), ['1 místo', '3 místa', '12 míst']);
  assert.ok(!Ground.connRow(live({ seats: 339 })).includes('class="warn"'), 'dost míst – bez upozornění');
  const more = n => Ground.liveHtml({ est: null, live: { ok: true, count: 2 + n, items: Array.from({ length: 2 + n }, (_, i) => live({ id: `s${i}` })) } }, { max: 2 })
    .match(/gc-more">([^<]*)</)[1];
  assert.deepEqual([1, 3, 5].map(more), ['a další 1 spoj na webu RegioJetu', 'a další 3 spoje na webu RegioJetu', 'a dalších 5 spojů na webu RegioJetu']);
});

test('SearchHelp: blízký cíl s málo lety → nabídka vlaku/busu; daleký cíl ne; jen filtry času → ne', () => {
  const form = { from: [{ id: 'ap:PRG', label: 'Praha' }], to: [{ id: 'ap:VIE', label: 'Vídeň', type: 'airport' }], dateMode: 'exact', xOut: '2026-11-10', xBack: '2026-11-14', xFlex: 0, trip: 'return', radius: 100 };
  const res = { mode: 'route', groups: [], top: [], destination: { kind: 'airports' }, destinationLabels: [{ id: 'ap:VIE', cc: 'AT' }], ground: { min: 234, czk: 299, worth: true, q: { from: 'ap:PRG', to: 'ap:VIE' } } };
  const acts = SearchHelp.smartActions(form, res, { today: '2026-10-06' });
  assert.equal(acts[0].key, 'ground');
  assert.equal(acts[0].ground, true);
  assert.equal(acts[0].label, 'Vlakem/busem ~3\u00a0h\u00a054 · tam i zpět od ~598 Kč (odhad)', 'zpáteční: cena jako ve srovnání nad nápovědou');
  assert.equal(SearchHelp.smartActions({ ...form, trip: 'oneway', xBack: null }, res, { today: '2026-10-06' })[0].label, 'Vlakem/busem ~3\u00a0h\u00a054 · od ~299 Kč (odhad)');
  // s běžnou cenou (nový server): běžně, tam i zpět ×2
  const rt = { ...res, ground: { ...res.ground, czk: 249, typ: 279 } };
  assert.equal(SearchHelp.smartActions(form, rt, { today: '2026-10-06' })[0].label, 'Vlakem/busem ~3\u00a0h\u00a054 · tam i zpět běžně ~558 Kč (odhad)');
  assert.equal(SearchHelp.smartActions({ ...form, trip: 'oneway', xBack: null }, rt, { today: '2026-10-06' })[0].label, 'Vlakem/busem ~3\u00a0h\u00a054 · běžně ~279 Kč (odhad)');
  // nevýhodné (dlouhé) a lety existují → nenabízet; žádné lety → nabídnout i delší cestu
  const slow = { ...res, ground: { ...res.ground, worth: false, min: 700 }, groups: [{ best: {} }] };
  assert.ok(!SearchHelp.smartActions(form, slow, { today: '2026-10-06' }).some((a) => a.key === 'ground'));
  assert.ok(SearchHelp.smartActions(form, { ...slow, groups: [] }, { today: '2026-10-06' }).some((a) => a.key === 'ground'));
  assert.ok(!SearchHelp.smartActions(form, { ...res, ground: null }, { today: '2026-10-06' }).some((a) => a.key === 'ground'), 'Lisabon apod. bez odhadu');
  // filtry času přednost (skryly nabídky)
  const chips = [{ key: 'tOut', label: 'odlet ráno', hidden: 3, time: true }];
  const t = SearchHelp.smartActions(form, res, { today: '2026-10-06', time: { chips, any: 3 } });
  assert.equal(t[0].clear, 'tOut');
  assert.equal(t[1].key, 'ground');
});

/* ---------- průvodce cestou: vlak/bus místo letu ---------- */
const leg = (from, to, date, dep, arr, fromTz, toTz) => ({
  from, to, date, dep: `${date}T${dep}:00`, arr: `${date}T${arr}:00`, hasTime: true, fromTz, toTz, carrier: 'DA', carrierName: 'Demo Air', flightNo: 'DA 1', provider: 'demo-air', bookUrl: 'https://air.example/book',
});
const OV = () => ({
  on: true, q: { from: 'geo:50.0755,14.4378|Praha', to: 'ap:VIE' }, km: 252, est: { minutes: 234, czk: 299, basis: 'measured' },
  from: { label: 'Praha', cc: 'CZ', lat: 50.08, lon: 14.43, tz: 'Europe/Prague', regiojet: true, flixbus: true },
  to: { label: 'Vídeň', cc: 'AT', lat: 48.19, lon: 16.38, tz: 'Europe/Vienna', regiojet: true, flixbus: true },
  out: { source: 'regiojet', id: '8730597632', date: '2026-11-11', dep: '2026-11-11T06:01', arr: '2026-11-11T10:21', min: 260, czk: 299, kinds: ['TRAIN'], transfers: 0, fromStation: 'hl.n.', toStation: 'Wien Hbf' },
  back: { source: 'estimate', id: '', date: '2026-11-15', dep: null, arr: null, min: 234, czk: 299, kinds: [], transfers: null, fromStation: '', toStation: '' },
  links: { out: [{ id: 'regiojet', name: 'RegioJet', url: 'https://regiojet.cz/?departureDate=2026-11-11' }, { id: 'idos', name: 'IDOS', url: 'https://idos.cz/x' }], back: [{ id: 'flixbus', name: 'FlixBus', url: 'https://shop.flixbus.cz/search?rideDate=15.11.2026' }] },
});
function trip(over = {}) {
  return {
    v: 1, adults: 2, bags: 'cabin', nightsOneWay: 3, booked: {}, step: 'summary',
    flight: { out: leg('PRG', 'VIE', '2026-11-10', '07:00', '08:00', 'Europe/Prague', 'Europe/Vienna'), back: leg('VIE', 'PRG', '2026-11-14', '19:00', '20:00', 'Europe/Vienna', 'Europe/Prague'), flightCzk: 3000, groundCzk: 200, bagCzk: 900 },
    dest: { label: 'Vídeň', country: 'Rakousko', cc: 'AT', lat: 48.11, lon: 16.57 }, ground: { out: { minutes: 40 } },
    groundRef: { q: { from: 'geo:50.0755,14.4378|Praha', to: 'ap:VIE' }, km: 252, min: 234, czk: 299, basis: 'measured', worth: true, rule: 'time', reason: 'Vlakem/busem ~3 h 54', from: 'Praha', to: 'Vídeň' },
    stay: { mode: 'manual', name: 'Hotel', totalCzk: 8000 }, car: null, plan: null, overland: OV(), ...over,
  };
}

test('trip: vlak/bus místo letu – cena bez letenek, zavazadel a cesty na letiště; termíny podle spojů', () => {
  const t = trip();
  const c = Trip.costs(t);
  assert.deepEqual([c.flights, c.bags, c.ground, c.overland], [0, 0, 0, (299 + 299) * 2]);
  assert.equal(c.total, 1196 + 8000);
  assert.deepEqual(plain(Trip.stayDates(t)), { checkin: '2026-11-11', checkout: '2026-11-15', nights: 4 }, 'termín podle vlaku, ne letu');
  // vypnuto → zase let (data vlaku zůstanou)
  const fly = trip({ overland: { ...OV(), on: false } });
  assert.deepEqual([Trip.costs(fly).flights, Trip.costs(fly).bags, Trip.costs(fly).overland], [6000, 1800, 0]);
  assert.deepEqual(plain(Trip.stayDates(fly)), { checkin: '2026-11-10', checkout: '2026-11-14', nights: 4 });
  // jen tam: pobyt podle počtu nocí
  const one = trip({ overland: { ...OV(), back: null } });
  assert.deepEqual(plain(Trip.stayDates(one)), { checkin: '2026-11-11', checkout: '2026-11-14', nights: 3 });
  assert.equal(Trip.costs(one).overland, 598);
  // víc míst: termíny navazují na spoj tam a zpět
  const multi = trip({ route: { mode: 'multi', transport: 'transit', bases: [{ name: 'Vídeň', lat: 48.2, lon: 16.37, nights: 2 }, { name: 'Salcburk', lat: 47.8, lon: 13.04, nights: 2 }], transfers: [], legs: {} } });
  assert.deepEqual(plain(Trip.baseDates(multi)), [{ checkin: '2026-11-11', checkout: '2026-11-13', nights: 2 }, { checkin: '2026-11-13', checkout: '2026-11-15', nights: 2 }]);
});

test('trip: kalendář s vlakem/busem – spoj s časem v pásmech měst, odhad jako celodenní; žádný let', () => {
  const t = trip();
  const ev = plain(Trip.calendarEvents(t));
  assert.ok(!ev.some((e) => e.title.startsWith('✈️')), 'let se do kalendáře nedá');
  const g = ev.filter((e) => /^🚆/.test(e.title));
  assert.equal(g.length, 2);
  assert.deepEqual([g[0].title, g[0].start, g[0].tz, g[0].end, g[0].endTz], ['🚆 Praha → Vídeň · RegioJet (vlak)', '2026-11-11T06:01', 'Europe/Prague', '2026-11-11T10:21', 'Europe/Vienna']);
  assert.match(g[0].description, /Odjezd 06:01 místního času \(Praha – hl\.n\.\)/);
  assert.equal(g[0].url, 'https://regiojet.cz/?departureDate=2026-11-11');
  assert.deepEqual([g[1].title, g[1].start], ['🚆 Vídeň → Praha (vlak / bus)', '2026-11-15']);
  assert.match(g[1].description, /ověř u dopravce/);
  assert.equal(g[1].url, 'https://shop.flixbus.cz/search?rideDate=15.11.2026', 'odhad → první odkaz zpět');
  const ics = Ics.build(Trip.calendarEvents(t), { now: Date.UTC(2026, 9, 5) });
  assert.ok(ics.includes('DTSTART:20261111T050100Z\r\nDTEND:20261111T092100Z'), '06:01 v Praze = 05:01 UTC, příjezd 10:21 ve Vídni');
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261115'));
  const te = plain(Trip.tripEvent(t));
  assert.equal(te.start, '2026-11-11');
  assert.equal(te.end, '2026-11-15');
  assert.match(te.description, /🚆 Praha → Vídeň 06:01 → 10:21/);
  assert.ok(!/✈️/.test(te.description));
});

test('sanitizeTrip: vlak/bus ze sdíleného odkazu – škodlivé texty, odkazy, data a čísla', () => {
  const raw = trip();
  raw.overland.from.label = `${XSS}Praha`;
  raw.overland.to.tz = 'Europe/../../etc/passwd';
  raw.overland.out.fromStation = XSS;
  raw.overland.out.czk = 1e9;
  raw.overland.out.kinds = ['TRAIN', 'PLANE', '<b>'];
  raw.overland.out.id = 'x" onclick="1';
  raw.overland.back.date = '2026-11-01'; // před cestou tam
  raw.overland.links.out.push({ id: 'evil', name: 'x', url: 'https://evil.example' }, { id: 'idos', name: 'IDOS', url: 'javascript:alert(1)' });
  raw.overland.q = { from: 'cc:CZ', to: 'ap:VIE' };
  raw.overland.extra = { deep: 1 };
  raw.groundRef.q.to = 'ap:VIE<script>';
  const t = Trip.sanitizeTrip(JSON.parse(JSON.stringify(raw)));
  const o = plain(t.overland);
  assert.equal(o.on, true);
  assert.ok(!/[<>"'`]/.test(o.from.label));
  assert.equal(o.to.tz, null);
  assert.ok(!/[<>"'`]/.test(o.out.fromStation));
  assert.equal(o.out.czk, 0, 'nesmyslná cena');
  assert.deepEqual(o.out.kinds, ['TRAIN']);
  assert.equal(o.out.id, '');
  assert.equal(o.back, null, 'návrat před cestou tam');
  assert.deepEqual(o.links.out.map((l) => l.id), ['regiojet', 'idos'], 'neznámý dopravce a javascript: pryč');
  assert.ok(o.links.out.every((l) => /^https:\/\//.test(l.url)), 'jen https odkazy');
  assert.ok(!o.links.out.some((l) => l.id === 'evil'));
  assert.equal(o.q, null, 'země jako místo neprojde');
  assert.equal(o.extra, undefined);
  assert.equal(t.groundRef.q.to, 'ap:VIEscript', 'clean() odstraní znaky HTML');
  // poškozené → bez vlaku (let zůstane)
  for (const bad of [5, 'x', { on: true }, { ...OV(), out: { date: 'zítra' } }, { ...OV(), from: { label: 'x', lat: 999, lon: 1 } }]) {
    assert.equal(Trip.sanitizeTrip(JSON.parse(JSON.stringify(trip({ overland: bad })))).overland, null);
  }
  // spoj bez času příjezdu → odhad (jen den)
  const half = trip();
  half.overland.out.arr = null;
  const h = plain(Trip.sanitizeTrip(JSON.parse(JSON.stringify(half))).overland.out);
  assert.deepEqual([h.source, h.dep, h.arr, h.date], ['estimate', null, null, '2026-11-11']);
  // stará cesta bez vlaku projde jako dřív
  const old = trip();
  delete old.overland;
  delete old.groundRef;
  const so = Trip.sanitizeTrip(JSON.parse(JSON.stringify(old)));
  assert.equal(so.overland, null);
  assert.equal(Trip.costs(so).flights, 6000);
  // DEMO spoj zůstane označený (kalendář: „RegioJet DEMO“), u odhadu příznak nedává smysl
  const demo = trip();
  demo.overland.out.demo = true;
  demo.overland.back.demo = true;
  const sd = Trip.sanitizeTrip(JSON.parse(JSON.stringify(demo)));
  assert.deepEqual([sd.overland.out.demo, sd.overland.back.demo], [true, undefined]);
  assert.equal(plain(Trip.calendarEvents(sd))[0].title, '🚆 Praha → Vídeň · RegioJet DEMO (vlak)');
});

test('PlanShare + Ics: plán s vlakem/busem (#plan=) – úseky projdou kontrolou a dají události kalendáře', () => {
  const plan = {
    name: 'Vídeň 11.11.', dest: 'Vídeň', start: '2026-11-11', end: '2026-11-15', pax: 2, flight: '🚆 Praha→Vídeň 11.11. 06:01 (RegioJet, vlak)',
    ground: [
      { from: `Praha${XSS}`, to: 'Vídeň', date: '2026-11-11', dep: '2026-11-11T06:01', arr: '2026-11-11T10:21', fromTz: 'Europe/Prague', toTz: 'Europe/Vienna', kind: 'vlak', carrier: 'RegioJet', min: 260, fromStation: 'hl.n.', toStation: 'Wien Hbf' },
      { from: 'Vídeň', to: 'Praha', date: '2026-11-15', dep: null, kind: 'vlak / bus', min: 234 },
      { from: 'X', to: 'Y', date: 'zítra' }, 'nic',
    ],
  };
  const p = PlanShare.decode(PlanShare.encode(plan));
  assert.equal(p.ground.length, 2);
  assert.ok(!/[<>"'`]/.test(p.ground[0].from));
  assert.deepEqual([p.ground[0].dep, p.ground[0].fromTz, p.ground[1].dep, p.ground[1].date], ['2026-11-11T06:01', 'Europe/Prague', null, '2026-11-15']);
  const ev = Ics.groundEvent(p.ground[0], { note: 'Vídeň' });
  assert.equal(ev.start, '2026-11-11T06:01');
  assert.equal(ev.tz, 'Europe/Prague');
  const ics = Ics.build([ev, Ics.groundEvent(p.ground[1])], { now: Date.UTC(2026, 9, 5) });
  assert.ok(ics.includes('DTSTART:20261111T050100Z'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261115'));
  assert.match(ics, /SUMMARY:🚆 Vídeň → Praha \(vlak \/ bus\)/);
  // plán bez vlaku se nemění
  assert.equal(PlanShare.decode(PlanShare.encode({ name: 'x', start: '2026-11-11' })).ground, undefined);
});

test('Let s přestupem z cache bez známého příletu: plánovač, sdílený odkaz i kalendář přílet nevymýšlí', () => {
  const l = { from: 'PRG', to: 'BCN', date: '2026-10-30', dep: '2026-10-30T20:30:00', arr: null, arrEst: false, arrUnknown: true, hasTime: true, stops: 1, durationMin: null, fromTz: 'Europe/Prague', toTz: 'Europe/Madrid', carrier: 'U2', carrierName: 'easyJet' };
  const b = plain(Trip.legBrief(l));
  assert.deepEqual([b.arr, b.arrUnknown, b.durationMin], [null, true, null]);
  assert.equal(Trip.legBrief({ ...l, arrUnknown: undefined }).arrUnknown, undefined, 'jen u neznámého příletu');
  const p = PlanShare.decode(PlanShare.encode({ name: 'Barcelona', start: '2026-10-30', legs: [b] }));
  assert.deepEqual([p.legs[0].arr, p.legs[0].arrUnknown], [null, true]);
  assert.match(Ics.flightEvent(p.legs[0]).description, /Přílet neznámý \(let s přestupem z cache\)/);
});

test('Ground.load: stejný dotaz se 10 min neopakuje (překreslení výsledků), chyba ani „RegioJet nejde“ se nepamatuje', async () => {
  const calls = [];
  let reply = { status: 200, body: { est: { minutes: 234 }, live: { ok: true, items: [] } } };
  CTX.fetch = async (url) => {
    calls.push(url);
    const r = reply;
    return { ok: r.status === 200, status: r.status, json: async () => r.body };
  };
  const q = { from: 'ap:PRG', to: 'ap:VIE', date: '2026-11-10', adults: 2, flightCzk: null };
  const a = await Ground.load(q);
  const b = await Ground.load({ ...q });
  assert.equal(calls.length, 1, 'podruhé z paměti');
  assert.equal(a, b);
  assert.equal(calls[0], 'api/ground?from=ap%3APRG&to=ap%3AVIE&date=2026-11-10&adults=2', 'prázdné parametry vynechané');
  await Ground.load({ ...q, date: '2026-11-11' });
  assert.equal(calls.length, 2, 'jiný den = nový dotaz');
  // RegioJet neodpověděl / limit → příště znovu
  reply = { status: 200, body: { est: {}, live: { ok: false, busy: true, error: 'limit' } } };
  await Ground.load({ ...q, date: '2026-11-12' });
  await new Promise((r) => setTimeout(r, 0));
  await Ground.load({ ...q, date: '2026-11-12' });
  assert.equal(calls.length, 4);
  // vypnuto (REGIOJET_LIVE=0) se pamatuje – odpověď se nezmění
  reply = { status: 200, body: { est: {}, live: { ok: false, off: true } } };
  await Ground.load({ ...q, date: '2026-11-13' });
  await new Promise((r) => setTimeout(r, 0));
  await Ground.load({ ...q, date: '2026-11-13' });
  assert.equal(calls.length, 5);
  // chyba serveru: výjimka s českou zprávou a bez paměti
  reply = { status: 400, body: { error: 'Neplatné datum' } };
  await assert.rejects(Ground.load({ ...q, date: '2026-11-14' }), /Neplatné datum/);
  await new Promise((r) => setTimeout(r, 0));
  await assert.rejects(Ground.load({ ...q, date: '2026-11-14' }), /Neplatné datum/);
  assert.equal(calls.length, 7);
  delete CTX.fetch;
});

test('Ground.debounce: šipky v poli data pošlou jeden dotaz až po chvíli klidu', async () => {
  const got = [];
  CTX.setTimeout = setTimeout;
  CTX.clearTimeout = clearTimeout;
  const f = Ground.debounce((w, d) => got.push(`${w} ${d}`), 30);
  for (const d of ['2026-11-10', '2026-11-11', '2026-11-12']) f('out', d);
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(got, ['out 2026-11-12']);
});

test('sanitizeTrip: doprava na letiště ze sdíleného odkazu – autem, veřejnou dopravou, starší odkaz bez pole', () => {
  const san = (over) => Trip.sanitizeTrip(JSON.parse(JSON.stringify(trip({ overland: null, ...over }))));
  assert.equal(san({ groundMode: 'car' }).groundMode, 'car');
  assert.equal(san({}).groundMode, 'transit', 'starší odkaz = veřejnou dopravou');
  assert.equal(san({ groundMode: '<img src=x>' }).groundMode, 'transit');
  // cena dopravy na letiště (autem i s parkováním) zůstává v ceně cesty
  assert.equal(Trip.costs(san({ groundMode: 'car' })).ground, 400);
  // pohon auta: jen známé hodnoty, veřejnou dopravou žádný; starší odkaz bez pole = „palivo“
  assert.equal(san({ groundMode: 'car', carFuel: 'ev' }).carFuel, 'ev');
  assert.equal(san({ groundMode: 'car', carFuel: 'petrol' }).carFuel, 'petrol');
  for (const bad of ['<img src=x>', 'constructor', '__proto__', 7, ['ev'], { ev: 1 }]) assert.equal(san({ groundMode: 'car', carFuel: bad }).carFuel, null, String(bad));
  assert.equal(san({ groundMode: 'transit', carFuel: 'ev' }).carFuel, null);
  assert.equal(san({ groundMode: 'car' }).carFuel, null);
});

test('průvodce cestou: souhrn a průběh cesty autem uvádí pohon (nafta, benzín, elektroauto), veřejnou dopravou beze změny', () => {
  const g = (over) => plain(Trip.groundLines(Trip.sanitizeTrip(plain(trip({ overland: null, ground: { out: { minutes: 45 }, back: { minutes: 50 } }, ...over })))));
  assert.deepEqual(g({ groundMode: 'car', carFuel: 'diesel' }), {
    icon: '🚗', row: 'Autem na letiště a zpět (nafta, parkování, odhad)',
    out: 'Autem na letiště PRG (nafta, ~45\u00a0min, odhad)', back: 'Autem z letiště PRG domů (nafta, ~50\u00a0min)',
  });
  assert.equal(g({ groundMode: 'car', carFuel: 'petrol' }).row, 'Autem na letiště a zpět (benzín, parkování, odhad)');
  assert.deepEqual(g({ groundMode: 'car', carFuel: 'ev' }), {
    icon: '🚗', row: 'Elektroautem na letiště a zpět (nabíjení, parkování, odhad)',
    out: 'Elektroautem na letiště PRG (~45\u00a0min, odhad)', back: 'Elektroautem z letiště PRG domů (~50\u00a0min)',
  });
  // starší cesta autem bez pohonu
  assert.deepEqual([g({ groundMode: 'car' }).row, g({ groundMode: 'car' }).out], ['Autem na letiště a zpět (palivo, parkování, odhad)', 'Autem na letiště PRG (palivo, ~45\u00a0min, odhad)']);
  assert.deepEqual(g({ groundMode: 'transit' }), {
    icon: '🚆', row: 'Doprava na letiště a zpět (odhad)', out: 'Cesta na letiště PRG (~45\u00a0min, odhad)', back: 'Cesta z letiště PRG domů (~50\u00a0min)',
  });
  // jen tam, cesta na letiště neznámá
  const oneWay = plain(Trip.groundLines(Trip.sanitizeTrip(plain(trip({ overland: null, groundMode: 'car', carFuel: 'ev', ground: {}, flight: { ...trip().flight, back: null } })))));
  assert.deepEqual(oneWay, { icon: '🚗', row: 'Elektroautem na letiště (nabíjení, parkování, odhad)', out: null, back: null });
});

test('průvodce cestou: odhad vlaku/busu za běžnou cenu („od“ jen v popisku) a 🏠 vlastní cena na letiště v souhrnu', () => {
  // výběr „ponechat odhad“: do ceny cesty běžná cena, „od“ zůstane pro popisek i po sdíleném odkazu / záloze
  const est = { minutes: 371, czk: 399, typ: 569, basis: 'measured' };
  const back = plain(Ground.legFromEst('2026-11-15', est));
  const t = trip({ overland: { ...OV(), est, back } });
  assert.equal(Trip.costs(t).overland, (299 + 569) * 2, 'spoj RegioJetu přesně, odhad zpět běžně');
  const s = plain(Trip.sanitizeTrip(plain(t)));
  assert.deepEqual([s.overland.est.typ, s.overland.back.czk, s.overland.back.fromCzk, s.overland.out.fromCzk], [569, 569, 399, undefined]);
  // spoj RegioJetu „od“ nemá (cena je přesná); nesmyslné „od“ pryč; starší cesta bez běžné ceny projde jako dřív
  const bad = trip({ overland: { ...OV(), out: { ...OV().out, fromCzk: 100 }, back: { ...back, fromCzk: 'x' } } });
  const sb = plain(Trip.sanitizeTrip(plain(bad)).overland);
  assert.deepEqual([sb.out.fromCzk, sb.back.fromCzk], [undefined, undefined]);
  assert.equal(plain(Trip.sanitizeTrip(plain(trip())).overland.est).typ, undefined);
  // nabídka „Nebo vlakem / busem“ z hledání nese běžnou cenu (groundRef.typ)
  assert.equal(plain(Trip.sanitizeTrip(plain(trip({ groundRef: { ...trip().groundRef, typ: 349 } }))).groundRef).typ, 349);
  // 🏠 vlastní cena na letiště (veřejnou dopravou) místo „odhad“ – u obou směrů, u jednoho „vlastní cena a odhad“
  const g = (ground) => plain(Trip.groundLines(Trip.sanitizeTrip(plain(trip({ overland: null, ground })))));
  assert.equal(g({ out: { minutes: 45, own: true }, back: { minutes: 50, own: true } }).row, 'Doprava na letiště a zpět (vlastní cena)');
  assert.equal(g({ out: { minutes: 45, own: true }, back: { minutes: 50 } }).row, 'Doprava na letiště a zpět (vlastní cena a odhad)');
  assert.equal(g({ out: { minutes: 45 }, back: { minutes: 50 } }).row, 'Doprava na letiště a zpět (odhad)');
  assert.equal(g({ out: { minutes: 45, own: true }, back: { minutes: 50, own: true } }).out, 'Cesta na letiště PRG (~45\u00a0min, odhad)', 'čas zůstává odhad');
  // hlavní úsek z rozpisu (vlakem do Pardubic) je vidět i na telefonu – jen tam; autem ne
  const bd = [{ k: 'home', label: 'MHD na nádraží (PID)', czk: 40 }, { k: 'intercity', label: 'Praha → Pardubice vlakem / busem', czk: 170 }, { k: 'access', label: 'MHD / bus', czk: 30 }];
  const via = g({ out: { minutes: 130, breakdown: bd }, back: { minutes: 130, breakdown: bd } });
  assert.deepEqual([via.out, via.back], ['Cesta na letiště PRG (Praha → Pardubice vlakem / busem, ~2\u00a0h 10\u00a0min, odhad)', 'Cesta z letiště PRG domů (~2\u00a0h 10\u00a0min)']);
  assert.equal(Trip.groundLines(Trip.sanitizeTrip(plain(trip({ overland: null, groundMode: 'car', ground: { out: { minutes: 45, breakdown: bd } } })))).out, 'Autem na letiště PRG (palivo, ~45\u00a0min, odhad)');
  assert.equal(g({ out: { minutes: 45, breakdown: [{ k: 'intercity', label: '<img src=x> Brno → Vídeň' }] } }).out, 'Cesta na letiště PRG (img src=x Brno → Vídeň, ~45\u00a0min, odhad)');
});

test('trip: proběhlá cesta v průvodci – poznámka „už proběhla“ s ✈️ Nová cesta; dnešní a budoucí ani sdílená ne', () => {
  // vracející se uživatel: průvodce ukazoval Shrnutí staré cesty jako před odletem
  const fly = trip({ overland: { ...OV(), on: false } }); // návrat 14. 11. 2026
  const past = Trip.pastHtml(fly, '2026-11-15');
  assert.match(past, /Tahle cesta už proběhla<\/b> \(návrat [^)]*14[^)]*\)/);
  assert.match(past, /id="tripPastNew"/);
  assert.equal(Trip.pastHtml(fly, '2026-11-14'), '', 'den návratu ještě běží');
  assert.equal(Trip.pastHtml(fly, '2026-11-01'), '');
  assert.equal(Trip.pastHtml({ ...fly, shared: { on: '2026-10-01' } }, '2026-12-01'), '', 'sdílená má vlastní poznámku');
  // vlak místo letu: podle návratu vlakem (15. 11.)
  assert.equal(Trip.pastHtml(trip(), '2026-11-15'), '');
  assert.match(Trip.pastHtml(trip(), '2026-11-16'), /už proběhla/);
});

test('Lety, Mapa a Kalendář: bez poznámek ♡ Hlídat cenu a vlak/bus (jsou v Seznamu) – na telefonu mapa hned nahoře', () => {
  const fl = readFileSync(new URL('../public/js/flights.js', import.meta.url), 'utf8');
  assert.match(fl, /\$\{kidsHtml\(\)\}\$\{view\.mode === 'map' \|\| view\.mode === 'cal' \? '' : nudgeHtml\(\) \+ groundBanner\(res\)\}/);
  assert.ok(!/\$\{nudgeHtml\(\)\}\$\{groundBanner\(res\)\}/.test(fl), 'jinde se už neskládají natvrdo');
  // 🚆 Vlakem/busem z nápovědy „Málo výsledků?“ v Mapě a Kalendáři (panel se spoji tam není) přepne do Seznamu
  assert.match(fl, /a\.ground \? groundAct\(\)/);
  assert.match(fl, /function groundAct\(\) \{\s*if \(!\$\('#gndPanel'\) && \(view\.mode === 'map' \|\| view\.mode === 'cal'\)\) \{ view\.mode = legsOk\(lastResult\) && legsPref \? 'legs' : 'list'; rerender\(\); \}\s*showGround\(true\);/);
});

test('RegioJet bez smlouvy: „živé ceny“ slibuje banner jen se zapnutými živými spoji, vysvětlivky ani panel ne', () => {
  const fl = src('flights.js');
  assert.match(fl, /provOn\(health, 'regiojet'\) \? 'RegioJet – živé ceny po kliknutí' : 'RegioJet – jen odkaz'/);
  assert.equal(fl.split('živé ceny po kliknutí').length, 2, '„živé ceny“ jen v podmínce');
  assert.match(fl, /podle vzdálenosti a cen dopravců změřených v říjnu 2026/);
  assert.doesNotMatch(fl, /živých cen RegioJetu/);
  assert.match(src('ground.js'), /RegioJet, FlixBus, IDOS a Google Mapy jsou odkazy – spoje a ceny ověř tam\./);
});
