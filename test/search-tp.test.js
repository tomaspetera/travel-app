// Travelpayouts v orchestraci: konkrétní cíl, zpáteční letenky se společnou cenou.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stubFetch, ymdPlus } from './helpers.js';

process.env.ATLAS_MOCK = '0';
process.env.RYANAIR_ENABLED = '0';
process.env.WIZZ_ENABLED = '0';
process.env.KIWI_ENABLED = '0';
process.env.TRAVELPAYOUTS_TOKEN = 'test-token';
const { search } = await import('../server/lib/search.js');
const { resetTravelpayouts } = await import('../server/providers/travelpayouts.js');
const { cache } = await import('../server/lib/cache.js');

test('Travelpayouts: dotaz na každou dvojici letišť a měsíc, token v hlavičce, výsledek se společnou cenou', async () => {
  const d1 = ymdPlus(10);
  const d2 = ymdPlus(14);
  const stub = stubFetch((url) => {
    if (!url.startsWith('https://api.travelpayouts.com/')) return { status: 404, body: '{}' };
    const u = new URL(url);
    const o = u.searchParams.get('origin');
    const d = u.searchParams.get('destination');
    return {
      body: {
        success: true,
        data: [{ origin: o, destination: d, origin_airport: o, destination_airport: d, price: o === 'VIE' ? 3200 : 2900, airline: 'OS', flight_number: '451', departure_at: `${d1}T07:00:00+01:00`, return_at: `${d2}T18:00:00+00:00`, transfers: 0, return_transfers: 0, link: `/search/${o}x${d}` }],
      },
    };
  });
  try {
    const r = await search({ from: ['ap:VIE'], radiusKm: 60, to: ['ap:LHR'], dateFrom: ymdPlus(5), dateTo: ymdPlus(20), trip: 'return', nightsMin: 2, nightsMax: 6, kmRate: 0 });
    const tp = stub.calls.filter((c) => c.url.startsWith('https://api.travelpayouts.com/'));
    const months = new Set(tp.map((c) => new URL(c.url).searchParams.get('departure_at')));
    assert.equal(tp.length, 2 * months.size, 'VIE→LHR a BTS→LHR, jednou za měsíc');
    assert.ok(tp.every((c) => c.init.headers['X-Access-Token'] === 'test-token'));
    assert.ok(tp.every((c) => !c.url.includes('test-token')), 'token se neposílá v URL');
    assert.ok(tp.every((c) => new URL(c.url).searchParams.get('market') === 'cz'), 'čte český trh, ne výchozí ruský');
    assert.equal(r.mode, 'route');
    const best = r.top[0];
    assert.equal(best.out.from, 'BTS');
    assert.equal(best.combined, true);
    assert.equal(best.flightCzk, 2900);
    assert.match(best.bookUrl, /^https:\/\/www\.aviasales\.com\/search\/BTSxLHR/);
    assert.equal(r.providers[0].id, 'travelpayouts');
  } finally {
    stub.restore();
  }
});

test('Travelpayouts: když API trh nepřijme, zopakuje dotaz bez něj', async () => {
  const stub = stubFetch((url) => {
    const u = new URL(url);
    if (u.searchParams.get('market')) return { status: 400, body: { success: false, error: 'unknown market' } };
    return { body: { success: true, data: [{ origin: 'PRG', destination: 'LON', origin_airport: 'PRG', destination_airport: 'STN', price: 999, airline: 'FR', flight_number: '1', departure_at: `${ymdPlus(9)}T07:00:00+01:00`, transfers: 0, link: '/search/x' }] } };
  });
  try {
    const r = await search({ from: ['ap:PRG'], radiusKm: 0, to: ['ap:STN'], dateFrom: ymdPlus(5), dateTo: ymdPlus(15), trip: 'oneway', kmRate: 0 });
    assert.equal(r.top[0].flightCzk, 999);
    assert.ok(stub.calls.some((c) => !new URL(c.url).searchParams.get('market')));
  } finally {
    stub.restore();
  }
});

test('Travelpayouts: odmítnutá trasa (HTTP 400) = žádné ceny, ne „dotaz selhal“', async () => {
  resetTravelpayouts(); // výchozí stav jako v provozu: dotazy s trhem cz
  const stub = stubFetch((url) => {
    const u = new URL(url);
    if (u.searchParams.get('destination') === 'LTN') return { status: 400, body: { error: 'destination: invalid value' } };
    return { body: { success: true, data: [{ origin: 'PRG', destination: 'LON', origin_airport: 'PRG', destination_airport: 'STN', price: 1111, airline: 'FR', flight_number: '1', departure_at: `${ymdPlus(105)}T07:00:00+01:00`, transfers: 0, link: '/search/y' }] } };
  });
  try {
    const r = await search({ from: ['ap:PRG'], radiusKm: 0, to: ['ap:STN', 'ap:LTN'], dateFrom: ymdPlus(100), dateTo: ymdPlus(110), trip: 'oneway', kmRate: 0 });
    assert.ok(stub.calls.some((c) => new URL(c.url).searchParams.get('destination') === 'LTN'), 'na LTN se ptal');
    assert.equal(r.top[0].flightCzk, 1111);
    const st = r.providers.find((p) => p.id === 'travelpayouts');
    assert.equal(st.error, null, 'odmítnutá trasa se nehlásí jako chyba');
    assert.equal(st.state, 'done');
    const ltn = stub.calls.filter((c) => new URL(c.url).searchParams.get('destination') === 'LTN').map((c) => new URL(c.url).searchParams.get('market'));
    assert.ok(ltn.includes('cz') && ltn.includes(null), 'zkusil s trhem i bez něj');
    // trh za odmítnutí nemohl → zůstává zapnutý pro další hledání
    stub.calls.length = 0;
    await search({ from: ['ap:PRG'], radiusKm: 0, to: ['ap:STN'], dateFrom: ymdPlus(160), dateTo: ymdPlus(165), trip: 'oneway', kmRate: 0 });
    assert.ok(stub.calls.some((c) => new URL(c.url).searchParams.get('market') === 'cz'));
  } finally {
    stub.restore();
  }
});

test('Travelpayouts ve „Víc měst“: let s přestupem s nemožnou délkou má neznámý přílet a další let nejdřív 24 h po odletu', async () => {
  resetTravelpayouts();
  const d1 = ymdPlus(40);
  const d2 = ymdPlus(41);
  const row = (o, d, day, hm, airline, transfers, min, price) => ({ origin: o, destination: d, origin_airport: o, destination_airport: d, price, airline, flight_number: '1', departure_at: `${day}T${hm}:00+01:00`, transfers, duration_to: min, link: `/search/${o}${d}${hm}` });
  const stub = stubFetch((url) => {
    const u = new URL(url);
    const day = u.searchParams.get('departure_at');
    if (u.searchParams.get('origin') === 'PRG') return { body: { success: true, data: [row('PRG', 'BCN', day, '20:30', 'U2', 1, 185, 1173), row('PRG', 'BCN', day, '10:40', 'VY', 0, 150, 1990)] } };
    return { body: { success: true, data: [row('BCN', 'PRG', day, '07:00', 'FR', 0, 150, 1500), row('BCN', 'PRG', day, '21:30', 'VY', 0, 150, 1700)] } };
  });
  try {
    const r = await search({ trip: 'multi', from: ['ap:PRG'], radiusKm: 0, kmRate: 0, legs: [{ from: ['ap:PRG'], to: ['ap:BCN'], date: d1 }, { from: ['ap:BCN'], to: ['ap:PRG'], date: d2 }] });
    assert.equal(r.mode, 'multi');
    const o1 = r.legs[0].options, o2 = r.legs[1].options;
    const u2 = o1.findIndex((o) => o.out.carrier === 'U2'), vy = o1.findIndex((o) => o.out.carrier === 'VY');
    const early = o2.findIndex((o) => o.out.carrier === 'FR'), late = o2.findIndex((o) => o.out.carrier === 'VY');
    assert.ok(u2 >= 0 && vy >= 0 && early >= 0 && late >= 0, JSON.stringify([u2, vy, early, late]));
    assert.deepEqual([o1[u2].out.arr, o1[u2].out.durationMin, o1[u2].out.arrUnknown], [null, null, true], 'žádný vymyšlený přílet 23:35');
    assert.equal(r.links[0][u2][early].why, 'unknown', 'ráno po večerním odletu s přestupem nenavazuje');
    assert.equal(r.links[0][u2][late], null, 'večer dalšího dne (25 h po odletu) ano');
    assert.equal(r.links[0][vy][early], null, 'přímý let se známým příletem jako dřív');
    assert.ok(r.combos.length && r.combos.every((c) => !(c.picks[0] === u2 && c.picks[1] === early)), 'celá cesta nespojí U2 s ranním letem');
  } finally {
    stub.restore();
  }
});

test('Travelpayouts: výpadek (5xx, síť) nebo 429 → pojistka: další dotazy hned skončí, hlášení česky s odpočtem', async () => {
  // Bez pojistky čekal každý z desítek dotazů „kamkoliv“ (letiště × měsíce) na timeout 2 × 15 s ve sdílené frontě po
  // čtyřech – při zavěšeném API hledání trvalo minuty (1 letiště, 6 měsíců: 63 s) a čekali i ostatní uživatelé.
  const { providerStatus } = await import('../server/providers/index.js');
  const cases = [
    [() => ({ status: 500, body: 'x' }), /výpadek \(HTTP 500\)/, 50, 70],
    [() => { throw new TypeError('fetch failed'); }, /neodpovídá/, 50, 70],
    [() => ({ status: 429, body: '{}', headers: { 'retry-after': '300' } }), /omezuje dotazy/, 290, 310],
  ];
  for (const [i, [answer, why, min, max]] of cases.entries()) {
    resetTravelpayouts();
    const stub = stubFetch(answer);
    // Jen volání Travelpayouts: kurzy měn (open.er-api.com, ECB) se stahují jen poprvé v procesu – test spuštěný
    // samotný (--test-name-pattern) by jinak počítal i je (4 volání navíc).
    const tp = () => stub.calls.filter((c) => c.url.includes('api.travelpayouts.com')).length;
    try {
      // 1 letiště, ~10 měsíců = 11 dotazů; bez pojistky každý (u 5xx a sítě i s opakováním) až k API
      const q = { from: ['ap:PRG'], radiusKm: 0, to: ['anywhere'], dateFrom: ymdPlus(30 + i * 3), dateTo: ymdPlus(330 + i * 3), trip: 'oneway', kmRate: 0 };
      const r = await search(q);
      assert.ok(tp() <= 8, `k API nejvýš první 4 souběžné dotazy (s opakováním), ne všechny: ${tp()}`);
      const st = r.providers.find((p) => p.id === 'travelpayouts');
      assert.equal(st.state, 'error');
      assert.equal(st.outage, 'blocked');
      assert.match(st.error, why);
      assert.doesNotMatch(st.error, /https?:|Timeout/);
      assert.ok(st.retryAfter >= min && st.retryAfter <= max, `odpočet ${st.retryAfter} s`);
      assert.equal(providerStatus().find((p) => p.id === 'travelpayouts').blocked, true);
      // další hledání během pojistky na API vůbec nesáhne
      stub.calls.length = 0;
      await search({ ...q, dateFrom: ymdPlus(31 + i * 3) });
      assert.equal(tp(), 0);
    } finally {
      // Dotazy spící před opakováním hledání přežijí (Promise.all končí první chybou) – počkat na ně, dokud pojistka
      // platí. Jinak by se připojily k dalšímu případu (cache.wrap) a po resetu pojistky šly na skutečné API.
      while (cache.inflight.size) await new Promise((r) => setTimeout(r, 20));
      stub.restore();
    }
  }
  resetTravelpayouts();
});

// Čistý režim (jediný zdroj Travelpayouts) k dálkovému cíli: dřív jen z letišť v okruhu, přestupní letiště v okolí
// (Berlín, Mnichov, Vídeň) hledalo jen Kiwi – res.hubs je přesto uvádělo, takže je prohlížeč ani nenabídl přidat.
function tpAsked(price) {
  const asked = [];
  const stub = stubFetch((url) => {
    if (!url.startsWith('https://api.travelpayouts.com/')) return { status: 404, body: '{}' };
    const u = new URL(url);
    const o = u.searchParams.get('origin');
    const d = u.searchParams.get('destination');
    const day = u.searchParams.get('departure_at');
    const back = u.searchParams.get('return_at');
    asked.push(d ? `${o}-${d}` : o);
    if (!d) return { body: { success: true, data: [] } };
    return { body: { success: true, data: [{ origin: o, destination: d, origin_airport: o, destination_airport: d, price: price(o), airline: 'QR', flight_number: '1', departure_at: `${day}T10:00:00+01:00`, ...(back ? { return_at: `${back}T12:00:00+00:00` } : {}), transfers: 1, return_transfers: 1, link: `/search/${o}${d}` }] } };
  });
  return { asked, stub };
}

test('Travelpayouts k dálkovému cíli: i z přestupních letišť v okolí – výsledek z Vídně s cestou na letiště, res.hubs = odkud se hledalo', async () => {
  resetTravelpayouts();
  const D = ymdPlus(70), B = ymdPlus(80);
  const { asked, stub } = tpAsked((o) => (o === 'VIE' ? 9000 : 15000));
  try {
    const r = await search({ from: ['ap:PRG'], radiusKm: 0, to: ['ap:BKK'], trip: 'return', exactOut: D, exactBack: B, kmRate: 1.1 });
    assert.deepEqual([...new Set(asked)].sort(), ['BER-BKK', 'MUC-BKK', 'PRG-BKK', 'VIE-BKK'], 'z domova i z Berlína, Mnichova a Vídně');
    assert.equal(r.providers.find((p) => p.id === 'travelpayouts').note, null, 'pod stropem nic nevynecháno');
    const vie = r.top.find((t) => t.out.from === 'VIE');
    assert.ok(vie && vie.groundCzk > 0, 'let z Vídně ve výsledku i s cestou na letiště');
    assert.equal(r.origins.find((o) => o.iata === 'VIE')?.hub, true, 'použité přestupní letiště mezi odletovými');
    assert.deepEqual(r.hubs, ['BER', 'MUC', 'VIE'], 'prohledaná přestupní letiště i ta bez levnějšího výsledku');
  } finally {
    stub.restore();
  }
});

test('Travelpayouts k dálkovému cíli: strop 16 dvojic – přednost letiště v okruhu (v pořadí jako dřív), přestupní až za nimi; přestupní nad stropem v res.hubs není', async () => {
  resetTravelpayouts();
  const { asked, stub } = tpAsked(() => 15000);
  const q = { from: ['ap:PRG'], radiusKm: 150, trip: 'return', kmRate: 0 };
  const ap = (codes) => codes.map((x) => 'ap:' + x);
  // kolik dvojic letišť se ptalo z kterého letiště odletu
  const per = (codes) => codes.map((o) => [...new Set(asked)].filter((x) => x.startsWith(o + '-')).length);
  const note = (r) => r.providers.find((p) => p.id === 'travelpayouts').note;
  try {
    // Praha + 150 km: 5 letišť v okruhu, New York 3 letiště → 15 dvojic z okruhu, na přestupní (nejbližší napřed:
    // Berlín, Mnichov, Vídeň) zbude jedna
    const r = await search({ ...q, to: ap(['JFK', 'EWR', 'LGA']), exactOut: ymdPlus(71), exactBack: ymdPlus(81) });
    const ring = r.origins.filter((o) => !o.hub).map((o) => o.iata);
    assert.equal(ring.length, 5, ring.join(' '));
    assert.deepEqual(per([...ring, 'BER', 'MUC', 'VIE']), [3, 3, 3, 3, 3, 1, 0, 0]);
    assert.equal(note(r), 'prohledáno 16 ze 24 kombinací letišť');
    assert.deepEqual(r.hubs, ['BER'], 'z Mnichova a Vídně se nehledalo – prohlížeč je nabídne přidat');
    // 6 letišť v USA: z okruhu 30 dvojic – do stropu jen letiště v okruhu v jejich pořadí, přestupní žádné
    asked.length = 0;
    const r6 = await search({ ...q, to: ap(['JFK', 'EWR', 'LGA', 'BOS', 'IAD', 'ORD']), exactOut: ymdPlus(74), exactBack: ymdPlus(84) });
    assert.deepEqual(per([...ring, 'BER', 'MUC', 'VIE']), [6, 6, 4, 0, 0, 0, 0, 0]);
    assert.equal(note(r6), 'prohledáno 16 ze 48 kombinací letišť');
    assert.deepEqual(r6.hubs, []);
    // blízký cíl (Londýn) přestupní letiště nemá – letiště v pořadí jako dřív, ne podle velikosti
    asked.length = 0;
    await search({ ...q, to: ap(['LHR', 'LGW', 'STN', 'LTN', 'LCY', 'SEN']), exactOut: ymdPlus(76), exactBack: ymdPlus(86) });
    assert.deepEqual(per(ring), [6, 6, 4, 0, 0]);
  } finally {
    stub.restore();
  }
});

test('Travelpayouts do dálkové země: hlavní letiště země ze tří hlavních letišť v okolí (nejvýš 16 dotazů), do blízké jen z domovského', async () => {
  resetTravelpayouts();
  const D = ymdPlus(72), B = ymdPlus(82);
  const { asked, stub } = tpAsked(() => 15000);
  try {
    // Brno + 150 km: BRQ, Bratislava, Vídeň, Pardubice, Ostrava; hlavní = Brno (domov), pak Vídeň a Bratislava
    const q = { from: ['ap:BRQ'], radiusKm: 150, trip: 'return', exactOut: D, exactBack: B, kmRate: 0 };
    const r = await search({ ...q, to: ['cc:TH'] });
    const direct = [...new Set(asked.filter((x) => x.includes('-')))];
    const origins = [...new Set(direct.map((x) => x.slice(0, 3)))].sort();
    assert.deepEqual(origins, ['BRQ', 'BTS', 'VIE'], direct.join(' '));
    const dests = [...new Set(direct.map((x) => x.slice(4)))];
    assert.ok(dests.length >= 2 && direct.length === 3 * dests.length, 'každé hlavní letiště Thajska ze všech tří');
    assert.ok(asked.includes('OSR') && asked.includes('PED'), '„kamkoliv do země“ dál ze všech letišť v okruhu');
    assert.deepEqual(r.hubs, [], 'z přestupních letišť (Budapešť, Mnichov, Berlín) se nehledalo – prohlížeč je nabídne');
    // světadíl (Asie, 12 hlavních letišť): nejdřív všechny z domovského, na hlavní letiště nejvýš 16 dotazů
    asked.length = 0;
    await search({ ...q, to: ['ct:asia'], exactOut: ymdPlus(75), exactBack: ymdPlus(85) });
    const asia = [...new Set(asked.filter((x) => x.includes('-')))];
    assert.equal(asia.length, 16, asia.join(' '));
    assert.equal(asia.filter((x) => x.startsWith('BRQ-')).length, 12);
    asked.length = 0;
    await search({ ...q, to: ['cc:IT'], exactOut: ymdPlus(73), exactBack: ymdPlus(83) });
    const it = [...new Set(asked.filter((x) => x.includes('-')))];
    assert.ok(it.length && it.every((x) => x.startsWith('BRQ-')), 'do Itálie jako dřív jen z domovského: ' + it.join(' '));
  } finally {
    stub.restore();
  }
});
