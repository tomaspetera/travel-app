// Cesta přes víc měst letadlem (3 a víc letů s návratem domů) v průvodci: místa trasy a noci podle letů, mezi místy
// let (t.flight.mid), ubytování a program pro každé místo, všechny lety ve shrnutí, kalendáři a plánovači.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), 'utf8');
function load(state = {}) {
  const ctx = { window: {}, URLSearchParams, TextEncoder, TextDecoder, btoa, atob, console, setTimeout: () => 0, clearTimeout() {} };
  vm.createContext(ctx);
  vm.runInContext(src('ics.js'), ctx, { filename: 'ics.js' });
  const helpers = src('app.js').match(/^const (esc|safeUrl|pad|fmtYMD|fmtDate|czk) = .*$/gm);
  assert.equal(helpers.length, 6);
  vm.runInContext(`const Ics = window.Ics;\n${helpers.join('\n')}
    var S = ${JSON.stringify(state)}, __els = {}, __all = {}, __toasts = [], __go = [];
    var $ = (s) => (__els[s] ||= { innerHTML: '', value: '', remove() {} });
    var $$ = (s) => __all[s] || [];
    var go = (v) => { __go.push(v); }; var save = () => {}; var flag = (cc) => '[' + cc + ']';
    var toast = (msg) => { __toasts.push(msg); }; var byIso = {}; var PACK = ['Pas'];
    window.scrollTo = () => {};`, ctx, { filename: 'app-helpers.js' });
  vm.runInContext(src('trip.js'), ctx, { filename: 'trip.js' });
  return ctx;
}
const plain = (x) => JSON.parse(JSON.stringify(x));
const sp = (s) => String(s).replace(/ /g, ' ');
const leg = (from, to, date, dep, arr, fromTz = 'Europe/Rome', toTz = 'Europe/Rome', arrDate = date) => ({
  from, to, date, dep: `${date}T${dep}:00`, arr: `${arrDate}T${arr}:00`, hasTime: true, fromTz, toTz, carrier: 'DA', carrierName: 'Demo Air', flightNo: 'DA 1', provider: 'demo-air', bookUrl: `https://air.example/${from}-${to}`,
});
const ROM = { key: 'ROM', id: 'metro:ROM', label: 'Řím (Itálie)', cc: 'IT', country: 'Itálie', lat: 41.9, lon: 12.5 };
const BCN = { key: 'BCN', id: 'ap:BCN', label: 'Barcelona', cc: 'ES', country: 'Španělsko', lat: 41.39, lon: 2.17 };
const OUT = leg('PRG', 'FCO', '2026-11-10', '10:00', '12:00', 'Europe/Prague');
const MID = leg('FCO', 'BCN', '2026-11-13', '07:35', '09:20', 'Europe/Rome', 'Europe/Madrid');
const BACK = leg('BCN', 'PRG', '2026-11-16', '18:10', '20:35', 'Europe/Madrid', 'Europe/Prague');
const ARR = {
  FCO: { iata: 'FCO', city: 'Řím', mode: 'train', how: 'vlak Leonardo Express', czk: 350, min: 32, basis: 'table', lat: 41.9, lon: 12.5 },
  BCN: { iata: 'BCN', city: 'Barcelona', mode: 'bus', how: 'autobus Aerobús', czk: 180, min: 35, basis: 'table', lat: 41.39, lon: 2.17 },
};
function begin(ctx, { mid = [MID], back = BACK, stops = [ROM, BCN] } = {}) {
  const t = { id: 'x', out: OUT, mid, back, flightCzk: 3000, groundCzk: 200, bagCzk: 0, arrCzk: 1060, perPersonCzk: 4260, totalCzk: 8520, provider: 'demo-air', combined: false, bookUrl: null, deal: { level: 'normal' } };
  ctx.window.Trip.start({ t, g: { dest: ROM }, result: { origins: [], query: { adults: 2, bags: 'none' }, home: null, arrivals: ARR }, stops });
  return ctx.S.trip;
}
function render(ctx, step) {
  ctx.S.trip.step = step;
  ctx.window.Trip.render();
  return sp(ctx.__els['#tripStep'].innerHTML);
}

test('cesta přes víc měst: jde do průvodce, jen když má každé město aspoň 1 noc a známou polohu', () => {
  const { Trip } = load().window;
  assert.equal(Trip.flyOk({ out: OUT, mid: [MID], back: BACK }, [ROM, BCN]), true);
  // přílet do Říma a týž den dál do Barcelony – v Římě žádná noc
  assert.equal(Trip.flyOk({ out: OUT, mid: [leg('FCO', 'BCN', '2026-11-10', '18:00', '20:00')], back: BACK }, [ROM, BCN]), false);
  // let neznámo kam (úsek „do Itálie“ s letem jinam) – bez polohy místa
  assert.equal(Trip.flyOk({ out: OUT, mid: [MID], back: BACK }, [null, BCN]), false);
});

test('cesta přes víc měst: trasa podle letů – místa, noci a termíny z letů, noc v letadle do žádného místa nepatří', () => {
  const c = load();
  const t = begin(c);
  assert.equal(t.route.fixed, 'flights');
  assert.deepEqual(plain(t.route.bases.map((b) => [b.name, b.nights, b.cc])), [['Řím', 3, 'IT'], ['Barcelona', 3, 'ES']]);
  assert.deepEqual(plain(c.window.Trip.baseDates(t)), [{ checkin: '2026-11-10', checkout: '2026-11-13', nights: 3 }, { checkin: '2026-11-13', checkout: '2026-11-16', nights: 3 }]);
  // mezi místy se letí – žádné přejezdy autem ani jízdenky
  assert.equal(c.window.Trip.costs(t).transfers, 0);
  // noční let mezi místy (odlet 13. 11. ve 23:00, přílet 14. 11. v 6:30): Řím do 13., Barcelona od 14.
  const c2 = load();
  const t2 = begin(c2, { mid: [leg('FCO', 'BCN', '2026-11-13', '23:00', '06:30', 'Europe/Rome', 'Europe/Madrid', '2026-11-14')] });
  assert.deepEqual(plain(c2.window.Trip.baseDates(t2)), [{ checkin: '2026-11-10', checkout: '2026-11-13', nights: 3 }, { checkin: '2026-11-14', checkout: '2026-11-16', nights: 2 }]);
  assert.deepEqual(plain(t2.route.bases.map((b) => b.nights)), [3, 2]);
  // program místa: od příletu do odletu dalšího letu
  assert.deepEqual(plain(c2.window.Trip.baseProgram(t2, 1)), { start: '2026-11-14', end: '2026-11-16', arrivalTime: '06:30', departureTime: '18:10' });
  assert.deepEqual(plain(c2.window.Trip.baseProgram(t2, 0)), { start: '2026-11-10', end: '2026-11-13', arrivalTime: '12:00', departureTime: '23:00' });
  // let po půlnoci (odlet 13. 11. v 0:30, přílet ve 2:15): pokoj v Barceloně od 12. večer → Řím jen do 12., noc 12./13.
  // se neplatí dvakrát; noci míst dají celý pobyt; program v Římě dál končí v den odletu
  const c3 = load();
  const t3 = begin(c3, { mid: [leg('FCO', 'BCN', '2026-11-13', '00:30', '02:15', 'Europe/Rome', 'Europe/Madrid')] });
  assert.deepEqual(plain(c3.window.Trip.baseDates(t3)), [{ checkin: '2026-11-10', checkout: '2026-11-12', nights: 2 }, { checkin: '2026-11-12', checkout: '2026-11-16', nights: 4 }]);
  assert.deepEqual(plain(t3.route.bases.map((b) => b.nights)), [2, 4]);
  assert.equal(c3.window.Trip.stayDates(t3).nights, 6);
  assert.deepEqual(plain(c3.window.Trip.baseProgram(t3, 0)), { start: '2026-11-10', end: '2026-11-13', arrivalTime: '12:00', departureTime: '00:30' });
  // odlet po půlnoci, přílet až ráno: noc v letadle dál do žádného místa nepatří
  const c4 = load();
  const t4 = begin(c4, { mid: [leg('FCO', 'BCN', '2026-11-13', '01:00', '07:00', 'Europe/Rome', 'Europe/Madrid')] });
  assert.deepEqual(plain(c4.window.Trip.baseDates(t4).map((d) => [d.checkin, d.checkout])), [['2026-11-10', '2026-11-13'], ['2026-11-13', '2026-11-16']]);
});

test('cesta přes víc měst: krok Let ukáže všechny lety bez živého ověření, Trasa je jen přehled, Auto radí půjčit jen na místě', () => {
  const c = load();
  begin(c);
  const f = render(c, 'flight');
  assert.match(f, /Vybrané lety \(3\)/);
  assert.match(f, /1\. let · /); assert.match(f, /2\. let · /); assert.match(f, /3\. let · /);
  assert.match(f, /Každý let je samostatná letenka/);
  assert.doesNotMatch(f, /tfVerify/, 'živé ověření umí jen tam a zpět');
  assert.equal(c.S.trip.verifiedAt, undefined);
  // pod cenou „Z letiště do města a zpět“ všechny sčítané úseky: přílet, odlet z Říma, přílet do Barcelony, návrat
  const rowsF = f.match(/Z letiště FCO → Řím|Řím → letiště FCO|Z letiště BCN → Barcelona|Barcelona → letiště BCN/g);
  assert.deepEqual(rowsF, ['Z letiště FCO → Řím', 'Řím → letiště FCO', 'Z letiště BCN → Barcelona', 'Barcelona → letiště BCN']);
  // hlavička: trasa přes dvě země – obě
  assert.match(sp(c.__els['#tripRoot'].innerHTML), /Itálie, Španělsko · /);
  const r = render(c, 'route');
  assert.match(r, /Trasa podle letů/);
  assert.match(r, /Řím.*3<\/b> noci.*2\. let FCO → BCN.*Barcelona.*3<\/b> noci/s);
  assert.doesNotMatch(r, /data-nm|data-del|rtQ/, 'místa ani noci se neupravují');
  const a = render(c, 'car');
  assert.match(a, /Mezi místy letíš/);
  assert.match(a, /id="carPu" value="FCO"/); assert.match(a, /id="carDo" value="FCO"/);
});

test('cesta přes víc měst: průběh cesty, kalendář, shrnutí a plánovač mají všechny lety (a cestu na letiště mezi nimi)', () => {
  const c = load();
  const t = begin(c);
  const rows = c.window.Trip.timeline(t).map((x) => `${x[0]} ${x[1]} ${sp(x[2]).replace(/<[^>]+>/g, '')}`);
  const i = rows.findIndex((x) => /✈️ FCO 07:35 → BCN 09:20 .*Řím → Barcelona/.test(x));
  assert.ok(i > 0, rows.join('\n'));
  assert.match(rows[i - 1], /^2026-11-13 🚆 Řím → letiště FCO · vlak Leonardo Express/);
  assert.match(rows[i - 2], /^2026-11-13 🚪 Z ubytování na letiště FCO vyraž nejpozději v 4:43.*brzy ráno/);
  assert.match(rows[i + 1], /^2026-11-13 🚌 Z letiště BCN → Barcelona/);
  assert.match(rows[i + 2], /^2026-11-13 🏨 Barcelona · 3 noci/);
  assert.ok(!rows.some((x) => /Přejezd/.test(x)));
  const ev = c.window.Trip.calendarEvents(t).map((e) => e.title);
  assert.equal(ev.filter((x) => /^✈️/.test(x)).length, 3, ev.join('\n'));
  assert.match(c.window.Trip.calendarEvents(t).find((e) => /FCO → BCN/.test(e.title)).description, /2\. let z 3 · Řím → Barcelona/);
  assert.ok(ev.includes('🚪 Vyraž na letiště FCO'));
  assert.ok(!ev.some((x) => /Přejezd/.test(x)));
  const s = render(c, 'summary');
  assert.match(s, /1\. Letenka PRG → FCO/); assert.match(s, /2\. Letenka FCO → BCN/); assert.match(s, /3\. Letenka BCN → PRG/);
  assert.match(s, /https:\/\/air\.example\/FCO-BCN/);
  // plánovač: všechny lety s časy, bez přejezdů mezi místy
  c.S.trips = [];
  c.__els['#sumSave'].onclick();
  const p = c.S.trips[0];
  assert.deepEqual(plain(p.legs.map((l) => `${l.from}-${l.to} ${l.dep}`)), ['PRG-FCO 2026-11-10T10:00', 'FCO-BCN 2026-11-13T07:35', 'BCN-PRG 2026-11-16T18:10']);
  assert.match(p.flight, /^1\. PRG→FCO .*, 2\. FCO→BCN .*, 3\. BCN→PRG .* · samostatné letenky$/);
  assert.match(p.notes, /Trasa: Řím \(3 noci\) → Barcelona \(3 noci\)/);
  assert.equal(p.dest, 'Řím → Barcelona');
  assert.match(p.name, /^Řím → Barcelona 10\.\s?11\./);
  assert.doesNotMatch(p.notes, /Přejezd/);
  assert.equal(p.wizard.flight.mid.length, 1);
});

test('cesta přes víc měst: let mezi místy po půlnoci – ubytování v dalším místě až pod příletem, ne nad „vyraž na letiště“', () => {
  // odlet 13. 11. v 0:30, přílet ve 2:15: pokoj v Barceloně od 12. (baseDates), v průběhu cesty ale až po příletu 13. 11.
  const c = load();
  const t = begin(c, { mid: [leg('FCO', 'BCN', '2026-11-13', '00:30', '02:15', 'Europe/Rome', 'Europe/Madrid')] });
  const rows = c.window.Trip.timeline(t).map((x) => `${x[0]} ${x[1]} ${sp(x[2]).replace(/<[^>]+>/g, '')}`);
  const i = rows.findIndex((x) => /🏨 Barcelona · 4 noci/.test(x));
  assert.match(rows[i] || '', /^2026-11-13 /, rows.join('\n'));
  assert.match(rows[i - 1], /^2026-11-13 🚌 Z letiště BCN → Barcelona/);
  assert.ok(rows.findIndex((x) => /🚪 Z ubytování na letiště FCO/.test(x)) < i);
});

test('cesta přes víc měst: odkaz a uložená cesta vrátí lety mezi místy i trasu podle letů; bez letů mezi místy je to obyčejná trasa', () => {
  const c = load();
  const t = begin(c);
  const back = c.window.Trip.sanitizeTrip(plain(t));
  assert.equal(back.flight.mid.length, 1);
  assert.equal(back.flight.mid[0].to, 'BCN');
  assert.equal(back.route.fixed, 'flights');
  assert.equal(back.arrival.mid[0].from.iata, 'FCO');
  assert.deepEqual(plain(c.window.Trip.baseDates(back)), plain(c.window.Trip.baseDates(t)));
  // poškozený odkaz bez letů mezi místy: trasa se dál dá upravit jako každá jiná (bez pevných termínů)
  const bad = c.window.Trip.sanitizeTrip({ ...plain(t), flight: { ...plain(t.flight), mid: 'x' } });
  assert.equal(bad.flight.mid, undefined);
  assert.equal(c.window.Trip.baseDates(bad)[1].checkin, '2026-11-13');
  c.S.trip = bad; bad.step = 'route'; c.window.Trip.render();
  assert.doesNotMatch(sp(c.__els['#tripStep'].innerHTML), /Trasa podle letů/);
});

test('cesta přes víc měst: odlet z druhého letiště téhož města (CIA → FCO) je jen poznámka, z jiného města varování', () => {
  const c = load();
  const t = begin(c);
  t.flight.out = { ...t.flight.out, to: 'CIA' };
  const r = render(c, 'route');
  assert.match(r, /odlétáš z jiného letiště \(FCO\)/);
  assert.doesNotMatch(r, /cestu mezi letišti si naplánuj/);
});

test('cesta přes víc měst: let z jiného města (Řím → let z Neapole) – přejezd na letiště spočítá server, je v průběhu cesty, ceně i „kdy vyrazit“', async () => {
  const c = load();
  const t = begin(c, { mid: [{ ...MID, from: 'NAP' }] });
  t.arrival.mid = [{ from: null, to: t.arrival.mid[0].to }];
  const asked = [];
  c.fetch = async (url, o) => { asked.push([url, JSON.parse(o.body)]); return { ok: true, json: async () => ({ legs: { departure: { km: 225, carMin: 150, transitMin: 75, transitKind: 'rail', fast: true, fareCzk: 620, transitUrl: 'https://maps.example/rom-nap', carUrl: 'https://maps.example/c' } } }) }; };
  assert.match(render(c, 'route'), /počítám cestu na letiště NAP/);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(asked.map(([u, b]) => [u, b.departure, b.bases[0].name, b.transport]), [['api/stayplan', 'NAP', 'Řím', 'transit']]);
  const r = render(c, 'route');
  assert.match(r, /Na letiště NAP: <b>~1\u00a0h 15\u00a0min vlakem<\/b>/);
  assert.match(r, /~620\u00a0Kč\/os\./);
  assert.doesNotMatch(r, /naplánuj/);
  const rows = c.window.Trip.timeline(t).map((x) => `${x[0]} ${x[1]} ${sp(x[2]).replace(/<[^>]+>/g, '')}`);
  assert.ok(rows.some((x) => /^2026-11-13 🚆 Řím → letiště NAP · ~1\u00a0h 15\u00a0min vlakem \(jízdní řád\)/.test(x)), rows.join('\n'));
  assert.ok(rows.some((x) => /Z ubytování na letiště NAP vyraž nejpozději v 4:20/.test(x)), 'přejezd 75 min + 2 h před odletem 7:35');
  assert.equal(c.window.Trip.costs(t).transfers, 620 * 2);
  // odkaz a uložená cesta přejezd nesou
  assert.equal(c.window.Trip.sanitizeTrip(plain(t)).route.gaps.g0NAP.transitMin, 75);
  // server přejezd nespočítal → varování jako dřív, bez dalších dotazů
  const c2 = load();
  const t2 = begin(c2, { mid: [{ ...MID, from: 'NAP' }] });
  t2.arrival.mid = [{ from: null, to: null }];
  let n = 0;
  c2.fetch = async () => { n++; return { ok: false, status: 503, json: async () => ({ error: 'x' }) }; };
  render(c2, 'route');
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.match(render(c2, 'route'), /Další let odlétá z NAP, přiletíš na FCO – cestu mezi letišti si naplánuj/);
  assert.equal(n, 1);
});

test('cesta přes víc měst: s přejezdem na letiště jiného města se cesta z jeho města na letiště nepočítá dvakrát', () => {
  // hledání má v ceně cestu do města na obou koncích letů: FCO 350 + NAP 140 (Neapol → letiště) + BCN 180 + GRO 120
  const NAP = { iata: 'NAP', city: 'Neapol', mode: 'bus', how: 'autobus Alibus', czk: 140, min: 20, basis: 'table', lat: 40.85, lon: 14.27 };
  const GRO = { iata: 'GRO', city: 'Girona', mode: 'bus', how: 'autobus', czk: 120, min: 25, basis: 'table', lat: 41.98, lon: 2.82 };
  const gap = (fareCzk) => ({ km: 100, carMin: 80, transitMin: 75, transitKind: 'rail', fareCzk, basis: 'estimate' });
  const c = load();
  const t = begin(c, { mid: [{ ...MID, from: 'NAP' }], back: { ...BACK, from: 'GRO' } });
  Object.assign(t.flight, { arrCzk: 350 + 140 + 180 + 120 });
  t.arrival = { out: ARR.FCO, back: GRO, mid: [{ from: NAP, to: ARR.BCN }] };
  // přejezdy ještě nespočítané: jízdné z města na letiště zůstává (jinak by cesta na letiště v ceně chyběla)
  assert.deepEqual([c.window.Trip.costs(t).arrival, c.window.Trip.costs(t).transfers], [790 * 2, 0]);
  // Řím → letiště NAP a Barcelona → letiště GRO spočítané: jízdenky jsou v přejezdech, Neapol → NAP ani Girona → GRO se nejede
  t.route.gaps = { g0NAP: gap(620), g1GRO: gap(150) };
  assert.deepEqual([c.window.Trip.costs(t).arrival, c.window.Trip.costs(t).transfers], [(350 + 180) * 2, (620 + 150) * 2]);
  // nepovedený přejezd (false): cestu si naplánuje sám, jízdné z města letiště zůstane
  t.route.gaps = { g0NAP: false, g1GRO: false };
  assert.equal(c.window.Trip.costs(t).arrival, 790 * 2);
});

test('cesta přes víc měst jen tam (Praha → Řím → Barcelona): poslední město na zvolený počet nocí, bez letu zpět', () => {
  const c = load();
  const { Trip } = c.window;
  assert.equal(Trip.flyOk({ out: OUT, mid: [MID], back: null }, [ROM, BCN]), true);
  const t = begin(c, { mid: [MID], back: null });
  assert.equal(t.flight.back, null);
  assert.deepEqual(plain(t.route.bases.map((b) => [b.name, b.nights])), [['Řím', 3], ['Barcelona', 3]]);
  assert.deepEqual(plain(Trip.baseDates(t)), [{ checkin: '2026-11-10', checkout: '2026-11-13', nights: 3 }, { checkin: '2026-11-13', checkout: '2026-11-16', nights: 3 }]);
  assert.deepEqual(plain(Trip.stayDates(t)), { checkin: '2026-11-10', checkout: '2026-11-16', nights: 6 });
  assert.equal(Trip.baseProgram(t, 1).departureTime, null);
  const r = render(c, 'route');
  assert.match(r, /Kolik nocí zůstaneš v posledním místě \(Barcelona\)\?/);
  assert.doesNotMatch(r, /Let zpět/);
  // 5 nocí v Barceloně: termín posledního místa, konec pobytu i hotel tam
  t.route.bases[1].stay = { mode: 'pick', name: 'Hotel', totalCzk: 3000, checkin: '2026-11-13', checkout: '2026-11-16' };
  c.__els['#owNights'].value = '5';
  c.__els['#owNights'].onchange();
  assert.deepEqual([t.route.bases[1].nights, Trip.baseDates(t)[1].checkout, Trip.stayDates(t).checkout], [5, '2026-11-18', '2026-11-18']);
  assert.equal(t.route.bases[1].stay, null, 'hotel na staré dny pryč');
  const s = render(c, 'summary');
  assert.match(s, /1\. Letenka PRG → FCO/); assert.match(s, /2\. Letenka FCO → BCN/);
  assert.doesNotMatch(s, /3\. Letenka/);
  // kalendář: let mezi místy je 2. ze 2 (bez letu zpět), ne „z 3“
  const midEv = plain(Trip.calendarEvents(t)).find((e) => /FCO.*BCN/.test(e.title) && /^✈️/u.test(e.title));
  assert.match(midEv.description, /2\. let z 2 · Řím → Barcelona/);
  const back = Trip.sanitizeTrip(plain(t));
  assert.equal(back.flight.mid.length, 1);
  assert.equal(back.route.fixed, 'flights');
});

test('cesta přes víc měst: „✨ Vyber za mě“ vybere v každém místě bez ubytování hotel s nejlepším poměrem', async () => {
  const c = load();
  const t = begin(c);
  const asked = [];
  const hotel = (id, value, total, extra = {}) => ({ id, name: `Hotel ${id}`, value, priceTotalCzk: total, pricePerNightCzk: total / 3, rating: 8.6, provider: 'xotelo', bookUrl: `https://hotel.example/${id}`, lat: 41.9, lon: 12.5, ...extra });
  c.fetch = async (url) => {
    const q = new URLSearchParams(url.split('?')[1]);
    asked.push(q.get('city'));
    const items = q.get('city') === 'Řím'
      // nejvyšší value bez ceny na tvoje dny se nevybere
      ? [hotel('r1', 70, 6000), hotel('r2', 100, 0, { guess: true, nightFromCzk: 1500 }), hotel('r3', 90, 7200)]
      : [hotel('b1', 40, 5000), hotel('b2', 95, 8100)];
    return { ok: true, json: async () => ({ items, providers: [{ name: 'Xotelo', ok: true }], links: [{ id: 'booking', name: 'Booking.com', note: '', url: `https://booking.example/${q.get('city')}` }], query: { nights: 3 } }) };
  };
  const tick = () => new Promise((r) => setImmediate(r));
  const s = render(c, 'stay');
  assert.match(s, /<b>Nechceš vybírat\?<\/b>/);
  assert.match(s, /V každém místě vyberu hotel s nejlepším poměrem/);
  await tick();
  await c.__els['#stayAuto'].onclick();
  await tick();
  assert.deepEqual(plain(t.route.bases.map((b) => [b.stay.name, b.stay.totalCzk, b.stay.checkin, b.stay.checkout, b.stay.url])), [
    ['Hotel r3', 7200, '2026-11-10', '2026-11-13', 'https://hotel.example/r3'],
    ['Hotel b2', 8100, '2026-11-13', '2026-11-16', 'https://hotel.example/b2'],
  ]);
  // Řím už byl v mezipaměti z kroku – jen jeden dotaz na každé místo
  assert.deepEqual(asked.filter((x) => x === 'Řím').length, 1);
  assert.equal(t.route.bases[1].searchUrl, 'https://booking.example/Barcelona');
  assert.match(c.__toasts.at(-1), /Vybráno: Řím, Barcelona/);
  // vše vybráno: bez nabídky, rovnou dál k autu
  const s2 = render(c, 'stay');
  assert.doesNotMatch(s2, /Nechceš vybírat/);
  assert.match(s2, /✓ Ubytování máš ve všech místech<\/b><small>Celkem 15\s300\sKč/);
  assert.match(s2, /Pokračovat k autu →/);
  assert.equal(c.window.Trip.costs(t).stay, 7200 + 8100);

  // vlastní výběr zůstane, nabídka jen pro zbývající místo; místo bez cen zůstane nevybrané
  const c2 = load();
  const t2 = begin(c2);
  t2.route.bases[1].stay = { mode: 'manual', name: 'U babičky', totalCzk: 3000 };
  c2.fetch = async () => ({ ok: true, json: async () => ({ items: [hotel('x', null, 0)], providers: [{ name: 'Xotelo', ok: true }], links: [], query: { nights: 3 } }) });
  assert.match(render(c2, 'stay'), /V 1 zbývajícím místě vyberu/);
  await tick();
  await c2.__els['#stayAuto'].onclick();
  assert.equal(t2.route.bases[0].stay, null);
  assert.equal(t2.route.bases[1].stay.name, 'U babičky');
  assert.match(c2.__toasts.at(-1), /Ceny hotelů zatím nepřišly/);

  // hotely z TripAdvisoru: volno se ověří – vyprodaný nejlepší se přeskočí, další se vybere s cenou z ověření
  const c3 = load();
  const t3 = begin(c3);
  const checks = [];
  const xo = (id, value, total) => hotel(`xo:g187791-d${id}`, value, total, { provider: 'xotelo' });
  c3.fetch = async (url) => {
    if (String(url).startsWith('api/stays/check?')) {
      const q = new URLSearchParams(url.split('?')[1]);
      checks.push(q.get('hotel'));
      const sold = q.get('hotel') === 'g187791-d1';
      return { ok: true, json: async () => (sold ? { available: false } : { available: true, priceTotalCzk: 6400, pricePerNightCzk: 2133, rates: [], at: 1 }) };
    }
    return { ok: true, json: async () => ({ items: [xo(1, 99, 6000), xo(2, 90, 7000), xo(3, 80, 7500)], providers: [{ name: 'Xotelo', ok: true }], links: [], query: { nights: 3 } }) };
  };
  render(c3, 'stay');
  await tick();
  await c3.__els['#stayAuto'].onclick();
  await tick();
  assert.deepEqual(plain(t3.route.bases.map((b) => [b.stay.name, b.stay.totalCzk])), [['Hotel xo:g187791-d2', 6400], ['Hotel xo:g187791-d2', 6400]]);
  assert.deepEqual(checks, ['g187791-d1', 'g187791-d2', 'g187791-d1', 'g187791-d2'], 'nejvýš do prvního s volnem');
  assert.match(c3.__toasts.at(-1), /Vybráno: Řím, Barcelona · volno ověřeno teď/);
});

test('cesta přes víc měst: v noci taxi s pevnou cenou i u letů mezi místy (z ubytování na letiště i z letiště); v Aténách noční cena jen 0–5 h', () => {
  const ATHENS = { key: 'ATH', id: 'ap:ATH', label: 'Atény', cc: 'GR', country: 'Řecko', lat: 37.98, lon: 23.73 };
  const A2 = {
    FCO: { ...ARR.FCO, taxi: { fare: 55, cur: 'EUR', pax: 4, czk: 1340 } },
    ATH: { iata: 'ATH', city: 'Atény', mode: 'bus', how: 'autobus X95 na Syntagma', czk: 140, min: 60, basis: 'table', lat: 37.98, lon: 23.73, taxi: { fare: 50, night: 65, nightFrom: '00:00', nightTo: '05:00', cur: 'EUR', pax: 4, czk: 1580, dayCzk: 1215 } },
  };
  const BACK2 = leg('ATH', 'PRG', '2026-11-16', '18:10', '19:35', 'Europe/Athens', 'Europe/Prague');
  // cesta z letiště do města v ceně: tam FCO 350 + mezi místy FCO 350 a ATH 140 + zpět ATH 140 = 980 Kč/os.
  const go = (mid) => {
    const c = load();
    const t = { id: 'x', out: OUT, mid: [mid], back: BACK2, flightCzk: 3000, groundCzk: 200, bagCzk: 0, arrCzk: 980, perPersonCzk: 4180, totalCzk: 8360, provider: 'demo-air', combined: false, bookUrl: null, deal: { level: 'normal' } };
    c.window.Trip.start({ t, g: { dest: ROM }, result: { origins: [], query: { adults: 2, bags: 'none' }, home: null, arrivals: A2 }, stops: [ROM, ATHENS] });
    const rows = c.window.Trip.timeline(c.S.trip).map((x) => sp(x[2]).replace(/<[^>]+>/g, ''));
    return [c, c.S.trip, rows];
  };
  // ranní let mezi místy (7:35): z ubytování v Římě ve 4:43 → taxi 55 € za auto místo vlaku (+ 1 340 / 2 − 350 Kč/os.)
  const [c1, t1, r1] = go(leg('FCO', 'ATH', '2026-11-13', '07:35', '10:05', 'Europe/Rome', 'Europe/Athens'));
  assert.equal(c1.window.Trip.costs(t1).arrival, (980 + 670 - 350) * 2);
  assert.match(r1.find((x) => x.startsWith('Řím → letiště FCO')), / · v noci taxi, pevná cena 55 € za auto \(v odhadu ceny započteno\)$/, r1.join('\n'));
  assert.doesNotMatch(r1.find((x) => x.startsWith('Z letiště ATH')), /taxi/, 'přílet v 10:05');
  assert.match(render(c1, 'summary'), /taxi na letiště FCO \(noc\) 55 € za auto/);
  // večerní let s příletem ve 23:40: z letiště ATH taxi za denní cenu 50 € (noční až od půlnoci)
  const [c2, t2, r2] = go(leg('FCO', 'ATH', '2026-11-13', '21:00', '23:40', 'Europe/Rome', 'Europe/Athens'));
  assert.equal(c2.window.Trip.costs(t2).arrival, (980 + 1215 / 2 - 140) * 2);
  assert.match(r2.find((x) => x.startsWith('Z letiště ATH')), / · v noci taxi, pevná cena 50 € za auto \(v odhadu ceny započteno\)$/, r2.join('\n'));
  assert.doesNotMatch(r2.find((x) => x.startsWith('Řím → letiště FCO')), /taxi/, 'z ubytování navečer');
  assert.match(render(c2, 'flight'), /taxi z letiště ATH \(noc\) 50 € za auto/);
  // přílet v 1:10: noční 65 €
  const [c3, t3, r3] = go(leg('FCO', 'ATH', '2026-11-13', '22:30', '01:10', 'Europe/Rome', 'Europe/Athens', '2026-11-14'));
  assert.equal(c3.window.Trip.costs(t3).arrival, (980 + 1580 / 2 - 140) * 2);
  assert.match(r3.find((x) => x.startsWith('Z letiště ATH')), / · v noci taxi, pevná noční cena 65 € za auto \(v odhadu ceny započteno\)$/, r3.join('\n'));
});

test('cesta přes víc měst: další místa se načtou dopředu (jednou, až má aktuální místo nabídky) a záložka už nečeká; „Vyber za mě“ načítá další místo, zatímco ověřuje volno', async () => {
  const tick = () => new Promise((r) => setImmediate(r));
  const hotel = (id, value, total) => ({ id: `xo:g187791-d${id}`, name: `Hotel ${id}`, value, priceTotalCzk: total, pricePerNightCzk: total / 3, rating: 8.6, provider: 'xotelo', bookUrl: `https://hotel.example/${id}`, lat: 41.9, lon: 12.5 });
  const log = [];
  let partial = false;
  const fetchFor = () => async (url) => {
    const q = new URLSearchParams(String(url).split('?')[1]);
    if (String(url).startsWith('api/stays/check?')) {
      log.push(`check+ ${q.get('city')}`);
      await tick(); await tick(); await tick();
      log.push(`check- ${q.get('city')}`);
      return { ok: true, json: async () => ({ available: true, priceTotalCzk: 6400, pricePerNightCzk: 2133, rates: [], at: 1 }) };
    }
    log.push(`stays ${q.get('city')}`);
    await tick();
    const city = q.get('city');
    return { ok: true, json: async () => ({ items: [hotel(city === 'Řím' ? 1 : 2, 90, 6000)], providers: [{ id: 'xotelo', name: 'Xotelo', ok: true, ...(partial && city === 'Řím' ? { partial: true } : {}) }], links: [], query: { nights: 3 } }) };
  };
  // aktuální místo (Řím) s nabídkami → Barcelona dopředu, jednou; záložka Barcelony ji má hned, bez dalšího dotazu
  const c = load();
  const t = begin(c);
  c.fetch = fetchFor();
  render(c, 'stay');
  for (let i = 0; i < 6; i++) await tick();
  assert.deepEqual(log, ['stays Řím', 'stays Barcelona']);
  c.window.Trip.render(); // překreslení (filtr, řazení) se znovu neptá
  for (let i = 0; i < 4; i++) await tick();
  assert.deepEqual(log, ['stays Řím', 'stays Barcelona']);
  c.__all['[data-bt]'] = [{ dataset: { bt: '1' } }];
  c.window.Trip.render();
  c.__all['[data-bt]'][0].onclick();
  for (let i = 0; i < 4; i++) await tick();
  assert.deepEqual(log, ['stays Řím', 'stays Barcelona'], 'záložka Barcelony z mezipaměti');
  assert.match(sp(c.__els['#tripStep'].innerHTML), /2\. Barcelona/);
  assert.ok(t.route.bases.every((b) => !b.stay), 'dopředu načtené nic nevybírá');
  // ceny aktuálního místa se teprve doplňují → dopředu zatím nic
  log.length = 0;
  partial = true;
  const c2 = load();
  begin(c2);
  c2.fetch = fetchFor();
  render(c2, 'stay');
  for (let i = 0; i < 6; i++) await tick();
  assert.deepEqual(log, ['stays Řím']);
  partial = false;
  // Vyber za mě hned po otevření kroku: Řím jedním dotazem (krok i výběr), Barcelona se načítá, než doběhne ověření Říma
  log.length = 0;
  const c3 = load();
  const t3 = begin(c3);
  c3.fetch = fetchFor();
  render(c3, 'stay');
  await c3.__els['#stayAuto'].onclick();
  for (let i = 0; i < 4; i++) await tick();
  assert.equal(log.filter((x) => x === 'stays Řím').length, 1);
  assert.equal(log.filter((x) => x === 'stays Barcelona').length, 1);
  assert.ok(log.indexOf('stays Barcelona') < log.indexOf('check- Řím'), log.join(' | '));
  assert.deepEqual(plain(t3.route.bases.map((b) => [b.stay.name, b.stay.totalCzk])), [['Hotel 1', 6400], ['Hotel 2', 6400]]);
});

test('„✨ Vyber za mě“ blízko centra: hotel v místě do 3 km (jinak do 8 km), z okolí do 10 km od nejbližšího; místo TripAdvisoru stejného jména není „z okolí“', async () => {
  const hotel = (id, value, total, extra = {}) => ({ id, name: `Hotel ${id}`, value, priceTotalCzk: total, pricePerNightCzk: total / 3, rating: 8.6, provider: 'demo', bookUrl: `https://hotel.example/${id}`, lat: 41.9, lon: 12.5, ...extra });
  const near = (place, km) => ({ nearby: { place, km: 30 }, distanceKm: km });
  const tick = () => new Promise((r) => setImmediate(r));
  const run = async (rome) => {
    const c = load();
    const t = begin(c);
    c.fetch = async (url) => {
      const q = new URLSearchParams(url.split('?')[1]);
      // Barcelona: jen hotely z okolí (31, 38 a 52 km) – do 10 km od nejbližšího, z nich nejlepší poměr
      const items = q.get('city') === 'Řím' ? rome : [hotel('b1', 40, 5000, near('Sitges', 31)), hotel('b2', 95, 8100, near('Sitges', 38)), hotel('b3', 99, 7000, near('Sitges', 52))];
      return { ok: true, json: async () => ({ items, providers: [{ name: 'Xotelo', ok: true }], links: [], query: { nights: 3, city: q.get('city') } }) };
    };
    render(c, 'stay');
    await tick();
    await c.__els['#stayAuto'].onclick();
    await tick();
    return plain(t.route.bases.map((b) => [b.stay.name, b.stay.near || null]));
  };
  // Řím: „own“ 1,2 km (místo TripAdvisoru „Řím“ = místo samo, ne okolí) před „sub“ 5,5 km a „far“ 26 km s lepším poměrem
  assert.deepEqual(await run([hotel('far', 99, 5000, near('Sant Albino', 26.4)), hotel('own', 80, 6000, { nearby: { place: 'Řím', km: 11 }, distanceKm: 1.2 }), hotel('sub', 90, 5500, { distanceKm: 5.5 })]),
    [['Hotel own', null], ['Hotel b2', 'Sitges']]);
  // nic do 3 km: do 8 km nejlepší poměr („b“ 7,9 km), ne „c“ 12 km
  assert.deepEqual((await run([hotel('a', 70, 5000, { distanceKm: 5.5 }), hotel('b', 90, 5200, { distanceKm: 7.9 }), hotel('c', 99, 4000, { distanceKm: 12 })]))[0], ['Hotel b', null]);
});

test('hotel z okolí (malé místo bez hotelů na TripAdvisoru): program v místě samém s poznámkou, v průběhu cesty i na kartě dne místo hotelu', () => {
  const c = load();
  const t = begin(c);
  const calls = [];
  c.Places = c.window.Places = { renderPlanner: (host, opts) => calls.push(opts) };
  const b = t.route.bases[0];
  b.stay = { mode: 'pick', id: 'xo:g1-d1', name: 'Stanze Barocche', near: 'Modica', lat: 41.95, lon: 12.75, totalCzk: 3000, checkin: '2026-11-10', checkout: '2026-11-13' };
  const p = render(c, 'program');
  assert.match(p, /🏨 Spíš v okolí – Stanze Barocche \(Modica, ~21\u00a0km\): program je v místě Řím, na začátek dne počítej cestu z ubytování\./);
  assert.doesNotMatch(p, /\(kolem ubytování\)/);
  assert.deepEqual([calls[0].lat, calls[0].lon, calls[0].label, calls[0].startAt], [41.9, 12.5, 'Řím', 'center']);
  // v průběhu cesty (shrnutí) a na kartě „Dnes na cestě“ (placeOn) s místem hotelu
  assert.match(render(c, 'summary'), /<b>Řím<\/b> · 3 noci · Stanze Barocche \(Modica\)/);
  assert.deepEqual(plain(c.window.Trip.placeOn(t, '2026-11-11')), { name: 'Řím', hotel: 'Stanze Barocche', city: 'Modica', country: 'Itálie', near: 'Modica' });
  // vlastní hotel daleko od středu (~21 km, Avignon → Sorgues): program od centra s poznámkou, ne kolem hotelu
  delete b.stay.near;
  const p2 = render(c, 'program');
  assert.doesNotMatch(p2, /Spíš v okolí|\(kolem ubytování\)/);
  assert.match(p2, /🏨 Ubytování je ~21\u00a0km od centra – Stanze Barocche: program začíná v centru \(Řím\), na začátek dne počítej cestu z ubytování\./);
  assert.deepEqual([calls[1].lat, calls[1].lon, calls[1].label, calls[1].startAt], [41.9, 12.5, 'Řím', 'center']);
  assert.equal(c.window.Trip.placeOn(t, '2026-11-11').near, '');
  // hotel v místě do 3 km od středu: program kolem něj, bez poznámky
  Object.assign(b.stay, { lat: 41.91, lon: 12.52 });
  const p3 = render(c, 'program');
  assert.doesNotMatch(p3, /Spíš v okolí|od centra –/);
  assert.match(p3, /\(kolem ubytování\)/);
  assert.deepEqual([calls[2].lat, calls[2].lon, calls[2].label, calls[2].startAt], [41.91, 12.52, 'Stanze Barocche', undefined]);
});

test('jedno místo: hotel dál než 3 km od středu města → program od centra (střed z geokodéru) s poznámkou; blízký hotel → kolem hotelu', async () => {
  const tick = () => new Promise((r) => setImmediate(r));
  const run = async (stay) => {
    const c = load();
    const calls = [], asked = [];
    c.Places = c.window.Places = { renderPlanner: (host, opts) => calls.push(opts) };
    c.enc = encodeURIComponent; // z app.js
    c.fetch = async (url) => { asked.push(String(url).split('?')[0]); return { ok: true, json: async () => ({ items: [{ lat: 43.949, lon: 4.806, label: 'Avignon', cc: 'FR' }] }) }; };
    const AVN = { key: 'AVN', id: 'ap:AVN', label: 'Avignon', cc: 'FR', country: 'Francie', lat: 43.907, lon: 4.901 };
    const t = { id: 'x', out: leg('PRG', 'MRS', '2026-11-10', '10:00', '12:00', 'Europe/Prague', 'Europe/Paris'), back: leg('MRS', 'PRG', '2026-11-13', '18:00', '20:00', 'Europe/Paris', 'Europe/Prague'), flightCzk: 3000, groundCzk: 0, bagCzk: 0, arrCzk: 0, perPersonCzk: 3000, totalCzk: 6000, provider: 'demo-air', combined: false, bookUrl: null, deal: { level: 'normal' } };
    c.window.Trip.start({ t, g: { dest: AVN }, result: { origins: [], query: { adults: 2, bags: 'none' }, home: null, arrivals: {} } });
    c.S.trip.stay = { mode: 'pick', id: 'xo:g1-d9', name: 'Hôtel Sorgues', totalCzk: 6000, ...stay };
    c.S.trip.step = 'program';
    c.window.Trip.render();
    for (let i = 0; i < 4; i++) await tick();
    return [sp(c.__els['#tripStep'].innerHTML), calls[0], asked];
  };
  // hotel v Sorgues (~10 km od středu Avignonu): střed z geokodéru, program od centra
  const [p, o, asked] = await run({ lat: 44.008, lon: 4.873 });
  assert.deepEqual(asked, ['api/geocode']);
  assert.match(p, /🏨 Ubytování je ~8\u00a0km od centra – Hôtel Sorgues: program začíná v centru \(Avignon\)/);
  assert.doesNotMatch(p, /kolem tvého ubytování/);
  assert.deepEqual([o.lat, o.lon, o.label, o.startAt], [43.949, 4.806, 'Avignon', 'center']);
  // hotel u hradeb (~1 km): program kolem hotelu
  const [p2, o2] = await run({ lat: 43.945, lon: 4.818 });
  assert.match(p2, /kolem tvého ubytování/);
  assert.doesNotMatch(p2, /od centra –/);
  assert.deepEqual([o2.lat, o2.lon, o2.label, o2.startAt], [43.945, 4.818, 'Hôtel Sorgues', undefined]);
});

test('cesta přes víc míst: místo příletu na ostrově (Mallorca) leží na letišti – hotel v Palmě (~8 km) není „daleko od centra“, program kolem hotelu', () => {
  const c = load();
  const calls = [];
  c.Places = c.window.Places = { renderPlanner: (host, opts) => calls.push(opts) };
  const PMI = { key: 'PMI', id: 'ap:PMI', label: 'Mallorca', cc: 'ES', country: 'Španělsko', lat: 39.5517, lon: 2.7388 };
  const t = { id: 'x', out: leg('PRG', 'PMI', '2026-11-10', '10:00', '12:30', 'Europe/Prague', 'Europe/Madrid'), mid: [MID], back: BACK, flightCzk: 3000, groundCzk: 200, bagCzk: 0, arrCzk: 0, perPersonCzk: 3200, totalCzk: 6400, provider: 'demo-air', combined: false, bookUrl: null, deal: { level: 'normal' } };
  c.window.Trip.start({ t, g: { dest: PMI }, result: { origins: [], query: { adults: 2, bags: 'none' }, home: null, arrivals: {} }, stops: [PMI, BCN] });
  const b = c.S.trip.route.bases[0];
  b.stay = { mode: 'pick', id: 'xo:g1-d3', name: 'Hotel Palma', lat: 39.5696, lon: 2.6502, totalCzk: 3000, checkin: '2026-11-10', checkout: '2026-11-13' };
  const p = render(c, 'program');
  assert.doesNotMatch(p, /od centra –|program začíná v centru/);
  assert.match(p, /\(kolem ubytování\)/);
  assert.deepEqual([calls[0].lat, calls[0].lon, calls[0].label, calls[0].startAt], [39.5696, 2.6502, 'Hotel Palma', undefined]);
});

test('jedno místo: ostrov nebo oblast (Mallorca) – geokodér vrátí jen bod letiště, ne střed města: program kolem hotelu, ne od letiště', async () => {
  const tick = () => new Promise((r) => setImmediate(r));
  const c = load();
  const calls = [];
  c.Places = c.window.Places = { renderPlanner: (host, opts) => calls.push(opts) };
  c.enc = encodeURIComponent;
  // „Mallorca“ v geokodéru = poloha letiště PMI (stejná jako cíl)
  c.fetch = async () => ({ ok: true, json: async () => ({ items: [{ lat: 39.552, lon: 2.739, label: 'Mallorca', cc: 'ES' }] }) });
  const PMI = { key: 'PMI', id: 'ap:PMI', label: 'Mallorca', cc: 'ES', country: 'Španělsko', lat: 39.5517, lon: 2.7388 };
  const t = { id: 'x', out: leg('PRG', 'PMI', '2026-11-10', '10:00', '12:30', 'Europe/Prague', 'Europe/Madrid'), back: leg('PMI', 'PRG', '2026-11-13', '18:00', '20:30', 'Europe/Madrid', 'Europe/Prague'), flightCzk: 3000, groundCzk: 0, bagCzk: 0, arrCzk: 0, perPersonCzk: 3000, totalCzk: 6000, provider: 'demo-air', combined: false, bookUrl: null, deal: { level: 'normal' } };
  c.window.Trip.start({ t, g: { dest: PMI }, result: { origins: [], query: { adults: 2, bags: 'none' }, home: null, arrivals: {} } });
  // hotel v Alcúdii (~45 km od letiště)
  c.S.trip.stay = { mode: 'pick', id: 'xo:g1-d7', name: 'Hotel Alcúdia', totalCzk: 6000, lat: 39.853, lon: 3.121 };
  c.S.trip.step = 'program';
  c.window.Trip.render();
  for (let i = 0; i < 4; i++) await tick();
  const p = sp(c.__els['#tripStep'].innerHTML);
  assert.doesNotMatch(p, /od centra –|program začíná v centru/);
  assert.match(p, /kolem tvého ubytování/);
  assert.deepEqual([calls[0].lat, calls[0].lon, calls[0].label, calls[0].startAt], [39.853, 3.121, 'Hotel Alcúdia', undefined]);
});

test('na počítači přehled cesty vedle kroku (#tripAside): kroky s cenou a stavem, celkem; klepnutí na krok ho otevře', () => {
  const c = load();
  const t = begin(c);
  render(c, 'stay');
  const root = sp(c.__els['#tripRoot'].innerHTML);
  assert.match(root, /<div class="tw-body"><div id="tripStep"><\/div><aside class="trip-aside" id="tripAside"/);
  const aside = () => sp(c.__els['#tripRoot'].innerHTML).split('id="tripAside"')[1].replace(/\s+/g, ' ');
  let a = aside();
  assert.match(a, /Řím → Barcelona/);
  assert.match(a, /<button type="button" class="ta-row done" data-step="flight">.*<b>Let<\/b><small>PRG → FCO · 3 lety<\/small><\/span><span class="ta-p">6 000 Kč<\/span>/);
  assert.match(a, /class="ta-row on" data-step="stay">.*<b>Ubytování<\/b><small>zatím nevybráno<\/small>/);
  assert.match(a, /<div class="ta-row sub">.*<b>Doprava<\/b><small>na letiště a do města \(odhad\)<\/small>/);
  const tot = c.window.Trip.costs(t).total.toLocaleString('cs-CZ').replace(/\s/g, ' ');
  assert.ok(a.includes(`Celkem zatím</span><b>${tot} Kč</b>`), a);
  // vybraný hotel v prvním místě: stav a cena ubytování
  t.route.bases[0].stay = { mode: 'pick', id: 'xo:1', name: 'Hotel 1', totalCzk: 6400 };
  render(c, 'stay');
  a = aside();
  assert.match(a, /<b>Ubytování<\/b><small>vybráno 1 z 2<\/small><\/span><span class="ta-p">6 400 Kč<\/span>/);
  // klepnutí na krok v přehledu → ten krok
  c.__all['#tripAside [data-step]'] = [{ dataset: { step: 'car' } }];
  render(c, 'stay');
  c.__all['#tripAside [data-step]'][0].onclick();
  assert.equal(t.step, 'car');
});
