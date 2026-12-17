// Cesty po zpětné vazbě testerů: úvod neslibuje ceny hotelů (na letsi.cz bez zdroje cen je jen ubytování v místě
// a hledání u partnerů – a úvod se kreslí dřív, než přijde /api/health) a o kartě „Dnes na cestě“ (app.js nowCard) říká
// předem úvod Cest, Shrnutí i hláška po uložení – bez slibu upozornění, která Letsi neposílá. Ubytování bez zdroje cen
// (hledání u partnerů nahoře, bez návodu pro provozovatele) hlídá test/xotelo.test.js.
// Klasické skripty přes node:vm jako v ux-pruvodce-shrnuti.test.js (zástupný DOM).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const NOW_APP = 'Od 2 dnů před odjezdem ti nahoře na Přehledu ukážu, co tě ten den čeká – i bez signálu.';
const NOW_WEB = 'Od 2 dnů před odjezdem ti nahoře na úvodní stránce ukážu, co tě ten den čeká – i bez signálu.';
const NOW_HTML = `<span class="rh-app">${NOW_APP}</span><span class="web-only rh-web" hidden>${NOW_WEB}</span>`;
const TOAST_NOW = 'Uloženo v Mých cestách – na cestě ukážu, co tě čeká, i bez signálu';
// Letsi nic neposílá (CLAUDE.md: žádná upozornění na telefon) – věta o kartě to nesmí slibovat
const PROMISE = /upozorn|notifik|připomen|pošlu|dám vědět/i;

function loadTrip() {
  const ctx = { window: { scrollTo() {}, myTrips() {} }, URLSearchParams, TextEncoder, TextDecoder, btoa, atob, console };
  vm.createContext(ctx);
  vm.runInContext(read('public/js/ics.js'), ctx, { filename: 'ics.js' });
  const helpers = read('public/js/app.js').match(/^const (esc|safeUrl|pad|fmtYMD|fmtDate|czk) = .*$/gm);
  vm.runInContext(`const Ics = window.Ics;\n${helpers.join('\n')}
    var S = { trips: [] }, __els = {}, __toasts = [];
    var $ = (s) => (__els[s] ||= { innerHTML: '', value: '', remove() {}, scrollIntoView() {} });
    var $$ = () => [];
    var go = () => {}; var save = () => {}; var flag = (cc) => '[' + cc + ']';
    var toast = (msg, kind, ms) => { __toasts.push([msg, ms]); };
    var confirm = () => false; var say = () => {};
    var byIso = { PT: { cs: 'Portugalsko' } }; var PACK = ['Pas'];`, ctx, { filename: 'app-helpers.js' });
  vm.runInContext(read('public/js/trip.js'), ctx, { filename: 'trip.js' });
  return ctx;
}
const leg = (from, to, date) => ({ from, to, date, dep: `${date}T10:00:00`, arr: `${date}T12:00:00`, hasTime: true, carrierName: 'Demo Air', provider: 'demo-air' });
const lisbon = (o = {}, from = 60, to = 65) => ({
  v: 1, created: 1767225600000, adults: 2, bags: 'none', nightsOneWay: 3, booked: {}, step: 'summary', ground: {}, verifiedAt: 1,
  flight: { out: leg('PRG', 'LIS', day(from)), back: leg('LIS', 'PRG', day(to)), flightCzk: 5000, groundCzk: 0, bagCzk: 0 },
  dest: { label: 'Lisabon', country: 'Portugalsko', cc: 'PT', lat: 38.72, lon: -9.14 }, stay: null, car: null, plan: null, ...o,
});
const plain = (x) => JSON.parse(JSON.stringify(x));

test('úvod Cest: ubytování bez slibu cen hotelů, poslední krok „Na cestě“ o kartě Dnes na cestě (aplikace i web)', () => {
  const c = loadTrip();
  c.S.trip = null;
  c.window.Trip.render();
  const h = c.__els['#tripRoot'].innerHTML;
  const steps = [...h.matchAll(/<li><span>[^<]*<\/span><div><b>([^<]*)<\/b><small>(.*?)<\/small><\/div><\/li>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(steps.map((s) => s[0]), ['Let', 'Ubytování', 'Auto', 'Program', 'Shrnutí', 'Na cestě']);
  const stay = steps[1][1];
  // na počítači (1440 px) na jeden řádek jako dřív – s „na tvoje dny“ zůstalo na druhém řádku samotné „dny.“
  assert.equal(stay, 'Hotely a penziony v místě a odkazy na Booking, Airbnb a další.');
  // bez zdroje cen (čistý režim) Letsi ceny hotelů neukazuje; úvod neví, jaký režim server má
  assert.doesNotMatch(stay, /cen/i);
  assert.equal(steps[5][1], NOW_HTML);
  assert.match(h, /<li><span>📍<\/span><div><b>Na cestě<\/b><small>[^]*?<\/small><\/div><\/li>\s*<\/ol><\/div>$/, 'poslední krok seznamu');
  assert.doesNotMatch(steps[5][1], PROMISE);
  // počítač: delší seznam vpravo (přes 3 řádky mřížky) natáhne jen poslední řádek – fotka, „Kam chceš jet?“ a Vlastní
  // cesta vlevo zůstanou těsně pod sebou jako s pěti kroky
  assert.match(read('public/css/desktop.css'), /\n {2}\.trip-intro\{[^}]*grid-template-rows:auto auto 1fr;[^}]*\}\n {2}\.trip-intro>\.trip-hero\{grid-column:1;grid-row:1;/);
  assert.match(read('public/css/desktop.css'), /\.trip-intro>\.trip-steps\{grid-column:2;grid-row:1\/span 3;/);
});

test('Shrnutí: pod Průběhem cesty věta o kartě Dnes na cestě – ne u proběhlé ani u cizí sdílené cesty', () => {
  const c = loadTrip();
  const sum = (t) => { c.S.trip = t; c.window.Trip.render(); return c.__els['#tripStep'].innerHTML; };
  const h = sum(lisbon());
  const tl = /<div class="card step-card sum-tl"><h3>[^]*?<\/h3>([^]*?)<\/div><div class="sum-side">/.exec(h);
  assert.ok(tl, 'karta Průběh cesty');
  // před cestou s tlačítkem náhledu karty (test/nahled-dnes-na-ceste.test.js)
  assert.ok(tl[1].endsWith(`<p class="faint sum-now">${NOW_HTML} <button type="button" class="linkbtn" id="sumNowBtn" aria-expanded="false" aria-controls="sumNowBox">Ukázat náhled</button></p><div class="sum-nowbox" id="sumNowBox" hidden></div>`), tl[1].slice(-400));
  assert.equal((h.match(/sum-now\b/g) || []).length, 1);
  // proběhlá cesta na Přehled nepřijde; sdílená až po „Uložit do Mých cest“
  for (const t of [lisbon({}, -30, -25), lisbon({ shared: { on: '2026-10-01' } })]) {
    const x = sum(t);
    assert.match(x, /<div class="card step-card sum-tl">/);
    assert.doesNotMatch(x, /sum-now|na Přehledu ukážu/);
  }
  // probíhající cesta (odjezd včera) ji pořád má
  assert.match(sum(lisbon({}, -1, 4)), /<p class="faint sum-now">/);
  // web: věta pro web se ukáže místo věty pro aplikaci jen ve web*.css
  for (const f of ['desktop-web.css', 'mobile-web.css']) assert.match(read(`public/css/${f}`), /\n {2}\.sum-now \.rh-web\{display:inline\}\n/, f);
  assert.match(read('public/css/trip.css'), /@media print\{[^}]*#view-trip \.sum-now,/);
});

test('uložení cesty: hláška řekne o kartě na cestě (do ~70 znaků) – ne u proběhlé cesty a ne z karty samotné', () => {
  const c = loadTrip();
  const saved = (t, o = { stay: true }) => { c.S.trip = t; c.__toasts.length = 0; c.window.Trip.saveToPlanner(o); return plain(c.__toasts); };
  // nová i už uložená cesta jednou hláškou (pravidla textů Letsi: toast do ~70 znaků, vzor „Uloženo – …“)
  assert.deepEqual(saved(lisbon()), [[TOAST_NOW, 5000]]);
  assert.deepEqual(saved(c.S.trip), [[TOAST_NOW, 5000]]);
  assert.ok(TOAST_NOW.length <= 70, `${TOAST_NOW.length}: ${TOAST_NOW}`);
  assert.doesNotMatch(TOAST_NOW, PROMISE);
  // sdílená cesta po „Uložit do Mých cest“ je vlastní – přijde na Přehled
  c.S.trips = [];
  assert.deepEqual(saved(lisbon({ shared: { on: '2026-10-01' } })), [[TOAST_NOW, 5000]]);
  c.S.trips = [];
  assert.deepEqual(saved(lisbon({}, -30, -25)), [['Cesta uložena do Mých cest', null]]);
  // uložení z karty na Přehledu (app.js nowUnsaved): karta se hned překreslí na Dnes na cestě
  c.S.trips = [];
  assert.deepEqual(saved(lisbon({}, 1, 6), { stay: true, now: true }), [['Cesta uložena do Mých cest', null]]);
});

test('okno cesty na cestě: „Dnes na cestě“ s ikonou Letsi, ne s emoji v nadpisu', () => {
  const app = read('public/js/app.js');
  assert.match(app, /<div class="live-h">\$\{ikona\('misto'\)\} Dnes na cestě · den \$\{live\.day\} z \$\{live\.days\}<\/div>/);
  assert.doesNotMatch(app, /class="live-h">📍/);
  // karta na Přehledu už ikonu Letsi má (nowCard)
  assert.match(app, /<div class="nw-h">\$\{ikona\('misto'\)\} /);
});

test('ubytování na úzkém telefonu (320, 360 px): mřížka partnerů (v čistém režimu nahoře) v jednom sloupci', () => {
  // ve dvou sloupcích se názvy a popisky lámaly uprostřed slova (320 px „Booking.|com“, „Hostelwo|rld“, 360 px „Booking.co|m“)
  assert.match(read('public/css/trip.css'), /\n@media\(max-width:374px\)\{\.link-grid\.compact\{grid-template-columns:1fr\}\}\n/);
});
