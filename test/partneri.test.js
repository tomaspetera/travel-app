// Partnerské programy Travelpayouts v průvodci a Objevuj (server/lib/links.js, /api/partners): každá značka přes
// tp.media jen s markerem, číslem projektu (trs) a programem v TRAVELPAYOUTS_PROGRAMS, AirHelp jiným tvarem odkazu,
// eSIM jen pro země mimo oblast roamingu jako doma, a v průvodci partnerské odkazy viditelně označené (linkGrid).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { config } from '../server/config.js';
import { affiliate, affiliateOn, airhelpUrl, carLinks, delayLinks, esimLinks, partnerLinks, roamsLikeHome, tourLinks, transferLinks } from '../server/lib/links.js';

const BRANDS = { economybookings: [2018, 10], localrent: [2043, 87], kiwitaxi: [647, 1], gettransfer: [4439, 147], airalo: [8310, 541], yesim: [5998, 224], tiqets: [2074, 89], klook: [4110, 137], compensair: [4129, 86] };
const ALL = ['aviasales', ...Object.keys(BRANDS), 'airhelp'];
/** Proměnné prostředí Travelpayouts jen po dobu fn (marker a trs vymyšlené – skutečné jsou jen na Renderu). */
function withTp(programs, fn, { marker = '111222', trs = '333444' } = {}) {
  const prev = { m: config.travelpayoutsMarker, t: config.travelpayoutsTrs, p: config.travelpayoutsPrograms };
  Object.assign(config, { travelpayoutsMarker: marker, travelpayoutsTrs: trs, travelpayoutsPrograms: programs });
  try { return fn(); } finally { Object.assign(config, { travelpayoutsMarker: prev.m, travelpayoutsTrs: prev.t, travelpayoutsPrograms: prev.p }); }
}

test('affiliate: každá nová značka přes tp.media se svým p a campaign_id, marker a trs jen z config', () => withTp(ALL, () => {
  for (const [brand, [p, c]] of Object.entries(BRANDS)) {
    const u = new URL(affiliate('https://example.com/x?a=1', brand));
    assert.equal(u.origin + u.pathname, 'https://tp.media/r', brand);
    assert.deepEqual(['p', 'campaign_id', 'marker', 'trs', 'u'].map((k) => u.searchParams.get(k)), [String(p), String(c), '111222', '333444', 'https://example.com/x?a=1'], brand);
    assert.equal(affiliateOn(brand), true, brand);
  }
  // program, který projekt nemá schválený, zůstane přímým odkazem (tp.media by vrátil 403)
  withTp(['aviasales'], () => {
    for (const brand of Object.keys(BRANDS)) assert.equal(affiliate('https://example.com/', brand), 'https://example.com/', brand);
  });
  // bez čísla projektu nic přes tp.media
  withTp(ALL, () => assert.equal(affiliate('https://example.com/', 'tiqets'), 'https://example.com/'), { trs: '' });
}));

test('AirHelp: jen hlavní stránka, partnerský odkaz tvaru tp.media/click s promo_id; bez nastavení přímý', () => {
  withTp(ALL, () => {
    const u = new URL(airhelpUrl());
    assert.equal(u.origin + u.pathname, 'https://tp.media/click');
    assert.equal(u.search, '?shmarker=111222&promo_id=8830&source_type=link&type=click&campaign_id=120&trs=333444');
    // hloubkový odkaz /r neumí – affiliate() adresu nechá být
    assert.equal(affiliate('https://www.airhelp.com/cs/', 'airhelp'), 'https://www.airhelp.com/cs/');
    const ah = delayLinks().find((l) => l.id === 'airhelp');
    assert.deepEqual([ah.url, ah.sponsored, ah.abbr], [airhelpUrl(), true, 'AH'], 'zkratka jiná než „Ai“ u Airalo');
  });
  withTp(['aviasales'], () => {
    assert.equal(airhelpUrl(), 'https://www.airhelp.com/cs/');
    assert.ok(delayLinks().every((l) => !l.sponsored));
    assert.deepEqual(delayLinks().map((l) => l.url), ['https://www.compensair.com/cs/', 'https://www.airhelp.com/cs/']);
  });
});

test('eSIM jen pro země mimo oblast roamingu jako doma (EU, EHP, Moldavsko, Ukrajina, francouzská zámořská území)', () => {
  const eea = JSON.parse(readFileSync(new URL('../public/data/pretrip.json', import.meta.url), 'utf8')).eea;
  assert.equal(eea.length, 30, 'EU 27 + Island, Lichtenštejnsko, Norsko');
  for (const cc of [...eea, 'MD', 'UA', 'RE', 'GP', 'MQ', 'GF', 'YT', 'MF']) {
    assert.equal(roamsLikeHome(cc), true, cc);
    assert.deepEqual(esimLinks(cc), [], cc);
  }
  // Švýcarsko, Británie, Monako, Andorra, Srbsko… do nařízení nepatří
  for (const cc of ['CH', 'GB', 'MC', 'AD', 'RS', 'TR', 'US', 'TH']) assert.equal(esimLinks(cc).length, 2, cc);
  const tr = esimLinks('TR');
  assert.deepEqual(tr.map((l) => l.url), ['https://www.airalo.com/cs/turkey-esim', 'https://yesim.app/cs/country/turkey/']);
  assert.equal(tr[0].note, 'eSIM s daty – Turecko');
  // jiný název u partnera, než jaký dá anglické jméno země
  assert.deepEqual(esimLinks('US').map((l) => l.url), ['https://www.airalo.com/cs/united-states-esim', 'https://yesim.app/cs/country/united-states/']);
  assert.deepEqual(esimLinks('MK').map((l) => l.url), ['https://www.airalo.com/cs/macedonia-esim', 'https://yesim.app/cs/country/macedonia/']);
  // partner, který pro zemi stránku nemá, se nenabídne; nikdo → nic
  assert.deepEqual(esimLinks('CU').map((l) => l.id), ['yesim']);
  assert.deepEqual(esimLinks('NA').map((l) => l.id), ['airalo']);
  assert.deepEqual(esimLinks('KP'), []);
  assert.deepEqual([esimLinks(''), esimLinks('XX')], [[], []]);
});

test('auta: Economybookings (úvodní stránka) a Localrent jen v zemích, kde půjčuje; DiscoverCars přímý odkaz', () => withTp(ALL, () => {
  const q = (cc) => ({ pickup: 'TBS', dropoff: 'TBS', pickupName: 'Tbilisi', pickupCc: cc, from: '2027-05-01T10:00', to: '2027-05-05T10:00' });
  const ge = carLinks(q('GE'));
  assert.deepEqual(ge.map((l) => l.id), ['kayak', 'rentalcars', 'bookingcars', 'discovercars', 'economybookings', 'localrent']);
  const dc = ge.find((l) => l.id === 'discovercars');
  assert.deepEqual([dc.url, dc.sponsored], ['https://www.discovercars.com/', false], 'DiscoverCars v programech projektu není');
  const lr = ge.find((l) => l.id === 'localrent');
  assert.deepEqual([new URL(lr.url).searchParams.get('u'), lr.sponsored], ['https://www.localrent.com/cs/georgia/', true]);
  assert.match(lr.note, /Gruzie/);
  const eb = ge.find((l) => l.id === 'economybookings');
  assert.deepEqual([new URL(eb.url).searchParams.get('u'), eb.sponsored], ['https://www.economybookings.com/', true]);
  // Localrent pod jiným názvem země a jen tam, kde je
  assert.equal(new URL(carLinks(q('AE')).find((l) => l.id === 'localrent').url).searchParams.get('u'), 'https://www.localrent.com/cs/uae/');
  assert.ok(!carLinks(q('US')).some((l) => l.id === 'localrent'));
  assert.ok(!carLinks({ ...q(''), pickupCc: undefined }).some((l) => l.id === 'localrent'));
}));

test('odvoz z letiště, vstupenky a /api/partners: ověřené adresy, vstup ořezaný', () => {
  withTp([], () => {
    assert.deepEqual(transferLinks().map((l) => [l.id, l.url, l.sponsored]), [['kiwitaxi', 'https://kiwitaxi.com/', false], ['gettransfer', 'https://gettransfer.com/cs', false]]);
    // Tiqets hledá česky, Klook jen anglicky (česká exonyma podle CITY_CS)
    assert.deepEqual(tourLinks('Řím (Itálie)').map((l) => l.url), ['https://www.tiqets.com/cs/search?q=%C5%98%C3%ADm', 'https://www.klook.com/search/result/?query=Rome']);
    assert.equal(tourLinks('Tbilisi, Gruzie')[1].url, 'https://www.klook.com/search/result/?query=Tbilisi');
    // víc anglických jmen pro jedno české: platí první z CITY_CS (ne Copenhague, Kerkyra, New Delhi)
    assert.deepEqual(['Kodaň', 'Korfu', 'Dillí'].map((c) => new URL(tourLinks(c)[1].url).searchParams.get('query')), ['Copenhagen', 'Corfu', 'Delhi']);
    assert.deepEqual(tourLinks('  '), []);
    const r = partnerLinks({ cc: 'tr,IT,TR,xx1,<b>,GB,US,TH,AE,JP', city: '<script>Ř\u0000ím' });
    assert.deepEqual(r.esim.map((e) => e.cc), ['TR', 'GB', 'US', 'TH'], 'jen platné kódy, bez opakování, nejvýš 5 zemí (AE, JP už ne), Itálie bez eSIM');
    assert.equal(r.tours[0].url, 'https://www.tiqets.com/cs/search?q=script%C5%98%C3%ADm', 'bez <, > a řídicích znaků');
    assert.deepEqual([r.transfers.length, r.delay.length], [2, 2]);
    assert.deepEqual(partnerLinks({}).esim, []);
    assert.deepEqual(partnerLinks({}).tours, []);
  });
});

// ---------- průvodce: odvoz z letiště v kroku Let, eSIM a náhrada za let ve Shrnutí (linkGrid) ----------
const src = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), 'utf8');
function load(partners) {
  const ctx = { window: {}, URLSearchParams, TextEncoder, TextDecoder, btoa, atob, console, setTimeout: () => 0, clearTimeout() {} };
  vm.createContext(ctx);
  vm.runInContext(src('ics.js'), ctx, { filename: 'ics.js' });
  vm.runInContext(src('searchhelp.js'), ctx, { filename: 'searchhelp.js' });
  const helpers = src('app.js').match(/^const (esc|safeUrl|pad|fmtYMD|fmtDate|czk) = .*$/gm);
  vm.runInContext(`const Ics = window.Ics, SearchHelp = window.SearchHelp;\n${helpers.join('\n')}
    var S = {}, __els = {}, __all = {}, __toasts = [];
    var $ = (s) => (__els[s] ||= { innerHTML: '', value: '', remove() {} });
    var $$ = (s) => __all[s] || [];
    var go = () => {}; var save = () => {}; var flag = (cc) => '[' + cc + ']';
    var toast = (m) => { __toasts.push(m); }; var byIso = { TR: { cs: 'Turecko' } }; var PACK = ['Pas']; var enc = encodeURIComponent;
    window.scrollTo = () => {};`, ctx, { filename: 'app-helpers.js' });
  ctx.asked = [];
  ctx.fetch = async (url) => {
    ctx.asked.push(String(url));
    if (String(url).startsWith('api/partners?')) return { ok: true, json: async () => partners(new URLSearchParams(String(url).split('?')[1])) };
    return { ok: true, json: async () => ({ available: false, items: [] }) };
  };
  vm.runInContext(src('trip.js'), ctx, { filename: 'trip.js' });
  return ctx;
}
const tick = () => new Promise((r) => setImmediate(r));
const ymd = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const leg = (from, to, date) => ({ from, to, date, dep: `${date}T10:00:00`, arr: `${date}T12:00:00`, hasTime: true, fromTz: 'Europe/Prague', toTz: 'Europe/Istanbul', carrier: 'DA', carrierName: 'Demo Air', flightNo: 'DA 1', provider: 'demo-air', bookUrl: `https://air.example/${from}-${to}` });
function begin(ctx, dest, to) {
  const t = { id: 'x', out: leg('PRG', to, ymd(40)), back: leg(to, 'PRG', ymd(44)), flightCzk: 3000, groundCzk: 0, bagCzk: 0, arrCzk: 0, perPersonCzk: 3000, totalCzk: 6000, provider: 'demo-air', combined: false, bookUrl: null, deal: { level: 'good' } };
  ctx.window.Trip.start({ t, g: { dest }, result: { origins: [], query: { adults: 2, bags: 'none' }, home: null, arrivals: {} }, at: Date.now() });
  ctx.S.trip.verifiedAt = 1;
  return ctx.S.trip;
}
const IST = { key: 'IST', id: 'ap:IST', label: 'Istanbul', cc: 'TR', country: 'Turecko', lat: 41.0, lon: 28.97 };
const ROM = { key: 'ROM', id: 'metro:ROM', label: 'Řím (Itálie)', cc: 'IT', country: 'Itálie', lat: 41.9, lon: 12.5 };
const serverPartners = (qs) => withTp(ALL, () => partnerLinks(Object.fromEntries(qs)));

test('průvodce: partnerské odkazy v linkGrid označené a rel=sponsored – odvoz v kroku Let, eSIM jen mimo EU, náhrada za let ve Shrnutí', async () => {
  const ctx = load(serverPartners);
  const t = begin(ctx, IST, 'IST');
  t.step = 'flight';
  ctx.window.Trip.render();
  // hned pod řádky cesty z letiště do města, nad cenou
  assert.match(ctx.__els['#tripStep'].innerHTML, /<div id="tfTransfer"><\/div>\s*<div id="tfPl">/);
  await tick(); await tick();
  const tf = ctx.__els['#tfTransfer'].innerHTML;
  assert.match(tf, /Z letiště rovnou k ubytování\? Odvoz můžeš objednat předem:/);
  assert.equal((tf.match(/<a class="result-link" href="https:\/\/tp\.media\/r\?[^"]*" target="_blank" rel="sponsored nofollow noopener">/g) || []).length, 2);
  assert.equal((tf.match(/<span class="ad-tag">partnerský odkaz<\/span>/g) || []).length, 2);
  assert.match(tf, /Přes odkazy označené jako „partnerský odkaz“ může Letsi/);
  assert.deepEqual(ctx.asked.filter((u) => u.startsWith('api/partners')), ['api/partners?cc=TR']);

  t.step = 'summary';
  ctx.window.Trip.render();
  assert.match(ctx.__els['#tripStep'].innerHTML, /<div id="sumPartners"><\/div>/);
  await tick(); await tick();
  const sum = ctx.__els['#sumPartners'].innerHTML;
  assert.match(sum, /<h3><span class="ico i-jazyk" aria-hidden="true"><\/span> Internet v zahraničí<\/h3>/);
  assert.match(sum, /Roaming jako doma platí v EU, Norsku, Lichtenštejnsku, Moldavsku, na Islandu a na Ukrajině\. Turecko mezi ně nepatří/);
  assert.match(sum, /u=https%3A%2F%2Fwww\.airalo\.com%2Fcs%2Fturkey-esim/);
  assert.match(sum, /<h3><span class="ico i-cas" aria-hidden="true"><\/span> Zpoždění nebo zrušení letu<\/h3>/);
  // čl. 5 odst. 1 písm. c: bez náhrady i zrušení oznámené později s náhradním letem; čl. 7 odst. 2: náhrada může být poloviční
  assert.match(sum, /Podle nařízení EU 261\/2004 máš obvykle nárok na náhradu 250–600\u00a0€ podle délky letu – u letů z EU a u letů do EU s evropskou aerolinkou, ne při mimořádných okolnostech \(třeba bouřka\) ani u zrušení oznámeného aspoň 14 dní předem \(nebo později, když ti nabídnou náhradní let v podobném čase\)\./);
  assert.match(sum, /href="https:\/\/tp\.media\/click\?shmarker=111222&amp;promo_id=8830/);
  assert.ok(!/nejlevnější/i.test(tf + sum), 'bez „nejlevnější“');
  assert.equal(ctx.asked.filter((u) => u.startsWith('api/partners')).length, 1, 'odpověď na země cesty jednou');

  // Řím: roaming jako doma → bez eSIM, náhrada za let zůstává
  const c2 = load(serverPartners);
  begin(c2, ROM, 'FCO').step = 'summary';
  c2.window.Trip.render();
  await tick(); await tick();
  const s2 = c2.__els['#sumPartners'].innerHTML;
  assert.ok(!s2.includes('Internet v zahraničí'));
  assert.match(s2, /Zpoždění nebo zrušení letu/);
});

test('průvodce bez partnerských programů: přímé odkazy bez štítku; chyba api/partners nic neukáže', async () => {
  const ctx = load((qs) => withTp([], () => partnerLinks(Object.fromEntries(qs))));
  begin(ctx, IST, 'IST').step = 'summary';
  ctx.window.Trip.render();
  await tick(); await tick();
  const sum = ctx.__els['#sumPartners'].innerHTML;
  assert.match(sum, /href="https:\/\/www\.airalo\.com\/cs\/turkey-esim" target="_blank" rel="noopener"/);
  assert.ok(!sum.includes('partnerský odkaz') && !sum.includes('tp.media'));

  const bad = load(() => { throw new Error('výpadek'); });
  begin(bad, IST, 'IST').step = 'summary';
  bad.window.Trip.render();
  await tick(); await tick();
  assert.equal(bad.__els['#sumPartners'].innerHTML, '');
});
