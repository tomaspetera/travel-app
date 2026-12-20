// Pomáhat se zlepšováním: záznam průchodu návštěvou a podrobnější počty jen se souhlasem – server/lib/traces.js
// (čištění, strop, zápis do Upstash, odvolání), POST /api/trace a GET /api/traces, klient public/js/count.js přes
// node:vm (bez souhlasu nic neposílá ani neposlouchá) a souhrny pro stránku Statistiky (public/js/statistiky.js).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

process.env.ATLAS_MOCK = '1';
const { createServer, _traces } = await import('../server/index.js');
const { config } = await import('../server/config.js');
const { EVENTS } = await import('../server/lib/counts.js');
const { cleanTrace, makeTraces, memoryTraces, upstashTraces, TRACE_EVENTS, CAP, HOUR_CAP, TTL_SEC, MAX_STEPS, DEL_DAYS } = await import('../server/lib/traces.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
let server, base;
before(async () => {
  server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const T0 = Date.UTC(2027, 0, 12, 10, 0, 0);
const ID = 'ab12cd34';

/* ---------- server/lib/traces.js ---------- */
test('cleanTrace: jen id [a-z0-9]{8}, neklesající celé sekundy a názvy bez Plus, průzkumu a odpovědí', () => {
  assert.deepEqual(cleanTrace({ id: ID, s: [[0, 'view_dashboard'], [12, 'search_done'], [12, 'rage_flights']] }), { id: ID, steps: [[0, 'view_dashboard'], [12, 'search_done'], [12, 'rage_flights']] });
  assert.deepEqual(cleanTrace({ id: ID, del: 1 }), { id: ID, del: true });
  const bad = [
    null, 'x', {}, { id: 'AB12CD34', s: [[0, 'app_open']] }, { id: 'ab12cd3', s: [[0, 'app_open']] }, { id: ID, s: [] },
    { id: ID, s: [[0, 'price_199']] }, { id: ID, s: [[0, 'mq_empty_lost']] }, { id: ID, s: [[0, 'plus_offer_click']] },
    { id: ID, s: [[0, 'limit_shown']] }, { id: ID, s: [[0, 'sesit_click']] }, { id: ID, s: [[0, 'sesit_shown']] }, { id: ID, s: [[0, 'look_letsi']] }, { id: ID, s: [[0, 'search_empty']] },
    { id: ID, s: [[0, 'Praha → Řím']] }, { id: ID, s: [[0, 'app_open', 'navíc']] }, { id: ID, s: [[5, 'app_open'], [4, 'search_done']] },
    { id: ID, s: [[1.5, 'app_open']] }, { id: ID, s: [[-1, 'app_open']] }, { id: ID, s: [[86401, 'app_open']] },
    { id: ID, s: Array.from({ length: MAX_STEPS + 1 }, () => [0, 'app_open']) }, { id: ID, del: true },
  ];
  for (const b of bad) assert.equal(cleanTrace(b), null, JSON.stringify(b).slice(0, 80));
  // povolená podmnožina: view_*, hlavní akce a rage_*, nic z ochoty platit a odpovědí
  assert.ok(TRACE_EVENTS.includes('view_flights') && TRACE_EVENTS.includes('rage_world') && TRACE_EVENTS.includes('trip_saved'));
  assert.ok(TRACE_EVENTS.every((e) => EVENTS.includes(e) && !/^(price_|plus_|limit_|sesit_|mq_)/.test(e)));
  // hledání počítá server sám, krokem návštěvy ale zůstává; „kde to drhne“ prohlížeč neposílá vůbec
  for (const e of ['search_done', 'search_anywhere']) assert.ok(TRACE_EVENTS.includes(e), e);
  // app_open nová aplikace neposílá (pocitadla.test.js), záznam starší aplikace v mezipaměti ho ale má – nesmí propadnout
  assert.ok(cleanTrace({ id: ID, s: [[0, 'view_dashboard'], [1, 'app_open'], [4, 'view_flights']] }), 'záznam starší aplikace');
  for (const e of ['search_empty', 'js_error', 'shared_open']) assert.ok(!TRACE_EVENTS.includes(e), e);
});

/** Upstash ve falešné síti: zapamatuje si každý pipeline dotaz, HLEN vrátí hlen. */
function fakeUpstash(hlen = 0, hash = {}) {
  const calls = [];
  const req = async (url, o) => {
    calls.push({ url, cmds: o.body });
    return o.body.map(([c]) => ({ result: c === 'HLEN' ? hlen : c === 'HGETALL' ? Object.entries(hash).flat() : 1 }));
  };
  return { store: upstashTraces('https://eu1.upstash.example', 'tok', req), calls };
}

test('flush: HLEN + HSET + EXPIRE na 30 dní jednou za okno, nic víc; bez záznamů žádný dotaz', async () => {
  const { store, calls } = fakeUpstash(0);
  const t = makeTraces(store, { now: () => T0 });
  await t.flush();
  assert.equal(calls.length, 0);
  assert.ok(t.add(cleanTrace({ id: ID, s: [[0, 'view_flights']] })));
  assert.ok(t.add(cleanTrace({ id: ID, s: [[0, 'view_flights'], [40, 'search_done']] })), 'novější odeslání téže návštěvy přepíše');
  assert.ok(t.add(cleanTrace({ id: 'zz99zz99', s: [[0, 'view_trip']] })));
  await t.flush();
  assert.deepEqual(calls.map((c) => c.cmds), [
    [['HLEN', 'tr:2027-01-12']],
    [['HSET', 'tr:2027-01-12', ID, '[[0,"view_flights"],[40,"search_done"]]', 'zz99zz99', '[[0,"view_trip"]]'], ['EXPIRE', 'tr:2027-01-12', String(30 * 86400)]],
  ]);
  assert.equal(TTL_SEC, 2592000);
  assert.ok(calls.every((c) => c.url === 'https://eu1.upstash.example/pipeline'));
  await t.flush();
  assert.equal(calls.length, 2, 'nic nového = žádný zápis');
});

test('strop návštěv za den přes HLEN (přežije restart); další kroky už zapsané návštěvy se do stropu nepočítají', async () => {
  const { store, calls } = fakeUpstash(CAP - 1);
  const t = makeTraces(store, { now: () => T0 });
  t.add(cleanTrace({ id: 'aaaaaaaa', s: [[0, 'app_open']] }));
  t.add(cleanTrace({ id: 'bbbbbbbb', s: [[0, 'app_open']] }));
  await t.flush();
  const hset = calls.find((c) => c.cmds[0][0] === 'HSET').cmds[0];
  assert.deepEqual(hset.slice(2).filter((_, i) => i % 2 === 0), ['aaaaaaaa'], 'jen jedna nová se vejde');
  calls.length = 0;
  t.add(cleanTrace({ id: 'aaaaaaaa', s: [[0, 'app_open'], [9, 'search_done']] }));
  t.add(cleanTrace({ id: 'cccccccc', s: [[0, 'app_open']] }));
  const full = fakeUpstash(CAP);
  Object.assign(store, { hlen: full.store.hlen }); // den je plný
  await t.flush();
  const h2 = calls.find((c) => c.cmds[0][0] === 'HSET').cmds[0];
  assert.deepEqual(h2.slice(2).filter((_, i) => i % 2 === 0), ['aaaaaaaa']);
  // v paměti mezi zápisy nejvýš CAP návštěv
  const m = makeTraces(memoryTraces(), { now: () => T0, cap: 2 });
  assert.deepEqual(['aaaaaaaa', 'bbbbbbbb', 'cccccccc'].map((id) => m.add(cleanTrace({ id, s: [[0, 'app_open']] }))), [true, true, false]);
});

test('nových návštěv nejvýš HOUR_CAP za hodinu (strop dne nezaplní jeden útok); další kroky známé návštěvy projdou', async () => {
  let now = T0;
  const t = makeTraces(memoryTraces(), { now: () => now });
  const id = (i) => `h${String(i).padStart(7, '0')}`;
  const ok = Array.from({ length: HOUR_CAP + 5 }, (_, i) => t.add(cleanTrace({ id: id(i), s: [[0, 'app_open']] })));
  assert.equal(ok.filter(Boolean).length, HOUR_CAP);
  assert.ok(t.add(cleanTrace({ id: id(0), s: [[0, 'app_open'], [5, 'view_flights']] })), 'známá návštěva dál');
  await t.flush();
  assert.ok(t.has(id(0)) && !t.has(id(HOUR_CAP)));
  assert.ok(t.add(cleanTrace({ id: id(1), s: [[0, 'app_open'], [9, 'search_done']] })), 'po zápisu taky');
  now += 3601e3;
  assert.ok(t.add(cleanTrace({ id: id(99), s: [[0, 'app_open']] })), 'za hodinu zase');
});

test('návštěva přes půlnoc UTC zůstane v hashi dne, kdy začala – ne podruhé (useknutá) i v dalším dni', async () => {
  // zapsaná návštěva po půlnoci posílá další kroky; dřív šly do hashe nového dne a v Cestách návštěv byla dvakrát
  // (useknutá v prvním dni s falešným odchodem) – i když mezitím zapsal jiné návštěvy nového dne
  let now = Date.UTC(2027, 0, 12, 23, 50);
  const store = memoryTraces();
  const t = makeTraces(store, { now: () => now });
  t.add(cleanTrace({ id: ID, s: [[0, 'app_open']] }));
  await t.flush();
  now += 20 * 60e3; // 00:10 dalšího dne
  t.add(cleanTrace({ id: 'zz99zz99', s: [[0, 'app_open']] }));
  await t.flush();
  t.add(cleanTrace({ id: ID, s: [[0, 'app_open'], [1200, 'view_flights']] }));
  await t.flush();
  const [today, yday] = await store.read(['tr:2027-01-13', 'tr:2027-01-12']);
  assert.deepEqual([...today.keys()], ['zz99zz99']);
  assert.deepEqual(JSON.parse(yday.get(ID)), [[0, 'app_open'], [1200, 'view_flights']]);
  assert.equal((await t.traces(7)).visits.length, 2);
});

test('odvolání {id, del:1}: pryč z paměti, HDEL dnes i včera až při flush jedním dotazem; nepovedený zápis se zahodí', async () => {
  const { store, calls } = fakeUpstash(0);
  let now = T0 + 3600e3;
  const t = makeTraces(store, { now: () => now });
  t.add(cleanTrace({ id: ID, s: [[0, 'app_open']] }));
  assert.ok(t.add(cleanTrace({ id: ID, del: 1 })));
  // zkoušení náhodných ID s del:1 nesmí stát ani jeden příkaz Upstash za požadavek
  for (let i = 0; i < 500; i++) t.add(cleanTrace({ id: `x${String(i).padStart(7, '0')}`, del: 1 }));
  await new Promise((r) => setImmediate(r));
  assert.equal(calls.length, 0, 'odvolání hned nic do Upstash nepošle');
  now += 2 * 86400e3; // flush až po půlnoci: dny podle času odvolání
  await t.flush();
  assert.equal(calls.length, 1, 'jeden pipeline, odvolaná návštěva se už nezapíše');
  const [today, yday] = calls[0].cmds;
  assert.deepEqual([today.slice(0, 3), yday.slice(0, 3)], [['HDEL', 'tr:2027-01-12', ID], ['HDEL', 'tr:2027-01-11', ID]]);
  assert.equal(today.length - 2, CAP, 'neznámých ID jen do stropu (paměť)');
  await t.flush();
  assert.equal(calls.length, 1, 'po smazání nic dalšího');
  const broken = makeTraces({ kind: 'x', hlen: async () => { throw new Error('výpadek'); }, write: async () => assert.fail('nezapisovat'), read: async () => [], del: async () => {} }, { now: () => T0 });
  broken.add(cleanTrace({ id: ID, s: [[0, 'app_open']] }));
  await assert.doesNotReject(broken.flush());
});

test('odvolání po dvou půlnocích (aplikace otevřená přes noc a den): smaže návštěvu i v hashi dne, kdy začala', async () => {
  assert.deepEqual(cleanTrace({ id: ID, del: 1, a: 90 }), { id: ID, del: true, age: 90 });
  for (const a of [-1, 1.5, '90', null, 1e13, 40 * 86400]) assert.deepEqual(cleanTrace({ id: ID, del: 1, a }), { id: ID, del: true }, String(a));
  // začátek 12. 1. ve 23:30, poslední kroky 13. 1. ve 23:20 (zápis do hashe 12. 1.), odvolání 14. 1. v 0:30
  const start = Date.UTC(2027, 0, 12, 23, 30);
  const visit = async () => {
    let now = start;
    const store = memoryTraces();
    const t = makeTraces(store, { now: () => now });
    t.add(cleanTrace({ id: ID, s: [[0, 'view_dashboard']] }));
    t.add(cleanTrace({ id: 'zz99zz99', s: [[0, 'view_dashboard']] }));
    await t.flush();
    now = Date.UTC(2027, 0, 13, 23, 20);
    t.add(cleanTrace({ id: ID, s: [[0, 'view_dashboard'], [85800, 'view_flights']] }));
    await t.flush();
    now = Date.UTC(2027, 0, 14, 0, 30);
    return { store, t, now };
  };
  const left = async (store) => [...(await store.read(['tr:2027-01-12']))[0].keys()];
  // stejný server, starší aplikace bez a: den, kdy návštěva začala, si server pamatuje
  const a = await visit();
  a.t.add(cleanTrace({ id: ID, del: 1 }));
  await a.t.flush();
  assert.deepEqual(await left(a.store), ['zz99zz99'], 'záznam z prvního dne smazaný');
  // po restartu (nové makeTraces, o návštěvě neví): dnes, včera a podle začátku návštěvy od prohlížeče, jedno HDEL na den
  const b = await visit();
  const calls = [];
  const t2 = makeTraces({ ...b.store, del: async (g) => { calls.push(g); return b.store.del(g); } }, { now: () => b.now });
  t2.add(cleanTrace({ id: ID, del: 1, a: Math.round((b.now - start) / 1000) }));
  await t2.flush();
  assert.deepEqual(calls, [[['tr:2027-01-14', [ID]], ['tr:2027-01-13', [ID]], ['tr:2027-01-12', [ID]]]]);
  assert.deepEqual(await left(b.store), ['zz99zz99']);
  // návštěva starší než doba života záznamů: jen dnes a včera (jako bez a), žádný den navíc
  const { store: up, calls: ups } = fakeUpstash(0);
  const u = makeTraces(up, { now: () => b.now });
  u.add(cleanTrace({ id: 'y0000000', del: 1, a: 60 * 86400 }));
  await u.flush();
  assert.deepEqual(ups.map((c) => c.cmds), [[['HDEL', 'tr:2027-01-14', 'y0000000'], ['HDEL', 'tr:2027-01-13', 'y0000000']]]);
  // vymyšlené začátky neznámých ID: nejvýš DEL_DAYS dní (HDEL) na flush
  for (let i = 0; i < 40; i++) u.add(cleanTrace({ id: `x${String(i).padStart(7, '0')}`, del: 1, a: i * 86400 }));
  await u.flush();
  assert.equal(ups.length, 2);
  assert.equal(ups[1].cmds.length, DEL_DAYS);
  // bez odvolání žádný příkaz navíc
  await u.flush();
  assert.equal(ups.length, 2);
});

test('odvolání: pár vymyšlených odvolání nezablokuje skutečné – dnes a včera se maže vždy, strop jen pro dny navíc', async () => {
  // návštěva začala a zapsala se včera v 9:00; po restartu o ní server neví a vymyšlená odvolání s dávnými začátky
  // vyčerpají dny navíc. Odvolání nové aplikace (a) i starší (bez a) ji přesto smaže.
  for (const a of [25 * 3600, undefined]) {
    const store = memoryTraces();
    const w = makeTraces(store, { now: () => Date.UTC(2027, 0, 19, 9) });
    w.add(cleanTrace({ id: ID, s: [[0, 'view_dashboard']] }));
    await w.flush();
    const t = makeTraces(store, { now: () => Date.UTC(2027, 0, 20, 10) });
    for (const d of [25, 22, 19, 16]) t.add(cleanTrace({ id: `x${d}00000`, del: 1, a: d * 86400 }));
    t.add(cleanTrace({ id: ID, del: 1, a }));
    assert.deepEqual((await t.traces(7)).visits, [], `ve Statistikách hned pryč (a = ${a})`);
    await t.flush();
    assert.deepEqual([...(await store.read(['tr:2027-01-19']))[0].keys()], [], `smazaná (a = ${a})`);
  }
});

test('traces(): jen kroky bez ID a dne, období 7–30 dní, 30 dní jedním dotazem a mezipaměť', async () => {
  const { store, calls } = fakeUpstash(0, { [ID]: '[[0,"app_open"],[5,"view_flights"]]', zz99zz99: 'poškozené' });
  let now = T0;
  const t = makeTraces(store, { now: () => now });
  const r = await t.traces(7);
  assert.equal(r.days, 7);
  assert.deepEqual(plain(r.visits), Array(7).fill([[0, 'app_open'], [5, 'view_flights']]));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].cmds.length, 30, 'HGETALL 30 dní v jednom pipeline');
  assert.equal((await t.traces(90)).days, 30);
  assert.equal((await t.traces('x')).days, 30);
  assert.equal(calls.length, 1, 'do 10 minut z mezipaměti');
  now += 11 * 60e3;
  await t.traces(7);
  assert.equal(calls.length, 2);
});

test('traces(): čtení, které předběhl flush() s odvoláním, se do mezipaměti neuloží', async () => {
  // dřív se uložilo i čtení, během kterého flush() návštěvu smazal – odvolaná byla v Cestách návštěv ještě 10 minut
  const mem = memoryTraces();
  let gate = null;
  const store = { ...mem, read: async (keys) => { const r = await mem.read(keys); if (gate) await gate; return r; } };
  const t = makeTraces(store, { now: () => T0 });
  t.add(cleanTrace({ id: ID, s: [[0, 'view_flights']] }));
  await t.flush();
  let open;
  gate = new Promise((r) => { open = r; });
  const slow = t.traces(7);
  await new Promise((r) => setImmediate(r));
  t.add(cleanTrace({ id: ID, del: 1 }));
  await t.flush();
  open();
  gate = null;
  assert.equal((await slow).visits.length, 1, 'čtení z doby před smazáním');
  assert.equal((await t.traces(7)).visits.length, 0, 'další čtení už bez odvolané návštěvy');
});

test('traces(): čtení, které předběhl zápis nové dávky, se do mezipaměti neuloží – nová návštěva nechybí 10 minut', async () => {
  const mem = memoryTraces();
  let gate = null;
  const store = { ...mem, read: async (keys) => { const r = await mem.read(keys); if (gate) await gate; return r; } };
  const t = makeTraces(store, { now: () => T0 });
  t.add(cleanTrace({ id: ID, s: [[0, 'view_flights']] }));
  await t.flush();
  let open;
  gate = new Promise((r) => { open = r; });
  const slow = t.traces(7);
  await new Promise((r) => setImmediate(r));
  t.add(cleanTrace({ id: 'ef56ab78', s: [[0, 'app_open']] }));
  await t.flush();
  open();
  gate = null;
  assert.equal((await slow).visits.length, 1, 'čtení z doby před zápisem');
  assert.equal((await t.traces(7)).visits.length, 2, 'další čtení už s novou návštěvou');
});

test('traces(): odvolaná návštěva zmizí hned, ne až po flush(), a mezipaměť se zahodí i po chybě mazání', async () => {
  const mem = memoryTraces();
  const t = makeTraces(mem, { now: () => T0 });
  t.add(cleanTrace({ id: ID, s: [[0, 'view_flights']] }));
  await t.flush();
  assert.equal((await t.traces(7)).visits.length, 1);
  t.add(cleanTrace({ id: ID, del: 1 }));
  assert.equal((await t.traces(7)).visits.length, 0, 'čeká na smazání, ale už se neukazuje');
  // Upstash HDEL provede, odpověď se ztratí (výjimka): mezipaměť nesmí dál držet smazanou návštěvu
  const mem2 = memoryTraces();
  const t2 = makeTraces({ ...mem2, del: async (g) => { await mem2.del(g); throw new Error('timeout'); } }, { now: () => T0 });
  t2.add(cleanTrace({ id: ID, s: [[0, 'view_flights']] }));
  await t2.flush();
  assert.equal((await t2.traces(7)).visits.length, 1);
  t2.add(cleanTrace({ id: ID, del: 1 }));
  await t2.flush();
  assert.equal((await t2.traces(7)).visits.length, 0);
});

test('POST /api/trace: 204 vždy (i zahozený záznam), jen POST, tělo nad 4 KB 413, 30 za 10 minut z adresy', async () => {
  const post = (body, ip = '203.0.113.50') => fetch(`${base}/api/trace`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip }, body });
  assert.equal((await post(JSON.stringify({ id: ID, s: [[0, 'app_open']] }))).status, 204);
  assert.equal((await post('nesmysl')).status, 204);
  assert.equal((await post(JSON.stringify({ id: ID, s: [[0, 'price_799']] }))).status, 204);
  assert.equal((await fetch(`${base}/api/trace`)).status, 405);
  assert.equal((await post('x'.repeat(5000), '203.0.113.51')).status, 413);
  for (let i = 0; i < 26; i++) await post('{}', '203.0.113.52');
  for (let i = 0; i < 4; i++) assert.equal((await post('{}', '203.0.113.52')).status, 204);
  assert.equal((await post('{}', '203.0.113.52')).status, 429, '31. za 10 minut');
});

test('POST /api/trace: nových návštěv z jedné adresy nejvýš 3 za hodinu, nad limitem tiše 204; známá návštěva a odvolání dál', async () => {
  const post = (b, ip) => fetch(`${base}/api/trace`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(b) });
  const id = (i) => `ip${String(i).padStart(6, '0')}`;
  for (let i = 0; i < 6; i++) assert.equal((await post({ id: id(i), s: [[0, 'app_open']] }, '203.0.113.60')).status, 204);
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => _traces.has(id(i))), [true, true, true, false, false, false]);
  assert.equal((await post({ id: id(0), s: [[0, 'app_open'], [4, 'view_flights']] }, '203.0.113.60')).status, 204);
  assert.ok(_traces.has(id(0)), 'další kroky známé návštěvy projdou');
  assert.equal((await post({ id: id(0), del: 1 }, '203.0.113.60')).status, 204);
  assert.ok(!_traces.has(id(0)), 'odvolání projde i nad limitem');
  await post({ id: 'jina0001', s: [[0, 'app_open']] }, '203.0.113.61');
  assert.ok(_traces.has('jina0001'), 'jiná adresa má vlastní limit');
});

test('GET /api/traces: bez STATS_KEY 404, bez klíče a se špatným 401, se správným 200 + no-store', async () => {
  assert.equal((await fetch(`${base}/api/traces`)).status, 404, 'pseudonymní údaje nikdy veřejně');
  config.statsKey = 'klic-ke-statistikam-0123456789';
  try {
    const get = (auth) => fetch(`${base}/api/traces?days=7`, { headers: { 'x-forwarded-for': '198.51.100.70', ...(auth ? { authorization: auth } : {}) } });
    assert.equal((await get()).status, 401);
    assert.equal((await get('Bearer spatny')).status, 401);
    const ok = await get('Bearer klic-ke-statistikam-0123456789');
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('cache-control'), 'no-store');
    const j = await ok.json();
    assert.equal(j.days, 7);
    assert.ok(Array.isArray(j.visits));
  } finally {
    config.statsKey = '';
  }
  const idx = read('server/index.js');
  assert.match(idx, /Promise\.all\(\[counter\.flush\(\), traces\.flush\(\)\]\)/, 'záznamy se zapíšou i při SIGTERM');
});

/* ---------- public/js/count.js ve falešném prohlížeči ---------- */
const COUNT_SRC = read('public/js/count.js');
function browser({ help = null } = {}) {
  const log = { beacons: [], listen: [], stored: {} };
  let now = T0;
  const ls = { getItem: (k) => (k in log.stored ? log.stored[k] : null), setItem: (k, v) => { log.stored[k] = String(v); } };
  if (help !== null) log.stored.atlas_help = help;
  const on = (who) => ({
    addEventListener: (type, f) => log.listen.push([who, type, f]),
    removeEventListener: (type, f) => { log.listen = log.listen.filter((x) => !(x[0] === who && x[1] === type && x[2] === f)); },
  });
  const doc = { baseURI: 'https://letsi.example/', visibilityState: 'visible', ...on('document') };
  const ctx = {
    URL, JSON, String, Math, Array, Uint8Array, Set, Object, Number,
    Date: { now: () => now },
    crypto: { getRandomValues: (a) => { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); return a; } },
    localStorage: ls, document: doc,
    navigator: { onLine: true, sendBeacon: (url, body) => { log.beacons.push({ url: url.replace('https://letsi.example/', ''), body: JSON.parse(body) }); return true; } },
  };
  ctx.window = Object.assign(ctx, on('window'));
  vm.createContext(ctx);
  vm.runInContext(COUNT_SRC, ctx, { filename: 'count.js' });
  const fire = (type) => log.listen.filter((x) => x[1] === type).forEach((x) => x[2]({ target: null }));
  const hide = () => { doc.visibilityState = 'hidden'; fire('visibilitychange'); doc.visibilityState = 'visible'; };
  const traces = () => log.beacons.filter((b) => b.url === 'api/trace').map((b) => b.body);
  const counts = () => log.beacons.filter((b) => b.url === 'api/count').map((b) => b.body.e);
  // změna atlas_help v jiné kartě: úložiště se změní a přijde událost storage (key null = vyčištěné úložiště)
  const other = (v, key = 'atlas_help') => {
    if (v === null) delete log.stored.atlas_help; else log.stored.atlas_help = v;
    const newValue = key === 'atlas_help' ? v : key === null ? null : 'x';
    log.listen.filter((x) => x[1] === 'storage').forEach((x) => x[2]({ key, newValue }));
  };
  return { C: ctx.Count, log, hide, traces, counts, other, tick: (ms) => { now += ms; }, now: () => now };
}

test('count.js bez souhlasu: deep nic nepošle, žádný posluchač, nic v úložišti, rage se nepočítá', () => {
  for (const help of [null, '0']) {
    const b = browser({ help });
    assert.equal(b.C.helping(), false);
    assert.equal(b.C.deep('search_done'), false);
    assert.equal(b.C.deep('search_done', 'h1'), false);
    b.C.view('flights');
    b.C.hit('search_done');
    b.C.hit('buy_click');
    b.C.hit('mq_trip_good');
    b.hide();
    assert.deepEqual(b.counts(), ['mq_trip_good'], 'bez souhlasu jen odpověď, kterou člověk sám odklepl');
    assert.deepEqual(b.traces(), [], 'žádný záznam návštěvy');
    assert.deepEqual(b.log.listen, [], 'žádný globální posluchač klepnutí ani odchodu');
    assert.deepEqual(Object.keys(b.log.stored), help === null ? [] : ['atlas_help']);
  }
});

test('count.js souhlas: atlas_help až po klepnutí, deep pošle počet a přidá krok, once, záznam při odchodu', () => {
  const b = browser();
  b.C.view('dashboard');
  assert.deepEqual(b.log.stored, {}, 'před volbou nic');
  b.C.consent(true);
  assert.deepEqual(b.log.stored, { atlas_help: '1' });
  assert.deepEqual(b.log.listen.map((x) => `${x[0]}:${x[1]}`).sort(), ['document:pointerup', 'document:visibilitychange', 'window:pagehide', 'window:storage']);
  b.tick(4000);
  assert.equal(b.C.deep('dash_search'), true);
  b.tick(3000);
  assert.equal(b.C.deep('flt_sort', 's1'), true);
  assert.equal(b.C.deep('flt_sort', 's1'), false, 'stejná dvojice podruhé ne');
  assert.equal(b.C.deep('flt_sort', 's2'), true);
  b.C.hit('plus_offer_click'); // nabídka Plus se počítá jako dřív, ale do záznamu nesmí
  b.C.hit('mq_trip_good');
  b.C.hit('sesit_click'); // 📒 Sešit je taky nabídka Plus
  b.C.view('flights');
  // sekce otevřená před souhlasem se zpětně nepočítá (jen jako první krok záznamu)
  assert.deepEqual(b.counts(), ['dash_search', 'flt_sort', 'flt_sort', 'plus_offer_click', 'mq_trip_good', 'sesit_click', 'view_flights']);
  assert.deepEqual(b.traces(), [], 'odesílá se až při odchodu');
  b.hide();
  const [t] = b.traces();
  assert.match(t.id, /^[a-z0-9]{8}$/);
  assert.deepEqual(t.s, [[0, 'view_dashboard'], [4, 'dash_search'], [7, 'flt_sort'], [7, 'flt_sort'], [7, 'view_flights']], 'záznam od souhlasu, sekundy od začátku');
  assert.deepEqual(Object.keys(t).sort(), ['id', 's'], 'nic jiného než ID a kroky');
  b.hide();
  assert.equal(b.traces().length, 1, 'bez nových kroků se znovu neposílá');
  b.C.hit('search_done');
  b.hide();
  assert.equal(b.traces()[1].id, t.id);
  assert.equal(b.traces()[1].s.length, 6);
  assert.deepEqual(b.traces()[1].s.at(-1).slice(1), ['search_done'], 'hledání je krokem záznamu…');
  assert.ok(!b.counts().includes('search_done'), '…ale počet dělá server');
  // ID ani kroky nikde v úložišti
  assert.deepEqual(b.log.stored, { atlas_help: '1' });
});

test('count.js: po 30 minutách nečinnosti nová návštěva s novým ID; uložený souhlas platí od načtení', () => {
  const b = browser({ help: '1' });
  assert.equal(b.C.helping(), true);
  assert.equal(b.log.listen.length, 4, 'posluchače hned');
  b.C.view('flights');
  b.tick(31 * 60e3);
  b.C.view('trip');
  b.hide();
  const [a, c] = b.traces();
  assert.notEqual(a.id, c.id);
  assert.deepEqual([a.s, c.s], [[[0, 'view_flights']], [[0, 'view_trip']]]);
});

test('count.js odvolání: smaže záznam téhle návštěvy (del), přestane poslouchat i posílat', () => {
  const b = browser();
  b.C.consent(true);
  b.C.deep('dash_search');
  b.hide();
  const id = b.traces()[0].id;
  b.tick(5000);
  b.C.consent(false);
  assert.deepEqual(b.traces()[1], { id, del: 1, a: 5 }, 'se sekundami od začátku návštěvy');
  assert.deepEqual(b.log.stored, { atlas_help: '0' });
  assert.deepEqual(b.log.listen, []);
  assert.equal(b.C.deep('dash_search'), false);
  b.C.hit('search_done');
  b.hide();
  assert.equal(b.traces().length, 2, 'po vypnutí žádný další záznam');
  // znovu zapnuté = nová návštěva, nic se nenavazuje
  b.C.consent(true);
  b.C.hit('search_done');
  b.hide();
  assert.notEqual(b.traces()[2].id, id);
});

test('count.js odvolání: smaže i dřívější návštěvu téže stránky (nová vznikla po nočním nečinnosti)', () => {
  const b = browser({ help: '1' });
  b.C.view('flights');
  b.hide();
  b.tick(8 * 3600e3); // přes půlnoc
  b.C.view('trip');
  b.hide();
  const [first, second] = b.traces();
  assert.notEqual(first.id, second.id);
  b.tick(60e3);
  b.C.consent(false);
  assert.deepEqual(b.traces().slice(2), [{ id: first.id, del: 1, a: 8 * 3600 + 60 }, { id: second.id, del: 1, a: 60 }]);
  // znovu zapnuté a vypnuté: staré návštěvy už se znovu nemažou
  b.C.consent(true);
  b.C.consent(false);
  assert.equal(b.traces().filter((t) => t.id === first.id).length, 2);
});

test('count.js odvolání v jiné kartě: i tahle karta přestane posílat a smaže záznam návštěvy', () => {
  const b = browser({ help: '1' });
  b.C.view('flights');
  b.other('1', 'atlas_theme'); // jiný klíč nic nemění
  assert.equal(b.C.helping(), true);
  b.other('0');
  assert.equal(b.C.helping(), false);
  const [t] = b.traces();
  assert.deepEqual(Object.keys(t).sort(), ['a', 'del', 'id'], 'záznam téhle návštěvy pryč');
  assert.deepEqual(b.log.listen, [], 'nic se už neposlouchá');
  b.C.hit('buy_click');
  b.C.view('trip');
  b.hide();
  assert.deepEqual(b.counts(), ['view_flights'], 'po odvolání žádný počet');
  assert.equal(b.traces().length, 1, 'ani záznam');
  assert.deepEqual(b.log.stored, { atlas_help: '0' }, 'volbu jiné karty nepřepisuje');
  // vyčištěné úložiště = bez souhlasu
  const c = browser({ help: '1' });
  c.other(null, null);
  assert.equal(c.C.helping(), false);
  // zapnutí v jiné kartě se tu neprojeví – bez souhlasu se neposlouchá ani storage
  const d = browser();
  d.other('1');
  assert.equal(d.C.helping(), false);
});

test('count.js rage: 3 klepnutí do 1 s na tentýž prvek = rage_<sekce> jednou za shluk, nejvýš 5×; pole a stepper ne', () => {
  const b = browser();
  b.C.view('flights');
  b.C.consent(true);
  const el = (skip = false) => ({ closest: (sel) => (skip && sel.includes('input') ? {} : null) });
  const btn = el();
  const tap = (x, ms = 200) => { b.tick(ms); return b.C.rageTap(x, b.now()); };
  assert.deepEqual([tap(btn), tap(btn), tap(btn), tap(btn)], [null, null, 'rage_flights', null], 'čtvrté ve stejném shluku už ne');
  b.tick(1500);
  assert.deepEqual([tap(btn), tap(btn), tap(btn)], [null, null, 'rage_flights'], 'po pauze nový shluk');
  assert.deepEqual([tap(btn), tap(el()), tap(btn), tap(btn)], [null, null, null, null], 'jiný prvek shluk přeruší');
  b.tick(1500);
  assert.deepEqual([tap(btn, 600), tap(btn, 600), tap(btn, 600)], [null, null, null], 'pomalé klepání není');
  const input = el(true);
  assert.deepEqual([tap(input), tap(input), tap(input)], [null, null, null]);
  for (let i = 0; i < 5; i++) { b.tick(2000); tap(btn); tap(btn); tap(btn); }
  b.tick(2000);
  assert.deepEqual([tap(btn), tap(btn), tap(btn)], [null, null, null], 'nejvýš 5× za načtení');
  // posluchač pošle počet a krok jen se sekcí – nic o prvku
  const b2 = browser({ help: '1' });
  b2.C.view('explore');
  const up = b2.log.listen.find((x) => x[1] === 'pointerup')[2];
  const x = el();
  for (let i = 0; i < 3; i++) { b2.tick(100); up({ target: x }); }
  assert.deepEqual(b2.counts(), ['view_explore', 'rage_explore']);
  for (const e of ['rage_dashboard', 'rage_flights', 'rage_trip', 'rage_explore', 'rage_world']) assert.ok(EVENTS.includes(e) && COUNT_SRC.includes(`'${e}'`), e);
});

test('aplikace: karta souhlasu až od další návštěvy, obě tlačítka stejná, přepínač v Další a v O aplikaci', () => {
  const app = read('public/js/app.js');
  const card = app.match(/function helpCard\(el\) \{[\s\S]*?\n\}/)[0];
  assert.match(card, /localStorage\.getItem\('atlas_help'\) != null/);
  assert.match(card, /if \(chosen \|\| wnFirst \|\| !window\.Count \|\| !Count\.consent\) return;/, 'ne při první návštěvě (uvítání)');
  assert.match(card, /<button type="button" class="btn" data-help="1">Zapnout<\/button><button type="button" class="btn" data-help="0">Ne, díky<\/button>/);
  assert.match(card, /nikdy, co píšeš, kam jedeš, ceny ani jméno či IP adresu\. Smaže se do 31 dnů a platí, dokud to nevypneš v Další nebo v O aplikaci a soukromí; zapnutím potvrzuješ, že ti je aspoň 15 let\./);
  // věk i u přepínače v Další (HELP_TXT) a v O aplikaci (§ 7 zák. 110/2019 Sb., zásady 3.7)
  assert.match(app, /const HELP_TXT = '[^']*Zapnutím potvrzuješ, že ti je aspoň 15 let\.';/);
  assert.match(read('public/js/about.js'), /vypnutím smažu i záznam právě probíhající návštěvy\. Zapnutím potvrzuješ, že ti je aspoň 15 let\.<\/p>/);
  assert.doesNotMatch(card, /setItem/, 'volbu zapisuje jen Count.consent po klepnutí');
  assert.match(app, /if \(el\.hidden\) return helpCard\(el\);/);
  assert.match(app, /helpSwitch\(\$\('#moreHelp'\)\);/);
  assert.match(app, /toast\(on \? 'Zapnuto\. Díky, že pomáháš!' : 'Vypnuto\. Záznam téhle návštěvy je smazaný\.'\)/);
  assert.match(read('public/js/about.js'), /helpSwitch\(document\.querySelector\('#abHelp'\)\)/);
  // ostatní volají vždy s pojistkou (starší count.js v otevřené záložce deep nemá)
  for (const f of ['app.js', 'flights.js', 'trip.js', 'places.js']) {
    const src = read(`public/js/${f}`);
    // pojistka smí být na stejném řádku nebo nejvýš o 6 řádků výš (i podmínka bloku) (const ev = window.Count && Count.deep ? … : null;
    // if (ev) Count.deep(ev)) – jinak by se volání bez ní ztratilo mezi ostatními
    const unguarded = [...src.matchAll(/Count\.deep\(/g)].filter((m) => {
      const before = src.slice(0, m.index).split('\n').slice(-7).join('\n');
      return !/window\.Count\s*&&\s*Count\.deep\b/.test(before);
    }).map((m) => src.slice(Math.max(0, m.index - 60), m.index + 12));
    assert.deepEqual(unguarded, [], f);
    // název mimo povolený seznam by server zahodil i s celým záznamem návštěvy (cleanTrace), ne jen ten krok –
    // i u volání přes místní pomocníka deep('…') (flights.js, trip.js, places.js)
    const out = [...src.matchAll(/(?:Count\.|\b)deep\('([^']+)'/g)].map((m) => m[1]).filter((e) => !TRACE_EVENTS.includes(e));
    assert.deepEqual(out, [], `${f}: Count.deep s názvem mimo EVENTS nebo vyjmutým ze záznamu`);
  }
});

/* ---------- Statistiky: Cesty návštěv (čisté funkce) ---------- */
test('statistiky: kde návštěvy končí, co dělali před odchodem, začátky, co následovalo po rage, medián délky', () => {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(read('public/js/statistiky.js'), ctx);
  const S = ctx.window.Stats;
  const v = [
    [[0, 'view_dashboard'], [5, 'view_flights'], [6, 'view_flights'], [40, 'search_done'], [50, 'rage_flights']],
    [[0, 'view_dashboard'], [5, 'view_flights'], [30, 'search_done'], [100, 'buy_click']],
    [[0, 'view_trip'], [20, 'rage_trip'], [25, 'view_dashboard']],
  ];
  assert.deepEqual(plain(S.names(v[0])), ['view_dashboard', 'view_flights', 'search_done', 'rage_flights'], 'opakování hned po sobě = jeden krok');
  assert.deepEqual(plain(S.exits(v)), [['buy_click', 1, 33], ['rage_flights', 1, 33], ['view_dashboard', 1, 33]]);
  assert.deepEqual(plain(S.lastSteps(v, 2))[0], ['rage_trip → view_dashboard', 1, 33]);
  assert.deepEqual(plain(S.topPaths(v, 2))[0], ['view_dashboard → view_flights', 2, 67]);
  assert.deepEqual(plain(S.after(v, (e) => e.startsWith('rage_'))), [['(odchod)', 1, 50], ['view_dashboard', 1, 50]]);
  assert.deepEqual(plain(S.visitStats(v)), { n: 3, median: 50 });
  assert.deepEqual(plain(S.visitStats([])), { n: 0, median: null });
  assert.deepEqual(plain(S.exits(null)), []);
  assert.equal(S.RAGE.length, 5);
  // jednotlivé návštěvy se na stránce neukazují – jen souhrny (zásady 3.7)
  assert.doesNotMatch(read('public/js/statistiky.js'), /náhodn\w* návštěv/i);
});
