// Náhled karty „Dnes na cestě“ ve Shrnutí cesty: tlačítko u věty o kartě (trip.js #sumNowBtn, jen do dne před odjezdem
// vlastní cesty) ukáže kartu 1. dne cesty tímtéž kódem jako Přehled (app.js nowPreview → tripNow / nowParts / nowCard) –
// bez aktivních tlačítek, bez id skutečné karty, bez slibu upozornění. Klasické skripty přes node:vm jako
// test/ontrip.test.js (funkce z app.js podle jména), „dnes“ pevně přes Date v kontextu – cesty z fixtures jsou
// v listopadu 2026.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { lisbon, italy, vienna, plannerOnly } from './fixtures/trips-now.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const APP = read('public/js/app.js');
const pick = (...names) => names.map((n) => {
  const m = APP.match(new RegExp(`^(const ${n} = (?:.*\\{\\n[\\s\\S]*?^\\};|.*)|function ${n}\\([^\\n]*\\}|function ${n}\\([\\s\\S]*?^\\})$`, 'm'));
  assert.ok(m, `app.js: ${n}`);
  return m[0];
}).join('\n');
// Letsi nic neposílá (CLAUDE.md: žádná upozornění na telefon) – jako test/cesty-zpetna-vazba.test.js
const PROMISE = /upozorn|notifik|připom|pošlu|pošle|dám (ti )?vědět|ozvu/i;
const LABEL = '<b>Náhled</b> – takhle to uvidíš na Přehledu na začátku 1. dne cesty';

function load(today) {
  const T0 = Date.parse(today);
  const ctx = { URLSearchParams, TextEncoder, TextDecoder, btoa, atob, console, navigator: { clipboard: { writeText: async () => {} } } };
  ctx.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [T0])); } static now() { return T0; } };
  // časovače se jen zapíšou, samy neproběhnou: čekající uložení do Mých cest (Trip.autoSoon do 1,2 s) je pak vidět
  const timers = new Map();
  let tid = 0;
  Object.assign(ctx, { __timers: timers, setTimeout: (f) => (timers.set(++tid, f), tid), clearTimeout: (id) => { timers.delete(id); } });
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(pick('esc', 'enc', 'flag', 'ikona', 'safeUrl', 'cssUrl', 'pad', 'fmtYMD', 'fmtDate', 'czk'), ctx, { filename: 'app-helpers.js' });
  vm.runInContext(`var S = { trips: [] }, __els = {}, __toasts = [];
    var $ = (s) => (__els[s] ||= { innerHTML: '', value: '', remove() {} });
    var $$ = () => []; var go = () => {}; var save = () => {}; var toast = (m, k) => { __toasts.push([m, k]); }; var confirm = () => true;
    var byIso = { PT: { cs: 'Portugalsko' }, IT: { cs: 'Itálie' }, AT: { cs: 'Rakousko' } }; var PACK = ['Pas'];`, ctx, { filename: 'stubs.js' });
  vm.runInContext(read('public/js/data.js').match(/^const (WC|wIco)=.*$/gm).join('\n'), ctx, { filename: 'data.js' });
  for (const f of ['ics.js', 'planshare.js', 'weather.js', 'backup.js', 'trip.js', 'places.js']) vm.runInContext(read(`public/js/${f}`), ctx, { filename: f });
  vm.runInContext(pick('todayLocal', 'daysTo', 'inDays', 'okYmd', 'ymdPlus', 'wallAt', 'ridesOf', 'dtPlus', 'rideOn', 'tripGround', 'tripLegs', 'tripZone', 'tripBack', 'tripNow', 'tripWiz', 'tripRows', 'pastRows', 'nowParts',
    'hmTxt', 'dowLbl', 'canCopy', 'doGen', 'rideAhead', 'nowCard', 'nwTick', 'nowPreview'), ctx, { filename: 'app-now.js' });
  return ctx;
}
/** Shrnutí cesty t → HTML; tlačítko a místo náhledu jako prvky s tím, co na nich obsluha mění. */
function summary(c, t) {
  c.__els['#sumNowBtn'] = { textContent: 'Ukázat náhled', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  c.__els['#sumNowBox'] = { hidden: true, innerHTML: '' };
  c.S.trip = t;
  c.Trip.render();
  return c.__els['#tripStep'].innerHTML;
}
const BTN = '<button type="button" class="linkbtn" id="sumNowBtn" aria-expanded="false" aria-controls="sumNowBox">Ukázat náhled</button>';
const BOX = '<div class="sum-nowbox" id="sumNowBox" hidden></div>';
const sp = (s) => String(s).replace(/\u00a0/g, ' ');

test('Shrnutí: „Ukázat náhled“ jen do dne před odjezdem vlastní cesty – ne v den odjezdu ani během cesty, ne u proběhlé, ne u cizí sdílené, ne na papíře', () => {
  const at = (today, t) => summary(load(today), t);
  // před cestou i den před odjezdem (časy tak, aby datum sedělo v každé časové zóně zařízení)
  for (const today of ['2026-11-01T10:00:00Z', '2026-11-11T09:00:00Z']) {
    const h = at(today, lisbon());
    assert.ok(h.includes(` ${BTN}</p>${BOX}</div><div class="sum-side">`), today);
    assert.equal((h.match(/id="sumNowBtn"/g) || []).length, 1);
    // text tlačítka z vykreslené stránky (texty-letsi.md: tlačítko ~22 znaků, bez emoji); „Skrýt náhled“ v testu níž
    const label = /id="sumNowBtn"[^>]*>([^<]*)<\/button>/.exec(h)[1];
    assert.ok(label.length <= 22 && !/\p{Extended_Pictographic}/u.test(label), label);
  }
  // v den odjezdu (už po odletu) a během cesty věta zůstane, náhled ne: skutečná karta je na Přehledu a náhled
  // zamrzlý o půlnoci by ukazoval odpočet k letu, který už odletěl
  for (const today of ['2026-11-12T12:00:00Z', '2026-11-13T10:00:00Z']) {
    const on = at(today, lisbon());
    assert.match(on, /<p class="faint sum-now">[^]*?<\/p><\/div><div class="sum-side">/, today);
    assert.doesNotMatch(on, /sumNowBtn|sumNowBox/, today);
  }
  // proběhlá a cizí sdílená cesta: ani věta, ani náhled
  for (const h of [at('2026-12-01T10:00:00Z', lisbon()), at('2026-11-01T10:00:00Z', lisbon({ shared: { on: '2026-10-30' } }))]) {
    assert.match(h, /<div class="card step-card sum-tl">/);
    assert.doesNotMatch(h, /sum-now|sumNowBtn/);
  }
  const css = read('public/css/trip.css');
  // tisk: tlačítka i náhled pryč
  assert.match(css, /@media print\{\n {2}#view-trip \.btn,#view-trip button,[^}]*#view-trip \.sum-now,#view-trip \.sum-nowbox,[^}]*\{display:none !important\}/);
  // náhled čárkovaně (nesplete se se skutečnou kartou) a s vybledlými neaktivními tlačítky; odkaz ve větě s plochou pro prst
  assert.match(css, /^\.sum-nowbox \.now-card\{[^}]*border-style:dashed/m);
  assert.match(css, /^\.sum-nowbox button:disabled\{opacity:\.5;cursor:default\}/m);
  assert.match(css, /^p\.sum-now>\.linkbtn\{[^}]*padding:4px 0\}/m);
});

test('náhled = karta z Přehledu pro 1. den cesty (půlnoc v místě odjezdu): program, ubytování, spoje, bez aktivních tlačítek', () => {
  // odlet z New Yorku: karta ukáže i místní čas (jiná zóna než Praha) – doplněný stejně jako na Přehledu
  const ny = () => { const t = lisbon(); Object.assign(t.flight.out, { from: 'JFK', fromTz: 'America/New_York' }); return t; };
  for (const [name, mk, mid, head, cd, clock] of [
    ['Lisabon', lisbon, '2026-11-12T00:00:00+01:00', 'Dnes na cestě · den 1 z 6 · <b>Lisabon</b>', 'za 6 h 25 min'],
    ['Itálie', italy, '2026-11-10T00:00:00+01:00', 'Dnes na cestě · den 1 z 9 · <b>Milán</b>', 'za 7 h'],
    ['Vídeň', vienna, '2026-11-04T00:00:00+01:00', 'Dnes na cestě · den 1 z 5 · <b>Vídeň</b>', 'za 6 h 1 min'],
    ['z New Yorku', ny, '2026-11-12T00:00:00-05:00', 'Dnes na cestě · den 1 z 6 · <b>Lisabon</b>', 'za 6 h 25 min', '0:00'],
  ]) {
    const c = load('2026-11-01T10:00:00Z'), t = mk();
    // jiná uložená cesta ve stejných dnech: náhled je jen o téhle (Přehled by z ní měl hlavní kartu nebo „také dnes“)
    c.S.trips.push(plannerOnly({ name: 'Sintra s kamarády', dest: 'Sintra' }));
    summary(c, t);
    c.window.Trip.saveToPlanner({ stay: true, gated: true });
    const e = c.S.trips.find((y) => y.tripId === t.created), btn = c.__els['#sumNowBtn'], box = c.__els['#sumNowBox'];
    btn.onclick();
    assert.equal(box.hidden, false, name);
    assert.deepEqual([btn.attrs['aria-expanded'], btn.textContent], ['true', 'Skrýt náhled']);
    const lbl = `<p class="faint sum-now"><span class="rh-app">${LABEL}</span><span class="web-only rh-web" hidden>${LABEL.replace('na Přehledu', 'na úvodní stránce')}</span></p>`;
    assert.ok(box.innerHTML.startsWith(lbl), box.innerHTML.slice(0, 300));
    const card = box.innerHTML.slice(lbl.length);
    // tentýž kód jako karta na Přehledu v tu chvíli: kromě id, popisku pro čtečku, neaktivních tlačítek a doplněného
    // odpočtu a hodin beze změny
    const now = Date.parse(mid), x = c.tripNow([e], now), p = c.nowParts(x, now);
    assert.equal(card.replace('aria-label="Náhled karty Dnes na cestě"', 'aria-label="Dnes na cestě"').replace(/<button disabled /g, '<button ').replace(/<b data-nw="(cd|clock)">[^<]*<\/b>/g, '<b data-nw="$1"></b>'), c.nowCard(x, p).replace(' id="nowCard"', ''), name);
    assert.ok(sp(card).includes(head), sp(card).slice(0, 400));
    assert.ok(sp(card).includes(`<b data-nw="cd">${cd}</b>`), name);
    assert.equal((/<b data-nw="clock">([^<]*)<\/b>/.exec(card) || [])[1], clock, name);
    assert.doesNotMatch(card, /Sintra|nw-also/, name);
    // obsah 1. dne: všechny řádky toho dne (nic ještě neproběhlo) a zítřek
    const rows = p.rows.map((r) => r[0]);
    assert.ok(rows.length >= 3 && rows.every((d) => d === e.start), name);
    assert.ok(!card.includes('nw-past') && card.includes('<li class="nw-next">'), name);
    // bez id skutečné karty (ta může být zároveň na Přehledu), všechna tlačítka neaktivní, odkazy do map zůstanou
    assert.ok(!card.includes('id="nowCard"') && card.includes('role="region" aria-label="Náhled karty Dnes na cestě"'));
    const b = card.match(/<button [^>]*>/g) || [];
    assert.ok(b.length >= 2 && b.every((s) => s.startsWith('<button disabled ')), b.join('\n'));
    assert.doesNotMatch(box.innerHTML, PROMISE);
  }
  // odpočet a hodiny: náhled i karta na Přehledu (renderNow každou minutu) z jednoho nwTick
  assert.match(pick('renderNow'), /v = nwTick\(p\);[^]*cd\.textContent = v\.cd;[^]*clock\.textContent = v\.clock;/);
  // Lisabon: cesta na letiště, let, metro do města, hotel a program; před odletem „zbývá sbalit“
  const c = load('2026-11-01T10:00:00Z');
  summary(c, lisbon());
  c.__els['#sumNowBtn'].onclick();
  const h = sp(c.__els['#sumNowBox'].innerHTML), ico = [...h.matchAll(/<li(?: class="nw-past")?><span class="nw-i">([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(ico, ['🚪', '🚆', '🛫', '🚇', '🏨', '📍']);
  assert.ok(h.includes('Hotel Lisboa Centro') && h.includes('PRG → LIS'), h);
  assert.ok(h.includes('<div class="nw-todo">🧾 Před cestou zbývá sbalit 1 · <button disabled type="button" class="linkbtn" data-nw-plan="0">odškrtat v plánu →</button></div>'), h);
});

test('náhled: znovu klepnutím zavřít; neuloženou cestu nejdřív uloží; poškozená cesta jen hláškou', () => {
  const c = load('2026-11-01T10:00:00Z');
  summary(c, lisbon());
  assert.equal(c.S.trips.length, 0);
  const btn = c.__els['#sumNowBtn'], box = c.__els['#sumNowBox'];
  // cesta se do Mých cest ukládá sama (autoSave) – klepnutí dřív ji uloží hned, náhled je ze záznamu jako karta
  btn.onclick();
  assert.equal(c.S.trips.length, 1);
  assert.equal(c.S.trips[0].auto, true);
  assert.equal(box.hidden, false);
  btn.onclick();
  assert.deepEqual([box.hidden, btn.attrs['aria-expanded'], btn.textContent], [true, 'false', 'Ukázat náhled']);
  btn.onclick();
  assert.deepEqual([box.hidden, btn.attrs['aria-expanded'], btn.textContent], [false, 'true', 'Skrýt náhled']);
  assert.equal(c.S.trips.length, 1, 'bez kopie');
  // úprava, jejíž uložení do Mých cest teprve čeká (Trip.autoSoon do 1,2 s – např. po změně v „Před cestou“): klepnutí
  // ho dokončí hned a náhled úpravu ukáže
  btn.onclick();
  c.S.trip.stay.name = 'Casa Alfama';
  const n0 = c.__timers.size;
  c.Trip.autoSoon();
  assert.equal(c.__timers.size, n0 + 1, 'uložení čeká');
  btn.onclick();
  assert.ok(box.innerHTML.includes('Casa Alfama') && !box.innerHTML.includes('Hotel Lisboa Centro'), box.innerHTML);
  assert.equal(c.__timers.size, n0, 'čekající uložení je hotové');
  assert.equal(c.S.trips.length, 1, 'bez kopie');
  // záznam, ze kterého karta nejde sestavit: náhled se neotevře, řekne to hláška
  summary(c, c.S.trip);
  c.S.trips[0].start = 'zítra';
  c.__els['#sumNowBtn'].onclick();
  assert.deepEqual([c.__els['#sumNowBox'].hidden, c.__els['#sumNowBtn'].attrs['aria-expanded']], [true, undefined]);
  assert.deepEqual([...c.__toasts.at(-1)], ['Náhled teď nejde ukázat', 'err']);
  assert.equal(c.nowPreview({ start: 'zítra' }), '');
});

test('novinka: náhled karty Dnes na cestě s ikonou Letsi, bez slibu upozornění', () => {
  const wn = vm.runInNewContext(APP.match(/^const WHATS_NEW = (\[[\s\S]*?^\]);/m)[1]);
  const [ic, title, txt, id] = wn[0];
  assert.equal(id, APP.match(/^const WN_ID = '([^']+)';/m)[1]);
  assert.equal(ic, 'misto');
  assert.ok(title.length <= 30 && !/\p{Extended_Pictographic}/u.test(title), title);
  assert.match(txt, /<b>Ukázat náhled<\/b>/);
  assert.doesNotMatch(title + txt, PROMISE);
});
