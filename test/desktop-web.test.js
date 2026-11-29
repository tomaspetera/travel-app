// Web na počítači v prohlížeči (public/css/desktop-web.css): lišta nahoře a patička jen od 1024 px a jen mimo
// nainstalovanou aplikaci. Telefon a aplikace musí zůstat pixel po pixelu stejné – v prohlížeči to dokládá
// scripts/snimky.mjs (CI prohlížeč nemá), tady statické pojistky, na kterých to srovnání stojí.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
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

test('3: display-mode: browser je v CSS jen v desktop-web.css', () => {
  for (const f of cssFiles) if (f !== 'desktop-web.css') assert.doesNotMatch(read(`public/css/${f}`), /display-mode:\s*browser/, f);
});

test('4: obal web-only má vždy hidden a jeho třídy ani id nestylují jiné soubory (jinak by se ukázal na telefonu)', () => {
  for (const f of cssFiles) if (f !== 'desktop-web.css') assert.doesNotMatch(noComments(read(`public/css/${f}`)), /\.web-only(?![\w-])/, f);
  const wraps = webOnly();
  assert.ok(wraps.length >= 3, wraps.map((w) => w.attrs).join(' | '));
  const names = new Set();
  for (const { attrs } of wraps) {
    assert.match(attrs, /\shidden(\s|$)/, attrs);
    for (const c of /class="([^"]*)"/.exec(attrs)[1].split(/\s+/)) if (c !== 'web-only') names.add('.' + c);
    const id = /\sid="([^"]+)"/.exec(attrs); if (id) names.add('#' + id[1]);
  }
  for (const f of cssFiles.filter((x) => x !== 'desktop-web.css')) {
    const src = noComments(read(`public/css/${f}`));
    for (const n of names) assert.doesNotMatch(src, new RegExp(`\\${n[0]}${n.slice(1)}(?![\\w-])`), `${f}: ${n}`);
  }
});

test('5: JS se ptá na web jediným dotazem WEB_MQ v app.js, stejným jako media odkazu', () => {
  const hits = jsFiles.flatMap((f) => [...read(`public/js/${f}`).matchAll(/display-mode: browser/g)].map(() => f));
  assert.deepEqual(hits, ['app.js']);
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

test('9: nadpis „Kam [kukátko] to bude?“ jen na webu (matchMedia(WEB_MQ)), telefon a aplikace mají statický z index.html', () => {
  const app = read('public/js/app.js');
  const hits = app.split('\n').filter((l) => l.includes('heroGreet'));
  assert.equal(hits.length, 1, hits.join('\n'));
  assert.match(hits[0], /^if \(matchMedia\(WEB_MQ\)\.matches\) \{ /);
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
  const box = { '#heroGround': { checked: false }, '#heroDirect': { checked: true } };
  // telefon a nainstalovaná aplikace: obal web-only skrytý (offsetParent null) → hledání z Přehledu beze změny
  assert.deepEqual(run({ ...box, '#heroWhen': { offsetParent: null, value: '2027-01' } }), {});
  assert.deepEqual(run(box), {});
  assert.deepEqual(run({ ...box, '#heroWhen': { offsetParent: {}, value: '2027-01' } }),
    { dateMode: 'flex', dFrom: '2027-01-01', dTo: '2027-01-31', adults: 3, children: 1, infants: 0, ground: false, directOnly: true });
  // Kdykoliv: termín výchozí (defaultForm), jen cestující a zaškrtávátka
  assert.deepEqual(run({ ...box, '#heroWhen': { offsetParent: {}, value: '' } }), { adults: 3, children: 1, infants: 0, ground: false, directOnly: true });
  // odeslání: přečíst ještě na Přehledu (po go('flights') pole vidět nejsou) a až za prefsOf (ten by vrátil minulé cestující)
  assert.match(fl, /const ex = heroExtra\(\);[^\n]*\n\s*go\('flights'\);\n\s*setForm\(\{ \.\.\.defaultForm\(\), \.\.\.prefsOf\(S\.form\), from: heroFrom\.items, to: heroTo\.items, \.\.\.ex \}\);/);
  // pole jen pro web až za Kam: na druhé pole formuláře se váže šířka našeptávače (desktop-flights.css .hs-field:nth-child(2))
  const form = html.slice(html.indexOf('id="heroSearch"'), html.indexOf('</form>', html.indexOf('id="heroSearch"')));
  assert.ok(form.indexOf('id="heroTo"') < form.indexOf('<div class="web-only" hidden><div class="hs-field">'));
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
