// Web na počítači v prohlížeči (public/css/desktop-web.css): lišta nahoře a patička jen od 1024 px a jen mimo
// nainstalovanou aplikaci. Telefon a aplikace musí zůstat pixel po pixelu stejné – v prohlížeči to dokládá
// scripts/snimky.mjs (CI prohlížeč nemá), tady statické pojistky, na kterých to srovnání stojí, a ceník Kam teď levně.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const WEB = '(min-width:1024px) and (display-mode: browser)';
const html = read('public/index.html');
const css = read('public/css/desktop-web.css');
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const cssFiles = readdirSync(new URL('public/css/', root)).filter((f) => f.endsWith('.css'));
const jsFiles = readdirSync(new URL('public/js/', root)).filter((f) => f.endsWith('.js'));

/** Pravidla mimo @media bloky (stejně jako test/desktop.test.js) – nejvyšší úroveň má být prázdná. */
function topLevel(src) {
  const s = noComments(src);
  let depth = 0, out = '';
  const media = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '{') {
      if (depth === 0) { const head = out.slice(out.lastIndexOf('}') + 1).trim(); media.push(head); out += '{'; }
      depth++;
    } else if (c === '}') { depth--; if (depth === 0) out += '}'; } else if (depth === 0) out += c;
  }
  return { rest: out.replace(/[^{}]*\{\}/g, (m) => m.trim()).replace(/[{}]/g, '').trim(), media };
}

/** Obaly jen pro web v index.html: { tag, attrs, inner } – vnitřek podle párování značek stejného jména. */
function webOnly() {
  return [...html.matchAll(/<(\w+)([^>]*\bclass="[^"]*\bweb-only\b[^"]*"[^>]*)>/g)].map((m) => {
    const tag = m[1], start = m.index + m[0].length, re = new RegExp(`<${tag}\\b|</${tag}>`, 'g');
    re.lastIndex = start;
    let depth = 1, end = start;
    for (let t; depth && (t = re.exec(html));) { depth += t[0][1] === '/' ? -1 : 1; end = t.index; }
    return { tag, attrs: m[2], inner: html.slice(start, end) };
  });
}

test('1: desktop-web.css je poslední styl a jeho media vynechá telefon i nainstalovanou aplikaci', () => {
  const links = [...html.matchAll(/<link rel="stylesheet" href="(css\/[^"]+)"(?: media="([^"]*)")?>/g)];
  assert.equal(links.at(-1)[1], 'css/desktop-web.css');
  assert.equal(links.at(-1)[2], WEB);
});

test('2: desktop-web.css má všechna pravidla v @media (min-width:N) and (display-mode: browser), N ≥ 1024', () => {
  const { rest, media } = topLevel(css);
  assert.equal(media.reduce((r, m) => r.replace(m, ''), rest).trim(), '', 'pravidla mimo @media');
  assert.ok(media.length >= 1);
  // celá hlavička: navíc smí být jen „and (min-/max-width/height:Npx)“ – čárka (seznam media) by pustila i jiné okno
  const head = /^@media \(min-width:(\d+)px\) and \(display-mode: browser\)(?: and \((?:min|max)-(?:width|height):\d+px\))*$/;
  for (const m of media) assert.ok(Number((head.exec(m) || [])[1]) >= 1024, m);
});

// web na telefonu (mobile-web.css) má stejná pravidla obalu – hlídá test/mobile-web.test.js
const WEB_CSS = ['desktop-web.css', 'mobile-web.css'];

test('3: display-mode: browser je v CSS jen v desktop-web.css a mobile-web.css', () => {
  for (const f of cssFiles) if (!WEB_CSS.includes(f)) assert.doesNotMatch(read(`public/css/${f}`), /display-mode:\s*browser/, f);
});

test('4: obal web-only má vždy hidden a jeho třídy ani id nestylují jiné soubory (jinak by se ukázal na telefonu)', () => {
  for (const f of cssFiles) if (!WEB_CSS.includes(f)) assert.doesNotMatch(noComments(read(`public/css/${f}`)), /\.web-only(?![\w-])/, f);
  const wraps = webOnly();
  assert.ok(wraps.length >= 3, wraps.map((w) => w.attrs).join(' | '));
  const names = new Set();
  for (const { attrs } of wraps) {
    assert.match(attrs, /\shidden(\s|$)/, attrs);
    for (const c of /class="([^"]*)"/.exec(attrs)[1].split(/\s+/)) if (c !== 'web-only') names.add('.' + c);
    const id = /\sid="([^"]+)"/.exec(attrs); if (id) names.add('#' + id[1]);
  }
  for (const f of cssFiles.filter((x) => !WEB_CSS.includes(x))) {
    const src = noComments(read(`public/css/${f}`));
    for (const n of names) assert.doesNotMatch(src, new RegExp(`\\${n[0]}${n.slice(1)}(?![\\w-])`), `${f}: ${n}`);
  }
});

test('5: JS se ptá na web jen dotazy WEB_MQ a WEBM_MQ v app.js, stejnými jako media odkazů', () => {
  const hits = jsFiles.flatMap((f) => [...read(`public/js/${f}`).matchAll(/display-mode: browser/g)].map(() => f));
  // WEB_MQ (počítač) a WEBM_MQ (telefon, test/mobile-web.test.js)
  assert.deepEqual(hits, ['app.js', 'app.js']);
  assert.match(read('public/js/app.js'), new RegExp(`^const WEB_MQ = '${WEB.replace(/[()]/g, '\\$&')}';$`, 'm'));
});

test('6: JS na obalu web-only nemění hidden (schovává ho jen chybějící desktop-web.css)', () => {
  for (const f of jsFiles) {
    const src = read(`public/js/${f}`);
    assert.doesNotMatch(src, /\$\('#webWatch'\)[^;]*\.hidden\s*=/, f);
    assert.doesNotMatch(src, /\.web-only[^;]*\.hidden\s*=/, f);
  }
  // #webWatch kreslí jen updateWatchBadges: žádné hidden ani přes proměnnou nebo removeAttribute
  const fl = read('public/js/flights.js'), blk = fl.slice(fl.indexOf("const ww = $('#webWatch')"), fl.indexOf('function observeSeen'));
  assert.ok(blk.length > 50, 'blok #webWatch v updateWatchBadges');
  assert.doesNotMatch(blk, /\.hidden\b|(?:remove|toggle|set)Attribute\('hidden'/);
});

test('7: odkazy lišty a patičky vedou na existující sekce (NAV v app.js)', () => {
  const nav = /^const NAV = \[([\s\S]*?)\]\];/m.exec(read('public/js/app.js'))[1];
  const ids = new Set([...nav.matchAll(/\['([a-z]+)', '/g)].map((m) => m[1]));
  const views = webOnly().flatMap((w) => [...w.inner.matchAll(/data-view="([^"]+)"/g)].map((m) => m[1]));
  assert.ok(views.length >= 10, views.join(', '));
  for (const v of views) assert.ok(ids.has(v), v);
});

test('8: první dítě lišty zůstává <div> s nadpisem sekce (flights.css .topbar>div:first-child na telefonu)', () => {
  assert.match(html, /<header class="topbar">\s*<div>\s*<div class="page-title" id="pageTitle">/);
});

test('9: nadpis „Kam [kukátko] to bude?“ jen na webu (webNow – WEB_MQ nebo WEBM_MQ), aplikace má statický z index.html', () => {
  const app = read('public/js/app.js');
  const hits = app.split('\n').filter((l) => l.includes('heroGreet'));
  assert.equal(hits.length, 1, hits.join('\n'));
  assert.match(hits[0], /^if \(webNow\(\)\) \{ /);
  // web = počítač nebo telefon v prohlížeči; jiné dotazy (aplikace) nadpis nedostanou
  assert.match(app, /^const webNow = \(\) => matchMedia\(WEB_MQ\)\.matches \|\| matchMedia\(WEBM_MQ\)\.matches;$/m);
  // kukátko mezi slovy, „to bude?“ hned za ním ve vlastním <span> (desktop-web.css #heroGreet>.kuk-host+span – na druhý řádek)
  assert.match(hits[0], /'Kam <span class="kuk-host[^"]*" aria-hidden="true"><\/span> <span>to bude\?<\/span>'/);
  assert.match(css, /#heroGreet>\.kuk-host\+span\{flex-basis:100%/);
  assert.match(html, /<h1 id="heroGreet">Kam poletíme\?<\/h1>/);
  // kukátko se připojí do připraveného místa mezi slovy (kukatko.js hostPrehled), ne před nadpis
  assert.match(read('public/js/kukatko.js'), /var e = h\.querySelector\('\.kuk-host'\);/);
});

test('10: heroExtra – Kdy, Kdo a zaškrtávátka z hlavičky jdou do hledání jen, když jsou vidět', () => {
  const fl = read('public/js/flights.js');
  const fn = /^ {2}function heroExtra\(\) \{\n[\s\S]*?\n {2}\}$/m.exec(fl);
  assert.ok(fn, 'heroExtra v flights.js');
  const c = { window: {} };
  vm.createContext(c);
  for (const f of ['recs.js', 'searchhelp.js']) vm.runInContext(read(`public/js/${f}`), c);
  const run = (els) => {
    Object.assign(c, { SearchHelp: c.window.SearchHelp, $: (s) => els[s] ?? null, today: () => '2026-11-28', paxNow: () => ({ adults: 3, children: 1, infants: 0 }) });
    return JSON.parse(JSON.stringify(vm.runInContext(`${fn[0]}\nheroExtra()`, c)));
  };
  const box = { '#heroGround': { checked: false }, '#heroDirect': { checked: true } }, web = { ...box, '#heroPax': { offsetParent: {} } };
  // Kdy skryté (aplikace na počítači) → hledání z Přehledu beze změny
  assert.deepEqual(run({ ...box, '#heroWhen': { offsetParent: null, value: '2027-01' } }), {});
  assert.deepEqual(run(box), {});
  assert.deepEqual(run({ ...web, '#heroWhen': { offsetParent: {}, value: '2027-01' } }),
    { dateMode: 'flex', dFrom: '2027-01-01', dTo: '2027-01-31', adults: 3, children: 1, infants: 0, ground: false, directOnly: true });
  // Kdykoliv: termín výchozí (defaultForm), jen cestující a zaškrtávátka
  assert.deepEqual(run({ ...web, '#heroWhen': { offsetParent: {}, value: '' } }), { adults: 3, children: 1, infants: 0, ground: false, directOnly: true });
  // aplikace na telefonu: vidět jen Kdy – skryté Kdo a zaškrtávátka nepřepíšou cestující ani volby z Letů
  assert.deepEqual(run({ ...box, '#heroPax': { offsetParent: null }, '#heroWhen': { offsetParent: {}, value: '2027-01' } }),
    { dateMode: 'flex', dFrom: '2027-01-01', dTo: '2027-01-31' });
  assert.deepEqual(run({ ...box, '#heroPax': { offsetParent: null }, '#heroWhen': { offsetParent: {}, value: '' } }), {});
  // odeslání: přečíst ještě na Přehledu (po go('flights') pole vidět nejsou) a až za prefsOf (ten by vrátil minulé cestující)
  assert.match(fl, /const ex = heroExtra\(\);[^\n]*\n\s*go\('flights'\);\n\s*setForm\(\{ \.\.\.defaultForm\(\), \.\.\.prefsOf\(S\.form\), from: heroFrom\.items, to: heroTo\.items, \.\.\.ex \}\);/);
  // pole jen pro web až za Kam: na druhé pole formuláře se váže šířka našeptávače (desktop-flights.css .hs-field:nth-child(2))
  const form = html.slice(html.indexOf('id="heroSearch"'), html.indexOf('</form>', html.indexOf('id="heroSearch"')));
  assert.ok(form.indexOf('id="heroTo"') < form.indexOf('<div class="hs-when" hidden><div class="hs-field">'));
  assert.ok(form.indexOf('id="heroTo"') < form.indexOf('<div class="web-only" hidden><div class="hs-field">'));
  // Kdy i v aplikaci na telefonu: obal hs-when ukáže flights.css jen v nainstalované aplikaci (web kreslí mobile-web.css), Kdo zůstává web-only
  assert.match(form, /<div class="hs-when" hidden><div class="hs-field"><span class="hs-lab" aria-hidden="true">Kdy<\/span>/);
  assert.match(read('public/css/flights.css'), /@media \(max-width:1023px\) and \(display-mode: standalone\)\{\n {2}\.hero-search2>\.hs-when\{display:contents\}/);
  assert.match(read('public/css/desktop-web.css'), /#heroBox \.hero-search2>:is\(\.web-only,\.hs-when\)\{display:contents\}/);
});

test('11: hledání z hlavičky větou, tipem i čipem Kamkoliv bere Kdy, Kdo a zaškrtávátka (heroExtra), věta má přednost', () => {
  const fl = read('public/js/flights.js');
  const fns = ['smartDirect(p, ex = {})', 'smartRun(hit, from, ex = {})'].map((sig) => {
    const i = fl.indexOf(`\n  function ${sig} {`);
    assert.ok(i > 0, sig);
    return fl.slice(i, fl.indexOf('\n  }\n', i) + 4);
  }).join('');
  const c = { window: {} };
  vm.createContext(c);
  vm.runInContext(read('public/js/searchhelp.js'), c);
  // minulé hledání: 2 dospělí, s cestou na letiště, i s přestupy; výchozí termín příští 2 měsíce
  const run = (p, ex, directSmart = false) => {
    let out = null;
    Object.assign(c, {
      SearchHelp: c.window.SearchHelp, S: { form: {}, home: { from: [{ id: 'ap:PRG' }] }, directSmart },
      defaultForm: () => ({ adults: 2, children: 0, infants: 0, ground: true, directOnly: false, dateMode: 'flex', dFrom: '2026-12-06', dTo: '2027-01-28' }),
      prefsOf: () => ({ adults: 2, ground: true, directOnly: false }), go() {}, setForm: (f) => { out = f; }, fromInput: { items: [{}] }, startSearch() {}, askFrom() {},
    });
    vm.runInContext(`${fns}\nsmartRun(${JSON.stringify({ sm: { patch: p }, to: [], from: [], miss: [] })}, [], ${ex ? JSON.stringify(ex) : 'undefined'})`, c);
    const { adults, children, ground, directOnly, dFrom, dTo } = out;
    return { adults, children, ground, directOnly, dFrom, dTo };
  };
  const hero = { dateMode: 'flex', dFrom: '2027-01-01', dTo: '2027-01-31', adults: 3, children: 1, infants: 0, ground: false, directOnly: true };
  // „k moři“ (věta bez termínu a lidí): leden, 3 + 1, bez cesty na letiště, jen přímé – jako v hlavičce
  assert.deepEqual(run({ minTemp: 22 }, hero), { adults: 3, children: 1, ground: false, directOnly: true, dFrom: '2027-01-01', dTo: '2027-01-31' });
  // „v květnu pro 4“: termín a lidé z věty přebijí Kdy a Kdo; zaškrtnuté přímé lety zůstanou
  assert.deepEqual(run({ dFrom: '2027-05-01', dTo: '2027-05-31', adults: 4 }, hero), { adults: 4, children: 1, ground: false, directOnly: true, dFrom: '2027-05-01', dTo: '2027-05-31' });
  // minulá věta chtěla přímé lety (smartDirect je pro další větu vypne) – zaškrtávátko v hlavičce je drží
  assert.equal(run({}, hero, true).directOnly, true);
  // nezaškrtnuté, ale věta „jen přímé“ → přímé
  assert.equal(run({ directOnly: true }, { ...hero, directOnly: false }).directOnly, true);
  // telefon, aplikace a pole Kam v Letech (ex = {}): beze změny proti dřívějšku
  assert.deepEqual(run({ minTemp: 22 }), { adults: 2, children: 0, ground: true, directOnly: false, dFrom: '2026-12-06', dTo: '2027-01-28' });
  assert.equal(run({}, undefined, true).directOnly, false);
  // napojení: Enter v Kam, tip v prázdném Kam i příklad věty pod hledáním dostanou heroExtra
  assert.match(fl, /smart: \{ run: hit => smartRun\(hit, heroFrom\.items, heroExtra\(\)\), tips: \(\) => smartTips\(\(\) => heroFrom\.items, heroExtra\) \}/);
  assert.match(fl, /\n {4}smartRun\(hit, heroFrom\.items, heroExtra\(\)\);\n {2}\}/);
  // čip „Kamkoliv z …“ hledá jako Najít lety (Odkud z hlavičky, ne z minulého hledání) a jméno bere z Odkud
  assert.match(fl, /\$\('#heroAnyBtn'\)\.onclick = \(\) => \{ heroTo\.input\.value = ''; heroTo\.set\(\[\]\); \$\('#heroSearch'\)\.requestSubmit\(\); \};/);
  assert.match(fl, /one = heroFrom\.items\.length === 1 && homeWord\(heroFrom\.items\[0\]\), g = one && doGen\(one\)/);
});

/** Ceník Kam teď levně (flights.js radarWebH, radarAns, radarTab) v node:vm se skutečnými Pins a SearchHelp a pomocníky z app.js / flights.js. */
function cenik() {
  const app = read('public/js/app.js'), fl = read('public/js/flights.js');
  const line = (src, re) => { const m = re.exec(src); assert.ok(m, String(re)); return m[0]; };
  const ctx = { console };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['searchhelp', 'offershare', 'pins']) vm.runInContext(read(`public/js/${f}.js`), ctx, { filename: `${f}.js` });
  const fn = fl.slice(fl.indexOf('  /** Nadpis ceníku na webu'), fl.indexOf('  /** Ceník: řádek'));
  vm.runInContext([line(app, /^const esc = .*$/m), line(app, /^const czk = .*$/m), line(app, /^const dowLbl = .*$/m), line(app, /^const doGen = [^]*?^\};$/m), line(fl, /const CACHE_NOTE = .*$/m),
    line(fl, /const radarOrient = .*$/m), line(fl, /const nightsTxt = .*$/m), line(fl, /const radarFound = .*$/m),
    "const flag = cc => '[' + cc + ']', byIso = { IT: { cs: 'Itálie' }, PT: { cs: 'Portugalsko' }, PL: { cs: 'Polsko' } };",
    "var radarSort = 'trip';", fn, 'Object.assign(globalThis, { radarWebH, radarAns, radarTab, radarFound });'].join('\n'), ctx);
  return ctx;
}

test('12: ceník – cena i s cestou, odpověď a Pistácie u nejlevnější úplné, Nalezeno jen známé, řádky přes data-rt', () => {
  const c = cenik(), now = Date.now();
  const x = (o) => ({ cc: 'IT', from: 'PRG', to: 'FCO', d1: '2027-03-05', d2: '2027-03-08', prov: 'ryanair', ...o });
  const items = [
    x({ id: 'a', label: 'Řím', czk: 800, gc: 300, ac: 100, st: 0, cr: 'Ryanair' }), // i s cestou 1 200, živá cena → čas radaru
    x({ id: 'm', label: 'Skrytý', czk: 100, gc: 0, ac: 0 }), // v 🙈 – radarShown ho vynechá, index 1 se v ceníku neobjeví
    x({ id: 'b', label: 'Lisabon', cc: 'PT', czk: 700, prov: 'travelpayouts', oc: 1 }), // bez dopravy (starší karta), orientační
    x({ id: 'c', label: 'Krakov', cc: 'PL', czk: 900, gc: 80, ac: 40, st: 1, cr: 'TAP', fa: now - 2 * 36e5 }), // 1 020
  ];
  const r = { at: now, items }, q = { payload: { adults: 2 } }, shown = [0, 2, 3].map((i) => ({ x: items[i], i }));
  const nb = (s) => s.replace(/ /g, ' ');
  // odpověď pod nadpisem: nejlevnější úplný součet, na řazení nezávisí
  assert.equal(nb(c.radarAns(shown, q)), '<p class="rtab-ans">Nejlevněji Krakov za 1 020 Kč, i s cestou na letiště.</p><p class="rtab-side">Za osobu při 2 cestujících, tam i zpět, vč. poplatků a daní.</p>');
  const out = c.radarTab(r, q, shown);
  assert.match(out, /^<div class="radar-tab web-only" hidden>/, 'obal web-only s hidden – na telefonu a v aplikaci skrytý');
  assert.doesNotMatch(out, /data-ri\b/, 'data-ri patří kartám (radarWx, návrat fokusu)');
  assert.deepEqual([...out.matchAll(/data-rt="(\d+)"/g)].map((m) => m[1]), ['3', '0', '2'], 'podle ceny i s cestou, neúplná na konci, indexy do r.items');
  assert.match(nb(out), /<th class="r on" aria-sort="ascending">Celkem i s cestou<span aria-hidden="true"> ↓<\/span><\/th>/);
  assert.match(out, /<thead><tr><th aria-hidden="true"><\/th><th>Cíl/, 'sloupec vlajek bez záhlaví pro čtečku');
  const rows = out.split('<tr data-rt=').slice(1).map(nb);
  assert.match(rows[0], /<b class="ans">1 020 Kč<\/b><span class="s">letenka 900 \+ cesta 120<\/span><\/td>/, 'Pistácie jen u odpovědi');
  assert.match(rows[0], /1 přestup · TAP/);
  assert.match(rows[0], /data-rfa="\d+">(před 2 h|včera)</, 'před 2 h, mezi půlnocí a 2. hodinou ráno včera');
  assert.match(rows[1], /přímý · Ryanair/);
  assert.match(rows[1], /data-rfa="\d+">před chvílí</, 'živá cena bez fa: čas hledání radaru');
  assert.doesNotMatch(rows[1], /class="ans"/);
  assert.match(rows[2], /<b><small>aspoň<\/small> 700 Kč<\/b><span class="s">letenka 700<\/span><span class="s">cestu neznám<\/span>/, 'neúplný součet je dolní mez, ne „~“ (přibližně)');
  assert.match(rows[2], />orientačně<\/span>/, 'orientační cena bez času: žádné vymyšlené „před 2 h“');
  assert.doesNotMatch(rows[2], /data-rfa|přímý|přestup/, 'přestupy ani dopravce, které zdroj nedal, se nevymýšlejí');
  assert.match(nb(out), /pod sedadlo – kabinový kufr a kufr k odbavení bývají u aerolinky za příplatek/);
  assert.match(out, /pod sedadlo – /, 'pomlčka nezačne řádek');
  assert.match(out, /aria-pressed="true">i s cestou<\/button><button type="button" data-rs="ticket" aria-pressed="false">/);
  // ze včerejška „včera“, ne „před 26 h“; cena z 23:50 je po půlnoci dál „před 15 min“
  const y = new Date(now); y.setDate(y.getDate() - 1); y.setHours(12, 0, 0, 0);
  assert.equal(c.radarFound(+y), 'včera');
  assert.equal(c.radarFound(now - 15 * 6e4), 'před 15 min');
  assert.equal(c.radarFound(0), '');
  // podle letenky: velké číslo je letenka (tu známe u všech – neúplná nejde na konec), pod ním cena i s cestou, bez Pistácie
  vm.runInContext("radarSort = 'ticket';", c);
  const t = c.radarTab(r, q, shown), trows = t.split('<tr data-rt=').slice(1).map(nb);
  assert.deepEqual([...t.matchAll(/data-rt="(\d+)"/g)].map((m) => m[1]), ['2', '0', '3']);
  assert.match(trows[0], /<b>700 Kč<\/b><span class="s">cestu neznám<\/span><\/td>/);
  assert.match(trows[2], /<b>900 Kč<\/b><span class="s">i s cestou 1 020<\/span><\/td>/);
  assert.doesNotMatch(t, /class="ans"/, 'Pistácie patří jen ceně i s cestou');
  assert.match(nb(t), /<th class="r on" aria-sort="ascending">Letenka<span aria-hidden="true"> ↓<\/span><\/th>/);
  assert.match(t, /data-rs="ticket" aria-pressed="true"/);
  // chybí jen cesta z letiště do města (server bez dat o příletu): odpověď to říká přesně, řádek ve vlastním krátkém řádku
  const noArr = [x({ label: 'Řím', czk: 800, gc: 300 }), x({ label: 'Bari', czk: 600, gc: 500 })].map((o, i) => ({ x: o, i }));
  assert.equal(nb(c.radarAns(noArr, {})).split('</p>')[0], '<p class="rtab-ans">Nejlevnější letenka: Bari za 600 Kč. Cestu z letiště do města k ní zatím neznám.');
  assert.match(nb(c.radarTab(r, {}, noArr)), /<b>800 Kč<\/b><span class="s">i s cestou aspoň 1 100<\/span><span class="s">bez cesty do města<\/span>/);
  vm.runInContext("radarSort = 'trip';", c);
  assert.match(nb(c.radarTab(r, {}, noArr)), /<b><small>aspoň<\/small> 1 100 Kč<\/b><span class="s">letenka 800 \+ cesta 300<\/span><span class="s">bez cesty do města<\/span>/);
  assert.match(nb(c.radarAns([{ x: items[2], i: 2 }], {})), /Cestu na letiště k ní zatím neznám/);
  // nadpis: 2. pád jen jistý, „ze“ před s/z/š/ž, víc míst výčtem, okruh 0 km bez „a okolí“
  const pl = (...n) => n.map((label) => ({ label }));
  assert.equal(c.radarWebH(pl('Praha'), 200), 'Kam teď levně z Prahy a okolí');
  assert.equal(c.radarWebH(pl('Praha'), undefined), 'Kam teď levně z Prahy a okolí', 'bez uloženého okruhu výchozích 200 km');
  assert.equal(c.radarWebH(pl('Žilina'), 100), 'Kam teď levně ze Žiliny a okolí');
  assert.equal(c.radarWebH(pl('Brno', 'Vídeň'), 200), 'Kam teď levně: Brno, Vídeň a okolí');
  assert.equal(c.radarWebH(pl('Praha'), 0), 'Kam teď levně z Prahy');
  // třídy ceníku stylují jen styly webu (desktop-web.css, mobile-web.css) – jinak by se v aplikaci ukázal nebo rozbil;
  // .rh-web (věta pro web v úvodu Cest a ve Shrnutí) mimo ně = aplikace by ukázala obě věty
  for (const f of cssFiles.filter((n) => !WEB_CSS.includes(n))) assert.doesNotMatch(noComments(read(`public/css/${f}`)), /\.(radar-tab|rtab|rh-app|rh-web)(?![\w-])/, f);
});

test('13: konec Přehledu (.web-home) – podnebí jen na webu, „Kam?“ s předvolbou Svátky, poctivé texty', () => {
  const app = read('public/js/app.js');
  const body = (n) => app.slice(app.indexOf(`function ${n}(`), app.indexOf('\n}\n', app.indexOf(`function ${n}(`)));
  // tabulku za teplem (a s ní /api/climate přes seasonOf) kreslí jen web – telefon a aplikace ji nevidí
  const warm = body('renderWarm');
  assert.match(warm, /seasonOf\(m, 'web', /);
  assert.equal(app.replace(warm, '').match(/renderWarm\(\)/g).length, 1, 'renderWarm jen z renderWebHome');
  assert.match(body('renderWebHome'), /if \(webNow\(\)\) renderWarm\(\);/);
  assert.match(warm, /Recs\.warmRows\(COUNTRIES, season, m, \d+\)\.filter\(r => Recs\.POPULAR\.has\(r\.cc\)\)/);
  // Kamkoliv na termín víkendu i s předvolbou délky (Flights.searchTo ji propustí – test/lety-form.test.js)
  assert.match(body('renderWebHome'), /Flights\.searchTo\(\[\], \{ \.\.\.SearchHelp\.holidayDates\(lws\[\+b\.dataset\.lw\], todayLocal\(\)\), len: 'holiday' \}\)/);
  assert.match(body('renderDash'), /\n  renderWebHome\(\);$/);
  // „Kam?“ hledá jen na dny víkendu: víkend od dneška (Vánoce od čt 24. 12. 2026) by dal odlet od zítřka do dneška –
  // Flights.formTo takový rozsah zahodí a hledalo by se ve výchozích 2 měsících
  const sctx = { window: {} };
  vm.runInNewContext(read('public/js/searchhelp.js'), sctx);
  const SH = sctx.window.SearchHelp, lwsOf = vm.runInNewContext(`(SearchHelp, todayLocal) => ${/const lws = (SearchHelp\.longWeekends\([^\n]*?\)), ys =/.exec(body('renderWebHome'))[1]}`, {});
  for (let d = '2026-12-01'; d <= '2027-12-31'; d = SH.addDays(d, 1)) {
    const lws = lwsOf(SH, () => d);
    assert.equal(lws.length, 5, d);
    for (const lw of lws) { const h = SH.holidayDates(lw, d); assert.ok(h.dFrom <= h.dTo && h.dTo > d, `${d}: ${lw.name} ${h.dFrom}–${h.dTo}`); }
  }
  // texty: provize jen podmíněně přes About.earnings (CLAUDE.md), čas nálezu ceny radar nezná, žádný slib upozornění
  const wh = webOnly().find((w) => /\bweb-home\b/.test(w.attrs));
  assert.ok(wh && wh.inner.includes('Časté otázky'), 'obal .web-home');
  const txt = wh.inner + warm + body('renderWebHome');
  assert.doesNotMatch(txt, /provizi|provize|kdy jsem ji našel/i);
  // hlídání: tlačítko Hlídat nad výsledky (#ssWatch – formulář se po hledání sbalí), kontrola jen při otevřeném Letsi a nejvýš
  // jednou za 6 h (alerts.js CFG); odstavec stojí na Přehledu, jehož název web nikde neukazuje („na této stránce“), a vidí ho
  // i web v telefonu (mobile-web.css), kde upozornění nepřijde nikdy (notifOk 'phone')
  assert.match(wh.inner, /Nad výsledky hledání klikni na Hlídat – cenu pak zkontroluji, když Letsi otevřeš \(nejvýš jednou za 6&nbsp;hodin\), a&nbsp;co zlevnilo, uvidíš nahoře na této stránce\. Žádný e-mail; upozornění v&nbsp;prohlížeči si můžeš zapnout jen na počítači\./);
  assert.match(wh.inner, /včetně poplatků a daní[^<]*Kabinový kufr a kufr k&nbsp;odbavení si aerolinky obvykle účtují zvlášť/);
  // celý řádek tabulky klikem v JS, ne ::after přes <tr>: Safari <tr> za obal absolutně umístěných prvků nebere
  assert.doesNotMatch(noComments(css), /\.wh-row::after|\.wh-tab tr\{position:relative/);
  assert.match(warm, /\$\('#whWarmRows'\)\.onclick = e => \{/);
});

test('14: Lety, Objevuj a průvodce pod lištou – pás hlavičky začíná na lince lišty, stín lišty kroků kryje mezeru nad ní', () => {
  const c = noComments(css);
  // pás Pistácie se vytáhne o horní odsazení obsahu na linku lišty, jen když je v sekci první: v HTML je, ale trip.js
  // nad něj za běhu vkládá otázku „Proč začínáš znovu?“ (afterbegin) – stálý záporný okraj by ji překryl
  const pad = /\.content\{padding-top:(\d+)px\}/.exec(c)[1];
  assert.match(c, new RegExp(`:root\\[data-brand="letsi"\\] \\.fl-hero:first-child\\{margin-top:-${pad}px\\}`));
  assert.doesNotMatch(c, /\.fl-hero\{[^}]*margin-top:-/);
  assert.match(read('public/js/trip.js'), /Count\.ask\(\$\('#view-flights'\), \{ id: 'restart'[^}]*at: 'afterbegin'/);
  assert.match(html, /<section class="view" id="view-flights">\s*(?:<!--[^]*?-->\s*)?<div class="fl-hero" id="flHero">/);
  assert.match(html, /<section class="view" id="view-explore">\s*<div id="exploreRoot"><\/div>/);
  assert.match(read('public/js/places.js'), /root\.innerHTML = `\$\{ex\.place \? '' : `<div class="fl-hero ex-hero"/);
  // lišta kroků stojí N px pod linkou lišty a stín barvy stránky o N px nahoru (rozšířený o N px kvůli rohům) tu mezeru zakrývá
  const gap = /--trip-bar:calc\(80px \+ var\(--web-d\) \+ (\d+)px\)/.exec(c)[1];
  assert.match(c, new RegExp(`#tripRoot>\\.stepbar\\{[^}]*box-shadow:0 -${gap}px 0 ${gap}px var\\(--bg\\)`));
});

test('15: nadpisy Země, Kdy letět a Cesty, Inspirace bez osiřelých karet, režimy plánovače v jednom řádku – jen web', () => {
  const c = noComments(css), view = (id) => html.slice(html.indexOf(`<section class="view" id="view-${id}">`), html.indexOf('</section>', html.indexOf(`id="view-${id}"`)));
  // řádek nadpisu: jen web (web-only + hidden), pro čtečku skrytý (aria-hidden – jméno sekce nese #pageTitle s role=heading)
  // a v každé sekci jeden; žádný druhý h1 vedle h1 ve fotce (app.js pageHeading)
  for (const id of ['countries', 'recommend', 'trip', 'map']) {
    const leads = [...view(id).matchAll(/<p class="([^"]*\bweb-lead\b[^"]*)"([^>]*)>[^<]+<\/p>/g)];
    assert.equal(leads.length, 1, id);
    assert.match(leads[0][1], /\bweb-only\b/, id);
    assert.match(leads[0][2], /\saria-hidden="true"/, id);
    assert.match(leads[0][2], /\shidden(\s|$)/, id);
    assert.doesNotMatch(view(id), /<h1\b/, id);
  }
  // „Kam vyrazit · měsíc“ pod filtry se v řádku Kdy letět neopakuje
  assert.doesNotMatch(/web-lead[^>]*>([^<]+)</.exec(view('recommend'))[1], /Kam vyrazit/);
  assert.match(c, /\.web-lead\{display:block;[^}]*font:600 26px\/1\.2 var\(--letsi-pismo-titulky/);
  // tisk na šířku (A4 přes 1024 px) dostane pravidla webu – řádek na papír nepatří
  assert.match(c, /@media print\{[^{}]*\.web-lead[^{}]*\{display:none\}\}/);
  // filtry Kdy letět (desktop.css, i aplikace): řádek před kartou ji nesmí vyřadit z :first-child
  const dk = noComments(read('public/css/desktop.css'));
  assert.doesNotMatch(dk, /#view-recommend>\.card:first-child/);
  assert.match(dk, /#view-recommend>\.card:first-of-type\{padding/);

  // Inspirace: hranice dotazů na šířku = šířka, do které auto-fill z desktop.css dá C sloupců (C × --card-min + (C − 1) × mezera)
  const min = Number(/--card-min:(\d+)px/.exec(dk)[1]), gap = Number(/\.dest-grid,\.radar-grid\{[^}]*gap:(\d+)px/.exec(dk)[1]);
  const at = (n) => n * min + (n - 1) * gap;
  // nejvyšší blok počítá s 5 sloupci: šestý se do obsahu (--content-max, i na širokém monitoru) nevejde
  for (const m of dk.matchAll(/--content-max:(\d+)px/g)) assert.ok(+m[1] < at(6), `--content-max ${m[1]} px`);
  assert.match(c, /\.ex-insp\{container:insp\/inline-size\}/);
  const blocks = [...c.matchAll(/@container insp ([^{]+)\{\s*\.ex-insp>:nth-child\((\d+)n\+(\d+)\):nth-last-child\(-n\+(\d+)\),\.ex-insp>:nth-child\(\2n\+\3\):nth-last-child\(-n\+\4\)~\*\{display:none\}\s*\}/g)];
  assert.deepEqual(blocks.map((m) => +m[2]), [3, 4, 5]);
  for (const [, cond, a, b, l] of blocks) {
    const C = +a;
    const lo = C === 3 ? '' : `(min-width:${at(C)}px)`, hi = C === 5 ? '' : `(max-width:${at(C + 1) - 0.02}px)`;
    assert.equal(cond.trim(), [lo, hi].filter(Boolean).join(' and '), `${C} sloupce`);
    // výběr podle CSS: první skrytá je karta na pozici i ≡ b (mod C), i ≥ b, mezi posledními l, a za ní všechny
    for (let n = 1; n <= 24; n++) {
      let shown = n;
      for (let i = +b; i <= n; i += C) if (n - i + 1 <= +l) { shown = i - 1; break; }
      assert.equal(shown, n <= C ? n : Math.floor(n / C) * C, `${C} sloupce, ${n} karet`);
    }
  }
  // plánovač: krátké názvy (.m-short) mají všechny režimy; přístupné jméno obsahuje krátký i celý název (WCAG 2.5.3 –
  // na webu a telefonu je vidět krátký, v aplikaci celý)
  const pl = read('public/js/places.js'), obj = (name) => Object.fromEntries([...new RegExp(`const ${name} = \\{([^}]*)\\}`).exec(pl)[1].matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]]));
  const modes = [.../const MODES = \[(.*)\];/.exec(pl)[1].matchAll(/\['(\w+)', '([^']+)'\]/g)];
  const short = obj('MODE_SHORT'), names = obj('MODE_NAME');
  assert.equal(modes.length, 5);
  for (const [, id, long] of modes) {
    const name = (names[id] || long).toLowerCase();
    assert.ok(short[id] && name.includes(short[id].toLowerCase()) && name.includes(long.toLowerCase()), `${id}: ${name}`);
  }
  assert.match(pl, /aria-label="\$\{MODE_NAME\[id\] \|\| l\}"><span class="m-long">\$\{l\}<\/span><span class="m-short">/);
  assert.match(c, /\.ex-plan #exMode\{flex-wrap:nowrap\}/);
  assert.match(c, /\.ex-plan #exMode \.m-long\{display:none\}/);
  assert.match(c, /\.ex-plan #exMode \.m-short\{display:inline\}/);
  // nic z toho mimo desktop-web.css: kontejner Inspirace ani krátké názvy na počítači jinde nejsou (telefon má svoje v trip.css);
  // řádek nadpisu ukazuje ještě web na telefonu (mobile-web.css)
  for (const f of cssFiles.filter((n) => n !== 'desktop-web.css')) {
    const src = noComments(read(`public/css/${f}`));
    assert.doesNotMatch(src, f === 'mobile-web.css' ? /container:insp|@container insp/ : /container:insp|@container insp|\.web-lead/, f);
    if (f.startsWith('desktop')) assert.doesNotMatch(src, /\.m-short\{display:(?!none)/, f);
  }
});

test('16: závěrečná kontrola – hledání bez přetékání, logo s obrysem fokusu, fokus z patičky a Hlídám N, nadpis pro čtečku z řádku .web-lead', () => {
  const c = noComments(css), app = read('public/js/app.js'), fl = read('public/js/flights.js'), trip = read('public/js/trip.js');
  // místa v Odkud/Kam se v buňce posouvají (bez ořezu ležela přes vedlejší pole), posuvník schovaný; tlačítko i bez domova
  // natažené (desktop-flights.css ho přiráží nahoru kvůli čipům v mřížce aplikace)
  assert.match(c, /#heroBox \.hero-search2 \.pi\{[^}]*flex-wrap:nowrap;[^}]*overflow-x:auto;scrollbar-width:none\}/);
  assert.match(c, /#heroBox \.hero-search2 \.pi::-webkit-scrollbar\{display:none\}/);
  assert.match(c, /#heroBox \.hero-search2>\.btn\{align-self:stretch;/);
  // logo: maska jen na ::before – na odkazu by ořízla i obrys :focus-visible
  const logo = /\.web-logo\{([^}]*)\}/.exec(c)[1];
  assert.doesNotMatch(logo, /mask/);
  assert.match(c, /\.web-logo::before\{content:"";position:absolute;inset:0;background:currentColor;\s*-webkit-mask:url\(\.\.\/vendor\/letsi\/letsi-logo-mala-mono\.svg\)/);
  // rozbalovací seznamy: ikona Letsi místo ⚙️ z flights.css (summary je ovládací prvek)
  assert.match(c, /details\.more>summary::before\{content:"";[^}]*mask:url\(\.\.\/vendor\/letsi\/ikony\/plus\.svg\)/);
  assert.match(c, /#moreOpts>summary::before\{[^}]*mask-image:url\(\.\.\/vendor\/letsi\/ikony\/cestujici\.svg\)\}/);
  // Cesty: na webu odkaz na ceník a úvodní stránku (Přehled ani „Kam letět levně“ tam vidět nejsou)
  const steps = /<small><span class="rh-app">(.*?)<\/span><span class="web-only rh-web" hidden>(.*?)<\/span><\/small>/.exec(trip);
  assert.ok(steps, 'trip.js: věta pro aplikaci a pro web');
  assert.equal(steps[2], steps[1].replace('Kam letět levně na Přehledu', 'ceníku Kam teď levně na úvodní stránce'));
  assert.match(c, /\.rh-app\{display:none\}/);
  assert.match(c, /\.trip-steps \.rh-web\{display:inline\}/);
  // Hlídám N: po posunu fokus na nadpis hlídání (jinak by Tab vedl na začátek stránky)
  assert.match(fl, /const h = \$\('#watchHead h2'\); if \(!h\) return; h\.scrollIntoView\(\{ behavior: 'smooth', block: 'start' \}\); h\.tabIndex = -1; h\.focus\(\{ preventScroll: true \}\);/);
  // nadpis pro čtečku na webu (i na telefonu) podle řádku .web-lead aktivní sekce: „Kdy letět“, ne „Doporučení“; aplikace dál NAV
  const line = /^ {2}const wl = \(matchMedia\(WEB_MQ\)\.matches \|\| matchMedia\(WEBM_MQ\)\.matches\) && .*\n {2}if \(wl\) .*$/m.exec(app);
  assert.ok(line, 'app.js go(): nadpis z .web-lead');
  const run = (web, lead, webm = false) => {
    const t = { textContent: 'Doporučení' }, s = { textContent: 'Kam se vyplatí jet právě teď' }, q = [];
    const ctx = vm.createContext({ v: 'recommend', WEB_MQ: WEB, WEBM_MQ: 'webm', matchMedia: (mq) => ({ matches: mq === 'webm' ? webm : web }), $: (sel) => { q.push(sel); return sel === '#pageTitle' ? t : sel === '#pageSub' ? s : lead && { textContent: lead }; } });
    vm.runInContext(line[0], ctx);
    return [t.textContent, s.textContent, q];
  };
  assert.deepEqual(run(true, 'Kdy letět – počasí a sezóna podle měsíce').slice(0, 2), ['Kdy letět', 'počasí a sezóna podle měsíce']);
  assert.equal(run(true, 'Kdy letět – počasí a sezóna podle měsíce')[2][0], '#view-recommend>.web-lead');
  assert.deepEqual(run(true, null).slice(0, 2), ['Doporučení', 'Kam se vyplatí jet právě teď'], 'sekce bez řádku (Přehled, Lety)');
  assert.deepEqual(run(false, 'Kdy letět – x'), ['Doporučení', 'Kam se vyplatí jet právě teď', []], 'telefon a aplikace: DOM se ani neptá');
  assert.deepEqual(run(false, 'Kdy letět – počasí a sezóna podle měsíce', true).slice(0, 2), ['Kdy letět', 'počasí a sezóna podle měsíce'], 'web na telefonu');
  // každý řádek .web-lead má tvar „nadpis – podnadpis“
  for (const m of html.matchAll(/class="web-only web-lead"[^>]*>([^<]+)</g)) assert.match(m[1], /^[^–]+ – [^–]+$/, m[1]);
});

test('video „Koukni, jak funguji“: tlačítko v hlavičce webu a v Další, okno s videem podle orientace, bez internetu věta', () => {
  const app = read('public/js/app.js'), atlas = read('public/css/atlas.css');
  const body = (n) => app.slice(app.indexOf(`function ${n}(`), app.indexOf('\n}\n', app.indexOf(`function ${n}(`)));
  // web: tlačítko v řádce důvěry (web-only) → webAct; aplikace: řádek v Další
  assert.match(html, /<p class="hero-trust web-only" hidden><span>Letenky neprodávám[^<]*<\/span>\s*<button type="button" class="hero-vid" data-act="video"><span class="ico i-prehrat" aria-hidden="true"><\/span> Koukni, jak funguji <span class="hv-len">1:19<\/span><\/button><\/p>/);
  assert.match(body('webAct'), /case 'video': return videoOpen\(\);/);
  assert.match(body('openMore'), /id="moreVid">\$\{ikona\('prehrat'\)\} Koukni, jak funguji/);
  assert.match(body('openMore'), /\$\('#moreVid'\)\.onclick = \(\) => \{ modalClose\(\); videoOpen\(\); \};/);
  // okno: na výšku pro obrazovku na výšku, spuštění hned (klepnutí), chyba načtení → věta místo černého obdélníku
  const vo = body('videoOpen');
  assert.match(vo, /matchMedia\('\(orientation: portrait\)'\)\.matches, f = `video\/jak-letsi-funguje-\$\{t \? '9x16' : '16x9'\}`/);
  assert.match(vo, /navigator\.onLine === false/);
  assert.match(vo, /v\.onerror = /);
  assert.match(vo, /v\.play\(\)\.catch\(/);
  assert.match(vo, /Ceny ve videu jsou jen ukázka\./);
  for (const f of ['16x9.mp4', '16x9.webp', '9x16.mp4', '9x16.webp']) assert.ok(existsSync(new URL(`../public/video/jak-letsi-funguje-${f}`, import.meta.url)), f);
  assert.ok(existsSync(new URL('../public/vendor/letsi/ikony/prehrat.svg', import.meta.url)));
  assert.match(atlas, /\.i-prehrat\{--ico:url\(\.\.\/vendor\/letsi\/ikony\/prehrat\.svg\)\}/);
  // na telefonu z řádky důvěry jen tlačítko (text má jen počítač)
  assert.match(read('public/css/mobile-web.css'), /#heroBox \.hero-trust>span\{display:none\}/);
});
