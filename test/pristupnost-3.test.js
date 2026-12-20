// Přístupnost před spuštěním (kontrola pristupnost-4, -5, -8, pruvodce-3): lišta Novinky od minula nezakrývá prvek
// s fokusem a Esc ji zavře odkudkoli; karta v Mých cestách s vnitřním tlačítkem není sama tlačítkem, stejně tak karty
// Doporučení a Objevuj (ovladani-2, kbCard); „Díky!“ po krátké
// otázce čtečka přečte a fokus nezmizí, „Ne, díky“ u karty souhlasu se ohlásí; karta cesty z průvodce odliší cenu
// od „Můj rozpočet“ (app.js tripMoney; uložení totalCzk hlídá test/trip-changes.test.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const APP = read('js/app.js');
/** Konstanty a funkce z app.js podle jména (jako test/history.test.js). */
const pick = (...names) => names.map((n) => {
  const m = APP.match(new RegExp(`^(const ${n} = (?:.*\\{\\n[\\s\\S]*?^\\};|.*)|function ${n}\\([^\\n]*\\}|function ${n}\\([\\s\\S]*?^\\})$`, 'm'));
  assert.ok(m, `app.js: ${n}`);
  return m[0];
}).join('\n');
const sp = (s) => String(s).replace(/[  ]/g, ' ');

test('pruvodce-3: karta cesty z průvodce – cena a „rozpočet“ s popiskem, ruční cesta beze změny', () => {
  const tripMoney = new Function(`${pick('czk', 'tripMoney')}; return tripMoney;`)();
  const m = (t) => sp(tripMoney(t));
  // z průvodce s vlastním rozpočtem: obě čísla, rozpočet s popiskem
  assert.equal(m({ tripId: 1, budget: '30000', totalCzk: 16250 }), '16 250 Kč · rozpočet 30 000 Kč');
  // bez vlastního rozpočtu (budget = cena): jedno číslo jako dřív
  assert.equal(m({ tripId: 1, budget: '16250', totalCzk: 16250 }), '16 250 Kč');
  // cena zatím neznámá (0): jen rozpočet, ale s popiskem
  assert.equal(m({ tripId: 1, budget: '30000', totalCzk: 0 }), 'rozpočet 30 000 Kč');
  // ruční cesta a starší uložená cesta z průvodce bez totalCzk: jediné číslo beze změny
  assert.equal(m({ budget: '30000' }), '30 000 Kč');
  assert.equal(m({ budget: '30000', totalCzk: 16250 }), '30 000 Kč', 'bez tripId není z průvodce');
  assert.equal(m({ tripId: 1, budget: '30000' }), '30 000 Kč');
  assert.equal(m({}), '');
  assert.equal(m({ tripId: 1, budget: '', totalCzk: 16250 }), '');
  assert.match(APP, /\$\{tripMoney\(t\) \? `<span>\$\{tripMoney\(t\)\}<\/span>` : ''\}/, 'tripCard částku bere z tripMoney');
});

test('pristupnost-5: karta s „Program, balení a poznámky“ není role=button – otevře ji název jako tlačítko', () => {
  const fn = APP.slice(APP.indexOf('function myTrips('), APP.indexOf('function newTrip('));
  // i s tlačítkem „Naplánuj podobnou · Plus“ (plus.js, test/plus-test-zajmu.test.js) je karta bez role=button
  assert.match(fn, /const nm = \$\('\[data-mdet\],\[data-plus-soon\]', el\) && \$\('\.tt-name', el\);\s*if \(nm\) nm\.innerHTML = `<button type="button" class="tt-open" data-tt="\$\{el\.dataset\.mt\}">\$\{nm\.innerHTML\}<\/button>`; else kbClick\(el\);/);
  assert.doesNotMatch(fn, /open\(\+el\.dataset\.mt\); \}; kbClick\(el\);/, 'kbClick na každou kartu (i s vnitřním tlačítkem) pryč');
  const css = read('css/trip.css');
  const h = /\.mt-det\{[^}]*min-height:(\d+)px/.exec(css);
  assert.ok(h && +h[1] >= 24, '.mt-det aspoň 24 px vysoké (WCAG 2.5.8)');
  assert.match(css, /\.tt-name>\.tt-open\{padding:0;margin:0;border:0;background:none;font:inherit;color:inherit;/);
  assert.match(css, /\.tt-name>\.tt-open:focus-visible\{outline:/);
});

test('ovladani-2: karty Doporučení a Objevuj s tlačítky a odkazy uvnitř nejsou role=button – tlačítkem je název', () => {
  const PL = read('js/places.js');
  // zástupný prvek: querySelector jen podle toho, co karta obsahuje (sel → potomek)
  const el = (has = {}) => ({ attrs: {}, clicks: 0, tabIndex: -1, setAttribute(k, v) { this.attrs[k] = v; }, click() { this.clicks++; },
    querySelector: (s) => Object.keys(has).filter((k) => s.split(',').includes(k)).map((k) => has[k])[0] || null });
  const kbCard = new Function(`const $ = (s, r) => r.querySelector(s); ${pick('kbClick', 'kbCard')}; return kbCard;`)();
  // Doporučení: karta s „Najít lety“ – tlačítkem je název země, karta ne
  const cname = el(), rec = el({ button: el(), '.cname': cname });
  kbCard(rec, '.cname');
  assert.equal(rec.attrs.role, undefined, 'karta s vnitřním tlačítkem není role=button');
  assert.equal(rec.tabIndex, -1);
  assert.equal(cname.attrs.role, 'button');
  assert.equal(cname.tabIndex, 0);
  let prevented = false;
  cname.onkeydown({ target: cname, key: 'Enter', preventDefault: () => { prevented = true; } });
  assert.ok(prevented && cname.clicks === 1, 'Enter na názvu = klik, který bublá na kartu');
  // Objevuj: karta místa s odkazy (Wikipedie, Google Maps) a položka plánu s ✕
  const pn = el(), poi = el({ 'a[href]': el(), '.poi-name': pn });
  kbCard(poi, '.poi-name,b');
  assert.equal(poi.attrs.role, undefined);
  assert.equal(pn.attrs.role, 'button');
  const b = el(), item = el({ button: el(), b });
  kbCard(item, '.poi-name,b');
  assert.equal(item.attrs.role, undefined);
  assert.equal(b.attrs.role, 'button');
  // karta bez vnitřních tlačítek a bez fotky dál celá jako tlačítko
  const plain = el({ '.cname': el() });
  kbCard(plain, '.cname');
  assert.equal(plain.attrs.role, 'button');
  assert.equal(plain.tabIndex, 0);
  // karta země s fotkou (mřížka Země, tipy na Přehledu): ⓘ autora (role=button) přibude až po načtení fotky, proto
  // tlačítkem hned jen název – jinak by ⓘ a odkazy na autora byly uvnitř role=button pro čtečku nedostupné
  const pname = el(), photo = Object.assign(el({ '.cname': pname }), { dataset: { photo: 'Řím' } });
  kbCard(photo, '.cname');
  assert.equal(photo.attrs.role, undefined, 'karta s fotkou není role=button');
  assert.equal(photo.tabIndex, -1);
  assert.equal(pname.attrs.role, 'button');
  // karty Doporučení / Země / Tipů mají data-photo na kartě, ⓘ vloží Photos.credit přímo do ní
  assert.match(APP, /<div class="card dest \$\{visited[^>]*data-photo=/);
  assert.match(APP, /function credit\(el, e\) \{[\s\S]*?el\.insertAdjacentHTML\('beforeend', creditHtml\(e, src\)\);/);
  // napojení: Doporučení (bindDest) i Objevuj (seznam, plán, výlet) volají kbCard, ne kbClick na kartu
  assert.match(APP, /function bindDest\(sel\) \{[^\n]*kbCard\(el, '\.cname'\);/);
  assert.doesNotMatch(APP.slice(APP.indexOf('function bindDest('), APP.indexOf('\n', APP.indexOf('function bindDest('))), /kbClick\(el\)/);
  assert.match(PL, /const kb = c => \{ if \(typeof kbCard === 'function'\) kbCard\(c, '\.poi-name,b'\); \};/);
  assert.doesNotMatch(PL, /kbClick\(c\)/);
});

test('pristupnost-4: lišta Novinky – Esc odkudkoli (posluchač na document, při zavření pryč), fokus se odroluje nad ni', () => {
  const fn = APP.slice(APP.indexOf('function whatsNewPop('), APP.indexOf('function whatsNewOpen('));
  assert.match(fn, /const onEsc = e => \{ if \(e\.key === 'Escape' && shown\(\)\) close\(\); \};/);
  assert.match(fn, /const close = \(\) => \{ bar\.remove\(\); document\.removeEventListener\('keydown', onEsc, true\); \};/);
  assert.match(fn, /document\.addEventListener\('keydown', onEsc, true\);/, 'zachytávání: dřív než Esc, který zavře okno');
  assert.doesNotMatch(fn, /bar\.onkeydown/);
  const css = read('css/pwa.css');
  assert.match(css, /\nhtml:has\(\.wn-pop\)\{scroll-padding-bottom:calc\(min\(50vh,440px\) \+ 40px\)\}/);
  const phone = css.slice(css.indexOf('@media(max-width:860px){'));
  assert.match(phone.slice(0, phone.indexOf('\n}')), /html:has\(\.wn-pop\)\{scroll-padding-bottom:calc\(42vh \+ 100px \+ env\(safe-area-inset-bottom\)\)\}/);
});

test('pristupnost-8: karta souhlasu – „Ne, díky“ se čtečce ohlásí (say), „Zapnout“ dál toast', () => {
  const fn = APP.slice(APP.indexOf('function helpCard('), APP.indexOf('const WN_TOP_LS'));
  assert.match(fn, /if \(on\) toast\('Zapnuto\. Díky! Vypnout to jde kdykoli v Další[^']*\.'\);\s*else say\('Dobře, záznam návštěvy nezapínám\. Počítají se jen souhrnné denní počty bez vazby na tebe\. Změnit to jde v Další[^']*\.'\);/);
});

// zástupný DOM jen pro Count.ask (strom, focus)
function loadCount() {
  const doc = {};
  const el = (tag) => ({
    tagName: tag, children: [], parent: null, attrs: {}, dataset: {}, style: {}, className: '', textContent: '', onclick: null, focused: null,
    setAttribute(k, v) { this.attrs[k] = String(v); },
    append(...xs) { for (const x of xs) { x.remove?.(); x.parent = this; this.children.push(x); } },
    remove() { if (!this.parent) return; this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; },
    focus(o) { doc.activeElement = this; this.focused = o; },
    insertAdjacentElement(pos, x) { x.parent = this.parent; this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, x); return x; },
    get isConnected() { let e = this; while (e.parent) e = e.parent; return e === doc.body; },
  });
  doc.body = el('body');
  doc.createElement = el;
  doc.baseURI = 'https://letsi.example/app/';
  const ctx = { URL, JSON, String, Array, document: doc, navigator: { onLine: true, sendBeacon: () => true }, Math: Object.assign(Object.create(Math), { random: () => 0 }) };
  Object.defineProperty(ctx, 'localStorage', { get: () => { throw new Error('bez úložiště'); } });
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('js/count.js'), ctx, { filename: 'count.js' });
  const host = el('div'), p = el('p');
  doc.body.append(host);
  host.append(p);
  return { C: ctx.Count, doc, p };
}

test('pristupnost-8: Count.ask – oblast role=status je v řádku už s otázkou, „Díky!“ se zapíše do ní a dostane fokus', () => {
  const { C, doc, p } = loadCount();
  const row = C.ask(p, { id: 'trip', q: 'Pomohl ti průvodce?', rate: 1, opts: [['mq_trip_good', 'Ano, hodně'], ['mq_trip_lost', 'Nevyznal/a jsem se']] });
  const st = row.children.find((c) => c.attrs.role === 'status');
  assert.ok(st, 'hlášení existuje před odpovědí (přidané až s textem čtečka nepřečte)');
  assert.equal(st.textContent, '', 'zatím prázdné – nic se nečte');
  assert.equal(row.attrs.role, 'group', 'otázka dál skupina s popiskem');
  row.children.find((c) => c.tagName === 'button').onclick();
  assert.deepEqual(row.children, [st], 'zůstane jen tatáž oblast (nevložená znovu)');
  assert.equal(st.textContent, 'Díky!');
  assert.equal(doc.activeElement, st, 'fokus na poděkování, ne na začátek stránky');
  assert.equal(st.tabIndex, -1);
  assert.deepEqual({ ...st.focused }, { preventScroll: true });
});
