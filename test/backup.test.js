// 💾 Přenos a záloha (public/js/backup.js): balení, pročištění cizího souboru a sloučení se stavem zařízení.
// Klasické skripty prohlížeče přes node:vm (plány čistí pravý PlanShare.sanitize, cesty z průvodce stub nebo pravý Trip).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ctx = { console };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(read('public/js/planshare.js'), ctx, { filename: 'planshare.js' });
vm.runInContext(read('public/js/searchhelp.js'), ctx, { filename: 'searchhelp.js' });
vm.runInContext(read('public/js/offershare.js'), ctx, { filename: 'offershare.js' });
vm.runInContext(read('public/js/pins.js'), ctx, { filename: 'pins.js' });
vm.runInContext(read('public/js/backup.js'), ctx, { filename: 'backup.js' });
const B = ctx.Backup;
const plain = (v) => JSON.parse(JSON.stringify(v));
// průvodce: jen kontrola tvaru (pravý Trip.sanitizeTrip v testu níž)
const sanitizeWizard = (w) => { if (!w || !w.flight || !w.flight.out || typeof w.flight.out.from !== 'string') throw new Error('neplatný let'); return { flight: w.flight, dest: w.dest || null }; };
// 📌 odložené nabídky: dnešek pevně (odlety v testu jsou v listopadu 2026)
const deps = { sanitizePlan: ctx.PlanShare.sanitize, sanitizeWizard, txt: ctx.PlanShare.txt, pins: ctx.Pins, today: '2026-11-01' };
const wk = (w) => JSON.stringify(w.form.from.map((p) => p.id)) + (w.form.dFrom || '');

const BRQ = { id: 'ap:BRQ', label: 'Brno', flag: '🇨🇿', type: 'airport', iata: 'BRQ' };
const plan = (name, start, extra = {}) => ({ name, dest: 'Lisabon', iso: 'PT', start, end: start.replace(/-\d\d$/, '-20'), pax: '2', budget: '', flight: null, days: { [start]: ['Alfama'] }, checklist: [{ t: 'Pas / OP', done: true }], notes: '', ...extra });
const watch = (id, dFrom, extra = {}) => ({ id, label: `Brno → kamkoliv ${id}`, sub: 'říjen', form: { from: [BRQ], to: [], radius: 200, trip: 'return', dFrom, dTo: '2026-12-01', nMin: 3, nMax: 5, adults: 2, outDays: [5], backDays: [0], exclude: ['VIE'], depAfter: null, ground: true, kmRate: 1, legs: [] }, best: { czk: 1890, desc: 'Lisabon 12.11.' }, history: [{ at: 1, czk: 2100 }, { at: 2, czk: 1890 }], checked: 2, base: 2100, low: 1890, seen: 2100, target: null, ...extra });
const state = (o = {}) => ({ trips: [], watch: [], home: null, visited: [], ...o });

test('záloha → obnova do prázdného zařízení vrátí cesty, hlídání, domov, země i odškrtnutí', () => {
  const S = state({
    trips: [plan('Lisabon', '2026-11-12', { tripId: 1760000000000, wizard: { flight: { out: { from: 'BRQ', to: 'LIS', date: '2026-11-12' } }, dest: { label: 'Lisabon', cc: 'PT' }, booked: { 'stay:1': true, bad: 'x' } }, genName: 'Lisabon 12. 11.', genDays: { '2026-11-12': ['Alfama'] }, genChecklist: ['Pas / OP'], explore: { city: { '2026-11-13': ['Belém'] } } })],
    watch: [watch('w1', '2026-11-01')], home: { from: [BRQ], radius: 200, adults: 2 }, visited: ['CZ', 'AT'],
  });
  const text = B.pack(S, { '1760000000000:2026-11-12:PT': { d: { 'pack:doc-pass': 1 }, at: 5 } }, Date.UTC(2026, 9, 11, 18, 20));
  const j = JSON.parse(text);
  assert.equal(j.app, 'atlas');
  assert.equal(j.v, 1);
  assert.equal(j.at, '2026-10-11T18:20:00.000Z');
  const inc = B.parse(text, deps);
  assert.equal(inc.at, Date.UTC(2026, 9, 11, 18, 20));
  assert.equal(inc.trips.length, 1);
  const t = inc.trips[0];
  assert.equal(t.tripId, 1760000000000);
  assert.deepEqual(plain(t.wizard.booked), { 'stay:1': true });
  assert.equal(t.wizard.flight.out.to, 'LIS');
  assert.deepEqual(plain(t.days), { '2026-11-12': ['Alfama'] });
  assert.deepEqual(plain(t.checklist), [{ t: 'Pas / OP', done: true }]);
  assert.deepEqual(plain(t.explore), { city: { '2026-11-13': ['Belém'] } });
  assert.deepEqual(plain(t.genChecklist), ['Pas / OP']);
  assert.equal(inc.watch[0].form.from[0].id, 'ap:BRQ');
  assert.deepEqual(plain(inc.watch[0].form.outDays), [5]);
  assert.deepEqual(plain(inc.watch[0].history), [{ at: 1, czk: 2100 }, { at: 2, czk: 1890 }]);
  assert.deepEqual(plain(inc.home), { from: [BRQ], radius: 200, adults: 2 });
  assert.deepEqual(plain(inc.pretrip), { '1760000000000:2026-11-12:PT': { d: { 'pack:doc-pass': 1 }, at: 5 } });
  const df = B.diff(state(), inc, { watchKey: wk, deps });
  assert.deepEqual(plain(df), { trips: { add: 1, same: 0, changed: 0 }, budget: 0, watch: { add: 1, same: 0, over: 0 }, visited: { add: 2 }, home: { take: true, differs: false }, dests: { fav: 0, mute: 0, over: 0 }, pins: { add: 0, newer: 0, same: 0, over: 0 }, pretrip: 1, refs: 0, share: 0, own: { add: 0, differs: 0, same: 0, over: 0 } });
  const m = B.merge(state(), inc, { watchKey: wk, deps });
  assert.equal(m.trips.length, 1);
  assert.equal(m.watch.length, 1);
  assert.deepEqual(plain(m.home), plain(inc.home));
  assert.deepEqual(plain(m.visited), ['CZ', 'AT']);
});

test('opakovaná obnova nic nepřidá; změněná cesta jen s „přepsat“; země se sjednotí; domov jen na přání', () => {
  const mine = state({ trips: [plan('Lisabon', '2026-11-12', { tripId: 7 }), plan('Řím', '2026-12-01')], watch: [watch('w1', '2026-11-01')], home: { from: [BRQ], radius: 150, adults: 2 }, visited: ['CZ', 'AT', 'DE'] });
  const same = B.parse(B.pack(mine), deps);
  const d0 = B.diff(mine, same, { watchKey: wk, deps });
  assert.deepEqual(plain(d0.trips), { add: 0, same: 2, changed: 0 });
  assert.deepEqual(plain(d0.watch), { add: 0, same: 1, over: 0 });
  assert.equal(d0.visited.add, 0);
  assert.deepEqual(plain(d0.home), { take: false, differs: false });
  const m0 = B.merge(mine, same, { watchKey: wk, deps });
  assert.equal(m0.trips.length, 2);
  assert.equal(m0.watch.length, 1);
  // na druhém zařízení: jiný název cesty se stejným tripId, nová země, jiný okruh domova
  const other = state({ trips: [plan('Lisabon s Petrou', '2026-11-12', { tripId: 7 })], visited: ['CZ', 'PT'], home: { from: [BRQ], radius: 300, adults: 2 } });
  const inc = B.parse(B.pack(other), deps);
  const df = B.diff(mine, inc, { watchKey: wk, deps });
  assert.deepEqual(plain(df.trips), { add: 0, same: 0, changed: 1 });
  assert.equal(df.visited.add, 1);
  assert.deepEqual(plain(df.home), { take: false, differs: true });
  const keep = B.merge(mine, inc, { watchKey: wk, deps });
  assert.equal(keep.trips[0].name, 'Lisabon');
  assert.equal(keep.home.radius, 150);
  assert.deepEqual(plain(keep.visited), ['CZ', 'AT', 'DE', 'PT']);
  const over = B.merge(mine, inc, { watchKey: wk, overwrite: true, takeHome: true, deps });
  assert.equal(over.trips[0].name, 'Lisabon s Petrou');
  assert.equal(over.trips.length, 2);
  assert.equal(over.home.radius, 300);
  assert.equal(mine.trips[0].name, 'Lisabon', 'vstup se nemění');
});

test('hlídání: nejvýš 12, stejné hledání ani stejné id se nezdvojí', () => {
  const inc = B.parse(B.pack(state({ watch: Array.from({ length: 14 }, (_, i) => watch(`w${i}`, `2026-11-${String(i + 1).padStart(2, '0')}`)) })), deps);
  assert.equal(inc.watch.length, 14);
  const df = B.diff(state(), inc, { watchKey: wk, deps });
  assert.deepEqual(plain(df.watch), { add: 12, same: 0, over: 2 });
  assert.equal(B.merge(state(), inc, { watchKey: wk, deps }).watch.length, 12);
  const mine = state({ watch: [watch('x', '2026-11-01'), watch('w5', '2027-01-01')] }); // stejné hledání jako w0, stejné id jako w5
  const m = B.merge(mine, inc, { watchKey: wk, deps });
  assert.equal(m.watch.length, 12);
  assert.equal(m.watch.filter((w) => w.id === 'w5').length, 1);
  assert.ok(!m.watch.some((w) => w.id === 'w0'));
});

test('podvržený soubor: HTML, cizí klíče, __proto__ a špatné hodnoty se nedostanou dál', () => {
  const evil = {
    app: 'atlas', v: 1, at: 'včera',
    data: {
      trips: [
        { ...plan('<img src=x onerror=alert(1)>Lisabon', '2026-11-12'), evil: 'x', wizard: { flight: {} } },
        { ...plan('Řím', '2026-12-01'), wizard: { flight: { out: { from: 'PRG', to: 'FCO', date: '2026-12-01' } }, booked: { '<b>': true, __proto__: { polluted: true } } }, tripId: -5 },
        'text', null,
      ],
      watch: [watch('<x>', '2026-11-01'), watch('ok', '2026-11-02', { form: { from: [{ id: 'javascript:alert(1)', label: 'x' }] } }), watch('ok2', '2026-11-03', { label: '"><script>', best: { czk: -1 }, history: [{ at: 'x', czk: 5 }], target: 'levně' })],
      home: { from: [{ id: 'ap:BRQ', label: 'Brno"><b>', flag: '🇨🇿' }], radius: 99999, adults: 'dva' },
      visited: ['CZ', 'cz', 'CZE', '<b>', 'AT', 'CZ'],
      pretrip: JSON.parse('{"__proto__":{"d":{"pack:x":1}},"k1":{"d":{"pack:doc-pass":1,"<b>":1},"at":"x"},"k 2":{"d":{"pack:y":1}}}'),
    },
  };
  const inc = B.parse(JSON.stringify(evil), deps);
  assert.equal(inc.at, null);
  assert.equal(inc.trips.length, 2);
  assert.equal(inc.trips[0].name, '<img src=x onerror=alert(1)>Lisabon', 'vlastní text beze změn – plánovač ho vypisuje přes esc()');
  assert.equal(inc.trips[0].evil, undefined);
  assert.equal(inc.trips[0].wizard, undefined, 'průvodce bez letu tam zahozen');
  assert.deepEqual(plain(inc.trips[1].wizard.booked), {});
  assert.equal(inc.trips[1].tripId, undefined);
  assert.deepEqual(plain(inc.watch.map((w) => w.id)), ['ok2']);
  assert.equal(inc.watch[0].label, 'script');
  assert.equal(inc.watch[0].best, null);
  assert.deepEqual(plain(inc.watch[0].history), []);
  assert.equal(inc.watch[0].target, null);
  assert.deepEqual(plain(inc.home), { from: [{ id: 'ap:BRQ', label: 'Brnob', flag: '🇨🇿' }], radius: 500, adults: 2 });
  assert.deepEqual(plain(inc.visited), ['CZ', 'AT']);
  assert.deepEqual(plain(inc.pretrip), { k1: { d: { 'pack:doc-pass': 1 }, at: 0 } });
  // Object.prototype z vm, ve kterém backup.js běží (test má svůj, na tom by se nic neukázalo)
  assert.equal(vm.runInContext('({}).polluted', ctx), undefined);
});

test('cizí soubory a novější verze: srozumitelná chyba', () => {
  assert.throws(() => B.parse('{rozbité', deps), /není záloha Letsi/);
  assert.throws(() => B.parse('{"name":"Lisabon","days":{}}', deps), /^Error: Tohle není záloha Letsi$/);
  assert.throws(() => B.parse('[1,2]', deps), /není záloha Letsi/);
  assert.throws(() => B.parse(JSON.stringify({ app: 'atlas', v: 2, data: {} }), deps), /novější verze Letsi/);
  assert.throws(() => B.parse(JSON.stringify({ app: 'atlas', v: 0, data: {} }), deps), /není záloha Letsi/);
  const empty = B.parse(JSON.stringify({ app: 'atlas', v: 1, data: {} }), deps);
  assert.deepEqual(plain(empty), { at: null, trips: [], watch: [], home: null, visited: [], fav: [], mute: [], pretrip: {}, own: {}, pins: [], budget: {} });
});

test('Můj rozpočet cesty jde se zálohou i 📲 přenosem (dřív se ztratil): Sloučit nepřepíše částku v zařízení, Nahradit ano', () => {
  const budget = { 'PTLisabon:2026-11-12': { czk: 30000, at: 5 }, 'CNXi’an:2027-04-01': { czk: 45000, at: 6 } };
  for (const pk of [B.pack, B.packSlim]) assert.deepEqual(plain(B.parse(pk(state({ budget })), deps).budget), budget);
  const inc = B.parse(B.pack(state({ budget })), deps);
  const mine = { 'PTLisabon:2026-11-12': { czk: 20000, at: 9 } };
  assert.equal(B.diff(state({ budget: mine }), inc, { watchKey: wk, deps }).budget, 1, 'přibude jen Xi’an');
  assert.equal(B.diff(state({ budget }), inc, { watchKey: wk, deps }).budget, 0);
  assert.deepEqual(plain(B.budgetMerge(mine, inc.budget)), { 'PTLisabon:2026-11-12': { czk: 20000, at: 9 }, 'CNXi’an:2027-04-01': { czk: 45000, at: 6 } });
  // Nahradit vezme částku ze zálohy, čas zůstane novější (rozpočet nesmí vypadnout jako nejstarší)
  assert.deepEqual(plain(B.budgetMerge(mine, inc.budget, { replace: true })), { ...budget, 'PTLisabon:2026-11-12': { czk: 30000, at: 9 } });
  // plné zařízení (20 rozpočtů): zůstane 20 nejnovějších jako v trip.js – novější ze zálohy přibude (a náhled ho
  // počítá), starší se nevejde; dřív se nevešel žádný
  const full = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`ATVídeň:2027-01-${String(i + 1).padStart(2, '0')}`, { czk: 1000 + i, at: i + 1 }]));
  const incNew = B.parse(B.pack(state({ budget: { 'ESMadrid:2027-05-01': { czk: 9000, at: 50 }, 'ESSevilla:2027-05-02': { czk: 9000, at: 0 } } })), deps);
  const { 'ATVídeň:2027-01-01': oldest, ...rest } = full;
  assert.deepEqual(plain(B.budgetMerge(full, incNew.budget)), { ...rest, 'ESMadrid:2027-05-01': { czk: 9000, at: 50 } });
  assert.equal(B.diff(state({ budget: full }), incNew, { watchKey: wk, deps }).budget, 1, 'přibude jen novější Madrid');
  // rozpočet zařízení nad limit zálohy (#myBudget nemá max) obnova nesmaže
  const big = { 'USNew York:2027-06-01': { czk: 2e8, at: 7 } };
  assert.deepEqual(plain(B.budgetMerge(big, inc.budget)), { ...big, ...budget });
  assert.deepEqual(plain(B.budgetMerge(big, inc.budget, { replace: true })), { ...big, ...budget });
  // Nahradit na plném zařízení: přepsaná částka nevypadne kvůli staršímu času ze zálohy, nejstarší jiný rozpočet ano
  const repl = B.parse(B.pack(state({ budget: { 'ATVídeň:2027-01-20': { czk: 7777, at: 1 }, 'ESMadrid:2027-05-01': { czk: 9000, at: 15 } } })), deps).budget;
  const after = plain(B.budgetMerge(full, repl, { replace: true }));
  assert.deepEqual(after['ATVídeň:2027-01-20'], { czk: 7777, at: 20 });
  assert.equal(after['ESMadrid:2027-05-01'].czk, 9000);
  assert.equal(Object.keys(after).length, 20);
  assert.equal(after['ATVídeň:2027-01-01'], undefined, 'vypadne nejstarší');
  // starší záloha bez rozpočtů jde obnovit dál
  assert.deepEqual(plain(B.parse(JSON.stringify({ app: 'atlas', v: 1, data: { trips: [] } }), deps).budget), {});
});

test('Můj rozpočet ze zálohy je cizí vstup: jen kladné celé Kč rozumné velikosti, klíč do 80 znaků, nejvýš 20', () => {
  const bad = { a: { czk: 1.5 }, b: { czk: -5 }, c: { czk: 2e8 }, ['x'.repeat(81)]: { czk: 100 }, 'd\n': { czk: 100 }, e: { czk: '100' }, f: 5, g: [1], ok: { czk: 100, at: 9e15, evil: '<b>' } };
  const raw = JSON.stringify({ app: 'atlas', v: 1, data: { budget: bad } }).replace('"f":5', '"f":5,"__proto__":{"czk":100}');
  const b = B.parse(raw, deps).budget;
  assert.deepEqual(Object.keys(b), ['ok']);
  assert.equal(b.ok.czk, 100);
  assert.ok(b.ok.at <= Date.now(), 'čas z budoucnosti se zkrátí na teď');
  assert.equal(Object.hasOwn(b.ok, 'evil'), false);
  const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${i}`, { czk: 100, at: i + 1 }]));
  const kept = Object.keys(B.parse(JSON.stringify({ app: 'atlas', v: 1, data: { budget: many } }), deps).budget);
  assert.equal(kept.length, 20);
  assert.ok(kept.includes('k29') && !kept.includes('k9'), 'nejnovější');
});

test('formulář hlídání: neznámé klíče jen jako jednoduché hodnoty, lety přes víc měst ověřené', () => {
  const f = B.cleanForm({ from: [BRQ], to: [{ id: 'cc:PT', label: 'Portugalsko', flag: '🇵🇹', type: 'country' }], weird: { a: 1 }, list: [1], constructor: 'x', trip: 'multi', legs: [{ from: [BRQ], to: [{ id: 'ap:LIS', label: 'Lisabon' }], date: '2026-11-12', flex: 9 }, { date: 'zítra' }], depAfter: { date: '2026-11-12', time: '25:00' }, dateMode: 'flex<script>' }, ctx.PlanShare.txt);
  assert.equal(f.weird, undefined);
  assert.equal(f.list, undefined);
  assert.equal(Object.hasOwn(f, 'constructor'), false);
  assert.equal(f.legs.length, 1);
  assert.equal(f.legs[0].flex, 3);
  assert.equal(f.depAfter, null);
  assert.equal(f.dateMode, undefined, 'neznámá volba → výchozí formuláře');
  assert.equal(B.cleanForm({ from: [] }, ctx.PlanShare.txt), null, 'bez odletu nic hlídat nejde');
});

test('formulář hlídání: neexistující den (30. 2.) se zahodí jen u té položky, platná data zůstanou', () => {
  const legs = [{ from: [BRQ], to: [{ id: 'ap:LIS', label: 'Lisabon' }], date: '2026-02-28' }, { from: [BRQ], to: [{ id: 'ap:LIS', label: 'Lisabon' }], date: '2026-02-30' }, { from: [BRQ], to: [{ id: 'ap:OPO', label: 'Porto' }], date: '2028-02-29' }];
  const f = B.cleanForm({ from: [BRQ], trip: 'multi', legs, dFrom: '2026-04-31', dTo: '2026-05-10', depAfter: { date: '2026-06-31', time: '16:00' } }, ctx.PlanShare.txt);
  assert.deepEqual(f.legs.map((l) => l.date), ['2026-02-28', '2028-02-29'], 'přestupný rok projde, 30. 2. ne');
  assert.equal(f.dFrom, undefined);
  assert.equal(f.dTo, '2026-05-10');
  assert.equal(f.depAfter, null);
});

test('cesta bez tripId: pid ze zálohy – upravená na druhém zařízení je „změněná“, ne nová kopie', () => {
  const A = state({ trips: [plan('Porto', '2026-12-05')] });
  assert.equal(B.ensurePids(A.trips, 1e12), 1);
  const pid = A.trips[0].pid;
  assert.match(pid, /^[a-z0-9]{6,24}$/);
  assert.equal(B.ensurePids(A.trips), 0, 'pid se nemění');
  // B: obnova ze zálohy A, pak úprava poznámek a programu
  const onB = B.merge(state(), B.parse(B.pack(A), deps), { deps });
  assert.equal(onB.trips[0].pid, pid);
  onB.trips[0] = { ...onB.trips[0], notes: 'hotel u řeky', days: { '2026-12-05': ['Alfama', 'Tram 28'] } };
  const back = B.parse(B.pack(onB), deps);
  assert.deepEqual(plain(B.diff(A, back, { deps }).trips), { add: 0, same: 0, changed: 1 });
  assert.equal(B.merge(A, back, { deps }).trips.length, 1);
  const over = B.merge(A, back, { overwrite: true, deps });
  assert.equal(over.trips.length, 1);
  assert.equal(over.trips[0].notes, 'hotel u řeky');
  assert.equal(over.trips[0].pid, pid);
  // první přenos: stejný plán v zařízení bez pid se pozná podle obsahu a pid převezme
  const legacy = state({ trips: [plan('Porto', '2026-12-05')] });
  const first = B.merge(legacy, B.parse(B.pack(A), deps), { deps });
  assert.equal(first.trips.length, 1);
  assert.equal(first.trips[0].pid, pid);
  assert.equal(legacy.trips[0].pid, undefined, 'vstup se nemění');
});

test('„Sbaleno“: odškrtnutí jinde = změněná cesta; přepsání odškrtnutí ani vlastní položky nezahodí', () => {
  const mine = state({ trips: [plan('Lisabon', '2026-11-12', { tripId: 7, checklist: [{ t: 'Pas / OP', done: true }, { t: 'Nabíječka', done: false }, { t: 'Deštník', done: true }] })] });
  const other = B.parse(B.pack(state({ trips: [plan('Lisabon', '2026-11-12', { tripId: 7, checklist: [{ t: 'Pas / OP', done: false }, { t: 'Nabíječka', done: true }] })] })), deps);
  assert.deepEqual(plain(B.diff(mine, other, { deps }).trips), { add: 0, same: 0, changed: 1 });
  const m = B.merge(mine, other, { overwrite: true, deps });
  assert.deepEqual(plain(m.trips[0].checklist), [{ t: 'Pas / OP', done: true }, { t: 'Nabíječka', done: true }, { t: 'Deštník', done: true }]);
});

test('stejná cesta v záloze dvakrát: náhled i sloučení se shodnou (žádné „+2“, když přibude jedna)', () => {
  const inc = B.parse(B.pack(state({ trips: [plan('Řím', '2026-12-01'), plan('Řím', '2026-12-01')] })), deps);
  const df = B.diff(state(), inc, { deps });
  assert.deepEqual(plain(df.trips), { add: 1, same: 1, changed: 0 });
  assert.equal(B.merge(state(), inc, { deps }).trips.length, 1);
  // dvě cesty se stejným plánem v zařízení i v záloze: každá se spáruje jen jednou
  const two = state({ trips: [plan('Víkend', '2026-11-14', { checklist: [{ t: 'Pas', done: true }] }), plan('Víkend', '2026-11-14', { checklist: [{ t: 'Pas', done: false }, { t: 'Deštník', done: false }] })] });
  const d2 = B.diff(two, B.parse(B.pack(two), deps), { deps });
  assert.deepEqual(plain(d2.trips), { add: 0, same: 2, changed: 0 });
});

test('hlídání autem: vlastní spotřeba a cena paliva projdou, neznámé volby formuláře ne', () => {
  const w = watch('car', '2026-11-01', {});
  w.form = { ...w.form, groundMode: 'car', carFuel: 'petrol', carCons: { diesel: 5.5, petrol: 8.5, ev: 18 }, carPrice: { diesel: null, petrol: 38.9, ev: null }, trip: 'return', dateMode: 'flex', len: 'custom', bags: 'cabin', xFlex: 2, radius: 150 };
  const f = B.parse(B.pack(state({ watch: [w] })), deps).watch[0].form;
  assert.deepEqual(plain(f.carCons), { diesel: 5.5, petrol: 8.5, ev: 18 });
  assert.deepEqual(plain(f.carPrice), { diesel: null, petrol: 38.9, ev: null });
  for (const k of ['groundMode', 'carFuel', 'trip', 'dateMode', 'len', 'bags', 'xFlex', 'radius']) assert.equal(f[k], w.form[k], k);
  const bad = B.cleanForm({ from: [BRQ], trip: 'bogus', dateMode: 'x', len: 'nekonečno', groundMode: 'raketa', carFuel: 'uhlí', bags: 'tři', radius: 99999, adults: 0, nMax: 'deset', dFrom: '2026-13-40', xOut: '2026-11-12', carCons: { petrol: -1, diesel: 'x', ev: 18, uhlí: 9 }, carPrice: 'levně' }, ctx.PlanShare.txt);
  assert.deepEqual(Object.keys(bad).sort(), ['adults', 'carCons', 'from', 'radius', 'xOut']);
  assert.equal(bad.radius, 500);
  assert.equal(bad.adults, 1);
  assert.deepEqual(plain(bad.carCons), { diesel: null, petrol: null, ev: 18 });
});

test('vlastní záloha nese plán celý – delší poznámky, aktivity a „Sbaleno“ než sdílený odkaz', () => {
  const long = plan('Dlouhá', '2026-11-12', { notes: 'x'.repeat(3200) + '\nKONEC', days: { '2026-11-12': ['a'.repeat(400)] }, checklist: Array.from({ length: 90 }, (_, i) => ({ t: `věc ${i}`, done: false })) });
  const t = B.parse(B.pack(state({ trips: [long] })), deps).trips[0];
  assert.ok(t.notes.endsWith('KONEC'));
  assert.equal(t.days['2026-11-12'][0].length, 400);
  assert.equal(t.checklist.length, 90);
  assert.equal(ctx.PlanShare.sanitize(long).notes.length, 3000, 'sdílený odkaz má limity dál');
});

test('záloha nese program dlouhé cesty celý (dřív jen 62 dní v pořadí vyplnění); sdílený odkaz první dny cesty', () => {
  const ymd = (i) => new Date(Date.UTC(2027, 0, 5) + i * 864e5).toISOString().slice(0, 10);
  const days = {};
  for (let i = 69; i >= 0; i--) days[ymd(i)] = [`den ${i}`]; // vyplňováno od konce
  const long = plan('10 týdnů', '2027-01-05', { end: '2027-03-31', days });
  const t = B.parse(B.pack(state({ trips: [long] })), deps).trips[0];
  assert.equal(Object.keys(t.days).length, 70);
  assert.deepEqual(plain(t.days['2027-01-05']), ['den 0']);
  const shared = Object.keys(ctx.PlanShare.sanitize(long).days);
  assert.equal(shared.length, 62, 'sdílený odkaz má limit dál');
  assert.equal(shared.sort()[0], '2027-01-05', 'ořez nebere první dny cesty');
});

test('vlastní záloha nemění texty plánu: uvozovky, < >, apostrofy zůstanou, řídicí a obracecí znaky ne', () => {
  const p = plan('Test „uvozovky“ a <b>tag</b>', '2026-11-12', { notes: 'Hotel "Roma" <i>\u202eobráceně', days: { '2026-11-12': ["Fontána di Trevi – hoď minci 'pro štěstí'"] }, genName: 'Řím "A"' });
  const t = B.parse(B.pack(state({ trips: [p] })), deps).trips[0];
  assert.equal(t.name, 'Test „uvozovky“ a <b>tag</b>');
  assert.equal(t.notes, 'Hotel "Roma" <i>obráceně');
  assert.deepEqual(plain(t.days['2026-11-12']), ["Fontána di Trevi – hoď minci 'pro štěstí'"]);
  assert.equal(t.genName, 'Řím "A"');
  assert.deepEqual(plain(B.diff(state({ trips: [p] }), B.parse(B.pack(state({ trips: [p] })), deps), { deps }).trips), { add: 0, same: 1, changed: 0 });
  // sdílený odkaz čistí dál
  assert.equal(ctx.PlanShare.sanitize(p).name, 'Test „uvozovky“ a btag/b');
});

test('📅 klouzavé hlídání: roll projde zálohou beze změny, neplatný se zahodí (pevný termín), sloučení podle klíče bez dat', () => {
  const rolled = (id, dFrom, dTo, roll, extra = {}) => { const w = watch(id, dFrom); return { ...w, form: { ...w.form, dTo, roll, ...extra } }; };
  const S = state({ watch: [rolled('r1', '2026-10-14', '2026-12-09', { off: 3, span: 56 }), rolled('r2', '2026-11-13', '2026-11-14', { lw: 'next' }, { len: 'holiday' }), rolled('r3', '2026-11-13', '2026-11-14', { lw: 'next', eve: false }, { len: 'holiday', adults: 1 })] });
  const inc = B.parse(B.pack(S), deps);
  assert.deepEqual(plain(inc.watch.map((w) => w.form.roll)), [{ off: 3, span: 56 }, { lw: 'next' }, { lw: 'next', eve: false }]);
  assert.deepEqual(plain(B.parse(B.pack(state({ watch: inc.watch })), deps).watch), plain(inc.watch), 'druhé kolo zálohy nic nemění');
  // stará záloha a hlídání bez roll: formulář beze změny
  assert.equal(Object.hasOwn(B.parse(B.pack(state({ watch: [watch('o', '2026-11-01')] })), deps).watch[0].form, 'roll'), false);
  // přísná pravidla: celá čísla off 0–60, span 7–180 (aspoň týden), lw jen 'next' s eve nanejvýš false
  const clean = (roll) => B.cleanForm({ from: [BRQ], dFrom: '2026-10-14', roll }, ctx.PlanShare.txt).roll;
  for (const bad of [{ off: 61, span: 7 }, { off: -1, span: 7 }, { off: 1.5, span: 7 }, { off: 3, span: 0 }, { off: 5, span: 1 }, { off: 3, span: 6 }, { off: 3, span: 181 }, { off: '3', span: '56' }, { off: 3 }, { lw: 'prev' }, { lw: 'prev', off: 3, span: 7 }, 'next', [3, 56], null, 7]) {
    assert.equal(clean(bad), undefined, JSON.stringify(bad));
  }
  assert.deepEqual(plain(clean({ off: 0, span: 7, evil: '<b>' })), { off: 0, span: 7 }, 'jen off a span');
  assert.deepEqual(plain(clean({ off: 60, span: 180 })), { off: 60, span: 180 });
  assert.deepEqual(plain(clean({ lw: 'next', off: 3 })), { lw: 'next' });
  assert.deepEqual(plain(clean({ lw: 'next', eve: false, x: 1 })), { lw: 'next', eve: false });
  for (const eve of [true, 'false', 0, null]) assert.deepEqual(plain(clean({ lw: 'next', eve })), { lw: 'next' }, JSON.stringify(eve));
  // klíč hlídání jako Flights.watchKey: u klouzavého roll místo dat → stejné hlídání uložené jiný den se nezdvojí
  vm.runInContext(read('public/js/alerts.js'), ctx, { filename: 'alerts.js' });
  const rk = (w) => ctx.Alerts.searchKey({ from: w.form.from.map((p) => p.id), dateFrom: w.form.dFrom, dateTo: w.form.dTo, nightsMin: w.form.nMin, nightsMax: w.form.nMax, roll: w.form.roll });
  const mine = state({ watch: [rolled('m1', '2026-10-21', '2026-12-16', { off: 3, span: 56 })] }); // týž klouzavý termín o týden později
  const df = B.diff(mine, inc, { watchKey: rk, deps });
  assert.deepEqual(plain(df.watch), { add: 2, same: 1, over: 0 }, 'svátek bez „odlet od 16:00“ je jiné hlídání');
  assert.deepEqual(plain(B.merge(mine, inc, { watchKey: rk, deps }).watch.map((w) => w.id)), ['m1', 'r2', 'r3']);
});

test('🏠 vlastní ceny na letiště: v záloze tam i zpět, pročištěné (kód → celé Kč 0–5 000, nejvýš 12), obnova nepřepíše cenu v zařízení', () => {
  // záloha → obnova: { IATA: Kč } beze změny
  const S = { ...state({ home: { from: [BRQ], radius: 200, adults: 2 } }), accessOwn: { VIE: 350, BTS: 270, PRG: 0 } };
  const inc = B.parse(B.pack(S), deps);
  assert.deepEqual(plain(inc.own), { VIE: 350, BTS: 270, PRG: 0 });
  assert.deepEqual(plain(B.diff(state(), inc, { watchKey: wk, deps }).own), { add: 3, differs: 0, same: 0, over: 0 });
  assert.deepEqual(plain(B.merge(state(), inc, { watchKey: wk, deps }).own), { VIE: 350, BTS: 270, PRG: 0 });
  // starší záloha bez pole, poškozená data: nic (a nic se nepokazí)
  const raw = (own) => B.parse(JSON.stringify({ app: 'atlas', v: 1, data: { own } }), deps).own;
  assert.deepEqual(plain(raw(undefined)), {});
  for (const bad of [5, 'VIE:350', [['VIE', 350]], null]) assert.deepEqual(plain(raw(bad)), {}, JSON.stringify(bad));
  // jen kód letiště (velkými) a celé Kč 0–5 000; __proto__ ani constructor neprojdou
  const dirty = JSON.parse('{"VIE":350,"vie":1,"BTS":270.5,"KTW":-1,"WRO":5001,"BRQ":"300","XXXX":10,"__proto__":{"x":1},"constructor":5,"LEJ":5000,"PED":0}');
  assert.deepEqual(plain(raw(dirty)), { VIE: 350, LEJ: 5000, PED: 0 });
  // nejvýš 12 letišť
  const many = Object.fromEntries(['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG', 'HHH', 'III', 'JJJ', 'KKK', 'LLL', 'MMM', 'NNN'].map((k, i) => [k, 100 + i]));
  assert.equal(Object.keys(raw(many)).length, 12);
  // obnova jen přidá chybějící letiště (do 12), cenu v zařízení nepřepíše – jiná se jen spočítá
  const mine = { ...state(), own: { VIE: 300, KTW: 200 } };
  const df = B.diff(mine, inc, { watchKey: wk, deps });
  assert.deepEqual(plain(df.own), { add: 2, differs: 1, same: 0, over: 0 });
  assert.deepEqual(plain(B.merge(mine, inc, { watchKey: wk, deps }).own), { VIE: 300, KTW: 200, BTS: 270, PRG: 0 });
  const full = { ...state(), own: Object.fromEntries(Object.entries(many).slice(0, 12)) };
  assert.deepEqual(plain(B.diff(full, inc, { watchKey: wk, deps }).own), { add: 0, differs: 0, same: 0, over: 3 }, 'plno – nic nového se nevejde');
  assert.equal(Object.keys(B.merge(full, inc, { watchKey: wk, deps }).own).length, 12);
  // náhled: „nevešla se“, ne „(už máš)“ u letišť, která zařízení nemá; 11 + 3 nová → 1 nové, 2 se nevešla
  ctx.esc = (x) => String(x);
  const sum = (cur) => B.summaryHtml(inc, B.diff(cur, inc, { watchKey: wk, deps }));
  assert.match(sum(full), /🏠 vlastní cena na 3 letiště \(3 se nevešla\)/);
  assert.doesNotMatch(sum(full), /už máš/);
  const eleven = { ...state(), own: Object.fromEntries(Object.entries(many).slice(0, 11)) };
  assert.deepEqual(plain(B.diff(eleven, inc, { watchKey: wk, deps }).own), { add: 1, differs: 0, same: 0, over: 2 });
  assert.match(sum(eleven), /🏠 vlastní cena na 3 letiště \(1 nové, 2 se nevešla\)/);
  assert.match(sum({ ...state(), own: { VIE: 350, BTS: 270, PRG: 0 } }), /🏠 vlastní cena na 3 letiště \(už máš\)/);
  assert.match(sum({ ...state(), own: { VIE: 300, BTS: 270, PRG: 0 } }), /🏠 vlastní cena na 3 letiště \(2 už máš\) – u 1 letiště máš jinou cenu, ta zůstane/);
  // hlídaná cena si nese otisk vlastních cen (own) a značku změny v historii – po obnově se změna nehlásí jako zlevnění
  const ws = { ...state(), watch: [watch('w1', '2026-11-01', { own: 'BRQ:0', history: [{ at: 1, czk: 956 }, { at: 2, czk: 696, own: 1 }] }), watch('w2', '2026-11-02', { own: 'BRQ:0,"x"', history: [{ at: 1, czk: 9, own: 'ano' }] })] };
  const back = B.parse(B.pack(ws), deps).watch;
  assert.deepEqual([back[0].own, plain(back[0].history)], ['BRQ:0', [{ at: 1, czk: 956 }, { at: 2, czk: 696, own: 1 }]]);
  assert.deepEqual([back[1].own, plain(back[1].history)], [undefined, [{ at: 1, czk: 9 }]], 'poškozený otisk ani značka neprojdou');
});

test('🏠 vlastní ceny v náhledu obnovy: „(už máš)“ jen když jsou všechna se stejnou cenou, plné zařízení = „se nevešlo“ + varování', () => {
  ctx.esc = (x) => String(x); // app.js
  const sum = (mine, own) => {
    const inc = B.parse(B.pack({ ...state(), accessOwn: own }), deps);
    const df = B.diff({ ...state(), own: mine }, inc, { watchKey: wk, deps });
    return { own: plain(df.own), txt: B.summaryHtml(inc, df) };
  };
  // zařízení s 12 vlastními cenami, záloha přinese Vídeň: nevejde se (dřív „(už máš)“ a cena potichu zmizela)
  const twelve = Object.fromEntries(['PRG', 'BRQ', 'OSR', 'PED', 'BTS', 'KTW', 'KRK', 'LNZ', 'SZG', 'GRZ', 'DRS', 'NUE'].map((k, i) => [k, 100 + i]));
  const full = sum(twelve, { VIE: 350 });
  assert.deepEqual(full.own, { add: 0, differs: 0, same: 0, over: 1 });
  assert.equal(full.txt, '🏠 vlastní cena na 1 letiště (1 se nevešlo)');
  assert.deepEqual(sum(twelve, { VIE: 350, MUC: 400, PRG: 100 }).txt, '🏠 vlastní cena na 3 letiště (1 už máš, 2 se nevešla)');
  // všechna stejná = už máš; jiná cena se jen řekne
  assert.equal(sum({ VIE: 350, BTS: 270 }, { VIE: 350, BTS: 270 }).txt, '🏠 vlastní cena na 2 letiště (už máš)');
  assert.equal(sum({ VIE: 300 }, { VIE: 350 }).txt, '🏠 vlastní cena na 1 letiště – u 1 letiště máš jinou cenu, ta zůstane');
  assert.equal(sum({ VIE: 300, BTS: 270 }, { VIE: 350, BTS: 270, KTW: 200 }).txt, '🏠 vlastní cena na 3 letiště (1 nové, 1 už máš) – u 1 letiště máš jinou cenu, ta zůstane');
  assert.equal(sum({}, Object.fromEntries(['AAA', 'BBB', 'CCC', 'DDD', 'EEE'].map((k) => [k, 1]))).txt, '🏠 vlastní cena na 5 letišť (5 nových)');
});

test('hlídání v záloze: podpis 🏠 vlastních cen (own), přepočet (rebAt) a město nejlevnější ceny i skrytá 🙈 (best.key, best.hid) zůstanou', () => {
  const w = watch('w1', '2026-11-01', { own: 'BRQ:0,VIE:350', rebAt: 5, rebWhy: 'price', pv: 2, best: { czk: 1890, desc: 'Lisabon 12.11.', key: 'LIS', hid: 'OMR,BUH' } });
  const inc = B.parse(B.pack(state({ watch: [w] })), deps);
  assert.deepEqual([inc.watch[0].own, inc.watch[0].rebAt, inc.watch[0].best.key, inc.watch[0].best.hid], ['BRQ:0,VIE:350', 5, 'LIS', 'OMR,BUH']);
  // cena jen za letenku (pv 2) a důvod přepočtu zůstanou – jinak by příští kontrola přepočítala znovu a spolkla zlevnění
  assert.deepEqual([inc.watch[0].pv, inc.watch[0].rebWhy], [2, 'price']);
  const odd = B.parse(B.pack(state({ watch: [watch('w1', '2026-11-01', { pv: 3, rebWhy: '<b>' })] })), deps).watch[0];
  assert.deepEqual([odd.pv, odd.rebWhy], [undefined, undefined]);
  // podpis jen ve tvaru „IATA:Kč,…“ (nejvýš 12), jinak pryč; prázdný = bez vlastních cen
  for (const bad of ['brq:0', 'BRQ:0;VIE:1', 'BRQ:12345', 5, { BRQ: 0 }, 'A'.repeat(400)]) {
    assert.equal(B.parse(B.pack(state({ watch: [watch('w1', '2026-11-01', { own: bad })] })), deps).watch[0].own, undefined, JSON.stringify(bad));
  }
  assert.equal(B.parse(B.pack(state({ watch: [watch('w1', '2026-11-01', { own: '' })] })), deps).watch[0].own, '');
});

test('⭐ Moje cíle a 🙈 Nezajímá mě: záloha → obnova, pročištění jako místa, sloučení bez přepsání volby zařízení, nejvýš 30', () => {
  const OPO = { id: 'ap:OPO', key: 'OPO', label: 'Porto', cc: 'PT' }, TBS = { id: 'ap:TBS', key: 'TBS', label: 'Tbilisi', cc: 'GE' };
  const EIN = { id: 'ap:EIN', key: 'EIN', label: 'Eindhoven', cc: 'NL' }, LON = { id: 'metro:LON', key: 'LON', label: 'Londýn', cc: 'GB' };
  const A = state({ fav: [OPO, TBS], mute: [EIN, LON] });
  const j = JSON.parse(B.pack(A));
  assert.deepEqual(j.data.fav, [OPO, TBS]);
  const inc = B.parse(B.pack(A), deps);
  assert.deepEqual(plain(inc.fav), [OPO, TBS]);
  assert.deepEqual(plain(inc.mute), [EIN, LON]);
  // do prázdného zařízení
  const df = B.diff(state(), inc, { deps });
  assert.deepEqual(plain(df.dests), { fav: 2, mute: 2, over: 0 });
  const m = B.merge(state(), inc, { deps });
  assert.deepEqual(plain([m.fav, m.mute]), [[OPO, TBS], [EIN, LON]]);
  // podruhé nic nového; zařízení, kde je Porto 🙈, ho tak nechá (volba zařízení má přednost)
  assert.deepEqual(plain(B.diff(A, inc, { deps }).dests), { fav: 0, mute: 0, over: 0 });
  const mine = state({ fav: [], mute: [OPO] });
  const m2 = B.merge(mine, inc, { deps });
  assert.deepEqual(plain(m2.fav.map((x) => x.key)), ['TBS']);
  assert.deepEqual(plain(m2.mute.map((x) => x.key)), ['OPO', 'EIN', 'LON']);
  assert.deepEqual(plain(mine.mute), [OPO], 'vstup se nemění');
  // stará záloha bez seznamů
  const old = B.parse(JSON.stringify({ app: 'atlas', v: 1, data: { trips: [] } }), deps);
  assert.deepEqual(plain([old.fav, old.mute]), [[], []]);
  assert.deepEqual(plain(B.merge(A, old, { deps }).fav), [OPO, TBS]);
  // podvržené položky: jen metro:/ap: s kódem, klíč z id (ne z pole key), text bez HTML, bez duplicit, město v obou → ⭐
  const evil = B.parse(JSON.stringify({ app: 'atlas', v: 1, data: {
    fav: [{ id: 'ap:OPO', key: 'XXX', label: '<img src=x onerror=alert(1)>Porto', cc: 'pt', evil: 1 }, { id: 'ap:OPO', label: 'znovu' }, { id: 'cc:PT', label: 'Portugalsko' }, { id: 'geo:1,2|X', label: 'X' }, { id: 'ap:opo' }, { id: 'metro:LON"><b>' }, 'ap:BCN', null, { id: 'metro:ROM', label: 42, cc: 'IT' }],
    mute: [{ id: 'ap:OPO', label: 'Porto' }, { id: 'ap:EIN' }, { id: 'ap:EIN', label: 'Eindhoven' }, { __proto__: { id: 'ap:CRL' } }],
  } }), deps);
  assert.deepEqual(plain(evil.fav), [{ id: 'ap:OPO', key: 'OPO', label: 'img src=x onerror=alert(1)Porto', cc: '' }, { id: 'metro:ROM', key: 'ROM', label: '42', cc: 'IT' }]);
  assert.deepEqual(plain(evil.mute), [{ id: 'ap:EIN', key: 'EIN', label: 'EIN', cc: '' }]);
  // nejvýš 30 v každém seznamu (v souboru i po sloučení)
  const many = (n, p) => Array.from({ length: n }, (_, i) => ({ id: `ap:${p}${String(i).padStart(2, '0')}`, label: `${p}${i}` }));
  const big = B.parse(JSON.stringify({ app: 'atlas', v: 1, data: { fav: many(40, 'F'), mute: many(5, 'M') } }), deps);
  assert.equal(big.fav.length, 30);
  const near = state({ fav: many(28, 'G').map((x) => ({ ...x, key: x.id.slice(3) })), mute: [] });
  const d3 = B.diff(near, big, { deps });
  assert.deepEqual(plain(d3.dests), { fav: 2, mute: 5, over: 28 });
  const m3 = B.merge(near, big, { deps });
  assert.equal(m3.fav.length, 30);
  assert.equal(m3.mute.length, 5);
});

test('📌 odložené nabídky: v záloze tam i zpět, pročištěné, sloučení nové / novější cena / už máš / nevešla se, starší záloha bez nich', () => {
  const P = ctx.Pins, now = Date.now(), H = 36e5;
  const leg = (from, to, date) => ({ provider: 'ryanair', carrier: 'FR', carrierName: 'Ryanair', from, to, date, dep: `${date}T06:10:00`, arr: `${date}T08:05:00`, hasTime: true, stops: 0, live: true, bookUrl: null });
  const offer = (id, perPersonCzk = 1890, d1 = '2026-11-13') => ({ id, out: leg('BRQ', 'NAP', d1), back: leg('NAP', 'BRQ', '2026-11-20'), flightCzk: 1800, perPersonCzk, totalCzk: perPersonCzk * 2, groundCzk: 60, arrCzk: 30, nights: 2, provider: 'ryanair', bookUrl: null, deal: { score: 2, level: 'good' }, destKey: 'NAP' });
  const res = { mode: 'explore', query: { adults: 2, bags: 'none', groundMode: 'transit', kmRate: 1, arrival: true, trip: 'return' }, origins: [{ iata: 'BRQ', ground: { mode: 'transit', czk: 30 } }], arrivals: {}, groups: [{ dest: { key: 'NAP', id: 'metro:NAP', label: 'Neapol', cc: 'IT' } }] };
  const pin = (id, czk, at = now - 3 * H, d1) => P.fromRow(offer(id, czk, d1), res.groups[0], res, at, now);
  const A = state({ pins: [pin('a'), pin('b')] });
  assert.equal(JSON.parse(B.pack(A)).data.pins.length, 2);
  const inc = B.parse(B.pack(A), deps);
  assert.deepEqual(plain(inc.pins), plain(A.pins), 'vlastní nabídky projdou beze změny');
  // do prázdného zařízení; podruhé už máš
  assert.deepEqual(plain(B.diff(state(), inc, { deps }).pins), { add: 2, newer: 0, same: 0, over: 0 });
  assert.deepEqual(plain(B.merge(state(), inc, { deps }).pins.map((p) => p.k)), plain(A.pins.map((p) => p.k)));
  assert.deepEqual(plain(B.diff(A, inc, { deps }).pins), { add: 0, newer: 0, same: 2, over: 0 });
  // zařízení má „a“ se starší cenou a „c“: novější cena ze zálohy nahradí, čas odložení zůstane
  const mine = state({ pins: [{ ...pin('a', 2100, now - 9 * H), pinnedAt: 5 }, pin('c')] });
  const df = B.diff(mine, inc, { deps });
  assert.deepEqual(plain(df.pins), { add: 1, newer: 1, same: 0, over: 0 });
  const m = B.merge(mine, inc, { deps });
  assert.deepEqual(plain(m.pins.map((p) => [p.t.id, p.t.perPersonCzk, p.pinnedAt])), [['a', 1890, 5], ['c', 1890, mine.pins[1].pinnedAt], ['b', 1890, A.pins[1].pinnedAt]]);
  assert.equal(mine.pins[0].t.perPersonCzk, 2100, 'vstup se nemění');
  // náhled: počty a tvary
  ctx.esc = (x) => String(x); // app.js
  assert.match(B.summaryHtml(inc, df), /📌 2 odložené nabídky \(1 nová, 1 s novější cenou\)/);
  assert.match(B.summaryHtml(inc, B.diff(A, inc, { deps })), /📌 2 odložené nabídky \(2 už máš\)/);
  // plno (12): nevešly se
  const full = state({ pins: Array.from({ length: 12 }, (_, i) => pin(`x${i}`)) });
  const d3 = B.diff(full, inc, { deps });
  assert.deepEqual(plain(d3.pins), { add: 0, newer: 0, same: 0, over: 2 });
  assert.match(B.summaryHtml(inc, d3), /📌 2 odložené nabídky \(2 se nevešly\)/);
  assert.equal(B.merge(full, inc, { deps }).pins.length, 12);
  // pročištění: odkaz javascript:, odlet v minulosti, podvržený klíč, HTML v názvu
  const evil = JSON.parse(B.pack(A));
  Object.assign(evil.data.pins[0], { k: 'f|evil' });
  evil.data.pins[0].t.bookUrl = 'javascript:alert(1)';
  evil.data.pins[0].dest.label = '<img src=x onerror=alert(1)>Neapol';
  evil.data.pins.push(pin('old', 1890, now - H, '2026-10-01'), { kind: 'f' }, 'x');
  const ce = B.parse(JSON.stringify(evil), deps).pins;
  assert.equal(ce.length, 2);
  assert.deepEqual([ce[0].k, ce[0].t.bookUrl, ce[0].dest.label], [A.pins[0].k, null, 'img src=x onerror=alert(1)Neapol']);
  // starší záloha bez pole; bez pins.js zůstanou ty v zařízení
  const old = B.parse(JSON.stringify({ app: 'atlas', v: 1, data: { trips: [] } }), deps);
  assert.deepEqual(plain(old.pins), []);
  assert.deepEqual(plain(B.diff(A, old, { deps }).pins), { add: 0, newer: 0, same: 0, over: 0 });
  assert.deepEqual(plain(B.merge(A, old, { deps }).pins.map((p) => p.k)), plain(A.pins.map((p) => p.k)));
  assert.deepEqual(plain(B.merge(state(), inc, { deps: { ...deps, pins: null } }).pins), []);
});

test('náhled obnovy: stejný domov radaru „(už máš)“, jiný nebo chybějící bez toho', () => {
  ctx.esc = (x) => String(x);
  const inc = B.parse(B.pack(state({ home: { from: [BRQ], radius: 200, adults: 2 } })), deps);
  const sum = (cur) => B.summaryHtml(inc, B.diff(cur, inc, { deps }));
  assert.match(sum(state({ home: { from: [BRQ], radius: 200, adults: 2 } })), /odkud létáš: Brno \+200 km \(už máš\)/);
  assert.doesNotMatch(sum(state()), /už máš/, 'zařízení bez domova – převezme se');
  assert.doesNotMatch(sum(state({ home: { from: [BRQ], radius: 100, adults: 2 } })), /odkud létáš:[^·]*už máš/, 'jiný okruh – nabídne převzetí');
});

test('sdílený plán v záloze: sid nic nemění, záznam vyměněné verze (sharedSnap) projde, „přepsat“ ho nezahodí', () => {
  // záloha z doby, kdy cesta ještě nebyla sdílená; v zařízení ji mezitím uživatel sdílel (sid + sharedSnap)
  const old = state({ trips: [plan('Řím', '2026-12-01')] });
  const now = state({ trips: [{ ...plan('Řím', '2026-12-01'), sid: 'abcde12345', sharedSnap: { acts: ['Alfama'], notes: '' } }] });
  const inc = B.parse(B.pack(old), deps);
  assert.deepEqual(plain(B.diff(now, inc, { watchKey: wk, deps }).trips), { add: 0, same: 1, changed: 0 }, 'jen sdílená = pořád tatáž');
  // přenos do jiného zařízení: sid i záznam přijdou (dřívější tvar { days } se převede)
  const back = B.parse(B.pack(state({ trips: [{ ...plan('Řím', '2026-12-01'), sid: 'abcde12345', sharedSnap: { days: { '2026-12-01': ['Alfama', '<b>x</b>'] }, notes: 'sraz' } }] })), deps);
  assert.equal(back.trips[0].sid, 'abcde12345');
  assert.deepEqual(plain(back.trips[0].sharedSnap), { acts: ['Alfama', '<b>x</b>'], notes: 'sraz' });
  // „přepsat změněné“ starší zálohou: sid a záznam ze zařízení zůstanou
  const changed = B.parse(B.pack(state({ trips: [{ ...plan('Řím', '2026-12-01'), tripId: 9, name: 'Řím jinak' }] })), deps);
  const mine = state({ trips: [{ ...plan('Řím', '2026-12-01'), tripId: 9, sid: 'abcde12345', sharedSnap: { acts: ['Alfama'], notes: '' } }] });
  const over = B.merge(mine, changed, { watchKey: wk, overwrite: true, deps });
  assert.equal(over.trips[0].name, 'Řím jinak');
  assert.equal(over.trips[0].sid, 'abcde12345');
  assert.deepEqual(plain(over.trips[0].sharedSnap), { acts: ['Alfama'], notes: '' });
});

test('stejná cesta v záloze se sid, které zařízení nemá: sloučení ho převezme (a nabídne se, ne „všechno už máš“)', () => {
  const mine = state({ trips: [plan('Řím', '2026-12-01')] });
  const inc = B.parse(B.pack(state({ trips: [{ ...plan('Řím', '2026-12-01'), sid: 'abcde12345', sharedSnap: { acts: ['Alfama'], notes: '' } }] })), deps);
  const df = B.diff(mine, inc, { watchKey: wk, deps });
  assert.deepEqual(plain(df.trips), { add: 0, same: 1, changed: 0 });
  assert.equal(df.share, 1);
  const m = B.merge(mine, inc, { watchKey: wk, deps });
  assert.equal(m.trips[0].sid, 'abcde12345');
  assert.deepEqual(plain(m.trips[0].sharedSnap), { acts: ['Alfama'], notes: '' });
  // zařízení už sid má: nic
  assert.equal(B.diff(m, inc, { watchKey: wk, deps }).share, 0);
});

test('záloha drží opakované aktivity v záznamu sdíleného plánu, odeslané verze (sentSnaps) i otisk přijaté (gotVer)', () => {
  const t = { ...plan('Řím', '2026-12-01'), sid: 'abcde12345', sharedSnap: { acts: ['Pláž', 'Pláž', 'Muzeum'], notes: '' }, sentSnaps: { k3j4h5: { acts: ['Pláž'], notes: 'x' }, 'BAD!': { acts: [] } }, gotVer: 'z9y8x7' };
  const back = B.parse(B.pack(state({ trips: [t] })), deps).trips[0];
  assert.deepEqual(plain(back.sharedSnap).acts, ['Pláž', 'Pláž', 'Muzeum']);
  assert.deepEqual(plain(back.sentSnaps), { k3j4h5: { acts: ['Pláž'], notes: 'x' } });
  assert.equal(back.gotVer, 'z9y8x7');
});

test('záloha drží u odeslané verze otisk kamarádovy, kterou jsem tehdy měl (base); otisk přijaté verze se doplní jen s jejím záznamem', () => {
  const t = { ...plan('Řím', '2026-12-01'), sid: 'abcde12345', sentSnaps: { vk3j4h5: { acts: ['Pláž'], notes: '', base: 'vz9y8x7' }, v2: { acts: [], notes: '', base: 'BAD!' } } };
  const back = B.parse(B.pack(state({ trips: [t] })), deps).trips[0];
  assert.deepEqual(plain(back.sentSnaps), { vk3j4h5: { acts: ['Pláž'], notes: '', base: 'vz9y8x7' }, v2: { acts: [], notes: '' } });
  // zařízení má jen záznam vlastní odeslané verze (sharedSnap bez gotVer), záloha přijatou verzi s otiskem: doplní se obojí
  const mine = state({ trips: [{ ...plan('Řím', '2026-12-01'), sid: 'abcde12345', sharedSnap: { acts: ['moje'], notes: '' } }] });
  const inc = B.parse(B.pack(state({ trips: [{ ...plan('Řím', '2026-12-01'), sid: 'abcde12345', sharedSnap: { acts: ['od kamaráda'], notes: '' }, gotVer: 'vz9y8x7' }] })), deps);
  const m = B.merge(mine, inc, { watchKey: wk, deps });
  assert.deepEqual([m.trips[0].gotVer, plain(m.trips[0].sharedSnap).acts], ['vz9y8x7', ['od kamaráda']]);
});

test('cesta z Objevuj: záloha nese druh výsledku (src) i jeho poznámky – „Jiná trasa“ po obnově nahradí staré odkazy', () => {
  const notes = 'Trasa v Mapy.com: https://mapy.com/s/abc\nGoogle Maps: https://maps.google.com/?x=1&y="2"';
  const S = state({ trips: [plan('Na kole z: Brno – 40 km', '2026-11-12', { notes, src: 'bike', genName: 'Na kole z: Brno – 40 km', explore: { bike: { '2026-11-12': ['🚲 Brno → Tišnov'] } }, exploreNotes: { bike: notes, 'day-car': '', '<bad>': 'x', city: 5 } })] });
  const t = B.parse(B.pack(S), deps).trips[0];
  assert.equal(t.src, 'bike');
  assert.deepEqual(plain(t.exploreNotes), { bike: notes, 'day-car': '' }, 'texty beze změny (jako poznámky cesty), neznámé klíče a ne-texty pryč');
  assert.ok(t.notes.includes(t.exploreNotes.bike), 'poznámky druhu jdou v poznámkách cesty najít a nahradit');
  assert.equal(B.parse(B.pack(state({ trips: [plan('X', '2026-11-12', { src: '<img>' })] })), deps).trips[0].src, undefined);
});

test('„Poslední záloha: 18. 12. 2026 (včera)“: dnes / včera podle kalendářních dní, ne po 24 h (datum a slovo si neodporují)', () => {
  // okno zálohy potřebuje DOM – skutečné řádky daysAgo / agoTxt z backup.js s pevným „teď“ (19. 12. 8:00 místního času)
  const lines = read('public/js/backup.js').match(/^ {2}const (daysAgo|agoTxt) = .*$/gm);
  assert.equal(lines.length, 2);
  const c = { Date: class extends Date { static now() { return new Date(2026, 11, 19, 8).getTime(); } } };
  vm.createContext(c);
  const ago = vm.runInContext(`${lines.join('\n')}; agoTxt`, c);
  assert.deepEqual([new Date(2026, 11, 19, 0, 30), new Date(2026, 11, 18, 21), new Date(2026, 11, 17, 22), new Date(2026, 10, 19, 9)].map((d) => ago(d.getTime())),
    ['dnes', 'včera', 'před 2 dny', 'před 30 dny']);
});
