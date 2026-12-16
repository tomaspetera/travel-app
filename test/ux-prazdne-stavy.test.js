// Prázdné a pomalé stavy v čistém režimu (ceny jen z mezipaměti Aviasales): prázdné hledání v Letech a prázdný radar
// neříkají „nic se nenašlo“, ale proč a kudy dál (ověřit na Aviasales – odkaz ze serveru, žádné ceny navíc –, vedle
// Kamkoliv, delší termín); dotaz na API, který přes 2,5 s visí (restart nebo přetížení serveru), ukáže „Čekám na
// server…“ s očima Letsi (po 20 s „Čekám déle než obvykle…“, po minutě Zkusit znovu).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { stubFetch, ymdPlus } from './helpers.js';

process.env.ATLAS_MOCK = '1';
const { emptyTpSearch, search } = await import('../server/lib/search.js');

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const fl = read('public/js/flights.js');
/** Úsek zdroje mezi dvěma značkami (včetně první). */
function cut(from, to) {
  const a = fl.indexOf(from), b = fl.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `úsek „${from}“ ve flights.js`);
  return fl.slice(a, b);
}
// zeN (předložka z/ze podle čtení čísla) je ve flights.js o kus výš, cleanEmpty ji potřebuje
const ZEN = cut('  const zeN = n =>', '  function originCard(res)');
const { cleanEmpty } = new Function(`${ZEN}${cut('  function cleanEmpty(res)', '  function emptyState(res)')}; return { cleanEmpty };`)();
const { radarEmptyTxt } = new Function(`${cut('  function radarEmptyTxt(', '  /** Prázdný radar:')}; return { radarEmptyTxt };`)();

function loadPwa() {
  const ctx = { window: {}, URL, console, setTimeout, clearTimeout, AbortController, AbortSignal };
  vm.createContext(ctx);
  vm.runInContext(read('public/js/pwa.js'), ctx, { filename: 'pwa.js' });
  return ctx.window.Pwa;
}

const TP = [{ id: 'travelpayouts', state: 'done', found: 0, error: null }];
const route = (extra = {}) => ({ providers: TP, origins: [{ iata: 'BRQ', city: 'Brno' }], destination: { kind: 'airports', label: 'Barcelona' }, filters: { hidden: {} }, warm: null,
  tpSearch: { url: 'https://www.aviasales.com/search/BRQ0512BCN10122?currency=eur', from: 'BRQ', to: 'BCN', out: '2026-12-05', back: '2026-12-10' }, ...extra });
const SIX = ['PRG', 'PED', 'KLV', 'DRS', 'JCL', 'BRQ'].map((iata) => ({ iata }));
// cíl zemí: odkaz ze serveru na hlavní letiště první cílové země (far = vzdálená země)
const country = (label, to, far) => route({ destination: { kind: 'countries', label }, tpSearch: { url: `https://www.aviasales.com/search/BRQ0512${to}10122?currency=eur`, from: 'BRQ', to, out: '2026-12-05', back: '2026-12-10', ...(far ? { far } : {}) } });

test('cleanEmpty: čistý režim a prázdná trasa → proč nic (aerolinky živě neprohledávám, 48 h na Aviasales), ověření na Aviasales, vedlejší Kamkoliv', () => {
  const c = cleanEmpty(route());
  assert.equal(c.title, 'Na tohle zatím nemám cenu');
  assert.equal(c.msg, 'Aerolinky živě neprohledávám – ukazuji ceny, které za posledních ~48 h našli jiní cestující na Aviasales. Z letiště Brno do cíle Barcelona na tenhle termín zatím žádnou nemám. Aviasales hledá živě.');
  assert.doesNotMatch(c.msg, /nenaš/, 'neobviňuje, neříká „nic není“');
  assert.equal(c.anywhere, 'BRQ');
  assert.deepEqual(c.link, route().tpSearch);
  // bez odkazu ze serveru (nebo s jiným než https) Aviasales neslibuje
  for (const tpSearch of [undefined, null, { url: 'javascript:alert(1)', from: 'BRQ', to: 'BCN' }]) {
    const n = cleanEmpty(route({ tpSearch }));
    assert.equal(n.link, null);
    assert.match(n.msg, /na tenhle termín zatím žádnou nemám\. Zkus jiný termín\.$/);
    assert.equal(n.anywhere, 'BRQ');
  }
  // víc letišť odletu: jen jejich počet – kódy ani v textu, ani v Kamkoliv (dřív celý výčet dvakrát); předložka podle
  // čtení čísla (ze šesti, z pěti)
  const many = cleanEmpty(route({ origins: SIX }));
  assert.match(many.msg, /\. Ze 6 letišť do cíle Barcelona na tenhle termín zatím žádnou nemám\./);
  assert.match(cleanEmpty(route({ origins: SIX.slice(1) })).msg, /\. Z 5 letišť do cíle Barcelona/);
  assert.doesNotMatch(many.msg, /PRG|BRQ/);
  assert.equal(many.anywhere, 'okolí');
});

test('cleanEmpty: cíl zemí – odkaz na hlavní letiště země; u vzdálené země bez Kamkoliv (tam nevede)', () => {
  const it = cleanEmpty(country('Itálie', 'FCO'));
  assert.match(it.msg, /\. Z letiště Brno do cíle Itálie na tenhle termín zatím žádnou nemám\. Aviasales hledá živě\.$/);
  assert.equal(it.link.to, 'FCO');
  assert.equal(it.anywhere, 'BRQ', 'blízká země: Kamkoliv jako vedlejší volba');
  const au = cleanEmpty(country('Austrálie', 'SYD', true));
  assert.match(au.msg, /do cíle Austrálie na tenhle termín zatím žádnou nemám\. Aviasales hledá živě\.$/);
  assert.equal(au.link.to, 'SYD');
  assert.equal(au.anywhere, '', 'vzdálená země: Kamkoliv ne');
});

test('cleanEmpty: Kamkoliv bez odkazu (Aviasales potřebuje cíl) – radí jiný měsíc nebo delší termín', () => {
  const c = cleanEmpty(route({ destination: { kind: 'anywhere', label: 'Kamkoliv' } }));
  assert.equal(c.link, null);
  assert.equal(c.anywhere, '', 'Kamkoliv už je');
  assert.match(c.msg, /\. Z letiště Brno na tenhle termín zatím žádnou nemám\. Zkus jiný měsíc nebo delší termín\.$/);
});

test('cleanEmpty: živý režim, chyba zdroje, skrývající filtr nebo „za teplem“ → null (původní hláška beze změny)', () => {
  assert.equal(cleanEmpty(route({ providers: [...TP, { id: 'ryanair', state: 'done' }] })), null, 'živé zdroje');
  assert.equal(cleanEmpty(route({ providers: [{ id: 'travelpayouts', error: 'Aviasales neodpověděl' }] })), null, 'výpadek – ne „nikdo nehledal“');
  assert.equal(cleanEmpty(route({ providers: [] })), null);
  assert.equal(cleanEmpty(route({ filters: { hidden: { maxPrice: 3 } } })), null);
  assert.equal(cleanEmpty(route({ filters: { hidden: { directOnly: 2 } } })), null);
  assert.equal(cleanEmpty(route({ warm: { minTemp: 25, dropped: 4 } })), null);
});

test('flights.js: prázdný výsledek v čistém režimu – hlavní tlačítko Ověřit na Aviasales (trasa a data drobně pod ním, rel a „partnerský odkaz“), Kamkoliv vedlejší a jen jednou', () => {
  const es = cut('  function emptyState(res)', '  function legHtml(');
  assert.match(es, /const cl = cleanEmpty\(res\), help = smartHelp\(res, true\);/, 'nápověda dřív – podle ní se Kamkoliv nezdvojí');
  assert.match(fl, /\$\$\('\[data-anyw\]', host\)\.forEach\(b => b\.onclick = \(\) => \{ fixHit\('anywhere'\); rerun\(\{ to: \[\] \}\); \}\);/);
  // vykreslení: emptyState s cleanEmpty a SearchHelp (data u tlačítka), okolí stubem
  const c = { window: {} };
  vm.runInNewContext(read('public/js/searchhelp.js'), c);
  const actReg = [];
  const emptyState = new Function('SearchHelp', 'esc', 'czk', 'plural', 'ikona', 'kiwiBanner', 'groundBanner', 'lowcostBanner', 'kiwiOnly', 'nearbyHtml', 'smartHelp', 'actReg', 'provName', 'safeUrl', 'buyRel', 'adTag',
    `${ZEN}${cut('  function cleanEmpty(res)', '  function legHtml(')}; return emptyState;`)(c.window.SearchHelp, String, (n) => `${n} Kč`, (n) => String(n), (n) => `[${n}]`, () => '', () => '', () => '', () => '', () => '',
    () => '', actReg, (id) => id, String, () => 'sponsored nofollow noopener', () => ' <span class="ad-tag">partnerský odkaz</span>');
  const html = emptyState({ ...route(), origins: SIX, query: {} });
  assert.match(html, /<h2>Na tohle zatím nemám cenu<\/h2>\s*<p class="muted">Aerolinky živě neprohledávám – /);
  // trasa a data i v názvu odkazu (seznam odkazů čtečky), viditelný řádek pod tlačítkem čtečka podruhé nečte
  assert.match(html, /<a class="btn sm primary" href="https:\/\/www\.aviasales\.com\/search\/BRQ0512BCN10122\?currency=eur" target="_blank" rel="sponsored nofollow noopener"><span>Ověřit na Aviasales ↗<span class="sr-only"> BRQ → BCN · 5\.–10\. 12\.<\/span><\/span> <span class="ad-tag">partnerský odkaz<\/span><\/a><small class="faint" aria-hidden="true">BRQ → BCN · 5\.–10\. 12\.<\/small>/);
  assert.match(html, /<button type="button" class="btn sm ghost" data-anyw="1">Kamkoliv z okolí<\/button>/, 'Kamkoliv až za ověřením, ne hlavní');
  assert.ok('Ověřit na Aviasales ↗'.length <= 22, 'tlačítko do ~22 znaků');
  assert.equal((html.match(/PRG/g) || []).length, 0, 'kódy letišť odletu se nevypisují');
  // jen tam: jeden den; přes měsíc: oba celé
  assert.match(emptyState({ ...route({ tpSearch: { ...route().tpSearch, back: null } }), query: {} }), /<small class="faint" aria-hidden="true">BRQ → BCN · 5\. 12\.<\/small>/);
  assert.match(emptyState({ ...route({ tpSearch: { ...route().tpSearch, out: '2026-12-28', back: '2027-01-03' } }), query: {} }), /· 28\. 12\.–3\. 1\.<\/small>/);
  // vzdálená země: jen ověření, Kamkoliv ne; nápověda už Kamkoliv nabízí → podruhé ne
  assert.doesNotMatch(emptyState({ ...country('Austrálie', 'SYD', true), query: {} }), /data-anyw/);
  actReg.push({ key: 'anywhere' });
  assert.doesNotMatch(emptyState({ ...route(), query: {} }), /data-anyw/);
});

test('Nejbližší dny: v prázdném výsledku bez cen okolních dnů pruh není (14× „?“ lákalo k marným hledáním), s cenou vedle ano; záhlaví a nápověda s ikonou Letsi', () => {
  const c = { window: {} };
  vm.runInNewContext(read('public/js/searchhelp.js'), c);
  const H = c.window.SearchHelp;
  const nearbyHtml = new Function('SearchHelp', 'esc', 'czk', 'plural', 'dayLabel', 'DOW', 'ikona', `${cut('  function nearbyHtml(res, hot)', '  function pickNearDay(')}; return nearbyHtml;`)(
    H, String, (n) => `${n} Kč`, (n, a) => `${n} ${a}`, (d) => d, ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'], (n) => `[${n}]`);
  const side = (around, days = []) => ({ around, from: H.addDays(around, -3), to: H.addDays(around, 3), days, lowcostOnDay: false, lowcostNear: [], lowcostNames: [] });
  const res = (nb, groups = []) => ({ nearby: nb, groups, query: { trip: 'return', exact: { out: '2027-01-16', back: '2027-01-23' } } });
  const none = { out: side('2027-01-16'), back: side('2027-01-23') };
  assert.equal(nearbyHtml(res(none), true), '', 'prázdný výsledek bez cen vedle: žádný pruh (jiné dny nabízí nápověda ± 1 / ± 3 dny)');
  assert.match(nearbyHtml(res(none, [{}]), true), /ceny okolních dnů zatím neznám · klikni na den a hledám znovu/, 'málo výsledků: rychlý výběr dne zůstává');
  assert.equal(nearbyHtml(res(none, [{}]), false), '', 'dost výsledků a nic vedle: bez pruhu jako dřív');
  const priced = { out: side('2027-01-16', [{ date: '2027-01-15', cost: 2990 }]), back: side('2027-01-23') };
  const h = nearbyHtml(res(priced), true);
  assert.match(h, /<b>\[kalendar\] Nejbližší dny<\/b>/, 'prázdný výsledek s cenou vedle: pruh s ikonou Letsi');
  assert.match(h, /<div class="nb-hint">\[info\] Levněji vedle: tam 15\. 1\. od /);
  assert.doesNotMatch(h, /📅|💡/, 'emoji v záhlaví a nápovědě ne (CLAUDE.md)');
});

test('radarEmptyTxt: čistý režim – proč nic a Kamkoliv na delší termín; jinak text dotazu', () => {
  const q = (mode, extra = {}) => ({ mode, empty: `původní ${mode}`, ...extra });
  assert.equal(radarEmptyTxt(q('all'), false, '27. 3.'), 'původní all', 'živý režim beze změny');
  assert.equal(radarEmptyTxt(q('holiday', { none: true }), true), 'původní holiday', 'žádný prodloužený víkend – mezipaměť za to nemůže');
  assert.equal(radarEmptyTxt(q('all'), true, '27. 3.'), 'Orientační ceny beru z toho, co jiní cestující za posledních 48 hodin hledali na Aviasales – na příštích 6 týdnů z okolí zatím nic. Zkus větší okruh nebo Kamkoliv až do 27. 3.');
  assert.match(radarEmptyTxt(q('weekend'), true, '27. 3.'), /na víkendy v příštích 6 týdnech z okolí zatím nic\. Zkus větší okruh nebo Kamkoliv až do 27\. 3\.$/);
  assert.match(radarEmptyTxt(q('holiday'), true, ''), /na nejbližší prodloužený víkend z okolí zatím nic\. Zkus větší okruh nebo Kdykoliv\.$/);
  assert.match(radarEmptyTxt(q('all'), true, ''), /Zkus větší okruh\.$/);
  // tlačítko Kamkoliv do … jen v čistém režimu, ne u svátků
  const re = cut('  function radarEmpty(q, icon)', '  /** Nastavení domova radaru');
  assert.match(re, /const dTo = clean && !q\.none && q\.mode !== 'holiday' \? SearchHelp\.addDays\(today\(\), 120\) : '';/);
  assert.match(re, /provOn\(health, 'travelpayouts'\) && !provOn\(health, 'ryanair'\) && !provOn\(health, 'wizzair'\) && !provOn\(health, 'kiwi'\)/);
});

test('emptyTpSearch: odkaz na hledání trasy na Aviasales jen v čistém režimu; přesná data, jinak první den termínu', () => {
  const q = { trip: 'return', dateFrom: '2026-12-05', dateTo: '2027-01-10', nightsMin: 5, nightsMax: 9, adults: 2, exact: null };
  const r = emptyTpSearch(q, ['travelpayouts'], 'BRQ', 'BCN');
  assert.deepEqual({ ...r, url: undefined }, { url: undefined, from: 'BRQ', to: 'BCN', out: '2026-12-05', back: '2026-12-10' }, 'data odkazu i pro text u tlačítka');
  assert.match(r.url, /^https:\/\/www\.aviasales\.com\/search\/BRQ0512BCN10122\?currency=eur/, 'odlet 5. 12., návrat po 5 nocích, 2 dospělí');
  assert.equal(emptyTpSearch(q, ['travelpayouts'], 'BRQ', 'SYD', true).far, true, 'vzdálená země');
  assert.equal(emptyTpSearch(q, ['travelpayouts'], 'BER', 'BER'), null, 'odlet je cíl (země odletu) – odkaz nedává smysl');
  assert.match(emptyTpSearch({ ...q, exact: { out: '2026-12-20', back: '2026-12-27', backFrom: '2026-12-25' } }, ['travelpayouts'], 'BRQ', 'BCN').url, /search\/BRQ2012BCN27122\?/, 'přesná data bez ± dnů');
  assert.match(emptyTpSearch({ ...q, trip: 'oneway' }, ['travelpayouts'], 'PRG', 'LIS').url, /search\/PRG0512LIS2\?/, 'jen tam');
  assert.equal(emptyTpSearch(q, ['travelpayouts', 'ryanair'], 'BRQ', 'BCN'), null, 'živý režim beze změny');
  assert.equal(emptyTpSearch(q, [], 'BRQ', 'BCN'), null);
  assert.equal(emptyTpSearch(q, ['travelpayouts'], 'BRQ', undefined), null);
});

test('hledání: prázdná trasa jen s Aviasales → tpSearch ve výsledku; s nabídkami nebo v DEMO bez něj; žádný dotaz na ceny navíc', async () => {
  const stub = stubFetch(() => ({ status: 503, body: {} }));
  try {
    const tp = { id: 'travelpayouts', name: 'Aviasales (test)', live: false, async stations() { return null; }, async routes() { return { has: () => true }; }, async explore() { return []; } };
    const q = { from: ['ap:BRQ'], to: ['ap:BCN'], radiusKm: 0, dateFrom: ymdPlus(20), dateTo: ymdPlus(30), trip: 'return', nightsMin: 3, nightsMax: 5, adults: 1 };
    const r = await search(q, () => {}, { providers: [tp] });
    assert.equal(r.groups.length, 0);
    assert.equal(r.tpSearch.from, 'BRQ');
    assert.equal(r.tpSearch.to, 'BCN');
    assert.match(r.tpSearch.url, /^https:\/\/www\.aviasales\.com\/search\/BRQ\d{4}BCN\d{4}1\?currency=eur/);
    assert.equal((await search(q)).tpSearch, undefined, 'DEMO (jiné zdroje než Aviasales): bez odkazu');
    // cíl zemí nebo světadílem: z prvního letiště odletu na hlavní letiště první cílové země (dřív odkaz chyběl)
    const it = await search({ ...q, to: ['cc:IT'] }, () => {}, { providers: [tp] });
    assert.equal(it.mode, 'explore');
    assert.deepEqual([it.tpSearch.from, it.tpSearch.to, it.tpSearch.far], ['BRQ', 'FCO', undefined]);
    assert.match(it.tpSearch.url, /^https:\/\/www\.aviasales\.com\/search\/BRQ\d{4}FCO\d{4}1\?currency=eur/);
    const au = await search({ ...q, to: ['cc:AU'] }, () => {}, { providers: [tp] });
    assert.deepEqual([au.tpSearch.from, au.tpSearch.to, au.tpSearch.far], ['BRQ', 'SYD', true], 'vzdálená země – bez Kamkoliv');
    assert.equal((await search({ ...q, to: ['ct:asia'] }, () => {}, { providers: [tp] })).tpSearch.to, 'BKK', 'světadíl: první země v pořadí hledání (Thajsko)');
    assert.equal((await search({ ...q, to: ['anywhere'] }, () => {}, { providers: [tp] })).tpSearch, undefined, 'Kamkoliv: Aviasales potřebuje cíl');
    assert.ok(stub.calls.every((c) => !/aviasales|travelpayouts/i.test(c.url)), 'odkaz se jen složí');
  } finally {
    stub.restore();
  }
});

test('wakeDue: „Probouzím se“ po 2,5 s bez odpovědi – ne, když server v posledních 10 min odpověděl', () => {
  const P = loadPwa();
  assert.equal(P.WAKE_MS, 2500);
  assert.deepEqual([...P.WAKE_LONG], [20e3, 60e3]);
  assert.equal(P.wakeDue(0, null, 2499), false, 'krátké čekání (server odpoví do 2–3 s: nic se neukáže)');
  assert.equal(P.wakeDue(0, null, 2500), true);
  const T = 3600e3;
  assert.equal(P.wakeDue(T, T - 5 * 60e3, T + 9000), false, 'server je vzhůru, jen dlouho počítá');
  assert.equal(P.wakeDue(T, T - 20 * 60e3, T + 5000), true, 'po 20 min nečinnosti usnul');
  assert.equal(P.wakeDue(T, T + 1000, T + 5000), false, 'mezitím odpověděl jiný dotaz');
});

test('wakeWatch: pruh jednou po 2,5 s, „ok“ s odpovědí, „fail“ s chybou; odpověď jiného dotazu ho schová; rychlá odpověď nic', () => {
  const P = loadPwa();
  let t = 0;
  const timers = [];
  const run = (ms) => { t += ms; timers.splice(0).forEach((f) => (f.at <= t ? f.fn() : timers.push(f))); };
  const mk = () => { const seen = []; return { seen, w: P.wakeWatch((s) => seen.push(s), { now: () => t, later: (fn, ms) => timers.push({ fn, at: t + ms }) }) }; };

  let { seen, w } = mk();
  const quick = w.start();
  run(300); quick(true); run(70e3);
  assert.deepEqual(seen, [], 'server vzhůru: žádný pruh');

  ({ seen, w } = mk());
  const a = w.start(); run(1000);
  const b = w.start(); run(1500);
  assert.deepEqual(seen, ['wait'], 'po 2,5 s');
  run(1000);
  assert.deepEqual(seen, ['wait'], 'druhý čekající dotaz pruh neopakuje');
  a(true);
  assert.deepEqual(seen, ['wait', 'ok'], 'server odpověděl – i druhý dotaz už jen počítá');
  b(true); a(true);
  assert.deepEqual(seen, ['wait', 'ok']);
  // dotaz chvíli po odpovědi serveru: žádný pruh
  const c = w.start(); run(30e3);
  assert.deepEqual(seen, ['wait', 'ok']);
  c(true);

  ({ seen, w } = mk());
  const d = w.start(); run(2500);
  d(false);
  assert.deepEqual(seen, ['wait', 'fail'], 'chyba / limit 2 min: pruh pryč, hlášku s Zkusit znovu ukáže obsah');
});

test('wakeWatch: fáze 1 po 2,5 s, 2 po 20 s, 3 (Zkusit znovu) po minutě; Zkusit znovu počítá od klepnutí; bez sítě nic', () => {
  const P = loadPwa();
  let t = 0, online = true;
  const timers = [];
  const run = (ms) => { const end = t + ms; for (;;) { timers.sort((x, y) => x.at - y.at); const f = timers[0]; if (!f || f.at > end) break; timers.shift(); t = f.at; f.fn(); } t = end; };
  const seen = [];
  const w = P.wakeWatch((s, ph) => seen.push(ph ? `${s}${ph}` : s), { now: () => t, later: (fn, ms) => timers.push({ fn, at: t + ms }), online: () => online });
  const a = w.start();
  run(2499); assert.deepEqual(seen, []);
  run(1); assert.deepEqual(seen, ['wait1'], 'Probouzím se…');
  run(17499); assert.deepEqual(seen, ['wait1']);
  run(1); assert.deepEqual(seen, ['wait1', 'wait2'], 'po 20 s Ještě chvilku');
  const b = w.start(); run(40e3);
  assert.deepEqual(seen, ['wait1', 'wait2', 'wait3'], 'po minutě od nejstaršího dotazu tlačítko, další dotaz fázi nevrací');
  assert.equal(w.shown, 3);
  w.retry(); assert.deepEqual(seen.slice(3), ['wait1'], 'Zkusit znovu: zase od začátku');
  run(20e3); assert.deepEqual(seen.slice(3), ['wait1', 'wait2']);
  run(40e3); assert.deepEqual(seen.slice(3), ['wait1', 'wait2', 'wait3']);
  b(true); assert.equal(seen.at(-1), 'ok', 'server odpověděl – pryč (i když první dotaz ještě visí)');
  a(true); assert.equal(seen.length, 7);

  // bez sítě to probouzení není: nic se neukáže; spadne-li spojení během čekání, zmizí (check z události offline)
  seen.length = 0; online = false;
  t += 11 * 60e3; // server naposledy odpověděl před 11 min – mohl zase usnout
  const c = w.start(); run(70e3);
  assert.deepEqual(seen, [], 'offline: platí pruh „Jsi offline“');
  c(false);
  online = true;
  const d = w.start(); run(30e3);
  assert.deepEqual(seen, ['wait1', 'wait2']);
  online = false; w.check();
  assert.deepEqual(seen, ['wait1', 'wait2', 'fail']);
  d(false); run(70e3);
  assert.equal(seen.length, 3);

  // dotaz odeslaný dřív, než pwa.js obalil fetch (stav serveru při načítání stránky): fáze od jeho odeslání
  seen.length = 0; online = true; t += 11 * 60e3;
  const e = w.start(t - 2000); run(499);
  assert.deepEqual(seen, []);
  run(1); assert.deepEqual(seen, ['wait1'], '2,5 s od odeslání, ne od začátku hlídání');
  run(17500); assert.deepEqual(seen, ['wait1', 'wait2']);
  e(true); assert.deepEqual(seen, ['wait1', 'wait2', 'ok']);
});

test('pwa.js obal fetch hlídá probouzení u každého dotazu na API (502–504 = ještě spí); flights.js kreslí pruh přes Pwa.onWake', () => {
  const pw = read('public/js/pwa.js');
  assert.match(pw, /const done = wake\.start\(\);\n\s+\/\/[^\n]*\n\s+p\.then\(\(r\) => done\(!\(r\.status >= 502 && r\.status <= 504\)\), \(\) => done\(false\)\);/);
  assert.match(pw, /api\.onWake = \(fn\) => \{ wakeFn = fn; if \(wake\.shown\) fn\('wait', wake\.shown\); \};/);
  assert.match(fl, /if \(window\.Pwa && Pwa\.onWake\) Pwa\.onWake\(wakeBar\);/);
  assert.doesNotMatch(fl, /setTimeout\(\(\) => wakeBar\('wait'\)/, 'pruh už nespouští jen stav serveru při startu');
  assert.doesNotMatch(pw + fl, /setInterval\([^)]*api\//, 'žádné periodické dotazy na server (keep-alive)');
});

test('Čekání na server: žádné dotazy navíc (Zkusit znovu jen na klepnutí), offline ≠ nedostupný server, texty bez emoji a bez slibu probuzení', () => {
  const wb = cut('  function wakeBar(state, phase)', '  // Stav serveru (aerolinky');
  assert.doesNotMatch(wb, /fetch\(|setInterval|api\(/, 'karta ani úvodní obrazovka se serveru samy neptají');
  assert.deepEqual(wb.match(/warm\w*\(\)/g), ['warmAgain()'], 'jediný dotaz: v obsluze Zkusit znovu');
  assert.match(wb, /again\.onclick = \(\) => \{ Pwa\.wakeRetry\(\); warmAgain\(\); \};/);
  // Pokračovat: fokus z mizejícího tlačítka pryč, karta ho pak dá na své Zkusit znovu
  assert.match(wb, /go\.onclick = \(\) => \{ go\.blur\(\); launchOut\(bar, true\); wakeBar\('wait', 3\); \};/);
  assert.match(wb, /if \(app \|\| document\.activeElement === document\.body \|\| !document\.activeElement\) again\.focus\(\{ preventScroll: true \}\);/, 'fokus na Zkusit znovu');
  assert.match(wb, /<p class="wake-txt" role="status">/, 'text pro čtečku, tlačítko mimo živou oblast');
  // nová (prázdná) živá oblast dostane text až za chvilku – vložená i s textem by ji čtečka často neohlásila
  assert.match(wb, /if \(txt\.innerHTML\) txt\.innerHTML = html; else setTimeout\(\(\) => \{ if \(!bar\.classList\.contains\('done'\)\) txt\.innerHTML = html; \}, 100\);/);
  const txt = cut('  const WAKE_TXT = ', '  let wakeKuk');
  for (const t of ['Čekám na server…', 'Čekám déle než obvykle…', 'Pokračuji, jakmile server odpoví.', 'Server pořád neodpovídá.']) assert.ok(txt.includes(t), t);
  assert.doesNotMatch(txt, /Zkus to znovu/, 'fáze 3 neopakuje tlačítko pod sebou (ton-hlasu.md, př. 14)');
  assert.doesNotMatch(wb + txt, /\p{Extended_Pictographic}/u, 'bez emoji (i v tlačítkách)');
  // offline: wakeWatch se bez sítě neozve a přechod do offline čekání ukončí (pruh „Jsi offline“ z pwa.js)
  const pw = read('public/js/pwa.js');
  // server na placeném plánu neusíná – 502–504 je restart nebo přetížení: texty pro uživatele neslibují probuzení
  // (komentáře smí). Karta, úvodní obrazovka, stránka service workeru i hlášky chyb v pwa.js, places.js a trip.js.
  const sw = read('public/sw.js');
  const shown = [txt, wb, sw.slice(sw.indexOf('const WAKE_JS'), sw.indexOf('const b64')), sw.slice(sw.indexOf('<title>'), sw.indexOf('</main>')),
    pw.slice(pw.indexOf('  function statusMsg(status)'), pw.indexOf('  async function httpError')), read('public/js/places.js'), read('public/js/trip.js')]
    .map((s) => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')).join('\n');
  assert.ok(shown.includes('Server se právě restartuje nebo je přetížený – zkus to prosím za chvíli znovu.') && shown.includes('<h1 id="h">Čekám na server…</h1>'));
  assert.doesNotMatch(shown, /probou|probud|šlofík|vzhůru|zdřímn|usíná|uspan/i);
  assert.match(wb, /<strong>Server je zpátky<\/strong> – hledání letů a ceny jsou k dispozici\./, 'po odpovědi bez „Jsem vzhůru“');
  assert.match(pw, /wakeWatch\(\(st, phase\) => \{ if \(wakeFn\) wakeFn\(st, phase\); \}, \{ online: \(\) => navigator\.onLine !== false \}\);/);
  assert.match(pw, /window\.addEventListener\('offline', wake\.check\);/);
  assert.match(pw, /window\.addEventListener\('online', \(\) => \{ paintOnline\(\); checkVersion\(true\); flushOnline\(\); wake\.check\(\); \}\);/, 'zpět online a dotazy visí: hned zase čekání');
  // stav serveru ze startu (odešel i dřív, než pwa.js obalil fetch) hlídá taky – od chvíle odeslání
  assert.match(pw, /api\.wakeTrack = \(p, since\) => \{\n\s+const done = wake\.start\(since\);\n\s+p\.then\(\(\) => done\(true\), \(\) => done\(false\)\);\n\s+setTimeout\(\(\) => done\(false\), Math\.max\(0, since \+ API_WAIT - Date\.now\(\)\)\);/, 'bez obalu fetch i bez jeho limitu 2 min – hlídač ho pustí sám');
  assert.match(fl, /const warm = \(\) => \{ if \(!healthReq\) \{ healthAt = Date\.now\(\); const p = healthReq = api\('api\/health'\);/);
  assert.match(fl, /Pwa\.onWake\(wakeBar\);\n(?:\s*\/\/[^\n]*\n)*\s*if \(healthReq && window\.Pwa && Pwa\.wakeTrack\) Pwa\.wakeTrack\(healthReq, healthAt\);/);
});

test('Zkusit znovu: nový dotaz na stav serveru a jeho odpověď do useHealth, i když původní dotaz uvízl', async () => {
  const reqs = [];
  const api = () => new Promise((ok, no) => reqs.push({ ok, no }));
  const H = new Function('api', `${cut('  let healthReq = null, healthAt = 0;', '  async function init() {')}
    return { warm, warmAgain, set(u, f) { healthUse = u; healthFail = f; } };`)(api);
  const got = [], failed = [];
  H.set((h) => got.push(h), (e) => failed.push(e));
  const first = H.warm(); // start: dotaz uvízl (mrtvé spojení), obsluha z init visí jen na něm
  assert.equal(H.warm(), first, 'warm() vrací týž dotaz');
  H.warmAgain();
  assert.equal(reqs.length, 2, 'Zkusit znovu = jeden nový dotaz');
  assert.notEqual(H.warm(), first, 'další warm() (otazky.js, app.js) už dostane nový');
  reqs[1].ok({ demo: true, providers: [] });
  await new Promise((r) => setTimeout(r));
  assert.deepEqual(got, [{ demo: true, providers: [] }], 'odpověď na Zkusit znovu došla do useHealth');
  H.warmAgain(); reqs[2].no(new Error('502'));
  await new Promise((r) => setTimeout(r));
  assert.equal(failed.length, 1, 'chyba nového dotazu: hláška a další pokus (init down + retry)');
  assert.equal(reqs.length, 3);
  // init: uvízlý dotaz, který selže až po odpovědi na Zkusit znovu, nehlásí „Server Letsi neodpovídá“
  assert.match(fl, /healthUse = x => \{ useHealth\(x\); renderSources\(\); \};\n\s*healthFail = e => \{ down\(e\); retry\(\); \};/);
  assert.match(fl, /else warm\(\)\.then\(healthUse, e => \{ if \(!health\) healthFail\(e\); \}\);/);
  assert.match(fl, /const down = e => \{ if \(!e\.offline && !wasDown\) \{ wasDown = true;/, 'hláška o výpadku jen jednou');
});
