// Čistý režim (jediný zdroj Travelpayouts) ke konkrétnímu cíli: když mezipaměť Aviasales nemá zpáteční cenu, ale zná
// jednosměrné lety tam i zpět (testeři: „Hurghada a Málaga nemají nabídku“), složí se cesta ze dvou samostatných letenek
// (search.js routeProvider → p.daily → compose/bestRoundTrips) – jen u dvojic bez zpáteční ceny a se stropem dotazů.
// Každý test jinou trasou: mezipaměť dotazů (cache.wrap) platí pro celý proces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { stubFetch, ymdPlus } from './helpers.js';

process.env.ATLAS_MOCK = '0';
process.env.RYANAIR_ENABLED = '0';
process.env.WIZZ_ENABLED = '0';
process.env.KIWI_ENABLED = '0';
process.env.TRAVELPAYOUTS_TOKEN = 'test-token';
const { search } = await import('../server/lib/search.js');
const { travelpayouts, resetTravelpayouts } = await import('../server/providers/travelpayouts.js');
const { makeLeg, makeTrip } = await import('../server/lib/fares.js');
const { addDays, weekday } = await import('../server/lib/dates.js');
const { cache } = await import('../server/lib/cache.js');
const { config } = await import('../server/config.js');

// řádek prices_for_dates: jednosměrný (bez return_at) nebo zpáteční
const row = (o, d, day, price, back = null) => ({
  origin: o, destination: d, origin_airport: o, destination_airport: d, price, airline: 'FR', flight_number: '1',
  departure_at: `${day}T08:00:00+01:00`, ...(back ? { return_at: `${back}T18:00:00+01:00` } : {}), transfers: 0, return_transfers: 0,
  link: `/search/${o}${day.slice(8, 10)}${day.slice(5, 7)}${d}${back ? back.slice(8, 10) + back.slice(5, 7) : ''}1?t=x`,
});
// API podle řádků: zpáteční dotaz (one_way=false) jen zpáteční, jednosměrný jen jednosměrné – trasa a měsíc / den
function tpStub(rows, status = () => 200) {
  const stub = stubFetch((url) => {
    if (!url.startsWith('https://api.travelpayouts.com/')) return { status: 404, body: '{}' };
    const sp = new URL(url).searchParams;
    if (status(sp) !== 200) return { status: status(sp), body: 'x' };
    const ow = sp.get('one_way') === 'true';
    const data = rows.filter((r) => r.origin === sp.get('origin') && r.destination === sp.get('destination')
      && r.departure_at.startsWith(sp.get('departure_at')) && !r.return_at === ow);
    return { body: { success: true, data } };
  });
  const asked = () => stub.calls.filter((c) => c.url.startsWith('https://api.travelpayouts.com/')).map((c) => new URL(c.url).searchParams);
  return { stub, asked, oneWay: () => asked().filter((sp) => sp.get('one_way') === 'true') };
}

// nákup na kartě nabídky (public/js/flights.js) – stejně jako test/ux-lety-nakup.test.js
const fl = readFileSync(new URL('../public/js/flights.js', import.meta.url), 'utf8');
const ctx = { window: {} };
vm.runInNewContext(readFileSync(new URL('../public/js/searchhelp.js', import.meta.url), 'utf8'), ctx);
const cut = (from, to) => { const a = fl.indexOf(from); return fl.slice(a, fl.indexOf(to, a + 1)); };
const AFF = fl.match(/^ *const affBuy = [^\n]+\n *const buyRel = [^\n]+\n *const adTag = [^\n]+\n *\/\/[^\n]+\n *const srAff = [^\n]+\n/m)[0];
const AIRLINES2 = fl.match(/^ *if \(t\.back && \(t\.back\.provider[^\n]*2 aerolinky<\/span>'\);$/m)[0];
const buy = new Function('SearchHelp', 'esc', 'safeUrl', 'provColor', 'shopName', 'health',
  `${AFF}${cut('  const sameRound = ', '  // Ryanair a Wizz Air účtují')}; return { bookButtons, twoTix };`)(
  ctx.window.SearchHelp, (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;'), (u) => u, () => '#000', (id) => (id === 'travelpayouts' ? 'Aviasales' : id), null);

test('zpáteční cena chybí → cesta ze dvou jednosměrných letenek: noci, kalendář, mřížka, Odkud letět, každý let svůj odkaz', async () => {
  resetTravelpayouts();
  const [d0, d1, b1, b9] = [ymdPlus(202), ymdPlus(204), ymdPlus(207), ymdPlus(210)];
  // zpět za 400 Kč jen na 6–8 nocí – mimo zadané 3–5 se nesmí použít
  const { stub, oneWay } = tpStub([row('PRG', 'AGP', d0, 1500), row('PRG', 'AGP', d1, 1200), row('AGP', 'PRG', b1, 1300), row('AGP', 'PRG', b9, 400)]);
  try {
    const r = await search({ from: ['ap:PRG'], radiusKm: 0, to: ['ap:AGP'], dateFrom: ymdPlus(200), dateTo: ymdPlus(205), trip: 'return', nightsMin: 3, nightsMax: 5, adults: 2, kmRate: 0 });
    assert.deepEqual([...new Set(oneWay().map((sp) => `${sp.get('origin')}-${sp.get('destination')}`))].sort(), ['AGP-PRG', 'PRG-AGP'], 'tam i zpět');
    assert.ok(oneWay().every((sp) => sp.get('market') === 'cz' && sp.get('direct') === 'false'), 'stejný dotaz jako jinde (trh, přímé)');
    const t = r.top[0];
    assert.equal(r.groups.length, 1);
    assert.equal(r.tpSearch, undefined, 'výsledek je – žádné „zatím žádnou nemám“ s odkazem na Aviasales');
    assert.deepEqual([t.out.date, t.back.date, t.nights, t.flightCzk], [d1, b1, 3, 2500], 'nejlevnější cesta = součet dvou letenek');
    assert.ok(r.top.every((x) => x.back.date !== b9 && x.nights >= 3 && x.nights <= 5), 'jen zadaný počet nocí');
    assert.deepEqual([t.combined, t.bookUrl, t.provider, t.out.live, t.back.live], [false, null, 'travelpayouts', false, false], 'dvě samostatné letenky z mezipaměti');
    assert.match(t.out.bookUrl, /^https:\/\/www\.aviasales\.com\/search\/PRG\d{4}AGP2\?t=x&currency=eur$/, 'let tam svým odkazem pro 2 cestující');
    assert.match(t.back.bookUrl, /^https:\/\/www\.aviasales\.com\/search\/AGP\d{4}PRG2\?t=x&currency=eur$/, 'let zpět svým odkazem pro 2 cestující');
    // kalendář, mřížka termínů a „Odkud se vyplatí letět“ mají složené cesty taky
    assert.equal(r.calendar.out.find((e) => e.date === d1).cost, 2500);
    assert.equal(r.calendar.back.find((e) => e.date === b1).cost, 2500);
    assert.deepEqual(r.calendar.grid.cells.find((c) => c[0] === d1), [d1, 3, 2500]);
    assert.equal(r.origins.find((o) => o.iata === 'PRG').best.czk, 2500);
    assert.deepEqual([r.providers[0].state, r.providers[0].error], ['done', null]);
    // karta nabídky: stávající označení dvou samostatných letenek, tlačítko na každý let
    const plain = JSON.parse(JSON.stringify(t));
    assert.equal(buy.twoTix(plain), true, '„2 samostatné letenky – kup obě“');
    const html = buy.bookButtons(plain);
    assert.ok(html.includes(`href="${t.out.bookUrl.replace(/&/g, '&amp;')}"`) && html.includes('Tam: Aviasales ↗'), html);
    assert.ok(html.includes(`href="${t.back.bookUrl.replace(/&/g, '&amp;')}"`) && html.includes('Zpět: Aviasales ↗'), html);
    assert.match(fl, /twoTix\(t\) \? '<div class="buy-two">2 samostatné letenky – kup obě<span class="buy-two-why">Když se jeden let zruší, druhý se sám nestornuje<\/span><\/div>'/);
    // štítek „2 aerolinky“ jako u živých zdrojů: tam Ryanair, zpět Wizz Air – i když jsou obě letenky z Aviasales
    const two = (x) => { const out = []; new Function('t', 'twoTix', 'out', AIRLINES2)(x, buy.twoTix, out); return out.join(''); };
    assert.equal(two(plain), '');
    assert.match(two({ ...plain, back: { ...plain.back, carrier: 'W6' } }), /title="Dvě samostatné letenky – při zpoždění prvního letu druhá aerolinka nečeká">2 aerolinky</);
    assert.equal(two({ ...plain, combined: true, bookUrl: 'https://x', back: { ...plain.back, carrier: 'W6' } }), '', 'jedna zpáteční letenka dvou aerolinek není dvě letenky');
  } finally {
    stub.restore();
  }
});

test('zpáteční cena je → žádné jednosměrné dotazy navíc', async () => {
  resetTravelpayouts();
  const [d, b] = [ymdPlus(222), ymdPlus(226)];
  const { stub, asked, oneWay } = tpStub([row('PRG', 'BCN', d, 3100, b), row('PRG', 'BCN', d, 900), row('BCN', 'PRG', b, 900)]);
  try {
    const r = await search({ from: ['ap:PRG'], radiusKm: 0, to: ['ap:BCN'], dateFrom: ymdPlus(220), dateTo: ymdPlus(224), trip: 'return', nightsMin: 3, nightsMax: 5, kmRate: 0 });
    assert.ok(asked().length >= 1);
    assert.equal(oneWay().length, 0, 'jednosměrné ceny se nehledají');
    assert.deepEqual([r.top.length, r.top[0].combined, r.top[0].flightCzk], [1, true, 3100]);
  } finally {
    stub.restore();
  }
});

test('přesná data: jednosměrně jen ty dny, cesta jen v nich; bez letu tam se zpět nehledá a zůstane prázdný výsledek s Aviasales', async () => {
  resetTravelpayouts();
  const [d, b] = [ymdPlus(241), ymdPlus(246)];
  const { stub, oneWay } = tpStub([row('PRG', 'AGP', d, 1400), row('PRG', 'AGP', ymdPlus(242), 300), row('AGP', 'PRG', b, 1600), row('AGP', 'PRG', ymdPlus(247), 200)]);
  try {
    const r = await search({ from: ['ap:PRG'], radiusKm: 0, to: ['ap:AGP'], trip: 'return', exactOut: d, exactBack: b, kmRate: 0 });
    assert.deepEqual(oneWay().map((sp) => [sp.get('origin'), sp.get('departure_at')]), [['PRG', d], ['AGP', b]]);
    assert.ok(r.top.length && r.top.every((t) => t.out.date === d && t.back.date === b && !t.combined));
    assert.equal(r.top[0].flightCzk, 3000);
  } finally {
    stub.restore();
  }
  // let tam nikde: let zpět se nehledá (šetří dotazy) a prázdný výsledek čistého režimu zůstane jako dřív
  const e = tpStub([row('PMI', 'PRG', ymdPlus(266), 500)]);
  try {
    const r = await search({ from: ['ap:PRG'], radiusKm: 0, to: ['ap:PMI'], dateFrom: ymdPlus(260), dateTo: ymdPlus(262), trip: 'return', nightsMin: 3, nightsMax: 5, directOnly: true, kmRate: 0 });
    assert.ok(e.oneWay().length >= 1 && e.oneWay().every((sp) => sp.get('origin') === 'PRG' && sp.get('direct') === 'true'), 'jen let tam, jen přímé');
    assert.equal(r.groups.length, 0);
    assert.equal(r.tpSearch.to, 'PMI', '„… zatím žádnou nemám“ s odkazem na Aviasales');
  } finally {
    e.stub.restore();
  }
});

test('filtry jako u ostatních cest: jen přímé lety i zpět; let tam mimo den v týdnu nebo před 16:00 → zpět se nehledá', async () => {
  resetTravelpayouts();
  // jen přímé lety: let tam je → i jednosměrný dotaz zpět jen na přímé
  const [d, b] = [ymdPlus(321), ymdPlus(325)];
  const g = tpStub([row('PRG', 'OPO', d, 1100), row('OPO', 'PRG', b, 1200)]);
  try {
    const r = await search({ from: ['ap:PRG'], radiusKm: 0, to: ['ap:OPO'], dateFrom: ymdPlus(320), dateTo: ymdPlus(322), trip: 'return', nightsMin: 3, nightsMax: 5, directOnly: true, kmRate: 0 });
    assert.deepEqual([...new Set(g.oneWay().map((sp) => `${sp.get('origin')} direct=${sp.get('direct')}`))].sort(), ['OPO direct=true', 'PRG direct=true']);
    assert.equal(r.top[0].flightCzk, 2300);
  } finally {
    g.stub.restore();
  }
  // jediný let tam v den mimo zvolené dny odletu, nebo ráno v předvečer volna (odlet až od 16:00): zpět se nehledá
  const day = ymdPlus(341);
  for (const [to, only] of [['NAP', { outDays: [(weekday(day) + 1) % 7] }], ['CTA', { depAfter: { date: day, time: '16:00' } }]]) {
    const s = tpStub([row('PRG', to, day, 900), row(to, 'PRG', ymdPlus(345), 900)]);
    try {
      const r = await search({ from: ['ap:PRG'], radiusKm: 0, to: [`ap:${to}`], dateFrom: ymdPlus(340), dateTo: ymdPlus(347), trip: 'return', nightsMin: 3, nightsMax: 5, kmRate: 0, ...only });
      assert.ok(s.oneWay().length && s.oneWay().every((sp) => sp.get('origin') === 'PRG'), `${to}: jen let tam`);
      assert.equal(r.groups.length, 0);
    } finally {
      s.stub.restore();
    }
  }
});

test('výpadek při dohledání: zpáteční ceny platí dál, zdroj jen „část dotazů selhala“', async () => {
  resetTravelpayouts();
  const [d, b] = [ymdPlus(281), ymdPlus(285)];
  // Bratislava zpáteční cenu má, Vídeň ne – její jednosměrný dotaz skončí výpadkem
  const { stub } = tpStub([row('BTS', 'ALC', d, 2900, b)], (sp) => (sp.get('one_way') === 'true' ? 500 : 200));
  try {
    const r = await search({ from: ['ap:VIE'], radiusKm: 60, to: ['ap:ALC'], dateFrom: ymdPlus(280), dateTo: ymdPlus(283), trip: 'return', nightsMin: 3, nightsMax: 5, kmRate: 0 });
    const st = r.providers[0];
    assert.equal(r.top[0].flightCzk, 2900);
    assert.equal(st.state, 'partial');
    assert.equal(st.outage, 'partial');
    assert.match(st.error, /výpadek|neodpovídá|vynecháno/);
  } finally {
    while (cache.inflight.size) await new Promise((res) => setTimeout(res, 20));
    stub.restore();
    resetTravelpayouts();
  }
});

test('výpadek zpátečních dotazů i dohledání: hláška „1/2 dotazů selhalo…“ zůstane jako dřív', async () => {
  resetTravelpayouts();
  // Bratislava: zpáteční dotaz výpadek (pojistka); Vídeň zpáteční cenu nemá a její dohledání skončí výpadkem taky
  const { stub } = tpStub([], (sp) => (sp.get('origin') === 'BTS' || sp.get('one_way') === 'true' ? 500 : 200));
  try {
    const r = await search({ from: ['ap:VIE'], radiusKm: 60, to: ['ap:FAO'], dateFrom: ymdPlus(290), dateTo: ymdPlus(292), trip: 'return', nightsMin: 3, nightsMax: 5, kmRate: 0 });
    const st = r.providers[0];
    assert.deepEqual([st.state, st.outage], ['partial', 'partial']);
    assert.match(st.error, /^1\/2 dotazů selhalo: Aviasales má výpadek \(HTTP 500\)/);
  } finally {
    while (cache.inflight.size) await new Promise((res) => setTimeout(res, 20));
    stub.restore();
    resetTravelpayouts();
  }
});

// Strop: podstrčený zdroj s explore a daily (bez sítě a tempa API) – kolik dvojic a dotazů se dohledá
function fakeTp(perRoute, withReturn = () => false) {
  const daily = [];
  const leg = (from, to, date) => makeLeg({ provider: 'travelpayouts', from, to, dep: `${date}T08:00:00`, czk: 1000, currency: 'CZK', live: false, bookUrl: `https://www.aviasales.com/search/${from}${to}` });
  return {
    daily,
    p: {
      id: 'travelpayouts', name: 'Aviasales (test)', live: false,
      async stations() { return null; },
      async routes() { return null; },
      callsPerRoute: () => perRoute,
      async explore({ origin, destination, dateFrom }) {
        return withReturn(origin, destination) ? [makeTrip(leg(origin, destination, dateFrom), leg(destination, origin, addDays(dateFrom, 3)), { combinedCzk: 2500 })] : [];
      },
      async daily({ from, to, dateFrom }) {
        daily.push(`${from}-${to}`);
        return [leg(from, to, dateFrom)]; // zpět od prvního dne návratu = nejmenší počet nocí
      },
    },
  };
}

test('strop: dvojic bez zpáteční ceny nejvýš jako letišť v okruhu (8), v pořadí hledání i z přestupních letišť; nejvýš 100 dotazů navíc', async () => {
  const q = { from: ['ap:PRG'], radiusKm: 150, to: ['ap:LHR', 'ap:LGW', 'ap:STN', 'ap:LTN', 'ap:LCY', 'ap:SEN'], dateFrom: ymdPlus(300), dateTo: ymdPlus(303), trip: 'return', nightsMin: 3, nightsMax: 5, kmRate: 0 };
  // 5 letišť v okruhu × 6 v Londýně = 30 dvojic, prohledá se 16; zpáteční cenu mají jen dvojice z Prahy
  const short = fakeTp(1, (o) => o === 'PRG');
  const r = await search(q, () => {}, { providers: [short.p] });
  const lon = new Set(q.to.map((x) => x.slice(3)));
  const outs = short.daily.filter((x) => !lon.has(x.slice(0, 3)));
  assert.equal(outs.length, 8, `jen 8 dvojic: ${outs.join(' ')}`);
  assert.ok(outs.every((x) => !x.startsWith('PRG-')), 'dvojice se zpáteční cenou bez dotazů navíc');
  assert.equal(short.daily.length, 16, 'tam i zpět u každé');
  assert.ok(r.top.some((t) => !t.combined) && r.top.some((t) => t.combined), 'složené i zpáteční vedle sebe');
  // dlouhé období (27 dotazů na dvojici: 13 měsíců tam + 14 zpět) → jen 3 dvojice = 81 dotazů; víc než 100 nikdy
  for (const per of [1, 6, 7, 12, 13, 20, 27]) {
    const f = fakeTp(per);
    await search({ ...q, dateFrom: ymdPlus(310), dateTo: ymdPlus(313) }, () => {}, { providers: [f.p] });
    const pairs = f.daily.length / 2;
    assert.equal(pairs, Math.min(8, Math.floor(100 / (2 * per))), `${per} dotazů na směr`);
    assert.ok(f.daily.length * per <= 100, `${f.daily.length * per} dotazů navíc`);
  }
  // strop dvojic = počet letišť v okruhu (MAX_ORIGINS): se 3 letišti 3 dvojice
  const was = config.maxOrigins;
  config.maxOrigins = 3;
  try {
    const f = fakeTp(1, (o) => o === 'PRG');
    await search({ ...q, dateFrom: ymdPlus(320), dateTo: ymdPlus(323) }, () => {}, { providers: [f.p] });
    assert.equal(f.daily.length, 6, `3 dvojice tam i zpět: ${f.daily.join(' ')}`);
  } finally {
    config.maxOrigins = was;
  }
  // dálkový cíl (testeři: Hurghada): dohledají se i dvojice z přestupních letišť v okolí, ne jen z Prahy
  const far = fakeTp(1);
  await search({ from: ['ap:PRG'], radiusKm: 0, to: ['ap:HRG'], dateFrom: ymdPlus(330), dateTo: ymdPlus(333), trip: 'return', nightsMin: 3, nightsMax: 5, kmRate: 0 }, () => {}, { providers: [far.p] });
  assert.deepEqual(far.daily.filter((x) => x.endsWith('-HRG')).sort(), ['BER-HRG', 'MUC-HRG', 'PRG-HRG', 'VIE-HRG']);
  // skutečný zdroj: dotazy na směr = den, nebo měsíce (stejně jako explore a daily)
  assert.equal(travelpayouts.callsPerRoute('2027-03-05', '2027-03-05'), 1);
  assert.equal(travelpayouts.callsPerRoute('2027-01-20', '2027-03-05'), 3);
});
