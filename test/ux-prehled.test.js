// Přehled při první a další návštěvě (UX kontrola před spuštěním): na Odkud se ptá jedno místo (čipy měst pod Odkud
// nahoře, bez skoku stránky), karta souhlasu s měřením je krátká a nepotká se s tipem 💡, Přehled neopakuje vstupy
// (karta 🧳 Naplánuj celou dovolenou, dlaždice Tip na měsíc, tip Kamkoliv vedle Kam letět levně).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const APP = read('js/app.js'), FL = read('js/flights.js'), HTML = read('index.html');
const fn = (src, name) => src.match(new RegExp(`^ {2}function ${name}\\([^\\n]*\\) \\{\\n[\\s\\S]*?^ {2}\\}$`, 'm'))[0];

/* ---------- U2: Odkud jen jednou ---------- */
// zástupný DOM pro paintHomeAsk: kontejner čipů a tlačítka z innerHTML
function homeAsk(home) {
  const el = { hidden: true, firstChild: null, btns: [] };
  Object.defineProperty(el, 'innerHTML', { set(h) { el.btns = [...h.matchAll(/data-hh="([^"]+)">(.*?)<\/button>/g)].map(([, v, t]) => ({ dataset: { hh: v }, text: t, disabled: false })); el.firstChild = el.btns[0] || null; } });
  const calls = [];
  const c = vm.createContext({
    S: { home }, SearchHelp: { HOME_CITIES: [['Praha'], ['Brno'], ['Ostrava'], ['Vídeň'], ['Bratislava']] },
    esc: (s) => String(s), ikona: (n) => `<span class="ico i-${n}" aria-hidden="true"></span>`, $: (s) => (s === '#heroHomeAsk' ? el : null), $$: (s, r) => (r === el ? el.btns : []),
    homeFromChip: (chip, done) => { calls.push(chip); c.lastDone = done; },
  });
  vm.runInContext(`${fn(FL, 'paintHomeAsk')}; ${fn(FL, 'homeChips')}; this.paint = paintHomeAsk;`, c);
  return { el, calls, c };
}

test('U2: bez domova čipy měst a Moje poloha (ikona Letsi) pod Odkud nahoře; s domovem schované', () => {
  const t = homeAsk(null);
  t.c.paint();
  assert.equal(t.el.hidden, false);
  assert.deepEqual(t.el.btns.map((b) => b.text), ['Praha', 'Brno', 'Ostrava', 'Vídeň', 'Bratislava', '<span class="ico i-poloha" aria-hidden="true"></span> Moje poloha']);
  // klepnutí = domov jako dřív z uvítání (homeFromChip); během zjišťování čipy vypnuté, bez polohy zase zapnuté
  t.el.btns[0].onclick();
  assert.deepEqual(t.calls, ['Praha']);
  assert.ok(t.el.btns.every((b) => b.disabled));
  t.c.lastDone(false);
  assert.ok(t.el.btns.every((b) => !b.disabled));
  t.el.btns[5].onclick();
  assert.deepEqual(t.calls, ['Praha', 'geo']);
  // domov nastavený (applyHome → updateHomeChip → paintHomeAsk): čipy pryč
  t.c.S.home = { from: [{ id: 'ap:PRG' }] };
  t.c.paint();
  assert.equal(t.el.hidden, true);
  const h = homeAsk({ from: [{ id: 'ap:PRG' }] });
  h.c.paint();
  assert.equal(h.el.hidden, true);
  assert.equal(h.el.btns.length, 0, 'vracející se uživatel s domovem čipy nedostane');
  const e = homeAsk({ from: [] });
  e.c.paint();
  assert.equal(e.el.hidden, false, 'prázdný domov = bez domova');
});

test('U2: čipy jsou v poli Odkud nahoře, napojené na změnu domova; uvítání se na Odkud neptá', () => {
  const field = HTML.slice(HTML.indexOf('<span class="hs-lab">Odkud</span>'), HTML.indexOf('<span class="hs-lab">Kam'));
  assert.match(field, /id="heroFrom"[\s\S]*<div class="wc-chips hs-home" id="heroHomeAsk" role="group" aria-label="[^"]+" hidden><\/div><\/div>/);
  assert.match(fn(FL, 'updateHomeChip'), /\n {4}paintHomeAsk\(\);\n/);
  assert.match(read('css/atlas.css'), /\.wc-chips\[hidden\]\{display:none\}/);
  const wn = APP.slice(APP.indexOf('function renderWhatsNew()'), APP.indexOf('function helpCard('));
  assert.doesNotMatch(wn, /Odkud letíš\?|wcFrom|data-wch|PlaceInput/);
});

test('U2: po výběru domova stránka neskočí dolů; Kam letět levně se při výběru domova neschová', () => {
  assert.doesNotMatch(fn(FL, 'homeFromChip'), /scrollIntoView/);
  // radarSetup bez domova (homeAsk bez pole Odkud nahoře): okno „Nastavit“ pod nadpisem oddílu – radar nezmizí
  // (bez domova ukazuje výchozí Prahu, test/radar-prvni.test.js)
  const t = homeSetup(null, { edit: false });
  assert.notEqual(t.head.hidden, true);
  assert.match(t.st.html, /Nastav výchozí místo a ukážu ti tu nejlevnější lety z okolí[\s\S]*id="radarGo">Nastavit<\/button><\/div>/);
});

// „Odkud obvykle létáš?“ (radarSetup, změna domova) se zástupným DOM a polem Odkud; SearchHelp skutečný.
// lost = tlačítko, které okno otevřelo, zmizelo i s fokusem (document.activeElement = body); web = počítač (WEB_MQ)
function homeSetup(home, { edit = true, wider = false, lost = false, web = false } = {}) {
  const sh = { window: {} };
  vm.runInNewContext(read('js/searchhelp.js'), sh);
  const host = { btns: [] }, go = { focus() { st.focused++; } }, head = {}, body = {}, st = { focused: 0, said: [], applied: [], geo: [], toast: [] };
  const focus = (n) => ({ focus() { st.focus = n; } });
  Object.defineProperty(host, 'innerHTML', { set(h) { st.html = h; host.btns = [...h.matchAll(/data-hh="([^"]+)">(.*?)<\/button>/g)].map(([, v, t]) => ({ dataset: { hh: v }, text: t })); } });
  class PlaceInput {
    constructor(el) { this.el = { isConnected: true }; this.items = []; this.input = focus('pole'); st.pi = this; }
    pick(s) { if (!this.items.some((x) => x.id === s.id)) this.items.push({ id: s.id, label: s.label, flag: s.flag, type: s.type }); }
    set(items) { this.items = [...items]; } // pole z tohoto světa, ne z vm (deepStrictEqual)
  }
  const c = vm.createContext({
    S: { home }, SearchHelp: sh.window.SearchHelp, PlaceInput, esc: (s) => String(s), ikona: (n) => `<span class="ico i-${n}" aria-hidden="true"></span>`,
    $: (s) => ({ '#radar': host, '#radarGo': go, '#radarHead': head, '#radarModes': {}, '#radarLw': {}, '#radarSub': {}, '#radarReload': { style: {} }, '#radarRadius': { value: '300', ...focus('okruh') }, '#radarAdults': { value: '1' }, '.radar-setup b': focus('nadpis') })[s] ?? null,
    $$: (s, r) => (s === '[data-hh]' && r === host ? host.btns : []),
    radarAdults: () => 2, say: (m) => st.said.push(m), toast: (...a) => st.toast.push(a), renderRadar: () => {}, applyHome: (h) => st.applied.push(JSON.parse(JSON.stringify(h))),
    useMyLocation: (...a) => st.geo.push(a), homeNow: () => (home?.from?.length ? home : sh.window.SearchHelp.homeOf('Praha')),
    document: { body, activeElement: lost ? body : {} }, matchMedia: () => ({ matches: web }), WEB_MQ: '(min-width:1024px)',
  });
  vm.runInContext(`let radarWant, radarLast; ${fn(FL, 'homeChips')}; ${fn(FL, 'radarSetup')}; radarSetup(${edit}, ${wider});`, c);
  const btn = (t) => host.btns.find((b) => b.dataset.hh === t);
  return { st, btn, ids: () => st.pi.items.map((x) => x.id), off: () => host.btns.map((b) => Boolean(b.disabled)), go, head, me: sh.window.SearchHelp.myPlace };
}

test('„Odkud obvykle létáš?“ bez domova: změnit Prahu nepředvyplní, Větší okruh ano; fokus z mizejícího tlačítka do okna', () => {
  // „změnit“ u výchozí Prahy: prázdné pole (kdo mění, chce jiné místo), okno řekne, že je to zatím Praha, okruh 150 km
  const z = homeSetup(null);
  assert.deepEqual(z.ids(), []);
  assert.match(z.st.html, /Zatím ukazuji lety z Prahy\. Vyber, odkud létáš ty, a ukážu nejlevnější lety z tvého okolí\./);
  assert.match(z.st.html, /<option value="150" selected>150 km<\/option>/);
  // „Větší okruh“ z prázdného stavu: Praha v poli – stačí zvětšit okruh a Uložit
  const w = homeSetup(null, { wider: true });
  assert.deepEqual(w.ids(), ['geo:50.0880,14.4208|Praha']);
  w.go.onclick();
  assert.deepEqual(w.st.applied.map((h) => [h.from.map((x) => x.id), h.radius]), [[['geo:50.0880,14.4208|Praha'], 300]]);
  // tlačítko (změnit, Větší okruh) zmizelo i s fokusem: telefon → nadpis okna (pole by otevřelo klávesnici), počítač → pole,
  // Větší okruh → výběr okruhu; fokus jinde (čip domova v liště, homeAsk) okno nebere
  assert.match(z.st.html, /<b tabindex="-1">Odkud obvykle létáš\?<\/b>/);
  assert.equal(homeSetup(null, { lost: true }).st.focus, 'nadpis');
  assert.equal(homeSetup(null, { lost: true, web: true }).st.focus, 'pole');
  assert.equal(homeSetup(null, { lost: true, wider: true, web: true }).st.focus, 'okruh');
  assert.equal(z.st.focus, undefined);
});

test('„Odkud obvykle létáš?“: rychlá města a Moje poloha nahradí místo v poli, uloží až Uložit', () => {
  const praha = { id: 'geo:50.0880,14.4208|Praha', label: 'Praha', flag: '🇨🇿', type: 'city' };
  const t = homeSetup({ from: [praha], radius: 200, adults: 2 });
  // stejné čipy jako pod Odkud nahoře, v poli vedle Odkud, ikona Letsi místo emoji, skupina s popiskem
  assert.match(t.st.html, /<div class="place-input" id="radarFrom"><\/div><div class="wc-chips" role="group" aria-label="Odkud obvykle létáš – rychlá volba"><button type="button" class="fchip" data-hh="Praha">/);
  assert.deepEqual(t.btn('geo').text, '<span class="ico i-poloha" aria-hidden="true"></span> Moje poloha');
  assert.equal(t.ids().length, 1, 'změna domova: předvyplněný domov');
  // město: nahradí dosavadní domov v poli (stejné ID jako v našeptávači), fokus na Uložit, ohlášení; nic se neuloží
  t.btn('Brno').onclick();
  assert.deepEqual(t.ids(), ['geo:49.1952,16.6080|Brno']);
  assert.deepEqual([t.st.focused, t.st.said, t.st.applied], [1, ['Vybráno: Brno'], []]);
  // Moje poloha: stejná geolokace a hlášky jako 📍 v Odkud, poloha na ~1 km; během zjišťování čipy zakázané
  t.btn('geo').onclick();
  assert.equal(t.st.geo.length, 1);
  assert.ok(t.off().every(Boolean), 'během zjišťování polohy čipy zakázané (dvojí klepnutí = jeden dotaz)');
  t.st.geo[0][0](t.me(49.19523, 16.60801));
  assert.deepEqual(t.ids(), ['geo:49.20,16.61|Moje poloha']);
  assert.deepEqual([t.st.focused, t.st.said.at(-1), t.off().some(Boolean)], [2, 'Vybráno: Moje poloha', false]);
  // bez polohy: hláška jako v Odkud, čipy zase k dispozici, pole beze změny
  t.btn('geo').onclick();
  t.st.geo[1][1]('Polohu se nepodařilo zjistit');
  assert.deepEqual([t.st.toast, t.off().some(Boolean), t.ids()], [[['Polohu se nepodařilo zjistit', 'err']], false, ['geo:49.20,16.61|Moje poloha']]);
  assert.deepEqual(t.st.applied, []);
  // Uložit: domov z pole s okruhem a lidmi z okna (ne 150 km a 2 osoby z čipu nahoře)
  t.go.onclick();
  assert.deepEqual(t.st.applied.map((h) => [h.from.length, h.radius, h.adults]), [[1, 300, 1]]);
  // poloha přišla až po zavření okna (Uložit, Zrušit): pole, fokus ani ohlášení se nemění
  const late = homeSetup({ from: [praha], radius: 200, adults: 2 });
  late.btn('geo').onclick();
  late.st.pi.el.isConnected = false;
  late.st.geo[0][0](late.me(49.2, 16.6));
  assert.deepEqual([late.ids(), late.st.focused, late.st.said], [[praha.id], 0, []]);
});

/* ---------- U15: karta souhlasu ---------- */
function help() {
  const el = { hidden: true, innerHTML: '', classList: { remove() {} } };
  const btn = () => ({});
  const c = vm.createContext({ localStorage: { getItem: () => null }, wnFirst: false, window: { Count: {} }, Count: { consent() {} }, $: () => btn(), $$: () => [] });
  vm.runInContext(`${APP.match(/^function helpCard\(el\) \{[\s\S]*?^\}$/m)[0]}; helpCard(el);`, Object.assign(c, { el }));
  return el;
}

test('U15: karta souhlasu – nadpis jako text karty (ne Unbounded), 1–2 věty, Podrobnosti, obě volby stejně výrazné', () => {
  const el = help();
  assert.equal(el.hidden, false);
  assert.match(el.innerHTML, /<h3 class="help-h">Pomůžeš mi aplikaci vylepšit\?<\/h3>/);
  const p = el.innerHTML.match(/<p class="help-t">([^<]*)<\/p>/)[1];
  assert.ok(p.split(/[.!?](\s|$)/).filter((x) => x && x.trim()).length <= 2 && p.length < 260, `krátký text: ${p.length} znaků`);
  // informovaný souhlas: co se zaznamená, co ne, jak dlouho a jak vypnout
  for (const k of [/obrazovky/, /nikdy, co píšeš/, /31 dnů/, /nevypneš v Další nebo v O aplikaci a soukromí/, /zapnutím potvrzuješ, že ti je aspoň 15 let/]) assert.match(p, k);
  assert.match(el.innerHTML, /<button type="button" class="btn" data-help="1">Zapnout<\/button><button type="button" class="btn" data-help="0">Ne, díky<\/button><button type="button" class="linkbtn" id="helpMore">Podrobnosti<\/button>/);
  // plné znění v O aplikaci a soukromí (Podrobnosti tam skočí)
  assert.match(read('js/about.js'), /Záznam obrazovek a hlavních akcí při návštěvě s náhodným číslem návštěvy, bez textu, míst, cen, jména a IP adresy; smaže se do 31 dnů/);
  assert.match(read('css/letsi.css'), /:root\[data-brand="letsi"\] #whatsNew \.help-h\{font-family:var\(--letsi-pismo-text\);[^}]*font-weight:700\}/);
  assert.match(read('css/atlas.css'), /#whatsNew \.help-h\{[^}]*font-size:16px;[^}]*font-weight:700\}/);
  const desk = read('css/desktop-flights.css');
  assert.ok(desk.indexOf('#whatsNew .help-t{max-width:68ch}') > desk.indexOf('@media (min-width:1024px){'), 'počítač: nejvýš ~68 znaků na řádek');
});

/* ---------- 💡 tip: ne s kartou souhlasu, Kamkoliv ne vedle Kam letět levně ---------- */
const a = APP.indexOf('const tipNext = '), b = APP.indexOf('function renderDashTip('), d = APP.indexOf('function renderDash()');
function dashTip(whatsNewVisible) {
  const els = { '#whatsNew': { hidden: !whatsNewVisible, innerHTML: '' } };
  const $ = (s) => (els[s] ||= { hidden: false, innerHTML: '' });
  const S = { home: { from: [{ id: 'ap:PRG' }] }, recent: [{ form: { to: [{ id: 'ap:BCN' }] } }], watch: [], pins: [], trips: [], trip: null, navUse: {} };
  const x = vm.createContext({ localStorage: { getItem: () => null, setItem() {} }, S, esc: String, todayLocal: () => '2026-11-27', $, wnFirst: false });
  vm.runInContext(APP.slice(a, d) + '\nrenderDashTip();', x);
  return $('#dashTip');
}

test('U15: když je vidět karta souhlasu, tip 💡 Věděl jsi? se neukáže (dvě prosby naráz ne)', () => {
  const on = dashTip(true);
  assert.equal(on.hidden, true);
  assert.equal(on.innerHTML, '');
  const off = dashTip(false);
  assert.equal(off.hidden, false);
  assert.match(off.innerHTML, /<b>Věděl jsi\?/);
});

test('U4: tip 🌍 Kamkoliv ne, když je na Přehledu vidět Kam letět levně (s domovem vždy)', () => {
  const c = vm.createContext({});
  vm.runInContext(APP.slice(a, b) + '\nthis.tipPick = tipPick;', c);
  const s = { home: { from: [{ id: 'ap:PRG' }] }, recent: [{ form: { to: [{ id: 'ap:BCN' }] } }], watch: [], pins: [], trips: [], trip: null, navUse: {} };
  assert.equal(c.tipPick(s, {}, null, '2026-11-27').id, 'any');
  assert.equal(c.tipPick(s, { radar: true }, null, '2026-11-27').id, 'watch');
  assert.match(dashTip(false).innerHTML, /Hlídání ceny/, 'renderDashTip předá radar podle domova');
});

test('U4: Přehled bez karty 🧳 Naplánuj celou dovolenou a bez dlaždice Tip na měsíc; tlačítko v heru, Tipy a Rychlé hledání zůstávají', () => {
  assert.doesNotMatch(HTML, /id="planCard"/);
  assert.doesNotMatch(APP, /renderPlanCard|planCardOn|data-tipiso|'Tip na '/);
  assert.match(HTML, /id="heroPlan"/);
  assert.match(HTML, /<h2 id="dashRecsH">/);
  assert.match(HTML, /<h2>Rychlé hledání<\/h2>/);
  assert.match(APP, /\$\('#dashRecsH'\)\.textContent = 'Tipy na ' \+ MNS_FULL\[m - 1\];/);
});
